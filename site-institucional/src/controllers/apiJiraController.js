const { formatar } = require('../models/apiJiraModel');

const CAMPOS = ["summary", "status", "assignee", "description", "created", "resolutiondate"];

async function listarIssues(req, res) {
    const { JIRA_DOMAIN, JIRA_EMAIL, JIRA_API_TOKEN, JIRA_PROJECT_KEY } = process.env;
    const variaveisAusentes = Object.entries({
        JIRA_DOMAIN,
        JIRA_EMAIL,
        JIRA_API_TOKEN,
        JIRA_PROJECT_KEY,
    })
        .filter(([, valor]) => !valor)
        .map(([nome]) => nome);

    if (variaveisAusentes.length > 0) {
        return res.status(500).json({
            erro: "Configure as variáveis do Jira no ambiente do servidor.",
            variaveisAusentes,
        });
    }

    // Permite sobrepor a chave do projeto via ?projeto=KAN (padrão: .env)
    const projetoInformadoNaUrl = req.query.projeto != null;
    const projeto = String(req.query.projeto ?? JIRA_PROJECT_KEY).trim();
    if (!/^[A-Za-z0-9_-]+$/.test(projeto)) {
        return res
            .status(projetoInformadoNaUrl ? 400 : 500)
            .json({
                erro: projetoInformadoNaUrl
                    ? "Chave de projeto inválida na URL."
                    : "JIRA_PROJECT_KEY inválida no ambiente do servidor.",
            });
    }

    const jql = `project = "${projeto}" ORDER BY created DESC`;

    const params = new URLSearchParams({
        jql,
        fields: CAMPOS.join(","),
        expand: "changelog",
    });
    const url = `${JIRA_DOMAIN.replace(/\/+$/, "")}/rest/api/3/search/jql?${params}`;

    try {
        const auth = Buffer.from(`${JIRA_EMAIL}:${JIRA_API_TOKEN}`).toString("base64");
        const resp = await fetch(url, {
            method: "GET",
            headers: {
                Authorization: `Basic ${auth}`,
                Accept: "application/json",
            },
            signal: AbortSignal.timeout(10000), // Encerra requisições penduradas
        });

        if (!resp.ok) {
            console.error("Jira:", resp.status, await resp.text());
            return res.status(502).json({ erro: "Falha ao tentar consultar o Jira!", statusJira: resp.status });
        }

        const dados = await resp.json();
        return res.json((dados.issues ?? []).map(formatar));

    } catch (e) {
        console.error("Erro ao consultar o Jira:", e);
        return res.status(502).json({ erro: "Não foi possível consultar o Jira!", detalhe: e.message });
    }
}

module.exports = { listarIssues };
