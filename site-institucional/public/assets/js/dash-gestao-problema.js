// ----------------------------------------------------------------------
// API JIRA - REQUISIÇÃO E TRATAMENTO DE ALERTAS ------------------------
// ----------------------------------------------------------------------

const LIMITE_DOWNTIME = 98;

function numeroJira(texto) {
    return parseFloat(String(texto ?? '').trim().replace(',', '.'));
}

async function receberInformacoesJira() {
    try {
        const retornoInfosJira = await fetch(`/apiJira/listarIssues`);
        const corpo = await retornoInfosJira.text();
        let dados;

        try {
            dados = corpo ? JSON.parse(corpo) : null;
        } catch {
            dados = null;
        }

        if (!retornoInfosJira.ok) {
            throw new Error(dados?.erro || `HTTP ${retornoInfosJira.status}`);
        }

        if (!Array.isArray(dados)) {
            throw new Error("A resposta do Jira não contém uma lista de issues.");
        }

        return dados;
    } catch (e) {
        console.error("Erro ao buscar issues do Jira:", e);
        return [];
    }
}

async function receberMtbfs(idEmpresa) {
    try {        
        const retornoMtbf = await fetch(`/dashGP/buscarMtbfSemanal/${idEmpresa}`);

        if (!retornoMtbf.ok) throw new Error("HTTP " + retornoMtbf.status); // Se a resposta não estiver certa, retorna o erro

        const mtbfConvertido = await retornoMtbf.json();
        const mtbfs = mtbfConvertido;

        return mtbfs;

    } catch (e) {
        console.error("Erro ao buscar Mtbf dos alertas:", e)
    }
}

// BUSCAR MTTR
async function receberMttr(idEmpresa) {
    try {        
        const retornoMttr = await fetch(`/dashGP/buscarMttr/${idEmpresa}`);

        if (!retornoMttr.ok) throw new Error("HTTP " + retornoMttr.status); // Se a resposta não estiver certa, retorna o erro

        const linhas = await retornoMttr.json();

        const minutos = Number(linhas?.[0]?.tempo_medio);

        return Number.isFinite(minutos) ? minutos : 0;

    } catch (e) {
        console.error("Erro ao buscar Mttr dos alertas:", e)
        return 0;
    }
}

async function receberInformacoesEquipes(usuarioLogado) {

    const usuario = usuarioLogado ? JSON.parse(usuarioLogado) : console.error("Id do usuário não encontrado");
    const idEmpresa = usuario ? usuario.idEmpresa : console.error("Id da empresa não encontrado");
    
    try {        
        const retornoEquipes = await fetch(`/dashGP/buscarEquipeServidores/${idEmpresa}`);

        if (!retornoEquipes.ok) throw new Error("HTTP " + retornoEquipes.status); // Se a resposta não estiver certa, retorna o erro

        const retornoEquipesConvertido = await retornoEquipes.json();
        const srvEquipes = retornoEquipesConvertido;

        juntarEquipes(srvEquipes, usuarioLogado);

        return srvEquipes;
    } catch (e) {
        console.error("Erro ao buscar equipes dos servidores:", e)
    }
}

async function tratarInformacoesJira(idComparacao, infosJira) {

    let issuesJson = []

    if (!Array.isArray(infosJira)) return issuesJson;
  
    for (let i = 0; i < infosJira.length; i++) {
        let descricao = infosJira[i].descricao.split('|');
        for (let j = 0; j < descricao.length; j++) {
           descricao[j] = descricao[j].split(':');
        }
        
        
        let colunas = infosJira[i].tempoPorColuna;
        
        let tempoAtivo = 0;

        for (let j = 0; j < colunas.length; j++) {
            if (!colunas[j].coluna == "Concluído") {
                tempoAtivo += colunas[j].duracaoMs;
            }
        }

        let idAtual = parseInt((descricao[1][1].split('#'))[1].trim());

        if (idAtual == idComparacao) {
            if (infosJira[i].descricao.includes('CPU')) {
                console.log('CPU cru:', JSON.stringify(infosJira[i].descricao));
                console.log('CPU campos:', infosJira[i].descricao.split('|'));
                console.log('idAtual:', idAtual, '| comparando com:', idComparacao);
            }

            const primeira = colunas[0];
            const ultima = colunas[colunas.length - 1];

            issuesJson.push(
                {
                    'empresa': descricao[0][1].trim(),
                    'idEquipamento': idAtual,
                    'componente': String(descricao[2][1].trim()),
                    'tipo': descricao[3][1].trim(),
                    'porcentagem': numeroJira(descricao[4][1]),
                    'parametro': numeroJira(descricao[5][1]),
                    'tempoAtivo': tempoAtivo,
                    'kan': infosJira[i].chave,
                    'inicioOffline':  primeira?.entrouEm ?? null,
                    'fimOffline': ultima?.saiuEm ?? null,
                    'statusCategoria': String(infosJira[i].statusCategoria ?? '').toLowerCase(),
                }
            )

        }
        
    }

    return issuesJson;
}

async function juntarEquipes(equipesServidor, usuario) {
    const servidores = {};

    // Adiciona os servidores individualmente na lista
    for (const s of equipesServidor) {
        const idEq = s.id;

        if (!servidores[idEq]) {
        servidores[idEq] = {
            id: idEq,
            nome: s.nome,
            valorDowntime: s.valorDowntime,
            equipes: []
        };
        }

        if (!servidores[idEq].equipes.includes(s.equipe)) {
        servidores[idEq].equipes.push(s.equipe);
        }
    }    

    await formatarEquipesServidor(Object.values(servidores), usuario);
}

