// Importando o arquivo de configuração do banco de dados
// Esse arquivo contém a função responsável por executar comandos SQL
var database = require("../database/config");



// Retorna o SQL da janela do período selecionado
// Hoje = últimos 1 dia, 7 dias = últimos 7 dias, 30 dias = últimos 30 dias
function inicioPeriodoSql(periodo)
{
  if (periodo === '7d')
  {
    return 'DATE_SUB(NOW(), INTERVAL 7 DAY)';
  }

  if (periodo === '30d')
  {
    return 'DATE_SUB(NOW(), INTERVAL 30 DAY)';
  }

  return 'DATE_SUB(NOW(), INTERVAL 1 DAY)';
}



// Retorna o início da janela anterior do mesmo tamanho
function inicioPeriodoAnteriorSql(periodo)
{
  if (periodo === '7d')
  {
    return 'DATE_SUB(NOW(), INTERVAL 14 DAY)';
  }

  if (periodo === '30d')
  {
    return 'DATE_SUB(NOW(), INTERVAL 60 DAY)';
  }

  return 'DATE_SUB(NOW(), INTERVAL 2 DAY)';
}



// Retorna o rótulo do comparativo exibido na tela
function rotuloComparativoSql(periodo)
{
  if (periodo === '7d')
  {
    return "'vs. 7 dias anteriores'";
  }

  if (periodo === '30d')
  {
    return "'vs. 30 dias anteriores'";
  }

  return "CONCAT('vs. ontem até ', DATE_FORMAT(NOW(), '%H:%i'))";
}



// KPI: quantidade de críticos em aberto + comparativo
function kpiCriticosAbertos(fkEmpresa, periodo)
{
  var inicioPeriodo = inicioPeriodoSql(periodo);
  var inicioAnterior = inicioPeriodoAnteriorSql(periodo);
  var rotulo = rotuloComparativoSql(periodo);

  var instrucaoSql = `
    SELECT
      (
        SELECT COUNT(*)
        FROM alerta a
        JOIN equipamento e
          ON e.idEquipamento = a.fkEquipamento
        WHERE e.fkEmpresa = ?
          AND a.tipo_alerta = 'CRITICO'
          AND a.resolvido_em IS NULL
          AND a.criado_em >= ${inicioPeriodo}
      ) AS atual,
      (
        SELECT COUNT(*)
        FROM alerta a
        JOIN equipamento e
          ON e.idEquipamento = a.fkEquipamento
        WHERE e.fkEmpresa = ?
          AND a.tipo_alerta = 'CRITICO'
          AND a.criado_em >= ${inicioAnterior}
          AND a.criado_em < ${inicioPeriodo}
          AND (a.resolvido_em IS NULL OR a.resolvido_em > ${inicioPeriodo})
      ) AS anterior,
      ${rotulo} AS ref_label;
  `;

  // atual -> críticos em aberto no período atual
  // anterior -> críticos em aberto no snapshot anterior
  // ref_label -> texto do comparativo exibido na tela
  console.log("Executando a instrução SQL: \n" + instrucaoSql);
  return database.executar(instrucaoSql, [fkEmpresa, fkEmpresa]);
}



