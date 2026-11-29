var acesso = require('./dashboard_analitica_padroes_controller');
var model = require('../models/dashboard_analitica_padroes_model');
var s3 = require('../services/dashboard_analitica_padroes_relatorios_s3');
var pipeline = require('node:stream/promises').pipeline;

function falhar(status, mensagem) {
    var erro = new Error(mensagem);
    erro.status = status;
    throw erro;
}

async function servidorAutorizado(req) {
    var idEmpresa = await acesso.autorizar(req);
    var idServidor = req.query.servidor;

    if (typeof idServidor !== 'string' ||
        !/^[1-9]\d*$/.test(idServidor)) {
        falhar(400, 'Informe um servidor válido.');
    }

    var servidores = await model.buscarServidorRelatorio(
        idEmpresa,
        idServidor
    );

    if (!servidores.length) {
        falhar(404, 'Servidor não encontrado entre os equipamentos autorizados.');
    }

    return servidores[0];
}

function responderErro(res, erro) {
    console.error(
        'Relatórios da dashboard:',
        erro.status ? erro.message : erro.name
    );

    if (res.headersSent) {
        res.destroy();
        return;
    }

    res.status(erro.status || 500).json({
        erro: erro.status
            ? erro.message
            : 'Erro interno ao consultar os relatórios.'
    });
}

function linkDownload(idServidor, formato, data) {
    return '/dashboard_analitica_padroes/relatorios/download?servidor=' +
        encodeURIComponent(idServidor) +
        '&formato=' + formato +
        '&data=' + data;
}

async function buscarMaisRecente(req, res) {
    res.set('Cache-Control', 'no-store');

    try {
        var servidor = await servidorAutorizado(req);
        var relatorio = await s3.buscarRelatorio(servidor);

        if (!relatorio) {
            res.json({
                servidor_id: String(servidor.idEquipamento),
                disponivel: false,
                relatorio: null
            });
            return;
        }

        res.json({
            servidor_id: String(servidor.idEquipamento),
            disponivel: true,
            relatorio: {
                nome: 'relatorio_comportamento_' + relatorio.data,
                data_geracao: relatorio.data,
                janela_dias: 7,
                pdf: {
                    nome: relatorio.arquivos.pdf.nome,
                    download: linkDownload(
                        servidor.idEquipamento,
                        'pdf',
                        relatorio.data
                    )
                },
                csv: {
                    nome: relatorio.arquivos.csv.nome,
                    download: linkDownload(
                        servidor.idEquipamento,
                        'csv',
                        relatorio.data
                    )
                }
            }
        });
    } catch (erro) {
        responderErro(res, erro);
    }
}

async function baixar(req, res) {
    res.set('Cache-Control', 'no-store');

    try {
        var servidor = await servidorAutorizado(req);
        var formato = req.query.formato;

        if (formato !== 'pdf' && formato !== 'csv') {
            falhar(400, 'Formato inválido. Use pdf ou csv.');
        }

        var data = req.query.data;

        if (data !== undefined &&
            (typeof data !== 'string' ||
                !/^\d{4}-\d{2}-\d{2}$/.test(data))) {
            falhar(400, 'Data inválida. Use AAAA-MM-DD.');
        }

        var relatorio = await s3.buscarRelatorio(servidor, data);

        if (!relatorio) {
            falhar(404, 'Ainda não há relatório PDF e CSV disponível para esta consulta.');
        }

        var arquivo = relatorio.arquivos[formato];
        var resposta = await s3.abrirArquivo(arquivo.chave);

        res.set(
            'Content-Type',
            formato === 'pdf'
                ? 'application/pdf'
                : 'text/csv; charset=utf-8'
        );

        res.set(
            'Content-Disposition',
            'attachment; filename="' + arquivo.nome + '"'
        );

        res.set('X-Content-Type-Options', 'nosniff');

        await pipeline(resposta.Body, res);
    } catch (erro) {
        responderErro(res, erro);
    }
}

module.exports = {
    buscarMaisRecente: buscarMaisRecente,
    baixar: baixar
};