async function formatarEquipesServidor(eqServidor, usuario) {
    let infosJira = await receberInformacoesJira();    
    
    kpiMtbf(infosJira, usuario);

    let jsonServidores = []
    
    for (let i = 0; i < eqServidor.length; i++) {
        
        let alertasServidor = await tratarInformacoesJira(eqServidor[i].id, infosJira);
        
        // Issue concluida nao e alerta ativo, mas o tempo dela continua
        // somando em problemas[].downtime (historico de indisponibilidade).
        const alertasAtivos = alertasServidor.filter(a => a.statusCategoria !== 'done');

        let componentes = [];

        let kans = [];

        let qtdCriticos = 0;

        let qtdAtencao = 0;

        let downtime = 0;

        let ativo = true;

        let riscoDowntime = 0; // Calcula o risco de downtime daquele componente
        let riscoTotal = 0;
        
        let statusParametro = [];

        for (let j = 0; j < alertasServidor.length; j++) {

            let alerta = alertasServidor[j];

            let fim = 0;
            let downtimeMs = 0;

            if (alerta.porcentagem >= LIMITE_DOWNTIME) {
                let inicio = alerta.inicioOffline ? new Date(alerta.inicioOffline).getTime() : NaN;
                if (alerta.fimOffline) {
                    fim = new Date(alerta.fimOffline).getTime()
                } else {
                    fim = Date.now()
                    ativo = false
                }

                if (Number.isFinite(inicio) && Number.isFinite(fim) && fim > inicio) {
                    downtimeMs = fim - inicio;
                }

                if (downtimeMs === 0 && alerta.tempoAtivo > 0) {
                    downtimeMs = alerta.tempoAtivo;
                }

                downtime += downtimeMs;
            }

            const comp = alertasServidor[j].componente;
            const existente = componentes.find(c => c.comp === comp);
            const minutos = downtimeMs / 60000;

            if (existente) {
                existente.downtime += minutos;
            } else {
                componentes.push({
                    'comp': comp,
                    'downtime': minutos
                });
            }
            let kan = alertasServidor[j].kan;
            kans.push(kan);
            
            if (alertasServidor[j].tipo == "CRITICO") {
                qtdCriticos++;
            } else if (alertasServidor[j].tipo == "ATENCAO") {
                qtdAtencao++;
            }

            let porcentagem = alertasServidor[j].porcentagem ? alertasServidor[j].porcentagem : 0;
            let tempoAtivo = alertasServidor[j].tempoAtivo ? alertasServidor[j].tempoAtivo : 0;
            let parametro = alertasServidor[j].parametro ? alertasServidor[j].parametro : 0;

            if (porcentagem >= parametro) {
                if (alertasServidor[j].tipo === "CRITICO") {
                    statusParametro.push('vermelho-inativo');
                } else if (alertasServidor[j].tipo === "ATENCAO") {
                    statusParametro.push('amarelo-atencao');
                }
            }

            if (porcentagem >= LIMITE_DOWNTIME) {
                ativo = false
            } else {
                ativo = true
            }
            
            // Fórmula de risco de downtime que consideram o tempo ativo do alerta, a porcentagem de uso e um modificador temporal (0.5)
            riscoDowntime += porcentagem * (1 + 0.5 * (Math.log1p(tempoAtivo)))
            
            riscoTotal += 100 * (1 + 0.5 * (Math.log1p(tempoAtivo))) // Assume o pior cenário
            
        }
        
        downtime = downtime / 60000;
        
        statusParametro = statusParametro ? statusParametro : 'verde-ativo';

        const categorias = alertasServidor.map(a => a.statusCategoria);
        const sttsCategoria = categorias.length > 0 && categorias.every(c => c === 'done')
            ? 'done'
            : 'ativo';
        
        jsonServidores.push(
            {
                'id': eqServidor[i].id,
                'kans': kans,
                'servidor': eqServidor[i].nome,
                'equipe': eqServidor[i].equipes[0],
                'alertas_ativos': alertasAtivos.length,
                'prejuizo_estimado': alertasAtivos.length,
                'vDowntime': eqServidor[i].valorDowntime,
                'qtdCriticos': qtdCriticos,
                'qtdAtencao': qtdAtencao,
                'problemas': componentes,
                'risco_downtime': riscoDowntime,
                'risco_total': riscoTotal,
                'ativo': ativo,
                'sttsParametro': statusParametro[statusParametro.length - 1],
                'sttsCategoria': sttsCategoria
            }
        );
        
    }


    for (let i = 0; i < jsonServidores.length; i++) {
        if (jsonServidores[i].alertas_ativos == 0) {
            riscoTotal = 0;
            riscoDowntime = 0;
        } else {
            jsonServidores[i].risco_downtime = (jsonServidores[i].risco_downtime * 100) / jsonServidores[i].risco_total;
        }
        if (jsonServidores[i].problemas.length == 0) {
            jsonServidores[i].problemas = ["N/A"]
        }
        
    }

    jsonServidores.sort((a, b) => b.risco_downtime - a.risco_downtime);


    let jsonServidoresFiltrado = jsonServidores.filter(i => i.sttsCategoria !== 'done');

    listarServidoresPorSeveridade(jsonServidoresFiltrado);

    carregarMatrizDeRisco(jsonServidoresFiltrado, usuario);

    carregarDispAnual(jsonServidores, usuario);
    
    carregarPareto(jsonServidores);

}









// ----------------------------------------------------------------------
// GRÁFICO DE BARRAS - ORÇAMENTO DE INDISPONIBILIDADE ANUAL -------------
// ----------------------------------------------------------------------