// KPI: alertas fora do SLA + comparativo + abertos fora do prazo
function kpiForaSla(fkEmpresa, periodo)
{
  var inicioPeriodo = inicioPeriodoSql(periodo);
  var inicioAnterior = inicioPeriodoAnteriorSql(periodo);
  var rotulo = rotuloComparativoSql(periodo);

  var instrucaoSql = `
    SELECT
      (
        SELECT COUNT(*)
        FROM alerta a
        JOIN equipamento e
          ON e.idEquipamento = a.fkEquipamento
        JOIN empresa emp
          ON emp.idEmpresa = e.fkEmpresa
        WHERE e.fkEmpresa = ?
          AND a.criado_em >= ${inicioPeriodo}
          AND TIMESTAMPDIFF(MINUTE, a.criado_em, COALESCE(a.resolvido_em, NOW())) > emp.sla_resolucao
      ) AS atual,
      (
        SELECT COUNT(*)
        FROM alerta a
        JOIN equipamento e
          ON e.idEquipamento = a.fkEquipamento
        JOIN empresa emp
          ON emp.idEmpresa = e.fkEmpresa
        WHERE e.fkEmpresa = ?
          AND a.criado_em >= ${inicioAnterior}
          AND a.criado_em < ${inicioPeriodo}
          AND TIMESTAMPDIFF(MINUTE, a.criado_em, COALESCE(a.resolvido_em, ${inicioPeriodo})) > emp.sla_resolucao
      ) AS anterior,
      (
        SELECT COUNT(*)
        FROM alerta a
        JOIN equipamento e
          ON e.idEquipamento = a.fkEquipamento
        JOIN empresa emp
          ON emp.idEmpresa = e.fkEmpresa
        WHERE e.fkEmpresa = ?
          AND a.criado_em >= ${inicioPeriodo}
      ) AS criados_periodo,
      (
        SELECT COUNT(*)
        FROM alerta a
        JOIN equipamento e
          ON e.idEquipamento = a.fkEquipamento
        JOIN empresa emp
          ON emp.idEmpresa = e.fkEmpresa
        WHERE e.fkEmpresa = ?
          AND a.criado_em >= ${inicioPeriodo}
          AND a.resolvido_em IS NULL
          AND TIMESTAMPDIFF(MINUTE, a.criado_em, NOW()) > emp.sla_resolucao
      ) AS abertos_fora,
      ${rotulo} AS ref_label;
  `;

  // atual -> alertas fora do SLA no período atual
  // anterior -> alertas fora do SLA no snapshot anterior
  // abertos_fora -> parte dos atuais que ainda estão abertos
  console.log("Executando a instrução SQL: \n" + instrucaoSql);
  return database.executar(instrucaoSql, [fkEmpresa, fkEmpresa, fkEmpresa, fkEmpresa]);
}



// KPI: tempo médio de resolução + comparativo
function kpiTempoMedio(fkEmpresa, periodo)
{
  var inicioPeriodo = inicioPeriodoSql(periodo);
  var inicioAnterior = inicioPeriodoAnteriorSql(periodo);
  var rotulo = rotuloComparativoSql(periodo);

  var instrucaoSql = `
    SELECT
      (
        SELECT ROUND(AVG(TIMESTAMPDIFF(MINUTE, a.criado_em, a.resolvido_em)), 0)
        FROM alerta a
        JOIN equipamento e
          ON e.idEquipamento = a.fkEquipamento
        WHERE e.fkEmpresa = ?
          AND a.resolvido_em IS NOT NULL
          AND a.resolvido_em >= ${inicioPeriodo}
      ) AS atual,
      (
        SELECT ROUND(AVG(TIMESTAMPDIFF(MINUTE, a.criado_em, a.resolvido_em)), 0)
        FROM alerta a
        JOIN equipamento e
          ON e.idEquipamento = a.fkEquipamento
        WHERE e.fkEmpresa = ?
          AND a.resolvido_em IS NOT NULL
          AND a.resolvido_em >= ${inicioAnterior}
          AND a.resolvido_em < ${inicioPeriodo}
      ) AS anterior,
      ${rotulo} AS ref_label;
  `;

  // atual -> média dos resolvidos no período atual
  // anterior -> média dos resolvidos até o snapshot anterior
  console.log("Executando a instrução SQL: \n" + instrucaoSql);
  return database.executar(instrucaoSql, [fkEmpresa, fkEmpresa]);
}



// KPI: alertas em aberto + comparativo
function kpiAbertos(fkEmpresa, periodo)
{
  var inicioPeriodo = inicioPeriodoSql(periodo);
  var inicioAnterior = inicioPeriodoAnteriorSql(periodo);
  var rotulo = rotuloComparativoSql(periodo);

  var instrucaoSql = `
    SELECT
      (
        SELECT COUNT(*)
        FROM alerta a
        JOIN equipamento e
          ON e.idEquipamento = a.fkEquipamento
        WHERE e.fkEmpresa = ?
          AND a.resolvido_em IS NULL
          AND a.criado_em >= ${inicioPeriodo}
      ) AS atual,
      (
        SELECT COUNT(*)
        FROM alerta a
        JOIN equipamento e
          ON e.idEquipamento = a.fkEquipamento
        WHERE e.fkEmpresa = ?
          AND a.criado_em >= ${inicioAnterior}
          AND a.criado_em < ${inicioPeriodo}
          AND (a.resolvido_em IS NULL OR a.resolvido_em > ${inicioPeriodo})
      ) AS anterior,
      ${rotulo} AS ref_label;
  `;

  // atual -> alertas em aberto no período atual
  // anterior -> alertas em aberto no snapshot anterior
  console.log("Executando a instrução SQL: \n" + instrucaoSql);
  return database.executar(instrucaoSql, [fkEmpresa, fkEmpresa]);
}



