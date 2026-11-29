-- =============================================================
-- INFRAWATCH - SCRIPT DA NOVA MODELAGEM COM SEEDS
-- Banco: MySQL 8+
--
-- ATENCAO: DROP DATABASE apaga completamente o banco existente.
-- Use este script somente se puder recriar o banco do zero.
-- =============================================================

DROP DATABASE IF EXISTS InfraWatch;
CREATE DATABASE InfraWatch;
USE InfraWatch;

-- =============================================================
-- 1. CRIACAO DAS TABELAS
-- =============================================================

CREATE TABLE empresa (
    idEmpresa INT PRIMARY KEY AUTO_INCREMENT,
    nome VARCHAR(100) NOT NULL,
    cnpj VARCHAR(18),
    email VARCHAR(100),
	mtbfMinSemana INT DEFAULT 0,
    codigo CHAR(8) NOT NULL UNIQUE
);

CREATE TABLE usuario (
    idUsuario INT PRIMARY KEY AUTO_INCREMENT,
    nome VARCHAR(100) NOT NULL,
    email VARCHAR(100) NOT NULL UNIQUE,
    telefone CHAR(9),
    senha VARCHAR(100) NOT NULL,
    fkEmpresa INT NOT NULL,

    CONSTRAINT fk_usuario_empresa
        FOREIGN KEY (fkEmpresa)
        REFERENCES empresa(idEmpresa)
);

CREATE TABLE nivel_acesso (
    idnivel_acesso INT PRIMARY KEY AUTO_INCREMENT,
    nome VARCHAR(45) NOT NULL,
    descricao VARCHAR(80),
    fk_usuario INT NOT NULL,

    CONSTRAINT fk_nivel_acesso_usuario
        FOREIGN KEY (fk_usuario)
        REFERENCES usuario(idUsuario)
        ON DELETE CASCADE
);

CREATE TABLE permissao (
    idPermissao INT PRIMARY KEY AUTO_INCREMENT,
    nome VARCHAR(50) NOT NULL UNIQUE,
    descricao VARCHAR(200)
);

CREATE TABLE permissoes_acesso (
    fkNivelAcesso INT NOT NULL,
    fkPermissao INT NOT NULL,

    CONSTRAINT pk_permissoes_acesso
        PRIMARY KEY (fkNivelAcesso, fkPermissao),

    CONSTRAINT fk_permissoes_acesso_nivel
        FOREIGN KEY (fkNivelAcesso)
        REFERENCES nivel_acesso(idnivel_acesso)
        ON DELETE CASCADE,

    CONSTRAINT fk_permissoes_acesso_permissao
        FOREIGN KEY (fkPermissao)
        REFERENCES permissao(idPermissao)
        ON DELETE CASCADE
);

CREATE TABLE endereco (
    idEndereco INT PRIMARY KEY AUTO_INCREMENT,
    logradouro VARCHAR(200) NOT NULL,
    numero VARCHAR(45) NOT NULL,
    bairro VARCHAR(45) NOT NULL,
    cidade VARCHAR(100) NOT NULL,
    estado CHAR(2) NOT NULL,
    cep CHAR(8) NOT NULL,
    complemento VARCHAR(45),
    fkEmpresa INT NOT NULL,

    CONSTRAINT fk_endereco_empresa
        FOREIGN KEY (fkEmpresa)
        REFERENCES empresa(idEmpresa)
        ON DELETE CASCADE
);