async function carregarDispAnual(listaServidores, usuario) {
    
    let totalDowntime = 0;
    
    for (let i = 0; i < listaServidores.length; i++) {
        for (let j = 0; j < listaServidores[i].problemas.length; j++) {
            let problema = listaServidores[i].problemas[j]
            totalDowntime += Number(problema.downtime) || 0;
        }
    }
    
    // Definição do json de consumo
    const dispAnual = [
        {
            'tempoDispAnualMin': totalDowntime
        }
    ]
    
    // Variáveis de tratamento
    let tempoDispAnualMin = dispAnual[0].tempoDispAnualMin;
    kpiUptime(tempoDispAnualMin);
    kpiPrejuizos(listaServidores, tempoDispAnualMin, usuario);
    let tempoMinTotais = 526;
    let tempDispAnualPercent = (tempoDispAnualMin * 100) / tempoMinTotais;
    tempDispAnualPercent = Math.round(tempDispAnualPercent)
    let restante = 100 - tempDispAnualPercent;
    
    // Cálculo de tempo consumido
    let qtdConsumidoMin = tempoDispAnualMin % 60;
    let qtdConsumidoHoras = tempoDispAnualMin / 60;
    qtdConsumidoHoras = Math.trunc(qtdConsumidoHoras);
    
    // Cálculo de tempo restante
    let qtdRestanteMinTotais = tempoMinTotais - tempoDispAnualMin;
    let qtdRestanteHoras = Math.trunc(qtdRestanteMinTotais / 60);
    let qtdRestanteMin = qtdRestanteMinTotais % 60;
    
    // Variáveis para innerHTML
    let idConsumido = document.getElementById('grafic-disp-consumido')
    let idRestante = document.getElementById('grafic-disp-restante')

    let qtdRestante = 0;
    let qtdConsumido = 0;
    
    // Condições para formatação
    if (qtdConsumidoHoras < 1) {
        qtdConsumido = `${parseInt(tempoDispAnualMin)}min`
    } else {
        qtdConsumido = `${parseInt(qtdConsumidoHoras)}h${parseInt(qtdConsumidoMin)}min`
    }
    
    if (qtdRestanteHoras < 1) {
        qtdRestante = `${parseInt(qtdRestanteMin)}min`
    } else {
        qtdRestante = `${parseInt(qtdRestanteHoras)}h${parseInt(qtdRestanteMin)}min`
    }

    if (restante < 0) {
        restante = 0;
        tempDispAnualPercent = 100;
    }
    
    // Inserção dos valores em innerHTML
    idRestante.innerHTML = `Restante: ${qtdRestante}`
    idConsumido.innerHTML = `Consumido: ${qtdConsumido}`
    
    // Definição da cor default da barra de consumido do gráfico
    let cor_consumido = '#eaeaf3'
    
    if (tempDispAnualPercent > 65) {
        cor_consumido = '#FF5C5C'
    } else if (tempDispAnualPercent > 30) {
        cor_consumido = '#F5C542'
    } else if (tempDispAnualPercent > 10) {
        cor_consumido = '#5178F9'
    } else if (tempDispAnualPercent <= 10 && tempDispAnualPercent > 0) {
        cor_consumido = '#3DDC84'
    } else {
        cor_consumido = '#3DDC84'
    }
    
    const ctx_saldo = document.getElementById('grafico-indisp-saldo');
    
    new Chart(ctx_saldo, {
    type: 'bar',
    data: {
        labels: ['Orçamento em (%)'],
        datasets: [
        {
            label: 'Consumido',
            data: [tempDispAnualPercent],
            backgroundColor: cor_consumido,
            borderRadius: 12,
            borderSkipped: false
        },
        {
            label: 'Restante',
            data: [restante],
            backgroundColor: '#170F38',
            // só a ponta direita arredondada (estilo pílula)
            borderRadius: 12,
            borderSkipped: false,
            borderColor: '#5C6288',
            borderWidth: 1
        }
    ]
    },
    options: {
        indexAxis: 'y',
        responsive: true,
        maintainAspectRatio: false,
        scales: {
            y: {
                stacked: true,
                display: false
            },
            x: {
                stacked: true,
                display: false,
                max: 100
            }
        },
        plugins: {
            legend: {
                display: false
            }
        }
    }
    });
}

// ----------------------------------------------------------------------
// GRÁFICO DE LINHA - PARETO PREJUÍZO POR COMPONENTE --------------------
// ----------------------------------------------------------------------

