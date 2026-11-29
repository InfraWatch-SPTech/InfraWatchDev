var aws = require('@aws-sdk/client-s3');

var cliente = new aws.S3Client({
    region: process.env.AWS_REGION || 'us-east-1'
});

function falhar(status, mensagem) {
    var erro = new Error(mensagem);
    erro.status = status;
    throw erro;
}

function bucketRelatorios() {
    var bucket = process.env.S3_BUCKET_RELATORIOS ||
        process.env.S3_BUCKET_GOLD;

    if (!bucket) {
        falhar(503, 'Configure S3_BUCKET_GOLD ou S3_BUCKET_RELATORIOS no backend.');
    }

    return bucket;
}

function montarPrefixo(servidor) {
    var nome = servidor.nomeEmpresa;
    var id = String(servidor.idEquipamento);

    if (typeof nome !== 'string' || !nome.trim() ||
        nome === '.' || nome === '..' ||
        /[\\/\x00-\x1f\x7f]/.test(nome) ||
        !/^[1-9]\d*$/.test(id)) {
        falhar(503, 'Cadastro incompatível com a pasta dos relatórios.');
    }

    return 'relatorios/' + nome + '/' + id + '/';
}

async function buscarRelatorio(servidor, dataEscolhida) {
    var bucket = bucketRelatorios();
    var prefixo = montarPrefixo(servidor);
    var porData = {};
    var token;

    do {
        var resposta;

        try {
            resposta = await cliente.send(new aws.ListObjectsV2Command({
                Bucket: bucket,
                Prefix: prefixo,
                ContinuationToken: token
            }));
        } catch (erro) {
            console.error('Falha ao listar relatórios no S3:', erro.name);
            falhar(503, 'Não foi possível listar os relatórios. Confira credenciais e permissões S3.');
        }

        for (var objeto of resposta.Contents || []) {
            if (!objeto.Key || !objeto.Key.startsWith(prefixo)) {
                continue;
            }

            var nome = objeto.Key.slice(prefixo.length);
            var partes = /^relatorio_comportamento_(\d{4}-\d{2}-\d{2})\.(pdf|csv)$/.exec(nome);

            if (!partes || !(objeto.Size > 0)) {
                continue;
            }

            var data = partes[1];

            if (!porData[data]) {
                porData[data] = {};
            }

            porData[data][partes[2]] = {
                chave: objeto.Key,
                nome: nome
            };
        }

        token = resposta.IsTruncated
            ? resposta.NextContinuationToken
            : undefined;

        if (resposta.IsTruncated && !token) {
            falhar(503, 'Listagem dos relatórios incompleta.');
        }
    } while (token);

    var datas = Object.keys(porData).sort().reverse();

    for (var data of datas) {
        var arquivos = porData[data];

        if ((!dataEscolhida || data === dataEscolhida) &&
            arquivos.pdf && arquivos.csv) {
            return {
                data: data,
                arquivos: arquivos
            };
        }
    }

    return null;
}

async function abrirArquivo(chave) {
    try {
        return await cliente.send(new aws.GetObjectCommand({
            Bucket: bucketRelatorios(),
            Key: chave
        }));
    } catch (erro) {
        if (erro.name === 'NoSuchKey' ||
            (erro.$metadata && erro.$metadata.httpStatusCode === 404)) {
            falhar(404, 'O arquivo não está mais disponível. Consulte os relatórios novamente.');
        }

        console.error('Falha ao baixar relatório no S3:', erro.name);
        falhar(503, 'Não foi possível baixar o relatório. Confira credenciais e permissões S3.');
    }
}

module.exports = {
    buscarRelatorio: buscarRelatorio,
    abrirArquivo: abrirArquivo
};