CREATE TABLE relatorio (
    idRelatorio INT PRIMARY KEY AUTO_INCREMENT,
    titulo VARCHAR(45) NOT NULL,
    descricao VARCHAR(500) NOT NULL,
    data_rel DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE equipamento (
    idEquipamento INT PRIMARY KEY AUTO_INCREMENT,
    nome VARCHAR(100) NOT NULL,
    tipo VARCHAR(50) NOT NULL,
    ip VARCHAR(25),
    status VARCHAR(20) NOT NULL,
    localizacao VARCHAR(150),
    descricao VARCHAR(200),
    fkEmpresa INT NOT NULL,
    fkEndereco INT,
    fkRelatorio INT,
    idMac varchar (150),
    valorDowntime FLOAT DEFAULT 100000.00,
    ultimaAtualizacao DATETIME,

    CONSTRAINT fk_equipamento_empresa
        FOREIGN KEY (fkEmpresa)
        REFERENCES empresa(idEmpresa),

    CONSTRAINT fk_equipamento_endereco
        FOREIGN KEY (fkEndereco)
        REFERENCES endereco(idEndereco)
        ON DELETE SET NULL,

    CONSTRAINT fk_equipamento_relatorio
        FOREIGN KEY (fkRelatorio)
        REFERENCES relatorio(idRelatorio)
        ON DELETE SET NULL
);

CREATE TABLE equipe (
	idEquipe INT PRIMARY KEY AUTO_INCREMENT,
    nome VARCHAR(100),
    descricao VARCHAR(200)
);

CREATE TABLE usuario_equipamento (
	fkUsuario INT,
    fkEquipamento INT,
    fkEquipe INT,
    
    CONSTRAINT pk_usuario_servidor
		PRIMARY KEY (fkUsuario, fkEquipamento),
        
	CONSTRAINT fk_usuario_ue
		FOREIGN KEY (fkUsuario)
        REFERENCES usuario(idUsuario),
        
	CONSTRAINT fk_equip_ue
		FOREIGN KEY (fkEquipamento)
        REFERENCES equipamento(idEquipamento),
        
	CONSTRAINT fk_equipe_ue
		FOREIGN KEY (fkEquipe)
        REFERENCES equipe(idEquipe)
);

CREATE TABLE componente (
    idComponente INT PRIMARY KEY AUTO_INCREMENT,
    nome VARCHAR(100) NOT NULL,
    tipo VARCHAR(50) NOT NULL,
    codigo VARCHAR(200),
    medida VARCHAR(50),
    descricao VARCHAR(200)
);

CREATE TABLE parametro_alerta (
    nomeMetrica VARCHAR(50) NOT NULL,
    limite_atencao DECIMAL(10,2) NOT NULL,
    limite_critico DECIMAL(10,2) NOT NULL,
    unidade VARCHAR(20) NOT NULL DEFAULT '%',
    ativo TINYINT(1) NOT NULL DEFAULT 1,
    fkEquipamento INT NOT NULL,
    fkComponente INT NOT NULL,

    CONSTRAINT pk_parametro_alerta
        PRIMARY KEY (fkEquipamento, fkComponente),

    CONSTRAINT fk_parametro_alerta_equipamento
        FOREIGN KEY (fkEquipamento)
        REFERENCES equipamento(idEquipamento)
        ON DELETE CASCADE,

    CONSTRAINT fk_parametro_alerta_componente
        FOREIGN KEY (fkComponente)
        REFERENCES componente(idComponente)
);

-- =============================================================
-- 2. SEEDS DE EMPRESAS
-- A empresa de codigo NOVA0001 fica sem usuarios para permitir
-- o teste da regra: primeiro usuario da empresa recebe nivel Admin.
-- =============================================================

INSERT INTO empresa (nome, cnpj, email, codigo, mtbfMinSemana) VALUES
('InfraWatch', '12.345.555/0001-90', 'contato@infrawatch.com', 'X678JNLL', 0),
('TechShield Ltda', '12.345.678/0001-90', 'contato@TechShield.com', 'X678JNSZ', 120),
('XPTO Brasil', '98.765.432/0001-10', 'suporte@xpto.com', 'K492MLQX', 0),
('Empresa para Teste', NULL, 'teste@empresa.com', 'NOVA0001', 0);


-- =============================================================
-- 3. SEEDS DE USUARIOS
-- Senhas simples somente para ambiente academico/de teste.
-- Em producao, as senhas devem ser armazenadas com hash.
-- =============================================================

INSERT INTO usuario
(nome, email, telefone, senha, fkEmpresa)
VALUES
('Root InfraWatch', 'admin@infrawatch.com', '999999999', 'admin123', 1),
('Mariana', 'mariana@techshield.com', '988888888', 'admin123', 2),
('Analista Geral', 'analista@TechShield.com', '977777777', 'usuario123', 2),
('Analista de Alertas', 'alertas@TechShield.com', '966666666', 'usuario123', 2),
('Auditor XPTO', 'auditor@xpto.com', '955555555', 'usuario123', 3);

-- Cada usuario recebe um nivel de acesso.
INSERT INTO nivel_acesso (nome, descricao, fk_usuario) VALUES
('Root', 'Acesso completo ao sistema', 1),
('Administrador', 'Administra a empresa e seus usuarios', 2),
('Analista geral', 'Visualiza as principais dashboards', 3),
('Analista de alertas', 'Visualiza e gerencia alertas', 4),
('Auditor', 'Acesso somente para consulta', 5);

-- =============================================================
-- 3.1. SEEDS DE EQUIPES E VINCULOS USUARIO-EQUIPE
-- Regra: usuarios de nivel administrativo (Root/Administrador)
-- podem cuidar de varias equipes; usuarios comuns pertencem a
-- apenas uma equipe.
-- =============================================================

INSERT INTO equipe (nome, descricao) VALUES
('Equipe de Infraestrutura', 'Cuida dos servidores da empresa'),
('Equipe de Rede', 'Monitora switches e conectividade'),
('Equipe de Alertas', 'Trata e configura os alertas'),
('Equipe de Auditoria', 'Acompanha relatorios e auditoria');

-- =============================================================
-- 4. SEEDS DE PERMISSOES ESPECIFICAS
-- =============================================================

INSERT INTO permissao (nome, descricao) VALUES
('DASHBOARD_GERAL_VISUALIZAR', 'Permite visualizar a dashboard geral'),
('EQUIPAMENTOS_VISUALIZAR', 'Permite visualizar equipamentos'),
('EQUIPAMENTOS_CADASTRAR', 'Permite cadastrar equipamentos'),
('EQUIPAMENTOS_EDITAR', 'Permite editar equipamentos'),
('EQUIPAMENTOS_EXCLUIR', 'Permite excluir equipamentos'),
('ALERTAS_VISUALIZAR', 'Permite visualizar alertas'),
('ALERTAS_CONFIGURAR', 'Permite configurar os limites dos alertas'),
('RELATORIOS_VISUALIZAR', 'Permite visualizar relatorios'),
('RELATORIOS_GERENCIAR', 'Permite criar, editar e excluir relatorios'),
('USUARIOS_VISUALIZAR', 'Permite visualizar usuarios da empresa'),
('USUARIOS_GERENCIAR', 'Permite administrar usuarios e niveis de acesso');

-- Root: todas as permissoes.
INSERT INTO permissoes_acesso (fkNivelAcesso, fkPermissao)
SELECT 1, idPermissao
FROM permissao;

-- Administrador: todas as permissoes.
INSERT INTO permissoes_acesso (fkNivelAcesso, fkPermissao)
SELECT 2, idPermissao
FROM permissao;

-- Analista geral: apenas visualizacao.
INSERT INTO permissoes_acesso (fkNivelAcesso, fkPermissao) VALUES
(3, 1),
(3, 2),
(3, 6),
(3, 8);

-- Analista de alertas: dashboard geral e gestao de alertas.
INSERT INTO permissoes_acesso (fkNivelAcesso, fkPermissao) VALUES
(4, 1),
(4, 6),
(4, 7);

-- Auditor: apenas consulta de equipamentos, alertas e relatorios.
INSERT INTO permissoes_acesso (fkNivelAcesso, fkPermissao) VALUES
(5, 1),
(5, 2),
(5, 6),
(5, 8);

-- =============================================================
-- 5. SEEDS DE ENDERECOS
-- =============================================================

INSERT INTO endereco
(logradouro, numero, bairro, cidade, estado, cep, complemento, fkEmpresa)
VALUES
('Avenida Paulista', '1000', 'Bela Vista', 'Sao Paulo', 'SP', '01310100', 'Datacenter A', 2),
('Rua das Flores', '250', 'Centro', 'Campinas', 'SP', '13010000', 'Sala de servidores', 2),
('Avenida Brasil', '500', 'Centro', 'Rio de Janeiro', 'RJ', '20040002', 'Datacenter principal', 3);

-- =============================================================
-- 6. SEEDS DE RELATORIOS
-- Na modelagem recebida, equipamento possui a FK de relatorio.
-- Por isso, os relatorios sao inseridos antes dos equipamentos.
-- =============================================================

INSERT INTO relatorio (titulo, descricao, data_rel) VALUES
('Desempenho principal', 'Relatorio de CPU, RAM e disco do servidor principal.', '2026-09-25 10:00:00'),
('Rotina de backup', 'Relatorio de verificacao do servidor de backup.', '2026-09-26 11:30:00'),
('Disponibilidade da rede', 'Relatorio de funcionamento do switch central.', '2026-09-27 14:00:00'),
('Servidor web XPTO', 'Relatorio do servidor web em estado de atencao.', '2026-09-28 16:45:00');

-- =============================================================
-- 7. SEEDS DE EQUIPAMENTOS
-- =============================================================

INSERT INTO equipamento
(nome, tipo, ip, status, localizacao, descricao,
 fkEmpresa, fkEndereco, fkRelatorio)
VALUES
('Servidor Principal', 'Servidor', '192.168.1.10', 'Online', 'Datacenter A', 'Servidor principal da empresa', 2, 1, 1),
('Servidor de Backup', 'Servidor', '192.168.1.20', 'Online', 'Datacenter A', 'Servidor de copias de seguranca', 2, 1, 2),
('Switch Central', 'Switch', '192.168.1.30', 'Online', 'Sala de servidores', 'Switch central da rede', 2, 2, 3),
('Servidor Web XPTO', 'Servidor', '192.168.2.10', 'Atencao', 'Datacenter principal', 'Servidor web da XPTO Brasil', 3, 3, 4);

-- Servidores extras da TechShield (empresa 2) usados pelo simulador-captura.py.
-- Junto com os ids 1 e 2, totalizam 5 servidores para a simulacao.
INSERT INTO equipamento
(idEquipamento, nome, tipo, ip, status, localizacao, descricao,
 fkEmpresa, fkEndereco, fkRelatorio)
VALUES
(5, 'Servidor Simulado 01', 'Servidor', '192.168.1.41', 'Online', 'Datacenter A', 'Servidor usado na simulacao', 2, 1, 1),
(6, 'Servidor Simulado 02', 'Servidor', '192.168.1.42', 'Online', 'Datacenter A', 'Servidor usado na simulacao', 2, 1, 2),
(7, 'Servidor Simulado 03', 'Servidor', '192.168.1.43', 'Online', 'Sala de servidores', 'Servidor usado na simulacao', 2, 2, 3);

-- =============================================================
-- 7.1. SEEDS DE USUARIO_EQUIPAMENTO
-- Tabela de associacao entre usuario, equipe e equipamento.
-- Regras adotadas (coerentes com os seeds de usuario_equipe):
--   * A PK e (fkUsuario, fkEquipamento), logo cada par usuario/equipamento
--     aparece uma unica vez, com uma unica equipe responsavel.
--   * fkEquipe sempre corresponde a uma equipe da qual o usuario ja
--     participa em usuario_equipe.
--   * Usuarios comuns atendem equipamentos da sua empresa; o Root, por
--     ser administrador global, atende a todos os equipamentos.
-- Equipe 1 = Infraestrutura (servidores), 2 = Rede (switch),
-- 3 = Alertas, 4 = Auditoria.
-- =============================================================

INSERT INTO usuario_equipamento (fkUsuario, fkEquipamento, fkEquipe) VALUES
-- Root (usuario 1): participa de todas as equipes e cobre todos os equipamentos.
(1, 1, 1), -- Servidor Principal        -> Infraestrutura
(1, 2, 1), -- Servidor de Backup        -> Infraestrutura
(1, 3, 2), -- Switch Central            -> Rede
(1, 4, 4), -- Servidor Web XPTO         -> Auditoria
(1, 5, 1), -- Servidor Simulado 01      -> Infraestrutura
(1, 6, 1), -- Servidor Simulado 02      -> Infraestrutura
(1, 7, 1), -- Servidor Simulado 03      -> Infraestrutura
-- Mariana (usuario 2, administradora TechShield): equipes 1 e 2.
(2, 1, 1),
(2, 2, 1),
(2, 3, 2),
(2, 5, 1),
(2, 6, 1),
(2, 7, 1),
-- Analista Geral (usuario 3): apenas equipe de Infraestrutura.
(3, 1, 1),
(3, 2, 1),
(3, 5, 1),
(3, 6, 1),
(3, 7, 1),
-- Analista de Alertas (usuario 4): apenas equipe de Alertas.
(4, 1, 3),
(4, 2, 3),
(4, 3, 3),
(4, 5, 3),
(4, 6, 3),
(4, 7, 3),
-- Auditor XPTO (usuario 5): apenas equipe de Auditoria, equipamento da empresa 3.
(5, 4, 4);

-- =============================================================
-- 8. SEEDS DE COMPONENTES
-- Os componentes funcionam como um catalogo. A associacao com
-- os equipamentos acontece por meio da tabela parametro_alerta.
-- =============================================================

INSERT INTO componente (nome, tipo, descricao, codigo, medida) VALUES
('Processador', 'CPU', 'Uso do processador', 'psutil.cpu_percent(interval=1)', '%'),
('Memoria RAM', 'RAM', 'Uso da memoria principal', 'psutil.virtual_memory().percent', '%'),
('Disco', 'ARMAZENAMENTO', 'Uso do armazenamento', 'psutil.disk_usage("/").percent', '%'),
('Temperatura', 'TEMPERATURA', 'Temperatura interna do equipamento', 'código_psutil', '°'),
('Rede', 'REDE', 'Uso da rede do equipamento', 'código_psutil', 'kb'),
('Processos', 'PROCESSOS', 'Todos os processos ativos no equipamento', '', '');

-- =============================================================
-- 9. SEEDS DE PARAMETROS DE ALERTA
-- =============================================================

INSERT INTO parametro_alerta
(nomeMetrica, limite_atencao, limite_critico, unidade,
 ativo, fkEquipamento, fkComponente)
VALUES
('USO_CPU', 70.00, 90.00, '%', 1, 1, 1),
('USO_RAM', 75.00, 90.00, '%', 1, 1, 2),
('USO_DISCO', 80.00, 95.00, '%', 1, 1, 3),
('TEMPERATURA_CPU', 65.00, 80.00, 'C', 1, 1, 4),
('USO_CPU', 70.00, 90.00, '%', 1, 2, 1),
('USO_RAM', 75.00, 90.00, '%', 1, 2, 2),
('USO_DISCO', 80.00, 95.00, '%', 1, 2, 3),
('USO_REDE', 70.00, 90.00, '%', 1, 3, 5),
('USO_CPU', 65.00, 85.00, '%', 1, 4, 1),
('USO_RAM', 70.00, 90.00, '%', 1, 4, 2),
('USO_DISCO', 75.00, 90.00, '%', 1, 4, 3),
('PROCESSOS_ATIVOS', 65.00, 80.00, 'Dict',1,1,6);

-- Parametros dos servidores simulados (ids 5, 6 e 7) da TechShield.
INSERT INTO parametro_alerta
(nomeMetrica, limite_atencao, limite_critico, unidade, ativo, fkEquipamento, fkComponente)
VALUES
('USO_CPU', 70.00, 90.00, '%', 1, 5, 1),
('USO_RAM', 75.00, 90.00, '%', 1, 5, 2),
('USO_DISCO', 80.00, 95.00, '%', 1, 5, 3),
('TEMPERATURA_CPU', 65.00, 80.00, 'C', 1, 5, 4),
('PROCESSOS_ATIVOS', 65.00, 80.00, 'Dict', 1, 5, 6),
('USO_CPU', 70.00, 90.00, '%', 1, 6, 1),
('USO_RAM', 75.00, 90.00, '%', 1, 6, 2),
('USO_DISCO', 80.00, 95.00, '%', 1, 6, 3),
('TEMPERATURA_CPU', 65.00, 80.00, 'C', 1, 6, 4),
('PROCESSOS_ATIVOS', 65.00, 80.00, 'Dict', 1, 6, 6),
('USO_CPU', 70.00, 90.00, '%', 1, 7, 1),
('USO_RAM', 75.00, 90.00, '%', 1, 7, 2),
('USO_DISCO', 80.00, 95.00, '%', 1, 7, 3),
('TEMPERATURA_CPU', 65.00, 80.00, 'C', 1, 7, 4),
('PROCESSOS_ATIVOS', 65.00, 80.00, 'Dict', 1, 7, 6);

-- =============================================================
-- 10. USUÁRIOS PARA APLICAÇÕES
-- =============================================================

-- PARA DESCOBRIR EQUIPE DOS SERVIDORES
SELECT idEmpresa, nome FROM empresa WHERE nome = 'TechShield LTDA';
SELECT
	equipa.idEquipamento,
	equipa.nome,
    equipa.valorDowntime,
    equipe.nome
FROM empresa AS e
JOIN equipamento AS equipa
	ON equipa.fkEmpresa = e.idEmpresa
JOIN usuario_equipamento AS ue
	ON ue.fkEquipamento = equipa.idEquipamento
JOIN equipe
	ON equipe.idEquipe = ue.fkEquipe
WHERE e.nome = 'TechShield LTDA'
GROUP BY equipa.idEquipamento, equipe.nome;


-- PARA DESCOBRIR PARÂMETRO SERVIDORES
SELECT
	equipa.idEquipamento AS id,
	equipa.nome AS nome,
    equipa.valorDowntime AS valorDowntime,
    p.limite_atencao AS atencao,
    p.limite_critico AS critico,
    c.nome AS componente
FROM empresa AS e
JOIN equipamento AS equipa
	ON equipa.fkEmpresa = e.idEmpresa
JOIN parametro_alerta AS p
	ON p.fkEquipamento = equipa.idEquipamento
JOIN componente AS c
	ON p.fkComponente = c.idComponente
WHERE e.idEmpresa = 2;


-- SCRIPT JAVA JIRA USER --
DROP USER IF EXISTS 'infra_watch_java_jira'@'%';
CREATE USER 'infra_watch_java_jira'@'%' IDENTIFIED BY 'Urubu100';
GRANT all privileges ON InfraWatch.* TO 'infra_watch_java_jira'@'%';
FLUSH PRIVILEGES;

DROP USER IF EXISTS 'infra_watch_captura'@'%';
CREATE USER 'infra_watch_captura'@'%' IDENTIFIED BY 'Urubu100';
GRANT all privileges  ON InfraWatch.* TO 'infra_watch_captura'@'%';
FLUSH PRIVILEGES;



ALTER TABLE empresa
ADD COLUMN sla_resolucao INT NOT NULL DEFAULT 30;

CREATE TABLE alerta (
    id_alerta INT PRIMARY KEY AUTO_INCREMENT,
    jira_key VARCHAR(20) NOT NULL UNIQUE,
    fkEquipamento INT NOT NULL,
    fkComponente INT NOT NULL,
    tipo_alerta ENUM('ATENCAO','CRITICO') NOT NULL,
    valor_medido DECIMAL(10,2) NOT NULL,
    limite_violado DECIMAL(10,2) NOT NULL,
    status_alerta VARCHAR(30) NOT NULL DEFAULT "A fazer",
    criado_em DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    resolvido_em DATETIME,
    arquivo_lido VARCHAR(255) NOT NULL,
    CONSTRAINT fk_alerta_parametro FOREIGN KEY (fkEquipamento, fkComponente) REFERENCES parametro_alerta(fkEquipamento, fkComponente)
);



-- =====================================================================
-- INFRAWATCH - SEED DA DASHBOARD DE ALERTAS (mocks Hoje / 7 dias / 30 dias)
-- Banco: MySQL 8+   |   Execute DEPOIS do script principal (precisa da
-- coluna empresa.sla_resolucao e da tabela alerta).
--
-- O que este script faz:
--   * SO INSERE. Nao altera nem apaga nada existente.
--   * Cria uma empresa propria (SLA = 60 min) com 8 servidores, 5 parametros
--     de alerta por servidor, 1 usuario administrador e 449 alertas.
--   * Todas as datas sao RELATIVAS a @hoje (padrao: CURDATE()), entao o
--     "hoje" da dashboard e sempre o dia em que o script roda.
--
-- Referencia dos mocks: dia 23/11/2026 as 16:45  ->  @hoje = esse dia.
-- Login para ver a dashboard: demo.dashboard@infrawatch.com / demo123
-- =====================================================================
USE InfraWatch;

-- ---------------------------------------------------------------------
-- ETAPA 0 - PARAMETROS
-- Para fixar o dia do mock use:  SET @hoje = '2026-11-23 00:00:00';
-- ---------------------------------------------------------------------
SET @hoje = CAST(CURDATE() AS DATETIME);

-- Servidores e alertas da dashboard ficam na empresa 2 (TechShield),
-- que e a empresa da Mariana, usada nos testes da dashboard de gestao.
SET @idEmpresaAlerta = 2;

-- ---------------------------------------------------------------------
-- ETAPA 1 - EMPRESA, ENDERECO, USUARIO E PERMISSOES
-- Empresa nova porque o SLA (60 min) e uma coluna de empresa e as demais
-- empresas ja tem outro valor (30 padrao / 10 NovaTech). Assim nenhum dado
-- existente e modificado. Se rodar de novo, o UNIQUE de empresa.codigo
-- interrompe o script antes de duplicar qualquer coisa.
-- ---------------------------------------------------------------------
INSERT INTO empresa (nome, cnpj, email, codigo, sla_resolucao)
VALUES ('InfraWatch Demo Dashboard', '55.666.777/0001-88', 'contato@demo-infrawatch.com', 'DASH2026', 60);
SET @idEmpresa = LAST_INSERT_ID();

INSERT INTO endereco (logradouro, numero, bairro, cidade, estado, cep, complemento, fkEmpresa)
VALUES ('Rua Demonstracao', '100', 'Centro', 'Sao Paulo', 'SP', '01000000', 'Datacenter Demo', @idEmpresaAlerta);
SET @idEndereco = LAST_INSERT_ID();

INSERT INTO usuario (nome, email, telefone, senha, fkEmpresa)
VALUES ('Analista Demo Dashboard', 'demo.dashboard@infrawatch.com', '911111111', 'demo123', @idEmpresa);
SET @idUsuario = LAST_INSERT_ID();

INSERT INTO nivel_acesso (nome, descricao, fk_usuario)
VALUES ('Administrador', 'Administra a empresa e seus usuarios', @idUsuario);
SET @idNivel = LAST_INSERT_ID();

INSERT INTO permissoes_acesso (fkNivelAcesso, fkPermissao)
SELECT @idNivel, idPermissao FROM permissao;

-- ---------------------------------------------------------------------
-- ETAPA 2 - EQUIPAMENTOS (os mocks exibem SRV-BKP-02 e SRV-WEB-09, que nao
-- existiam no banco; por isso sao criados, junto de mais 6 servidores)
-- ---------------------------------------------------------------------
INSERT INTO equipamento (nome, tipo, ip, status, localizacao, descricao, fkEmpresa, fkEndereco) VALUES
('SRV-APP-01','Servidor','10.20.0.10','Online','Datacenter Demo','Servidor de demonstracao da dashboard de alertas',@idEmpresaAlerta,@idEndereco),
('SRV-APP-03','Servidor','10.20.0.11','Online','Datacenter Demo','Servidor de demonstracao da dashboard de alertas',@idEmpresaAlerta,@idEndereco),
('SRV-DB-04','Servidor','10.20.0.12','Online','Datacenter Demo','Servidor de demonstracao da dashboard de alertas',@idEmpresaAlerta,@idEndereco),
('SRV-DB-05','Servidor','10.20.0.13','Online','Datacenter Demo','Servidor de demonstracao da dashboard de alertas',@idEmpresaAlerta,@idEndereco),
('SRV-WEB-09','Servidor','10.20.0.14','Online','Datacenter Demo','Servidor de demonstracao da dashboard de alertas',@idEmpresaAlerta,@idEndereco),
('SRV-WEB-11','Servidor','10.20.0.15','Online','Datacenter Demo','Servidor de demonstracao da dashboard de alertas',@idEmpresaAlerta,@idEndereco),
('SRV-BKP-02','Servidor','10.20.0.16','Online','Datacenter Demo','Servidor de demonstracao da dashboard de alertas',@idEmpresaAlerta,@idEndereco),
('SRV-NET-06','Servidor','10.20.0.17','Online','Datacenter Demo','Servidor de demonstracao da dashboard de alertas',@idEmpresaAlerta,@idEndereco);

-- vinculo usuario x equipamento (equipe de Alertas ja existente)
INSERT INTO usuario_equipamento (fkUsuario, fkEquipamento, fkEquipe)
SELECT @idUsuario, eq.idEquipamento, (SELECT idEquipe FROM equipe WHERE nome = 'Equipe de Alertas' LIMIT 1)
FROM equipamento eq WHERE eq.fkEmpresa = @idEmpresaAlerta AND eq.nome LIKE 'SRV-%';

-- ---------------------------------------------------------------------
-- ETAPA 3 - PARAMETROS DE ALERTA (FK composta de alerta exige estes pares)
-- Mesmos limites usados nos seeds existentes. Componentes vem do catalogo.
-- ---------------------------------------------------------------------
INSERT INTO parametro_alerta (nomeMetrica, limite_atencao, limite_critico, unidade, ativo, fkEquipamento, fkComponente)
SELECT m.nomeMetrica, m.lim_a, m.lim_c, m.unidade, 1, eq.idEquipamento, co.idComponente
FROM equipamento eq
JOIN (
    SELECT 'Processador' AS comp, 'USO_CPU' AS nomeMetrica, 70.00 AS lim_a, 90.00 AS lim_c, '%' AS unidade UNION ALL
    SELECT 'Memoria RAM',  'USO_RAM',         75.00, 90.00, '%' UNION ALL
    SELECT 'Disco',        'USO_DISCO',       80.00, 95.00, '%' UNION ALL
    SELECT 'Temperatura',  'TEMPERATURA_CPU', 65.00, 80.00, 'C' UNION ALL
    SELECT 'Rede',         'USO_REDE',        70.00, 90.00, '%'
) m
JOIN componente co ON co.nome = m.comp
WHERE eq.fkEmpresa = @idEmpresaAlerta AND eq.nome LIKE 'SRV-%';

-- ---------------------------------------------------------------------
-- ETAPA 4 - PLANEJAMENTO DOS ALERTAS (tabela temporaria)
-- offset_min = minutos a partir de @hoje 00:00 (negativo = passado)
-- dur_min    = duracao ate a resolucao (NULL = alerta em aberto)
-- jira_key segue ordem cronologica; o ultimo alerta criado hoje e KAN-1466.
-- ---------------------------------------------------------------------
DROP TEMPORARY TABLE IF EXISTS tmp_alerta_seed;
CREATE TEMPORARY TABLE tmp_alerta_seed (
    jira_key VARCHAR(20) NOT NULL,
    equipamento VARCHAR(100) NOT NULL,
    componente VARCHAR(100) NOT NULL,
    tipo_alerta ENUM('ATENCAO','CRITICO') NOT NULL,
    valor_medido DECIMAL(10,2) NOT NULL,
    status_alerta VARCHAR(30) NOT NULL,
    offset_min INT NOT NULL,
    dur_min INT NULL
);

INSERT INTO tmp_alerta_seed (jira_key,equipamento,componente,tipo_alerta,valor_medido,status_alerta,offset_min,dur_min) VALUES
('KAN-1018','SRV-APP-01','Rede','CRITICO',93.47,'Resolvido',-84869,201),
('KAN-1019','SRV-WEB-11','Processador','ATENCAO',74.24,'Resolvido',-84767,33),
('KAN-1020','SRV-BKP-02','Rede','ATENCAO',73.83,'Resolvido',-84603,10),
('KAN-1021','SRV-DB-04','Processador','ATENCAO',75.17,'Resolvido',-84310,33),
('KAN-1022','SRV-APP-03','Temperatura','CRITICO',89.21,'Resolvido',-84128,62),
('KAN-1023','SRV-WEB-09','Memoria RAM','CRITICO',92.31,'Em andamento',-84075,NULL),
('KAN-1024','SRV-WEB-11','Rede','ATENCAO',77.75,'Resolvido',-84038,31),
('KAN-1025','SRV-BKP-02','Rede','ATENCAO',83.54,'Resolvido',-83479,18),
('KAN-1026','SRV-NET-06','Processador','ATENCAO',80.74,'A fazer',-83078,NULL),
('KAN-1027','SRV-WEB-09','Memoria RAM','ATENCAO',88.72,'Em andamento',-83040,NULL),
('KAN-1028','SRV-WEB-11','Processador','CRITICO',94.12,'Em andamento',-82991,NULL),
('KAN-1029','SRV-APP-03','Rede','ATENCAO',78.50,'Em andamento',-82959,NULL),
('KAN-1030','SRV-DB-05','Disco','CRITICO',98.22,'A fazer',-82925,NULL),
('KAN-1031','SRV-NET-06','Memoria RAM','ATENCAO',78.48,'Resolvido',-81750,84),
('KAN-1032','SRV-WEB-09','Temperatura','ATENCAO',78.21,'Resolvido',-81697,152),
('KAN-1033','SRV-DB-04','Processador','ATENCAO',77.58,'Resolvido',-81690,60),
('KAN-1034','SRV-APP-03','Rede','ATENCAO',77.85,'A fazer',-81518,NULL),
('KAN-1035','SRV-BKP-02','Memoria RAM','ATENCAO',85.09,'Resolvido',-81057,195),
('KAN-1036','SRV-APP-01','Disco','ATENCAO',82.56,'Em andamento',-80190,NULL),
('KAN-1037','SRV-DB-04','Rede','ATENCAO',83.08,'Em andamento',-79805,NULL),
('KAN-1038','SRV-DB-04','Rede','ATENCAO',86.72,'Resolvido',-79793,27),
('KAN-1039','SRV-DB-05','Disco','ATENCAO',85.21,'Resolvido',-79783,105),
('KAN-1040','SRV-BKP-02','Processador','ATENCAO',88.58,'A fazer',-79696,NULL),
('KAN-1041','SRV-BKP-02','Disco','ATENCAO',87.91,'Em andamento',-79631,NULL),
('KAN-1042','SRV-DB-04','Processador','CRITICO',96.29,'Resolvido',-79164,54),
('KAN-1043','SRV-DB-04','Memoria RAM','ATENCAO',82.06,'Resolvido',-78920,103),
('KAN-1044','SRV-APP-01','Processador','ATENCAO',78.13,'Resolvido',-78596,216),
('KAN-1045','SRV-WEB-11','Rede','ATENCAO',75.57,'Resolvido',-78533,37),
('KAN-1046','SRV-DB-05','Temperatura','CRITICO',80.49,'Resolvido',-78521,34),
('KAN-1047','SRV-APP-01','Disco','ATENCAO',83.29,'Resolvido',-78517,185),
('KAN-1048','SRV-WEB-11','Memoria RAM','ATENCAO',89.45,'Resolvido',-78351,68),
('KAN-1049','SRV-WEB-09','Memoria RAM','ATENCAO',82.99,'Resolvido',-78304,110),
('KAN-1050','SRV-NET-06','Temperatura','ATENCAO',71.96,'Resolvido',-77753,45),
('KAN-1051','SRV-DB-04','Rede','ATENCAO',87.68,'Em andamento',-77200,NULL),
('KAN-1052','SRV-BKP-02','Memoria RAM','CRITICO',95.00,'Em andamento',-77085,NULL),
('KAN-1053','SRV-DB-05','Temperatura','CRITICO',91.73,'Resolvido',-76917,68),
('KAN-1054','SRV-BKP-02','Memoria RAM','ATENCAO',80.48,'Resolvido',-76791,98),
('KAN-1055','SRV-DB-05','Disco','ATENCAO',83.46,'Resolvido',-76787,159),
('KAN-1056','SRV-APP-01','Memoria RAM','ATENCAO',88.47,'Resolvido',-75914,216),
('KAN-1057','SRV-DB-05','Processador','ATENCAO',73.49,'Resolvido',-75233,113),
('KAN-1058','SRV-DB-04','Processador','ATENCAO',85.60,'Resolvido',-75181,188),
('KAN-1059','SRV-WEB-09','Rede','ATENCAO',81.83,'Resolvido',-75100,26),
('KAN-1060','SRV-DB-04','Memoria RAM','ATENCAO',89.36,'Resolvido',-74581,154),
('KAN-1061','SRV-DB-05','Temperatura','ATENCAO',78.80,'Resolvido',-74524,50),
('KAN-1062','SRV-APP-03','Rede','ATENCAO',83.08,'Resolvido',-74481,23),
('KAN-1063','SRV-DB-05','Processador','ATENCAO',71.11,'Resolvido',-74200,102),
('KAN-1064','SRV-DB-04','Rede','ATENCAO',70.85,'Resolvido',-73571,29),
('KAN-1065','SRV-BKP-02','Disco','CRITICO',97.58,'Resolvido',-73054,137),
('KAN-1066','SRV-APP-01','Disco','ATENCAO',92.04,'Resolvido',-73049,137),
('KAN-1067','SRV-WEB-11','Disco','ATENCAO',81.55,'Resolvido',-72989,138);
INSERT INTO tmp_alerta_seed (jira_key,equipamento,componente,tipo_alerta,valor_medido,status_alerta,offset_min,dur_min) VALUES
('KAN-1068','SRV-WEB-09','Rede','ATENCAO',78.57,'Resolvido',-72987,35),
('KAN-1069','SRV-APP-01','Rede','ATENCAO',72.05,'Em andamento',-72940,NULL),
('KAN-1070','SRV-BKP-02','Disco','ATENCAO',84.80,'Resolvido',-72734,128),
('KAN-1071','SRV-BKP-02','Disco','ATENCAO',80.48,'Resolvido',-72618,146),
('KAN-1072','SRV-NET-06','Processador','ATENCAO',76.73,'Resolvido',-72544,27),
('KAN-1073','SRV-BKP-02','Memoria RAM','CRITICO',94.38,'A fazer',-72254,NULL),
('KAN-1074','SRV-WEB-11','Processador','ATENCAO',74.26,'Resolvido',-71876,93),
('KAN-1075','SRV-WEB-11','Disco','ATENCAO',91.58,'Resolvido',-71325,79),
('KAN-1076','SRV-WEB-11','Temperatura','ATENCAO',66.19,'A fazer',-71187,NULL),
('KAN-1077','SRV-APP-03','Rede','CRITICO',92.01,'Em andamento',-70989,NULL),
('KAN-1078','SRV-WEB-11','Memoria RAM','ATENCAO',79.06,'Em andamento',-70910,NULL),
('KAN-1079','SRV-NET-06','Processador','ATENCAO',78.16,'Resolvido',-70234,77),
('KAN-1080','SRV-DB-04','Processador','ATENCAO',85.06,'Resolvido',-70026,110),
('KAN-1081','SRV-APP-03','Processador','ATENCAO',77.19,'Em andamento',-69974,NULL),
('KAN-1082','SRV-NET-06','Rede','CRITICO',95.68,'Resolvido',-69929,13),
('KAN-1083','SRV-WEB-11','Disco','ATENCAO',93.50,'A fazer',-69803,NULL),
('KAN-1084','SRV-DB-05','Temperatura','CRITICO',81.92,'Em andamento',-69645,NULL),
('KAN-1085','SRV-WEB-11','Processador','ATENCAO',86.99,'Resolvido',-69639,39),
('KAN-1086','SRV-WEB-09','Temperatura','ATENCAO',73.92,'Resolvido',-69572,93),
('KAN-1087','SRV-APP-03','Disco','ATENCAO',91.01,'Resolvido',-69482,182),
('KAN-1088','SRV-DB-04','Disco','ATENCAO',89.03,'Resolvido',-69267,61),
('KAN-1089','SRV-APP-03','Rede','ATENCAO',78.24,'A fazer',-68621,NULL),
('KAN-1090','SRV-APP-03','Disco','ATENCAO',81.77,'Em andamento',-68278,NULL),
('KAN-1091','SRV-NET-06','Disco','CRITICO',96.06,'Em andamento',-68274,NULL),
('KAN-1092','SRV-DB-05','Temperatura','CRITICO',82.42,'Resolvido',-68133,46),
('KAN-1093','SRV-APP-01','Temperatura','ATENCAO',67.92,'Em andamento',-68118,NULL),
('KAN-1094','SRV-APP-03','Rede','ATENCAO',73.19,'Resolvido',-67750,47),
('KAN-1095','SRV-APP-03','Processador','ATENCAO',74.39,'Resolvido',-67543,142),
('KAN-1096','SRV-WEB-11','Disco','CRITICO',97.98,'Resolvido',-67150,61),
('KAN-1097','SRV-DB-04','Processador','ATENCAO',85.19,'Resolvido',-67143,15),
('KAN-1098','SRV-APP-03','Processador','ATENCAO',85.72,'A fazer',-67033,NULL),
('KAN-1099','SRV-DB-05','Memoria RAM','ATENCAO',87.41,'Resolvido',-67016,50),
('KAN-1100','SRV-DB-04','Processador','ATENCAO',72.65,'A fazer',-66972,NULL),
('KAN-1101','SRV-WEB-11','Memoria RAM','ATENCAO',87.08,'Resolvido',-66878,127),
('KAN-1102','SRV-DB-05','Disco','CRITICO',96.26,'A fazer',-66876,NULL),
('KAN-1103','SRV-NET-06','Rede','CRITICO',90.95,'Resolvido',-66707,34),
('KAN-1104','SRV-WEB-09','Memoria RAM','ATENCAO',79.49,'A fazer',-66662,NULL),
('KAN-1105','SRV-WEB-09','Temperatura','ATENCAO',73.72,'Resolvido',-66513,42),
('KAN-1106','SRV-WEB-09','Rede','ATENCAO',71.32,'Resolvido',-65871,13),
('KAN-1107','SRV-WEB-11','Disco','ATENCAO',83.47,'Resolvido',-65557,93),
('KAN-1108','SRV-APP-03','Processador','ATENCAO',78.06,'Resolvido',-65283,38),
('KAN-1109','SRV-WEB-09','Rede','ATENCAO',86.19,'Resolvido',-64967,42),
('KAN-1110','SRV-DB-04','Rede','ATENCAO',78.07,'Resolvido',-64320,45),
('KAN-1111','SRV-WEB-11','Rede','ATENCAO',78.35,'Em andamento',-64244,NULL),
('KAN-1112','SRV-DB-05','Rede','ATENCAO',77.52,'Resolvido',-63726,25),
('KAN-1113','SRV-DB-04','Temperatura','CRITICO',81.47,'Resolvido',-63634,22),
('KAN-1114','SRV-APP-01','Disco','ATENCAO',92.89,'Resolvido',-63339,153),
('KAN-1115','SRV-WEB-09','Memoria RAM','ATENCAO',88.51,'Resolvido',-63204,16),
('KAN-1116','SRV-NET-06','Disco','ATENCAO',90.65,'Resolvido',-62861,61),
('KAN-1117','SRV-WEB-09','Rede','ATENCAO',78.05,'Resolvido',-62858,15);
INSERT INTO tmp_alerta_seed (jira_key,equipamento,componente,tipo_alerta,valor_medido,status_alerta,offset_min,dur_min) VALUES
('KAN-1118','SRV-DB-05','Disco','CRITICO',97.44,'A fazer',-62745,NULL),
('KAN-1119','SRV-DB-05','Rede','ATENCAO',76.38,'Resolvido',-62484,39),
('KAN-1120','SRV-DB-05','Memoria RAM','ATENCAO',84.69,'Resolvido',-62069,138),
('KAN-1121','SRV-APP-01','Processador','ATENCAO',82.94,'Resolvido',-61723,174),
('KAN-1122','SRV-WEB-11','Disco','ATENCAO',84.81,'Resolvido',-61690,61),
('KAN-1123','SRV-APP-03','Rede','ATENCAO',87.19,'Resolvido',-61295,48),
('KAN-1124','SRV-WEB-11','Rede','CRITICO',95.88,'Resolvido',-61092,49),
('KAN-1125','SRV-NET-06','Rede','ATENCAO',74.60,'Resolvido',-61052,48),
('KAN-1126','SRV-APP-01','Rede','ATENCAO',85.94,'Em andamento',-61029,NULL),
('KAN-1127','SRV-APP-03','Temperatura','ATENCAO',74.98,'Resolvido',-60989,48),
('KAN-1128','SRV-APP-01','Disco','ATENCAO',83.95,'Em andamento',-60942,NULL),
('KAN-1129','SRV-DB-04','Processador','ATENCAO',76.09,'Resolvido',-60875,53),
('KAN-1130','SRV-DB-05','Disco','ATENCAO',91.07,'A fazer',-60872,NULL),
('KAN-1131','SRV-WEB-09','Rede','ATENCAO',71.94,'Resolvido',-60838,25),
('KAN-1132','SRV-APP-01','Disco','CRITICO',97.41,'A fazer',-60810,NULL),
('KAN-1133','SRV-WEB-09','Processador','ATENCAO',88.91,'Resolvido',-60799,51),
('KAN-1134','SRV-APP-01','Temperatura','ATENCAO',69.04,'A fazer',-60680,NULL),
('KAN-1135','SRV-APP-01','Rede','ATENCAO',80.06,'Resolvido',-60654,26),
('KAN-1136','SRV-WEB-11','Processador','ATENCAO',87.82,'Resolvido',-60468,130),
('KAN-1137','SRV-APP-01','Disco','ATENCAO',92.82,'Resolvido',-60212,61),
('KAN-1138','SRV-APP-01','Processador','ATENCAO',85.53,'Resolvido',-60211,201),
('KAN-1139','SRV-NET-06','Processador','ATENCAO',80.64,'Resolvido',-60026,45),
('KAN-1140','SRV-BKP-02','Processador','ATENCAO',88.25,'Resolvido',-59928,42),
('KAN-1141','SRV-DB-05','Temperatura','ATENCAO',69.05,'Em andamento',-59510,NULL),
('KAN-1142','SRV-NET-06','Temperatura','ATENCAO',77.92,'Resolvido',-59353,147),
('KAN-1143','SRV-APP-03','Processador','CRITICO',93.51,'Resolvido',-59189,42),
('KAN-1144','SRV-DB-04','Memoria RAM','ATENCAO',84.75,'Resolvido',-58633,27),
('KAN-1145','SRV-NET-06','Disco','CRITICO',98.21,'A fazer',-57998,NULL),
('KAN-1146','SRV-DB-05','Temperatura','ATENCAO',69.41,'Resolvido',-57905,37),
('KAN-1147','SRV-APP-03','Memoria RAM','ATENCAO',85.03,'Resolvido',-56634,26),
('KAN-1148','SRV-DB-04','Memoria RAM','ATENCAO',83.98,'Resolvido',-56257,49),
('KAN-1149','SRV-APP-03','Processador','ATENCAO',89.36,'Resolvido',-56022,114),
('KAN-1150','SRV-NET-06','Temperatura','ATENCAO',74.87,'Resolvido',-55948,216),
('KAN-1151','SRV-WEB-09','Processador','CRITICO',93.74,'Resolvido',-55880,114),
('KAN-1152','SRV-APP-03','Temperatura','ATENCAO',70.79,'Resolvido',-55858,35),
('KAN-1153','SRV-DB-04','Memoria RAM','ATENCAO',88.00,'Resolvido',-55494,151),
('KAN-1154','SRV-APP-01','Memoria RAM','CRITICO',93.02,'Em andamento',-55477,NULL),
('KAN-1155','SRV-APP-03','Disco','ATENCAO',89.87,'Resolvido',-55409,127),
('KAN-1156','SRV-APP-01','Rede','ATENCAO',83.73,'Resolvido',-55402,50),
('KAN-1157','SRV-APP-01','Disco','CRITICO',99.84,'Resolvido',-55001,82),
('KAN-1158','SRV-WEB-11','Processador','ATENCAO',74.11,'Resolvido',-54154,129),
('KAN-1159','SRV-APP-03','Processador','ATENCAO',83.17,'Em andamento',-54122,NULL),
('KAN-1160','SRV-WEB-11','Disco','ATENCAO',82.84,'Resolvido',-54073,118),
('KAN-1161','SRV-DB-04','Memoria RAM','ATENCAO',84.49,'Resolvido',-53805,25),
('KAN-1162','SRV-NET-06','Rede','CRITICO',95.39,'Resolvido',-53769,19),
('KAN-1163','SRV-APP-03','Rede','ATENCAO',84.67,'Resolvido',-53756,27),
('KAN-1164','SRV-BKP-02','Disco','ATENCAO',92.70,'Resolvido',-53750,75),
('KAN-1165','SRV-DB-05','Processador','ATENCAO',74.84,'Resolvido',-53401,53),
('KAN-1166','SRV-NET-06','Disco','CRITICO',99.36,'Resolvido',-52899,105),
('KAN-1167','SRV-DB-04','Rede','ATENCAO',77.03,'Resolvido',-52650,45);
INSERT INTO tmp_alerta_seed (jira_key,equipamento,componente,tipo_alerta,valor_medido,status_alerta,offset_min,dur_min) VALUES
('KAN-1168','SRV-BKP-02','Rede','ATENCAO',78.08,'A fazer',-52611,NULL),
('KAN-1169','SRV-DB-04','Memoria RAM','ATENCAO',77.00,'Resolvido',-52609,85),
('KAN-1170','SRV-WEB-11','Temperatura','ATENCAO',72.95,'Resolvido',-52294,54),
('KAN-1171','SRV-NET-06','Temperatura','ATENCAO',65.42,'Resolvido',-52009,36),
('KAN-1172','SRV-APP-01','Disco','ATENCAO',84.81,'Resolvido',-51555,172),
('KAN-1173','SRV-APP-03','Temperatura','ATENCAO',74.95,'A fazer',-51383,NULL),
('KAN-1174','SRV-WEB-09','Disco','CRITICO',98.84,'Resolvido',-51278,61),
('KAN-1175','SRV-NET-06','Processador','ATENCAO',73.61,'Resolvido',-49971,37),
('KAN-1176','SRV-BKP-02','Disco','ATENCAO',91.55,'Em andamento',-49936,NULL),
('KAN-1177','SRV-DB-05','Temperatura','ATENCAO',71.71,'Resolvido',-49778,169),
('KAN-1178','SRV-WEB-09','Temperatura','ATENCAO',68.32,'Resolvido',-49302,219),
('KAN-1179','SRV-WEB-09','Rede','ATENCAO',84.77,'Resolvido',-49275,55),
('KAN-1180','SRV-BKP-02','Processador','ATENCAO',84.59,'Resolvido',-49241,60),
('KAN-1181','SRV-DB-04','Rede','ATENCAO',79.39,'Resolvido',-48637,21),
('KAN-1182','SRV-APP-03','Memoria RAM','ATENCAO',82.94,'Resolvido',-48615,192),
('KAN-1183','SRV-BKP-02','Memoria RAM','CRITICO',95.11,'Em andamento',-48525,NULL),
('KAN-1184','SRV-APP-01','Temperatura','ATENCAO',74.37,'Resolvido',-48411,96),
('KAN-1185','SRV-DB-05','Processador','CRITICO',96.21,'Resolvido',-47413,49),
('KAN-1186','SRV-APP-01','Rede','CRITICO',96.24,'Resolvido',-47294,50),
('KAN-1187','SRV-WEB-11','Processador','ATENCAO',74.25,'Resolvido',-46812,37),
('KAN-1188','SRV-WEB-09','Temperatura','ATENCAO',65.69,'A fazer',-46686,NULL),
('KAN-1189','SRV-APP-03','Memoria RAM','ATENCAO',76.89,'Resolvido',-46558,107),
('KAN-1190','SRV-APP-03','Rede','ATENCAO',76.30,'Resolvido',-46453,173),
('KAN-1191','SRV-DB-05','Disco','ATENCAO',88.64,'Resolvido',-46383,61),
('KAN-1192','SRV-DB-05','Processador','ATENCAO',88.85,'Resolvido',-46316,43),
('KAN-1193','SRV-NET-06','Rede','ATENCAO',78.40,'Resolvido',-46149,33),
('KAN-1194','SRV-APP-01','Disco','ATENCAO',85.64,'Resolvido',-45854,135),
('KAN-1195','SRV-NET-06','Rede','CRITICO',94.63,'Resolvido',-45603,24),
('KAN-1196','SRV-NET-06','Disco','ATENCAO',93.87,'Resolvido',-45529,71),
('KAN-1197','SRV-BKP-02','Disco','ATENCAO',88.75,'Resolvido',-45438,93),
('KAN-1198','SRV-APP-01','Temperatura','CRITICO',83.82,'Resolvido',-45319,42),
('KAN-1199','SRV-NET-06','Rede','CRITICO',96.15,'Resolvido',-44689,14),
('KAN-1200','SRV-BKP-02','Memoria RAM','ATENCAO',89.48,'Resolvido',-44314,32),
('KAN-1201','SRV-APP-01','Disco','ATENCAO',91.67,'Em andamento',-44117,NULL),
('KAN-1202','SRV-APP-01','Memoria RAM','ATENCAO',81.06,'A fazer',-44041,NULL),
('KAN-1203','SRV-DB-04','Memoria RAM','ATENCAO',77.85,'Resolvido',-43778,155),
('KAN-1204','SRV-WEB-11','Memoria RAM','CRITICO',93.90,'A fazer',-43528,NULL),
('KAN-1205','SRV-DB-05','Memoria RAM','ATENCAO',77.22,'A fazer',-43436,NULL),
('KAN-1206','SRV-APP-03','Processador','ATENCAO',72.91,'Resolvido',-43337,52),
('KAN-1207','SRV-WEB-11','Memoria RAM','CRITICO',93.79,'Resolvido',-43297,74),
('KAN-1208','SRV-DB-05','Processador','ATENCAO',86.72,'Resolvido',-42892,60),
('KAN-1209','SRV-WEB-11','Temperatura','ATENCAO',75.37,'Resolvido',-42807,156),
('KAN-1210','SRV-DB-05','Disco','ATENCAO',86.34,'Resolvido',-42530,185),
('KAN-1211','SRV-DB-04','Rede','CRITICO',97.65,'Resolvido',-42153,23),
('KAN-1212','SRV-NET-06','Processador','ATENCAO',73.83,'Resolvido',-42093,210),
('KAN-1213','SRV-BKP-02','Temperatura','ATENCAO',68.95,'Resolvido',-42087,46),
('KAN-1214','SRV-WEB-09','Disco','ATENCAO',84.28,'Resolvido',-42027,175),
('KAN-1215','SRV-WEB-09','Memoria RAM','ATENCAO',83.53,'Resolvido',-42014,31),
('KAN-1216','SRV-APP-03','Temperatura','ATENCAO',78.03,'A fazer',-41981,NULL),
('KAN-1217','SRV-DB-05','Memoria RAM','ATENCAO',80.83,'Resolvido',-41869,39);
INSERT INTO tmp_alerta_seed (jira_key,equipamento,componente,tipo_alerta,valor_medido,status_alerta,offset_min,dur_min) VALUES
('KAN-1218','SRV-WEB-09','Rede','ATENCAO',86.27,'Resolvido',-41369,11),
('KAN-1219','SRV-APP-03','Rede','ATENCAO',88.39,'Resolvido',-41174,11),
('KAN-1220','SRV-DB-04','Processador','ATENCAO',79.60,'Em andamento',-40866,NULL),
('KAN-1221','SRV-WEB-11','Memoria RAM','ATENCAO',88.08,'Resolvido',-40790,34),
('KAN-1222','SRV-APP-01','Temperatura','ATENCAO',78.03,'Resolvido',-40466,98),
('KAN-1223','SRV-APP-03','Memoria RAM','ATENCAO',82.16,'Resolvido',-40179,44),
('KAN-1224','SRV-APP-03','Memoria RAM','ATENCAO',77.81,'Resolvido',-39755,26),
('KAN-1225','SRV-APP-03','Memoria RAM','CRITICO',90.97,'Resolvido',-39729,56),
('KAN-1226','SRV-WEB-09','Processador','ATENCAO',75.00,'Resolvido',-39575,46),
('KAN-1227','SRV-APP-03','Memoria RAM','ATENCAO',81.93,'Resolvido',-39545,88),
('KAN-1228','SRV-DB-05','Temperatura','ATENCAO',65.62,'A fazer',-39478,NULL),
('KAN-1229','SRV-APP-01','Processador','ATENCAO',76.73,'Resolvido',-39426,176),
('KAN-1230','SRV-DB-04','Temperatura','ATENCAO',72.42,'Resolvido',-39418,29),
('KAN-1231','SRV-APP-03','Memoria RAM','ATENCAO',80.17,'Resolvido',-38996,31),
('KAN-1232','SRV-BKP-02','Memoria RAM','ATENCAO',85.82,'Resolvido',-38672,48),
('KAN-1233','SRV-BKP-02','Disco','ATENCAO',88.49,'Resolvido',-38638,70),
('KAN-1234','SRV-NET-06','Memoria RAM','ATENCAO',82.97,'Resolvido',-38565,112),
('KAN-1235','SRV-DB-04','Memoria RAM','ATENCAO',84.40,'Resolvido',-38524,179),
('KAN-1236','SRV-APP-03','Rede','CRITICO',94.83,'A fazer',-38459,NULL),
('KAN-1237','SRV-BKP-02','Rede','ATENCAO',78.35,'Em andamento',-38225,NULL),
('KAN-1238','SRV-APP-03','Disco','CRITICO',96.16,'Resolvido',-37981,193),
('KAN-1239','SRV-NET-06','Disco','ATENCAO',88.75,'Resolvido',-37829,69),
('KAN-1240','SRV-DB-04','Memoria RAM','ATENCAO',76.07,'Em andamento',-37648,NULL),
('KAN-1241','SRV-DB-05','Disco','ATENCAO',80.91,'Resolvido',-37072,65),
('KAN-1242','SRV-BKP-02','Disco','ATENCAO',85.26,'Resolvido',-36998,219),
('KAN-1243','SRV-DB-05','Memoria RAM','ATENCAO',78.67,'Resolvido',-36698,163),
('KAN-1244','SRV-WEB-11','Memoria RAM','ATENCAO',86.13,'Em andamento',-36666,NULL),
('KAN-1245','SRV-APP-01','Processador','ATENCAO',73.44,'Resolvido',-36577,21),
('KAN-1246','SRV-DB-04','Temperatura','ATENCAO',71.63,'Em andamento',-36441,NULL),
('KAN-1247','SRV-DB-04','Memoria RAM','ATENCAO',85.28,'Resolvido',-36394,185),
('KAN-1248','SRV-WEB-09','Rede','ATENCAO',78.42,'Resolvido',-36217,45),
('KAN-1249','SRV-WEB-11','Disco','ATENCAO',91.84,'Resolvido',-36194,162),
('KAN-1250','SRV-DB-05','Memoria RAM','ATENCAO',77.06,'Resolvido',-35980,33),
('KAN-1251','SRV-WEB-09','Memoria RAM','ATENCAO',77.84,'Resolvido',-35841,32),
('KAN-1252','SRV-APP-01','Memoria RAM','ATENCAO',79.31,'Resolvido',-35619,188),
('KAN-1253','SRV-NET-06','Disco','CRITICO',97.08,'Em andamento',-35435,NULL),
('KAN-1254','SRV-APP-03','Memoria RAM','ATENCAO',83.35,'Resolvido',-35297,136),
('KAN-1255','SRV-DB-05','Disco','ATENCAO',83.22,'Em andamento',-35245,NULL),
('KAN-1256','SRV-DB-05','Disco','ATENCAO',88.34,'A fazer',-34777,NULL),
('KAN-1257','SRV-WEB-11','Disco','ATENCAO',90.37,'Resolvido',-34500,200),
('KAN-1258','SRV-DB-04','Memoria RAM','ATENCAO',84.67,'Resolvido',-33902,55),
('KAN-1259','SRV-NET-06','Processador','CRITICO',96.60,'Resolvido',-33731,59),
('KAN-1260','SRV-APP-01','Memoria RAM','ATENCAO',76.56,'Resolvido',-33658,38),
('KAN-1261','SRV-NET-06','Disco','ATENCAO',90.03,'Resolvido',-33605,209),
('KAN-1262','SRV-NET-06','Rede','CRITICO',95.91,'Resolvido',-33576,18),
('KAN-1263','SRV-WEB-09','Disco','ATENCAO',92.12,'A fazer',-33545,NULL),
('KAN-1264','SRV-NET-06','Temperatura','ATENCAO',67.53,'Resolvido',-33495,151),
('KAN-1265','SRV-NET-06','Memoria RAM','ATENCAO',76.63,'Resolvido',-33318,156),
('KAN-1266','SRV-DB-04','Rede','ATENCAO',84.98,'Resolvido',-33169,29),
('KAN-1267','SRV-APP-01','Memoria RAM','ATENCAO',84.58,'Resolvido',-32853,41);
INSERT INTO tmp_alerta_seed (jira_key,equipamento,componente,tipo_alerta,valor_medido,status_alerta,offset_min,dur_min) VALUES
('KAN-1268','SRV-DB-05','Rede','ATENCAO',73.60,'Resolvido',-32543,46),
('KAN-1269','SRV-DB-05','Temperatura','ATENCAO',77.77,'Resolvido',-32491,158),
('KAN-1270','SRV-DB-05','Memoria RAM','ATENCAO',85.58,'Resolvido',-32205,191),
('KAN-1271','SRV-NET-06','Processador','CRITICO',95.07,'A fazer',-31920,NULL),
('KAN-1272','SRV-BKP-02','Temperatura','ATENCAO',76.20,'Resolvido',-31674,96),
('KAN-1273','SRV-DB-04','Memoria RAM','ATENCAO',84.08,'Resolvido',-31664,53),
('KAN-1274','SRV-WEB-09','Memoria RAM','CRITICO',92.98,'Resolvido',-31598,28),
('KAN-1275','SRV-BKP-02','Memoria RAM','ATENCAO',76.15,'Resolvido',-31583,214),
('KAN-1276','SRV-BKP-02','Temperatura','ATENCAO',70.26,'Resolvido',-31447,40),
('KAN-1277','SRV-WEB-09','Rede','ATENCAO',82.40,'Resolvido',-31356,25),
('KAN-1278','SRV-BKP-02','Processador','ATENCAO',74.01,'Resolvido',-31192,49),
('KAN-1279','SRV-WEB-09','Temperatura','ATENCAO',67.95,'Resolvido',-31176,24),
('KAN-1280','SRV-NET-06','Memoria RAM','ATENCAO',76.98,'Resolvido',-30881,25),
('KAN-1281','SRV-DB-05','Disco','ATENCAO',87.45,'Resolvido',-30656,27),
('KAN-1282','SRV-NET-06','Temperatura','ATENCAO',79.13,'Resolvido',-30549,43),
('KAN-1283','SRV-APP-03','Processador','ATENCAO',84.43,'Resolvido',-30433,108),
('KAN-1284','SRV-DB-05','Memoria RAM','ATENCAO',75.58,'Resolvido',-30404,41),
('KAN-1285','SRV-NET-06','Disco','ATENCAO',85.75,'Resolvido',-29776,87),
('KAN-1286','SRV-DB-05','Memoria RAM','ATENCAO',85.09,'Resolvido',-29588,38),
('KAN-1287','SRV-NET-06','Memoria RAM','ATENCAO',76.78,'Resolvido',-29473,110),
('KAN-1288','SRV-WEB-09','Temperatura','ATENCAO',76.69,'Resolvido',-29450,222),
('KAN-1289','SRV-WEB-09','Memoria RAM','CRITICO',92.19,'Em andamento',-29425,NULL),
('KAN-1290','SRV-DB-04','Processador','ATENCAO',78.92,'Resolvido',-29395,138),
('KAN-1291','SRV-WEB-11','Memoria RAM','ATENCAO',86.66,'Em andamento',-29319,NULL),
('KAN-1292','SRV-DB-04','Disco','CRITICO',99.42,'Resolvido',-28970,44),
('KAN-1293','SRV-DB-04','Disco','CRITICO',95.77,'Resolvido',-28888,50),
('KAN-1294','SRV-WEB-09','Rede','ATENCAO',86.09,'Resolvido',-28876,10),
('KAN-1295','SRV-WEB-11','Rede','ATENCAO',87.21,'Resolvido',-28793,34),
('KAN-1296','SRV-WEB-11','Rede','CRITICO',96.77,'Resolvido',-28423,21),
('KAN-1297','SRV-DB-05','Memoria RAM','ATENCAO',86.39,'Resolvido',-28359,106),
('KAN-1298','SRV-WEB-09','Disco','ATENCAO',85.70,'Resolvido',-28345,76),
('KAN-1299','SRV-APP-01','Processador','ATENCAO',76.42,'A fazer',-28156,NULL),
('KAN-1300','SRV-WEB-09','Rede','ATENCAO',71.28,'Resolvido',-27885,18),
('KAN-1301','SRV-BKP-02','Rede','ATENCAO',78.01,'Resolvido',-27689,30),
('KAN-1302','SRV-WEB-09','Disco','ATENCAO',84.67,'Resolvido',-27568,24),
('KAN-1303','SRV-APP-03','Memoria RAM','ATENCAO',77.66,'Resolvido',-27558,48),
('KAN-1304','SRV-DB-05','Disco','ATENCAO',93.80,'Resolvido',-27323,192),
('KAN-1305','SRV-BKP-02','Rede','ATENCAO',87.31,'Resolvido',-27319,26),
('KAN-1306','SRV-WEB-11','Temperatura','ATENCAO',76.90,'Resolvido',-26820,52),
('KAN-1307','SRV-WEB-11','Temperatura','CRITICO',83.83,'Resolvido',-26410,26),
('KAN-1308','SRV-DB-04','Temperatura','CRITICO',81.83,'Resolvido',-25377,33),
('KAN-1309','SRV-APP-03','Memoria RAM','CRITICO',93.65,'Resolvido',-25372,27),
('KAN-1310','SRV-WEB-11','Disco','CRITICO',95.73,'Em andamento',-25210,NULL),
('KAN-1311','SRV-BKP-02','Disco','CRITICO',97.03,'Resolvido',-25081,35),
('KAN-1312','SRV-DB-04','Disco','CRITICO',98.19,'Resolvido',-25040,164),
('KAN-1313','SRV-WEB-09','Memoria RAM','ATENCAO',79.91,'Em andamento',-24955,NULL),
('KAN-1314','SRV-APP-01','Temperatura','ATENCAO',70.15,'Resolvido',-24940,60),
('KAN-1315','SRV-WEB-11','Memoria RAM','ATENCAO',80.04,'Resolvido',-24749,34),
('KAN-1316','SRV-APP-01','Processador','ATENCAO',86.32,'Resolvido',-24703,42),
('KAN-1317','SRV-DB-04','Disco','CRITICO',95.56,'Resolvido',-24060,160);
INSERT INTO tmp_alerta_seed (jira_key,equipamento,componente,tipo_alerta,valor_medido,status_alerta,offset_min,dur_min) VALUES
('KAN-1318','SRV-BKP-02','Temperatura','ATENCAO',76.96,'Em andamento',-24059,NULL),
('KAN-1319','SRV-NET-06','Disco','ATENCAO',89.07,'Resolvido',-23819,180),
('KAN-1320','SRV-DB-04','Disco','ATENCAO',88.18,'Resolvido',-23700,89),
('KAN-1321','SRV-DB-04','Memoria RAM','ATENCAO',85.25,'Resolvido',-23562,42),
('KAN-1322','SRV-APP-01','Disco','ATENCAO',80.66,'A fazer',-23414,NULL),
('KAN-1323','SRV-DB-04','Memoria RAM','CRITICO',96.96,'Resolvido',-23370,14),
('KAN-1324','SRV-WEB-11','Rede','ATENCAO',75.94,'Resolvido',-23365,33),
('KAN-1325','SRV-APP-03','Memoria RAM','CRITICO',93.44,'Resolvido',-23261,168),
('KAN-1326','SRV-APP-03','Memoria RAM','ATENCAO',82.67,'Resolvido',-23197,62),
('KAN-1327','SRV-WEB-11','Disco','ATENCAO',93.20,'Resolvido',-23148,89),
('KAN-1328','SRV-WEB-11','Memoria RAM','ATENCAO',78.64,'Resolvido',-23115,35),
('KAN-1329','SRV-NET-06','Rede','CRITICO',94.38,'Resolvido',-23009,13),
('KAN-1330','SRV-DB-05','Disco','ATENCAO',94.48,'Resolvido',-22703,211),
('KAN-1331','SRV-APP-03','Memoria RAM','ATENCAO',78.41,'Resolvido',-22416,162),
('KAN-1332','SRV-NET-06','Temperatura','CRITICO',87.91,'Em andamento',-22147,NULL),
('KAN-1333','SRV-WEB-11','Disco','ATENCAO',82.73,'Resolvido',-22124,73),
('KAN-1334','SRV-WEB-11','Processador','ATENCAO',81.29,'Resolvido',-22074,127),
('KAN-1335','SRV-APP-03','Disco','ATENCAO',86.57,'Resolvido',-21420,92),
('KAN-1336','SRV-WEB-09','Memoria RAM','CRITICO',94.70,'Resolvido',-20978,26),
('KAN-1337','SRV-DB-04','Rede','ATENCAO',70.95,'A fazer',-20890,NULL);

-- ---------------------------------------------------------------------
-- ETAPA 5 - MATERIALIZACAO DOS ALERTAS
-- Resolve nome -> idEquipamento / idComponente e grava somente pares que
-- existem em parametro_alerta (FK composta fkEquipamento, fkComponente).
-- Os offsets viram criado_em / resolvido_em para o calculo do MTTR.
-- ---------------------------------------------------------------------
INSERT INTO alerta (
    jira_key, fkEquipamento, fkComponente, tipo_alerta, valor_medido,
    limite_violado, status_alerta, criado_em, resolvido_em, arquivo_lido
)
SELECT
    t.jira_key,
    eq.idEquipamento,
    co.idComponente,
    t.tipo_alerta,
    t.valor_medido,
    COALESCE(
        CASE
            WHEN t.tipo_alerta = 'CRITICO' THEN pa.limite_critico
            ELSE pa.limite_atencao
        END,
        t.valor_medido
    ) AS limite_violado,
    t.status_alerta,
    DATE_ADD(@hoje, INTERVAL t.offset_min MINUTE) AS criado_em,
    CASE
        WHEN t.dur_min IS NULL THEN NULL
        ELSE DATE_ADD(@hoje, INTERVAL (t.offset_min + t.dur_min) MINUTE)
    END AS resolvido_em,
    'mock' AS arquivo_lido
FROM tmp_alerta_seed t
JOIN equipamento eq ON eq.nome = t.equipamento
JOIN componente co ON co.nome = t.componente
JOIN parametro_alerta pa
       ON pa.fkEquipamento = eq.idEquipamento
      AND pa.fkComponente = co.idComponente
ORDER BY t.offset_min;