async function carregarPareto(listaServidores) {
    let componentes = [];

    for (let i = 0; i < listaServidores.length; i++) {
        let s = listaServidores[i];
        for (let j = 0; j < s.problemas.length; j++) {
            let c = s.problemas[j]

            let indice = -1;

            for (let k = 0; k < componentes.length; k++) {
                if (componentes[k].comp == c.comp) {
                    indice = k;
                    break;
                }
            }

            const minutos = Number(c.downtime) || 0;

            if (indice != -1) {
                componentes[indice].prejuizo += minutos;
            } else {
                componentes.push({
                    'comp': c.comp,
                    'prejuizo': minutos
                });
            }
            
        }
    }

    const custoPorHora = Number(listaServidores[0]?.vDowntime) || 100000;
    for (let i = 0; i < componentes.length; i++) {
        const minutos = Number(componentes[i].prejuizo) || 0;
        componentes[i].prejuizo = Math.round((minutos / 60) * custoPorHora);
    }


    // Definição do json de consumo
    const prejuizoComponente = componentes;
    
    // Ordena os dados do maior pro menor
    prejuizoComponente.sort((a, b) => b.prejuizo - a.prejuizo);
    
    // Variáveis de tratamento
    let componente = [];
    let prejuizo = [];
    let prejuAcumulado = [];
    let linhaAcumulada = [];
    
    // Função de tratamento
    for (let i = 0; i < prejuizoComponente.length; i++) {
        componente.push(prejuizoComponente[i].comp)
        prejuizo.push(prejuizoComponente[i].prejuizo)

        if (prejuAcumulado.length == 0) {
            prejuAcumulado.push(prejuizoComponente[i].prejuizo);
        } else {
            prejuAcumulado.push(prejuAcumulado[i - 1] + prejuizoComponente[i].prejuizo);
        }
    }
    
    let  total = Number(prejuAcumulado[prejuAcumulado.length - 1]) || 0;
    for (let i = 0; i < prejuAcumulado.length; i++) {
        linhaAcumulada.push(total > 0 ? Number(((prejuAcumulado[i] / total) * 100).toFixed(2)) : 0);
    }

    
    const ctx_disp = document.getElementById('g-dash-comp-prej');
    
    new Chart(ctx_disp, {
        data: {
            labels: componente,
                datasets: [
                {
                    type: 'bar',
                    label: 'Prejuízo',
                    data: prejuizo,
                    backgroundColor: '#5178F9',
                    yAxisID: 'yFreq',
                    order: 2
                },
                {
                    type: 'line',
                    label: '% Acumulado',
                    data: linhaAcumulada,
                    borderColor: '#FF5C5C',
                    backgroundColor: '#FF5C5C',
                    borderWidth: 2,
                    fill: false,
                    clip: false,
                    pointRadius: 5,
                    spanGaps: true, 
                    pointStyle: 'circle',
                    yAxisID: 'yPct',
                    order: 1
                }
                ]
            },
            options: {
                responsive: true,
                maintainAspectRatio: false,
                scales: {
                x: {
                    ticks: {
                        color: '#5C6288',
                        font: {
                            family: 'allerta',
                            size: 12,
                            weight: 'bold',
                            style: 'italic'
                        }
                    }
                },
                yFreq: {
                    type: 'linear',
                    position: 'left',
                    beginAtZero: true,
                    max: prejuAcumulado[prejuAcumulado.length - 1],
                    grid: { display: false },
                    title: { 
                        display: true, 
                        text: 'Prejuízo', 
                        color: '#5C6288', 
                        font: { family: 'allerta', 
                            size: 14, 
                            weight: 'normal' 
                        } 
                    },
                    ticks: {
                        color: '#5C6288',
                        font: { family: 'allerta', size: 14, weight: 'normal' },
                        stepSize: (linhaAcumulada[linhaAcumulada.length]/5)
                    },
                    border: {
                        display: true,
                        color: '#5C6288',
                        width: 1
                    }
                },
                yPct: {
                    type: 'linear',
                    position: 'right',
                    min: 0,
                    max: 100,
                    grid: { display: false },
                    ticks: { 
                        callback: v => v + '%',
                        color: '#5C6288',
                        precision: 0,
                        font: { family: 'allerta', size: 12, weight: 'normal' },
                        stepSize: 20
                    },
                    title: { 
                        display: true, 
                        text: '% Acumulado', 
                        color: '#5C6288', 
                        font: { 
                            family: 'allerta', 
                            size: 14, 
                            weight: 'normal' 
                        } 
                    },
                    border: {
                        display: true,
                        color: '#5C6288',
                        width: 1
                    }
                }
                },
                plugins: {
                    tooltip: {
                        callbacks: {
                        label: ctx_disp => ctx_disp.dataset.type === 'line'
                            ? `${ctx_disp.dataset.label}: ${ctx_disp.parsed.y}%`
                            : `${ctx_disp.dataset.label}: ${ctx_disp.parsed.y}`
                        }
                    },
                    legend: {
                        display: false
                    },
                    title: { 
                        display: true, 
                        text: 'Pareto: % Prejuízo Acumulado por Componente', 
                        color: '#eaeaf3', 
                        font: { 
                            family: 'allerta', 
                            size: 16, 
                            weight: 'normal' 
                        } 
                    }
    
                }
            }
    });
}







// ----------------------------------------------------------------------
// MATRIZ DE RISCO - CRITICIDADE ALERTAS X PREJUIZO ESTIMADO ------------
// ----------------------------------------------------------------------



