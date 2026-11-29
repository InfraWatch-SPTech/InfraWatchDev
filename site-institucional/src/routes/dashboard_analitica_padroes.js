var express = require('express');
var router = express.Router();

var controller = require('../controllers/dashboard_analitica_padroes_controller');
var relatorios = require('../controllers/dashboard_analitica_padroes_relatorios_controller');

router.get('/servidores', controller.listarServidores);
router.get('/dados', controller.buscarDados);

router.get('/relatorios', relatorios.buscarMaisRecente);
router.get('/relatorios/download', relatorios.baixar);

module.exports = router;