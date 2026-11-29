const padroesModel = require('../models/padroesModel');
const { buscarIncidentesPorDia } = require('../models/apiJiraModel');

async function buscarDados(req, res) {
    res.set('Cache-Control', 'no-store');

    const usuario = req.session?.usuario;

    if (!usuario?.id || !usuario.idEmpresa) {
        return res.status(401).json({
            erro: 'Entre novamente no sistema para acessar a dashboard.'
        });
    }

    try {
        const empresa = await padroesModel.buscarEmpresaAutorizada(
            usuario.id,
            usuario.idEmpresa
        );

        if (!empresa) {
            return res.status(403).json({
                erro: 'Você não possui acesso à dashboard de padrões desta empresa.'
            });
        }

        // O gráfico de incidentes chama a rota com ?visao=incidentes.
        if (req.query.visao === 'incidentes') {
            try {
                const dias = await buscarIncidentesPorDia(empresa.nome);
                return res.status(200).json(dias);
            } catch (erro) {
                console.error('Erro ao consultar incidentes do Jira:', erro.message);

                return res.status(502).json({
                    erro: 'Não foi possível carregar os incidentes do Jira.'
                });
            }
        }

        // A chamada normal da dashboard busca o mapa e a previsibilidade no Gold.
        const dados = await padroesModel.buscarDadosPadroes(empresa.nome);

        return res.status(200).json(dados);
    } catch (erro) {
        console.error('Erro ao carregar a dashboard de padrões:', erro.message);

        if ([404, 422, 502, 503].includes(erro.status)) {
            return res.status(erro.status).json({ erro: erro.message });
        }

        return res.status(500).json({
            erro: 'Erro interno ao carregar a dashboard de padrões.'
        });
    }
}

module.exports = { buscarDados };