async function carregarMatrizDeRisco(listaServidores, usuario) {
    const user = usuario ? JSON.parse(usuario) : console.error("Id do usuário não encontrado");
    const idEmp = user ? user.idEmpresa : console.error("Id da empresa não encontrado");
    
    // Definição do json de consumo
    let mttr = await receberMttr(idEmp);

    const criticidadePrejuizo = listaServidores;
    
    // Variáveis de tratamento
    let id = [];
    let servidor = [];
    let equipe = [];
    let c_alertas = [];
    let prejuizo_e = [];
    let v_prejuizo = [];
    
    // Função de tratamento
    function tratarCriticidadePrejuizo(criticidadePrejuizo) {
        for (let i = 0; i < criticidadePrejuizo.length; i++) {

            let prejuizo_estimado = (criticidadePrejuizo[i].alertas_ativos * mttr) * (criticidadePrejuizo[i].vDowntime / 60)

            let sttsParametro = criticidadePrejuizo[i].sttsParametro ?? 'verde-ativo';

            let criticidade_alertas = sttsParametro == 'vermelho-inativo' ? 3 : sttsParametro == 'amarelo-atencao' ? 2 : 1;
            
            id.push(criticidadePrejuizo[i].id)
            servidor.push(criticidadePrejuizo[i].servidor)
            equipe.push(criticidadePrejuizo[i].equipe)
            c_alertas.push(criticidade_alertas)
            prejuizo_e.push(0)
            v_prejuizo.push(prejuizo_estimado)

        }
    
        return id, servidor, equipe, c_alertas, prejuizo_e, v_prejuizo;
    }
    tratarCriticidadePrejuizo(criticidadePrejuizo);
    
    const formatarValor = valor => valor.toLocaleString('pt-BR', {
        minimumFractionDigits: 2,
        maximumFractionDigits: 2
    });
    
    
    baixa_baixo = document.getElementById('baixa-baixo')
    baixa_medio = document.getElementById('baixa-medio')
    baixa_alto = document.getElementById('baixa-alto')
    media_baixo = document.getElementById('media-baixo')
    media_medio = document.getElementById('media-medio')
    media_alto = document.getElementById('media-alto')
    critica_baixo = document.getElementById('critica-baixo')
    critica_medio = document.getElementById('critica-medio')
    critica_alto = document.getElementById('critica-alto')
    
    srv_bb = []
    srv_bm = []
    srv_ba = []
    srv_mb = []
    srv_mm = []
    srv_ma = []
    srv_cb = []
    srv_cm = []
    srv_ca = []
    
    // Classificacao por tercos do ranking completo. Quem tem prejuizo 0
    // vai para "baixo" e empates usam a PRIMEIRA posicao (indexOf): antes,
    // o laco sem break deixava o index na ULTIMA ocorrencia e empurrava
    // todos os zeros para "alto".
    const ordenados = [...v_prejuizo].sort((a, b) => a - b);
    const tercos = Math.max(1, Math.floor(ordenados.length / 3));

    for (let i = 0; i < id.length; i++) {

        if (v_prejuizo[i] <= 0) {
            prejuizo_e[i] = 1;
        } else {
            const index = ordenados.indexOf(v_prejuizo[i]);
            if (index < tercos) {
                prejuizo_e[i] = 1;
            } else if (index < (tercos * 2)) {
                prejuizo_e[i] = 2;
            } else {
                prejuizo_e[i] = 3;
            }
        }

        item = {
            'servidor': servidor[i],
            'equipe': equipe[i],
            'valor': v_prejuizo[i]
        }
        if (c_alertas[i] == 1 && prejuizo_e[i] == 1) {
            srv_bb.push(item)
        } else if (c_alertas[i] == 1 && prejuizo_e[i] == 2) {
            srv_bm.push(item)
        } else if (c_alertas[i] == 1 && prejuizo_e[i] == 3) {
            srv_ba.push(item)
        } else if (c_alertas[i] == 2 && prejuizo_e[i] == 1) {
            srv_mb.push(item)
        } else if (c_alertas[i] == 2 && prejuizo_e[i] == 2) {
            srv_mm.push(item)
        } else if (c_alertas[i] == 2 && prejuizo_e[i] == 3) {
            srv_ma.push(item)
        } else if (c_alertas[i] == 3 && prejuizo_e[i] == 1) {
            srv_cb.push(item)
        } else if (c_alertas[i] == 3 && prejuizo_e[i] == 2) {
            srv_cm.push(item)
        } else if (c_alertas[i] == 3 && prejuizo_e[i] == 3) {
            srv_ca.push(item)
        } else {
            console.log("Nenhum servidor encontrado!");
        }
    }
    
    srv_bb.length != 0 ? baixa_baixo.innerHTML = `- R$ ${formatarValor(srv_bb[0].valor)}<br><span>${srv_bb[0].servidor}</span>` : baixa_baixo.innerHTML = `<span>--</span>`
    
    srv_bm.length != 0 ? baixa_medio.innerHTML = `- R$ ${formatarValor(srv_bm[0].valor)}<br><span>${srv_bm[0].servidor}</span>` : baixa_medio.innerHTML = `<span>--</span>`
    
    srv_ba.length != 0 ? baixa_alto.innerHTML = `- R$ ${formatarValor(srv_ba[0].valor)}<br><span>${srv_ba[0].servidor}</span>` : baixa_alto.innerHTML = `<span>--</span>`
    
    srv_mb.length != 0 ? media_baixo.innerHTML = `- R$ ${formatarValor(srv_mb[0].valor)}<br><span>${srv_mb[0].servidor}</span>` : media_baixo.innerHTML = `<span>--</span>`
    
    srv_mm.length != 0 ? media_medio.innerHTML = `- R$ ${formatarValor(srv_mm[0].valor)}<br><span>${srv_mm[0].servidor}</span>` : media_medio.innerHTML = `<span>--</span>`
    
    srv_ma.length != 0 ? media_alto.innerHTML = `- R$ ${formatarValor(srv_ma[0].valor)}<br><span>${srv_ma[0].servidor}</span>` : media_alto.innerHTML = `<span>--</span>`
    
    srv_cb.length != 0 ? critica_baixo.innerHTML = `- R$ ${formatarValor(srv_cb[0].valor)}<br><span>${srv_cb[0].servidor}</span>` : critica_baixo.innerHTML = `<span>--</span>`
    
    srv_cm.length != 0 ? critica_medio.innerHTML = `- R$ ${formatarValor(srv_cm[0].valor)}<br><span>${srv_cm[0].servidor}</span>` : critica_medio.innerHTML = `<span>--</span>`
    
    srv_ca.length != 0 ? critica_alto.innerHTML = `- R$ ${formatarValor(srv_ca[0].valor)}<br><span>${srv_ca[0].servidor}</span>` : critica_alto.innerHTML = `<span>--</span>`
    
    let total_bb = 0;
    let total_bm = 0;
    let total_ba = 0;
    let total_mb = 0;
    let total_mm = 0;
    let total_ma = 0;
    let total_cb = 0;
    let total_cm = 0;
    let total_ca = 0;
    
    
    total_bb = srv_bb.reduce((acc, s) => acc + s.valor, 0);
    total_bm = srv_bm.reduce((acc, s) => acc + s.valor, 0);
    total_ba = srv_ba.reduce((acc, s) => acc + s.valor, 0);
    total_mb = srv_mb.reduce((acc, s) => acc + s.valor, 0);
    total_mm = srv_mm.reduce((acc, s) => acc + s.valor, 0);
    total_ma = srv_ma.reduce((acc, s) => acc + s.valor, 0);
    total_cb = srv_cb.reduce((acc, s) => acc + s.valor, 0);
    total_cm = srv_cm.reduce((acc, s) => acc + s.valor, 0);
    total_ca = srv_ca.reduce((acc, s) => acc + s.valor, 0);
    
    
    srv_bb.length > 1 ? baixa_baixo.innerHTML = `- R$ ${formatarValor(total_bb)}<br><span>${srv_bb[0].servidor} ...</span>` : baixa_baixo.innerHTML += ``
    
    srv_bm.length > 1 ? baixa_medio.innerHTML = `- R$ ${formatarValor(total_bm)}<br><span>${srv_bm[0].servidor} ...</span>` : baixa_medio.innerHTML += ``
    
    srv_ba.length > 1 ? baixa_alto.innerHTML = `- R$ ${formatarValor(total_ba)}<br><span>${srv_ba[0].servidor} ...</span>` : baixa_alto.innerHTML += ``
    
    srv_mb.length > 1 ? media_baixo.innerHTML = `- R$ ${formatarValor(total_mb)}<br><span>${srv_mb[0].servidor} ...</span>` : media_baixo.innerHTML += ``
    
    srv_mm.length > 1 ? media_medio.innerHTML = `- R$ ${formatarValor(total_mm)}<br><span>${srv_mm[0].servidor} ...</span>` : media_medio.innerHTML += ``
    
    srv_ma.length > 1 ? media_alto.innerHTML = `- R$ ${formatarValor(total_ma)}<br><span>${srv_ma[0].servidor} ...</span>` : media_alto.innerHTML += ``
    
    srv_cb.length > 1 ? critica_baixo.innerHTML = `- R$ ${formatarValor(total_cb)}<br><span>${srv_cb[0].servidor} ...</span>` : critica_baixo.innerHTML += ``
    
    srv_cm.length > 1 ? critica_medio.innerHTML = `- R$ ${formatarValor(total_cm)}<br><span>${srv_cm[0].servidor} ...</span>` : critica_medio.innerHTML += ``
    
    srv_ca.length > 1 ? critica_alto.innerHTML = `- R$ ${formatarValor(total_ca)}<br><span>${srv_ca[0].servidor} ...</span>` : critica_alto.innerHTML += ``

}




