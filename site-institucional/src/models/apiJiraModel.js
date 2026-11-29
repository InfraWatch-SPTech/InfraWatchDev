function paraData(valor) {
    if (!valor) return null;
    const data = new Date(String(valor).replace(/([+-]\d{2})(\d{2})$/, "$1:$2"));
    return Number.isNaN(data.getTime()) ? null : data;
}

function descricaoParaTexto(description) { // Converte o ADF da descrição para texto legível
    if (typeof description === "string") return description;

    const visitar = (no) => {
        if (no.type === "text") return no.text ?? "";
        if (no.type === "hardBreak") return "\n";
        return (no.content ?? []).map(visitar).join("");
    };

    return (description?.content ?? []).map(visitar).join("\n").trim();
}

function analisarColunas(j) {
    const campos = j.fields ?? {};
    const agora = new Date().toISOString();

    const transicoes = (j.changelog?.histories ?? [])
        .slice()
        .sort((a, b) => new Date(a.created) - new Date(b.created)) // Pra ordenar do mais antigo para o mais novo
        .flatMap(h =>
            (h.items ?? [])
                .filter(i => i.field === "status")
                .map(i => ({
                    de: i.fromString ?? "",
                    para: i.toString ?? "",
                    idDe: i.from ?? "",
                    idPara: i.to ?? "",
                    data: h.created ?? "",
                }))
        );

    const entradas = [
        { coluna: transicoes[0]?.de ?? campos.status?.name ?? "", inicio: campos.created ?? "" },
        ...transicoes.map(t => ({ coluna: t.para, inicio: t.data })),
    ];

    const fechamento = campos.resolutiondate ?? agora;

    const periodos = entradas.map((e, i) => {
        const ultimo = i === entradas.length - 1;
        const emAberto = ultimo && !campos.resolutiondate;
        const fim = ultimo ? fechamento : entradas[i + 1].inicio;
        const ini = paraData(e.inicio);
        const fn = paraData(fim);
        const duracaoMs = ini && fn ? Math.max(0, fn - ini) : 0;

        return {
            coluna: e.coluna,
            entrouEm: e.inicio,
            saiuEm: emAberto ? null : fim, // saiuEm de um = entrouEm do próximo
            duracaoMs,
            duracao: Math.floor(duracaoMs / 60000), // inteiro em minutos
            emAberto,
        };
    });

    return { transicoes, periodos };
}

function formatarHistorico(changelog) {
    return (changelog?.histories ?? [])
        .slice()
        .sort((a, b) => new Date(a.created) - new Date(b.created)) // mais antigo primeiro
        .map(h => ({
            data: h.created ?? "",
            autor: h.author?.displayName ?? "Desconhecido",
            alteracoes: (h.items ?? []).map(i => ({
                campo: i.field ?? "",
                tipo: i.fieldtype ?? "",
                de: i.fromString ?? "",
                para: i.toString ?? "",
            })),
        }));
}

function formatar(j) {
    const campos = j.fields ?? {};
    const { transicoes, periodos } = analisarColunas(j);

    return { // Colunas formatadas para recebimento do json
        chave: j.key ?? "",
        titulo: campos.summary ?? "",
        status: campos.status?.name ?? "",
        responsavel: campos.assignee?.displayName ?? "Sem Responsável",
        descricao: descricaoParaTexto(campos.description) ?? "Sem Descrição",
        trocasDeColuna: transicoes.map(t => ({ data: t.data, de: t.de, para: t.para })),
        tempoPorColuna: periodos,
        statusCategoria: campos.status?.statusCategory?.key ?? "",
    };
}

async function buscarIncidentesPorDia(nomeEmpresa) {
    const {
        JIRA_DOMAIN,
        JIRA_EMAIL,
        JIRA_API_TOKEN,
        JIRA_PROJECT_KEY
    } = process.env;

    if (!JIRA_DOMAIN || !JIRA_EMAIL || !JIRA_API_TOKEN ||
        !/^[A-Za-z0-9_-]+$/.test(JIRA_PROJECT_KEY || "")) {
        throw new Error("Confira as variáveis JIRA_* no backend.");
    }

    // Gera a chave AAAA-MM-DD no horário de São Paulo.
    const formatadorDia = new Intl.DateTimeFormat("sv-SE", {
        timeZone: "America/Sao_Paulo",
        year: "numeric",
        month: "2-digit",
        day: "2-digit"
    });

    const hoje = formatadorDia.format(new Date());
    const referencia = new Date(hoje + "T00:00:00Z");
    const contagem = new Map();

    // Começa há 59 dias e termina hoje: exatamente 60 datas.
    for (let diasAtras = 59; diasAtras >= 0; diasAtras--) {
        const data = new Date(referencia);
        data.setUTCDate(data.getUTCDate() - diasAtras);
        contagem.set(data.toISOString().slice(0, 10), 0);
    }

    const dominio = JIRA_DOMAIN.replace(/\/+$/, "");
    const url = new URL(dominio + "/rest/api/3/search/jql");

    url.searchParams.set(
        "jql",
        `project = "${JIRA_PROJECT_KEY}" AND created >= -61d ORDER BY created ASC, key ASC`
    );
    url.searchParams.set("fields", "created,description");
    url.searchParams.set("maxResults", "100");

    const auth = Buffer.from(`${JIRA_EMAIL}:${JIRA_API_TOKEN}`).toString("base64");
    const chavesContadas = new Set();
    const tokensVisitados = new Set();
    const empresaAutorizada = nomeEmpresa.trim();

    while (true) {
        const resposta = await fetch(url, {
            headers: {
                Authorization: `Basic ${auth}`,
                Accept: "application/json"
            },
            signal: AbortSignal.timeout(10000)
        });

        if (!resposta.ok) {
            throw new Error(`O Jira respondeu com HTTP ${resposta.status}.`);
        }

        const pagina = await resposta.json();

        if (!Array.isArray(pagina.issues)) {
            throw new Error("O Jira retornou uma lista de issues inválida.");
        }

        for (const issue of pagina.issues) {
            const descricao = descricaoParaTexto(issue.fields?.description);

            const empresaNoJira = /^\s*Empresa:\s*([^|\n]+)/i
                .exec(descricao)?.[1].trim();

            if (empresaNoJira !== empresaAutorizada) continue;
            if (chavesContadas.has(issue.key)) continue;

            const abertura = paraData(issue.fields?.created);

            if (!issue.key || !abertura) {
                throw new Error("Foi encontrado um alerta sem chave ou data de abertura.");
            }

            const dia = formatadorDia.format(abertura);

            if (contagem.has(dia)) {
                contagem.set(dia, contagem.get(dia) + 1);
                chavesContadas.add(issue.key);
            }
        }

        const token = pagina.nextPageToken;

        if (!token) {
            if (pagina.isLast === false) {
                throw new Error("O Jira indicou outra página, mas não enviou o token.");
            }
            break;
        }

        if (tokensVisitados.has(token)) {
            throw new Error("O Jira repetiu o token de paginação.");
        }

        tokensVisitados.add(token);
        url.searchParams.set("nextPageToken", token);
    }

    return Array.from(contagem, ([data, quantidade]) => ({
        data,
        quantidade
    }));
}

module.exports = { formatar, buscarIncidentesPorDia };