// Gráfico: onde estão os alertas em aberto
function graficoOndeEstao(fkEmpresa, periodo)
{
  var inicioPeriodo = inicioPeriodoSql(periodo);

  var instrucaoSql = `
    SELECT
      c.nome AS componente,
      COALESCE(SUM(CASE WHEN a.tipo_alerta = 'CRITICO' THEN 1 ELSE 0 END), 0) AS critico,
      COALESCE(SUM(CASE WHEN a.tipo_alerta = 'ATENCAO' THEN 1 ELSE 0 END), 0) AS atencao,
      COALESCE(COUNT(a.id_alerta), 0) AS total
    FROM equipamento e
    JOIN parametro_alerta p
      ON p.fkEquipamento = e.idEquipamento
    JOIN componente c
      ON c.idComponente = p.fkComponente
    LEFT JOIN alerta a
      ON a.fkEquipamento = e.idEquipamento
     AND a.fkComponente = p.fkComponente
     AND a.resolvido_em IS NULL
     AND a.criado_em >= ${inicioPeriodo}
    WHERE e.fkEmpresa = ?
    GROUP BY c.nome
    ORDER BY total DESC, c.nome;
  `;

  // critico -> quantos alertas críticos em aberto o componente tem
  // atencao -> quantos alertas de atenção em aberto o componente tem
  // total -> soma das duas severidades
  console.log("Executando a instrução SQL: \n" + instrucaoSql);
  return database.executar(instrucaoSql, [fkEmpresa]);
}