// ----------------------------------------------------------------------
// AÇÃO RÁPIDA - SERVIDORES MAIS AFETADOS POR PRIORIDADE ----------------
// ----------------------------------------------------------------------

async function listarServidoresPorSeveridade(listaServidores) {

    // Variáveis de tratamento
    let id_lista = [];
    let servidor_lista = [];
    let equipe_lista = [];
    let risco_queda = [];
    let alertas_ativos = [];
    let kans = [];
    let problema = [];
    let sttsParametro = [];

    // Função de tratamento
    function tratarListaServidores(listaServidores) {
        for (let i = 0; i < listaServidores.length; i++) {
            let problemas = []
            for (let j = 0; j < listaServidores[i].problemas.length; j++) {
                problemas.push(listaServidores[i].problemas[j].comp);
            }
            id_lista.push(listaServidores[i].id)
            servidor_lista.push(listaServidores[i].servidor)
            equipe_lista.push(listaServidores[i].equipe)
            risco_queda.push(parseInt(listaServidores[i].risco_downtime))
            alertas_ativos.push(listaServidores[i].alertas_ativos)
            kans.push(listaServidores[i].kans)
            problema.push(problemas)
            sttsParametro.push(listaServidores[i].sttsParametro)
        }
        return id_lista, servidor_lista, equipe_lista, risco_queda, alertas_ativos, kans, problema, sttsParametro;
    }
    tratarListaServidores(listaServidores);

    lista = document.getElementById('lista-servidores-prioridade')

    let cor_barra = 'branco-default'

    for (let i = 0; i < id_lista.length; i++) {

        cor_barra = sttsParametro[i] ? sttsParametro[i] : 'verde-ativo';        

        let problemas = problema[i];

        if (kans[i].length == 0) {
            continue;
        }

        lista.innerHTML += `
                            <tr>
                                <td>${id_lista[i]}</td>
                                <td>${servidor_lista[i]}</td>
                                <td>${equipe_lista[i] ? equipe_lista[i] : "--"}</td>
                                <td class="td-barra">
                                    <p>${risco_queda[i]}%</p> 
                                    <div class="barra-fundo">
                                        <span class="barra-preenchimento" style="width: ${risco_queda[i]}%; background-color: var(--cor-${cor_barra});"></span>
                                    </div>
                                </td>
                                <td class="qtd-a" style="color: var(--cor-${cor_barra})">${kans[i].length > 0 ? kans[i].join(', ') : "--"}</td>
                                <td class="qtd-a" style="color: var(--cor-${cor_barra})">${alertas_ativos[i]}</td>
                                <td style="color: var(--cor-${cor_barra})">${problemas}</td>
                                <td><a href="./dashboard-alertas.html">ver -></a></td>
                            </tr>
        `
        
    }

    kpiServidoresAtivos(listaServidores);
}







// ----------------------------------------------------------------------
// KPIS - TRATAMENTO DE KPIS --------------------------------------------
// ----------------------------------------------------------------------

// KPI -- SERVIDORES ATIVOS
function kpiServidoresAtivos(listaServidores) {

    let qtdAtivos = listaServidores.length;

    for (let i = 0; i < listaServidores.length; i++) {
        if (listaServidores[i].ativo == false) {
            qtdAtivos--;
        }
    }
    
    let sAtivos = qtdAtivos;
    let sTotais = listaServidores.length;
    let sInativos = sTotais - sAtivos;
    
    let kpiInativos = document.getElementById('kpi-s-inativos');
    let kpiAtivos = document.getElementById('kpi-s-ativos');
    let kpiTotais = document.getElementById('kpi-s-totais');
    kpiServidoresBorder = document.getElementById('kpi-servidores-ativos')
    
    if (sInativos > 1) {
        kpiInativos.innerHTML = `${sInativos} Servidores Inativos`;
        kpiAtivos.innerHTML = `${sAtivos}`;
        kpiTotais.innerHTML = `${sTotais}`;
        kpiInativos.classList.add('cor_vermelha')
        kpiInativos.classList.remove('cor_verde')
        kpiServidoresBorder.style.borderColor = "#FF5C5C"
    
    } else if (sInativos > 0) {
        kpiInativos.innerHTML = `${sInativos} Servidor Inativo`;
        kpiAtivos.innerHTML = `${sAtivos}`;
        kpiTotais.innerHTML = `${sTotais}`;
        kpiInativos.classList.add('cor_vermelha')
        kpiInativos.classList.remove('cor_verde')
        kpiServidoresBorder.style.borderColor = "#FF5C5C"
    } else {
        kpiInativos.innerHTML = `Nenhum servidor inativo`;
        kpiAtivos.innerHTML = `${sAtivos}`;
        kpiTotais.innerHTML = `${sTotais}`;
        kpiInativos.classList.add('cor_verde')
        kpiInativos.classList.remove('cor_vermelha')
        kpiServidoresBorder.style.borderColor = "#3DDC84"
    }

}

async function kpiUptime(dispAnual) {
    // KPI -- UPTIME ATUAL

    let inicioAno = new Date(new Date().getFullYear(), 0, 1);
    let minutosDecorridos = (Date.now() - inicioAno.getTime()) / 60000;
    let uptimeAtualPercent = ((minutosDecorridos - dispAnual) / minutosDecorridos) * 100;   
    
    kpiUptime = document.getElementById('uptime-atual')
    
    kpiUptime.innerHTML = `${uptimeAtualPercent.toFixed(2)}%`
    kpiSla = document.getElementById('uptime-sla')
    kpiUptimeBorder = document.getElementById('kpi-uptime-atual')
    
    if (uptimeAtualPercent < 99.90) {    
        kpiSla.style.color = "#FF5C5C"
        kpiSla.innerHTML = `${(99.90 - uptimeAtualPercent).toFixed(2)}% abaixo da SLA`;
        kpiUptimeBorder.style.borderColor = "#FF5C5C"
    } else if (uptimeAtualPercent == 99.90) {
        kpiSla.style.color = "#5178F9"
        kpiSla.innerHTML = `De acordo com a SLA`
        kpiUptimeBorder.style.borderColor = "#5178F9"
    } else {
        kpiSla.style.color = "#3DDC84"
        kpiSla.innerHTML = `${(uptimeAtualPercent - 99.90).toFixed(2)}% acima da SLA`;
        kpiUptimeBorder.style.borderColor = "#3DDC84"
    }
}

async function atualizarMtbfSemanalmente(idEmp, mtbfMin, hoje) {
    if (hoje.getDay() === 5) {

        var corpo = {
            idEmpresa: idEmp,
            mtbf: mtbfMin
        }

        fetch(`/dashGP/atualizarMtbf`, {
            method: "POST",
            headers: {
                "Content-Type": "application/json"
            },
            body: JSON.stringify(corpo)
        }).then(async function (resposta) {

            if (resposta.ok) {
                console.log("MTBF atualizado com sucesso.");
                return;
            }

            const detalhe = await resposta.text();
            throw new Error(`HTTP ${resposta.status}: ${detalhe}`);
        }).catch(function (erro) {
            console.error("#ERRO ao atualizar MTBF:", erro);
        });
    }

    return mtbfMin;
}




// KPI -- MTBF (Mean Time Between Fails)
async function kpiMtbf(infosJira, usuario) {

    const user = usuario ? JSON.parse(usuario) : console.error("Id do usuário não encontrado");
    const idEmp = user ? user.idEmpresa : console.error("Id da empresa não encontrado");

    // Sem pelo menos 2 issues não há intervalo entre falhas para calcular
    if (!Array.isArray(infosJira) || infosJira.length < 2) {
        console.warn("Dados do Jira insuficientes para calcular o MTBF.");
        return;
    }

    let mtbfs = await receberMtbfs(idEmp);
    
    let tbfTotal = 0;
    
    for (let i = infosJira.length - 1; i > 0; i--) {
        let atual = new Date(infosJira[i].tempoPorColuna[0].entrouEm);
        let anterior = new Date(infosJira[i - 1].tempoPorColuna[0].entrouEm);

        let tbf = Math.abs(atual - anterior);

        tbfTotal += tbf;
    }
    
    let mtbfTotalMin = tbfTotal / infosJira.length;
    
    let mtbfMin = (mtbfTotalMin / 1000) / 60;
    
    let hoje = new Date();
    
    await atualizarMtbfSemanalmente(idEmp, mtbfMin, hoje);
    
    let mtbfAnterior = Number(mtbfs?.[0]?.mtbfMinSemana ?? 0);
    let temComparativo = mtbfAnterior > 0 && Number.isFinite(mtbfAnterior);
    
    let kpiMtbf = document.getElementById('mtbf')
    let kpiMtbfPercent = document.getElementById('mtbf-comparado')
    let kpiMtbfBorder = document.getElementById('kpi-mtbf')
    
    let kpiMtbfMin = mtbfMin % 60;
    let kpiMtbfHoras = mtbfMin / 60;
    
    let mtbfComparado = temComparativo && mtbfMin > 0 ? ((mtbfAnterior * 100) / mtbfMin) - 100 : 0;
    
    if (kpiMtbfHoras < 1) {
        kpiMtbf.innerHTML = `${kpiMtbfMin.toFixed(0)}min`
    } else {
        kpiMtbf.innerHTML = `${Math.floor(kpiMtbfHoras.toFixed(0))}h${kpiMtbfMin.toFixed(0)}min`
    }
    
    if (!temComparativo) {
        kpiMtbfPercent.innerHTML = `Primeira medição`
        kpiMtbfPercent.classList.remove('cor_verde')
        kpiMtbfPercent.classList.remove('cor_vermelha')
        kpiMtbfBorder.style.borderColor = '#F5C542'
    } else if (mtbfComparado > 0) {
        kpiMtbfPercent.innerHTML = `${mtbfComparado.toFixed(1)}% mais rápida`
        kpiMtbfPercent.classList.add('cor_verde')
        kpiMtbfPercent.classList.remove('cor_vermelha')
        kpiMtbfBorder.style.borderColor = '#3DDC84'
    } else if (mtbfComparado < 0) {
        kpiMtbfPercent.innerHTML = `${Math.abs(mtbfComparado).toFixed(1)}% mais lenta`
        kpiMtbfPercent.classList.add('cor_vermelha')
        kpiMtbfPercent.classList.remove('cor_verde')
        kpiMtbfBorder.style.borderColor = '#FF5C5C'
    } else {
        kpiMtbfPercent.innerHTML = `Permanece igual`
        kpiMtbfPercent.classList.remove('cor_vermelha')
        kpiMtbfPercent.classList.remove('cor_verde')
        kpiMtbfBorder.style.borderColor = '#F5C542'
    }
}