// Gráfico: entrada x saída de alertas por período
function graficoFluxo(fkEmpresa, periodo)
{
  var inicioPeriodo = inicioPeriodoSql(periodo);
  var grupoCriados = 'DATE_FORMAT(a.criado_em, "%d/%m %Hh")';
  var grupoResolvidos = 'DATE_FORMAT(a.resolvido_em, "%d/%m %Hh")';
  var ordemCriados = 'DATE_FORMAT(a.criado_em, "%Y-%m-%d %H:00:00")';
  var ordemResolvidos = 'DATE_FORMAT(a.resolvido_em, "%Y-%m-%d %H:00:00")';

  if (periodo === '7d')
  {
    grupoCriados = 'DATE_FORMAT(a.criado_em, "%d/%m")';
    grupoResolvidos = 'DATE_FORMAT(a.resolvido_em, "%d/%m")';
    ordemCriados = 'DATE(a.criado_em)';
    ordemResolvidos = 'DATE(a.resolvido_em)';
  }

  if (periodo === '30d')
  {
    var inicio30d = 'DATE_SUB(NOW(), INTERVAL 30 DAY)';
    var inicio28d = 'DATE_SUB(CURDATE(), INTERVAL 27 DAY)';
    var inicio21d = 'DATE_SUB(CURDATE(), INTERVAL 20 DAY)';
    var inicio14d = 'DATE_SUB(CURDATE(), INTERVAL 13 DAY)';
    var inicio7d = 'DATE_SUB(CURDATE(), INTERVAL 6 DAY)';

    var fim29d = 'DATE_SUB(CURDATE(), INTERVAL 28 DAY)';
    var fim22d = 'DATE_SUB(CURDATE(), INTERVAL 21 DAY)';
    var fim15d = 'DATE_SUB(CURDATE(), INTERVAL 14 DAY)';
    var fim8d = 'DATE_SUB(CURDATE(), INTERVAL 7 DAY)';
    var fimHoje = 'CURDATE()';

    var inicioBloco = 'b.inicio_bloco';
    var fimBloco = 'b.fim_bloco';

    var blocosSql = `
      WITH blocos AS (
        SELECT 0 AS ordem, ${inicio30d} AS inicio_bloco, ${fim29d} AS fim_bloco,
               CONCAT(DATE_FORMAT(${inicio30d}, '%d/%m'), '–', DATE_FORMAT(${fim29d}, '%d/%m')) AS periodo,
               2 AS dias
        UNION ALL
        SELECT 1, ${inicio28d}, ${fim22d},
               CONCAT(DATE_FORMAT(${inicio28d}, '%d/%m'), '–', DATE_FORMAT(${fim22d}, '%d/%m')),
               7
        UNION ALL
        SELECT 2, ${inicio21d}, ${fim15d},
               CONCAT(DATE_FORMAT(${inicio21d}, '%d/%m'), '–', DATE_FORMAT(${fim15d}, '%d/%m')),
               7
        UNION ALL
        SELECT 3, ${inicio14d}, ${fim8d},
               CONCAT(DATE_FORMAT(${inicio14d}, '%d/%m'), '–', DATE_FORMAT(${fim8d}, '%d/%m')),
               7
        UNION ALL
        SELECT 4, ${inicio7d}, ${fimHoje},
               CONCAT(DATE_FORMAT(${inicio7d}, '%d/%m'), '–', DATE_FORMAT(${fimHoje}, '%d/%m')),
               7
      )
      SELECT
        periodo,
        ordem,
        dias,
        SUM(criados) AS criados,
        SUM(resolvidos) AS resolvidos
      FROM (
      SELECT
        b.periodo,
        b.ordem,
        b.dias,
        SUM(CASE WHEN e.idEquipamento IS NOT NULL THEN 1 ELSE 0 END) AS criados,
          0 AS resolvidos
        FROM blocos b
        LEFT JOIN alerta a
          ON a.criado_em >= b.inicio_bloco
         AND a.criado_em < DATE_ADD(b.fim_bloco, INTERVAL 1 DAY)
        LEFT JOIN equipamento e
          ON e.idEquipamento = a.fkEquipamento
         AND e.fkEmpresa = ?
        GROUP BY b.periodo, b.ordem, b.dias

        UNION ALL

      SELECT
        b.periodo,
        b.ordem,
        b.dias,
        0 AS criados,
        SUM(CASE WHEN e.idEquipamento IS NOT NULL THEN 1 ELSE 0 END) AS resolvidos
        FROM blocos b
        LEFT JOIN alerta a
          ON a.resolvido_em >= b.inicio_bloco
         AND a.resolvido_em < DATE_ADD(b.fim_bloco, INTERVAL 1 DAY)
         AND a.criado_em >= ${inicioPeriodo}
        LEFT JOIN equipamento e
          ON e.idEquipamento = a.fkEquipamento
         AND e.fkEmpresa = ?
        GROUP BY b.periodo, b.ordem, b.dias
      ) fluxo
      GROUP BY periodo, ordem, dias
      ORDER BY ordem;
    `;

    console.log("Executando a instrução SQL: \n" + blocosSql);
    return database.executar(blocosSql, [fkEmpresa, fkEmpresa]);
  }

  var instrucaoSql = `
    SELECT
      periodo,
      ordem,
      SUM(criados) AS criados,
      SUM(resolvidos) AS resolvidos
    FROM (
      SELECT
        ${grupoCriados} AS periodo,
        ${ordemCriados} AS ordem,
        COUNT(*) AS criados,
        0 AS resolvidos
      FROM alerta a
      JOIN equipamento e
        ON e.idEquipamento = a.fkEquipamento
      WHERE e.fkEmpresa = ?
        AND a.criado_em >= ${inicioPeriodo}
      GROUP BY periodo, ordem

      UNION ALL

      SELECT
        ${grupoResolvidos} AS periodo,
        ${ordemResolvidos} AS ordem,
        0 AS criados,
        COUNT(*) AS resolvidos
      FROM alerta a
      JOIN equipamento e
        ON e.idEquipamento = a.fkEquipamento
      WHERE e.fkEmpresa = ?
        AND a.resolvido_em IS NOT NULL
        AND a.resolvido_em >= ${inicioPeriodo}
        AND a.criado_em >= ${inicioPeriodo}
      GROUP BY periodo, ordem
    ) fluxo
    GROUP BY periodo, ordem
    ORDER BY ordem;
  `;

  // hoje -> horas do dia
  // 7d -> dias
  // 30d -> semanas
  console.log("Executando a instrução SQL: \n" + instrucaoSql);
  return database.executar(instrucaoSql, [fkEmpresa, fkEmpresa]);
}