async function kpiPrejuizos(listaServidores, downtime, usuario) {
    let alertasTotais = 0;
    let vDowntime = listaServidores[0].vDowntime;

    for (let i = 0; i < listaServidores.length; i++) {
        alertasTotais += listaServidores[i].alertas_ativos;
    }    

    const user = usuario ? JSON.parse(usuario) : console.error("Id do usuário não encontrado");
    const idEmp = user ? user.idEmpresa : console.error("Id da empresa não encontrado");
    
    // Definição do json de consumo
    let mttr = await receberMttr(idEmp);
    

    // KPI -- PREJUÍZO ATUAL X PREJUÍZO ESTIMADO
    const prejuizoAtualEEstimado = [
        {
            'qtdAlertas': alertasTotais,
            'precoDowntime': vDowntime,
            'downtimeAtualMin': downtime,
            'mttr': mttr
        }
    ]
    
    qtdAlertas = prejuizoAtualEEstimado[0].qtdAlertas
    precoDowntime = prejuizoAtualEEstimado[0].precoDowntime
    downtimeAtualMin = prejuizoAtualEEstimado[0].downtimeAtualMin
    mttr = prejuizoAtualEEstimado[0].mttr
    
    kpiPAtual = document.getElementById('p-atual')
    kpiPEstimado = document.getElementById('p-estimado')
    kpiDowntimeA = document.getElementById('downtime-atual')
    kpiDowntimeE = document.getElementById('downtime-estimado')
    
    let downtimeMin = downtimeAtualMin % 60;
    let downtimeHoras = downtimeAtualMin / 60;
    
    if (downtimeHoras < 1) {
        kpiDowntimeA.innerHTML = `Downtime: ${Math.floor(downtimeMin)}min`
        if (downtimeMin <= 1) {
            kpiDowntimeA.innerHTML = `Downtime: ${downtimeAtualMin.toFixed(2)}s`
        }
    } else {
        kpiDowntimeA.innerHTML = `Downtime: ${Math.floor(downtimeHoras)}h${Math.floor(downtimeMin)}min`
    }
    
    let precoDowntimeMin = precoDowntime / 60;
    
    let downtimeEstimadoMin = qtdAlertas * mttr;
    
    let prejuDowntimeEstimado = downtimeEstimadoMin * (precoDowntimeMin);
    if (prejuDowntimeEstimado >= 1000) {
        kpiPEstimado.innerHTML = `+ R$ ${Math.floor(prejuDowntimeEstimado/1000)} mil`
        kpiPEstimado.style.color = '#FF5C5C'
    } else if (prejuDowntimeEstimado > 0) {
        kpiPEstimado.innerHTML = `+ R$ ${Math.floor(prejuDowntimeEstimado)}`
        kpiPEstimado.style.color = '#F5C542'
    } else if (prejuDowntimeEstimado == 0) {
        kpiPEstimado.innerHTML = `+ R$ ${Math.floor(prejuDowntimeEstimado)}`
        kpiPEstimado.style.color = '#3DDC84'
    }
    
    let downtimeEMin = downtimeEstimadoMin % 60;
    let downtimeEHoras = downtimeEstimadoMin / 60;
    
    if (downtimeEHoras < 1) {
        kpiDowntimeE.innerHTML = `Downtime: ${downtimeEMin}min`
    } else {
        kpiDowntimeE.innerHTML = `Downtime: ${Math.floor(downtimeEHoras)}h${downtimeEMin}min`
    }
    
    
    let prejuDowntimeAtual = downtimeAtualMin * (precoDowntimeMin);
    
    if (prejuDowntimeAtual >= 1000) {
        kpiPAtual.innerHTML = `R$ ${Math.floor(prejuDowntimeAtual/1000)} mil`
        kpiPAtual.style.color = '#FF5C5C'
    } else if (prejuDowntimeAtual > 0) {
        kpiPAtual.innerHTML = `R$ ${Math.floor(prejuDowntimeAtual)}`
        kpiPAtual.style.color = '#F5C542'
    } else if (prejuDowntimeAtual == 0) {
        kpiPAtual.innerHTML = `R$ ${Math.floor(prejuDowntimeAtual)}`
        kpiPAtual.style.color = '#3DDC84'
    }
}