// Gráfico: tempo médio de resolução por componente
function graficoMttr(fkEmpresa, periodo)
{
  var inicioPeriodo = inicioPeriodoSql(periodo);

  var instrucaoSql = `
    SELECT
      c.nome AS componente,
      ROUND(AVG(TIMESTAMPDIFF(MINUTE, a.criado_em, a.resolvido_em)), 0) AS media_minutos
    FROM equipamento e
    JOIN parametro_alerta p
      ON p.fkEquipamento = e.idEquipamento
    JOIN componente c
      ON c.idComponente = p.fkComponente
    LEFT JOIN alerta a
      ON a.fkEquipamento = e.idEquipamento
     AND a.fkComponente = p.fkComponente
     AND a.resolvido_em IS NOT NULL
     AND a.criado_em >= ${inicioPeriodo}
    WHERE e.fkEmpresa = ?
    GROUP BY c.nome
    ORDER BY media_minutos DESC, c.nome;
  `;

  // media_minutos -> tempo médio de resolução por componente
  // LEFT JOIN -> mantém componentes sem alertas no período
  console.log("Executando a instrução SQL: \n" + instrucaoSql);
  return database.executar(instrucaoSql, [fkEmpresa]);
}



// Fila de atenção: alertas em aberto que estouraram o SLA
function filaAtencao(fkEmpresa, periodo)
{
  var inicioPeriodo = inicioPeriodoSql(periodo);

  var instrucaoSql = `
    SELECT
      a.jira_key,
      e.nome AS equipamento,
      c.nome AS componente,
      a.tipo_alerta,
      a.status_alerta,
      TIMESTAMPDIFF(MINUTE, a.criado_em, NOW()) AS minutos_em_aberto,
      TIMESTAMPDIFF(MINUTE, a.criado_em, NOW()) - emp.sla_resolucao AS minutos_estourados
    FROM alerta a
    JOIN equipamento e
      ON e.idEquipamento = a.fkEquipamento
    JOIN empresa emp
      ON emp.idEmpresa = e.fkEmpresa
    JOIN componente c
      ON c.idComponente = a.fkComponente
    WHERE e.fkEmpresa = ?
      AND a.resolvido_em IS NULL
      AND a.criado_em >= ${inicioPeriodo}
      AND TIMESTAMPDIFF(MINUTE, a.criado_em, NOW()) > emp.sla_resolucao
    ORDER BY minutos_estourados DESC, a.criado_em DESC
    LIMIT 5;
  `;

  // LIMIT 5 -> mostra apenas os 5 alertas mais atrasados
  console.log("Executando a instrução SQL: \n" + instrucaoSql);
  return database.executar(instrucaoSql, [fkEmpresa]);
}



// Leitura do SLA atual da empresa
function obterSlaEmpresa(idEmpresa)
{
  var instrucaoSql = `
    SELECT sla_resolucao
    FROM empresa
    WHERE idEmpresa = ?;
  `;

  // Retorna o SLA em minutos da empresa logada
  console.log("Executando a instrução SQL: \n" + instrucaoSql);
  return database.executar(instrucaoSql, [idEmpresa]);
}



// Atualização do SLA da empresa
function atualizarSlaEmpresa(idEmpresa, sla)
{
  var instrucaoSql = `
    UPDATE empresa
    SET sla_resolucao = ?
    WHERE idEmpresa = ?;
  `;

  // Atualiza apenas a empresa da sessão
  console.log("Executando a instrução SQL: \n" + instrucaoSql);
  return database.executar(instrucaoSql, [sla, idEmpresa]);
}



// Exportando as funções do model
// Outros arquivos podem usar essas funções
module.exports =
{
  kpiCriticosAbertos,
  kpiForaSla,
  kpiTempoMedio,
  kpiAbertos,
  graficoOndeEstao,
  graficoFluxo,
  graficoMttr,
  filaAtencao,
  obterSlaEmpresa,
  atualizarSlaEmpresa
};
