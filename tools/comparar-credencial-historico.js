#!/usr/bin/env node
// Compara, SEM revelar nada, uma credencial vinda do ambiente com o histórico Git.
//
// Uso:
//   node tools/comparar-credencial-historico.js BLUESKY_APPPASS GMAIL_CHAT_PASS
//
// Cada argumento é o NOME de uma variável de ambiente que já existe no job (as mesmas
// que o segurancha-chaves.yml já recebe). Para cada uma, responde uma única pergunta:
// "este valor aparece em algum objeto do histórico do repositório?".
//
// Regras de saída (contrato):
//   (1) nunca imprime o valor, nem parte dele, nem hash, nem prefixo;
//   (2) imprime só o nome da variável, um sim/não e a quantidade de objetos com ocorrência
//       (nem identificador de objeto: o log fica sem qualquer impressão digital do conteúdo);
//   (3) confere a própria saída contra o valor antes de gravar e, se algo vazou, não grava;
//   (4) código de saída 0 por padrão (é informativo). Com `--falhar`, sai 3 quando acha.
//
// Custo: uma passada por todos os objetos do repositório (`git cat-file --batch-all-objects`),
// sem checkout extra e sem token. Não escreve arquivo.

'use strict';

const { spawn } = require('child_process');

const MINIMO = 8; // abaixo disso a comparação por igualdade vira ruído

function objetosDoRepo() {
  const args = ['cat-file', '--batch-all-objects', '--batch'];
  const proc = spawn('git', args, { stdio: ['ignore', 'pipe', 'pipe'] });
  const saida = [];
  proc.stdout.on('data', (d) => saida.push(d));
  proc.stderr.resume();
  return new Promise((resolve, rejeitar) => {
    proc.on('error', rejeitar);
    proc.on('close', (codigo) => {
      if (codigo !== 0) return rejeitar(new Error('git cat-file saiu com ' + codigo));
      resolve(Buffer.concat(saida));
    });
  });
}

// O fluxo do --batch é: "<sha> <tipo> <tamanho>\n" + conteúdo(<tamanho> bytes) + "\n".
// Percorrer objeto por objeto evita falso positivo na fronteira entre dois objetos.
function contarOcorrencias(buffer, agulha) {
  const objetos = [];
  let varridos = 0;
  let p = 0;
  while (p < buffer.length) {
    const fimCabecalho = buffer.indexOf(0x0a, p);
    if (fimCabecalho < 0) break;
    const cabecalho = buffer.slice(p, fimCabecalho).toString('utf8');
    const partes = cabecalho.split(' ');
    if (partes.length !== 3) break;
    const tamanho = Number(partes[2]);
    if (!Number.isFinite(tamanho)) break;
    const inicio = fimCabecalho + 1;
    const fim = inicio + tamanho;
    if (buffer.slice(inicio, inicio + agulha.length - 1).length < agulha.length - 1) break;
    if (buffer.slice(inicio, fim).includes(agulha)) objetos.push(partes[0].slice(0, 12));
    varridos++;
    p = fim + 1;
  }
  return { objetos, varridos };
}

function relatorio(nome, resultado) {
  const quantos = resultado.objetos.length;
  return '- ' + nome + ': aparece no histórico? ' + (quantos ? 'SIM' : 'não') +
    (quantos ? ' (' + quantos + ' objeto(s))' : '') +
    ' · objetos varridos: ' + resultado.varridos;
}

async function main(argv) {
  const falhar = argv.includes('--falhar');
  const nomes = argv.filter((a) => !a.startsWith('--'));
  if (!nomes.length) {
    console.error('uso: node tools/comparar-credencial-historico.js NOME_DA_ENV [OUTRA_ENV] [--falhar]');
    return 2;
  }
  const credenciais = nomes
    .map((nome) => ({ nome, valor: process.env[nome] || '' }))
    .filter((c) => c.valor.length >= MINIMO);
  const ignoradas = nomes.length - credenciais.length;
  if (!credenciais.length) {
    console.log('nenhuma variável utilizável no ambiente (vazio ou curta demais) — nada comparado.');
    return 0;
  }

  const objetos = await objetosDoRepo();
  const resultados = credenciais.map((c) => ({ c, r: contarOcorrencias(objetos, Buffer.from(c.valor)) }));
  const linhas = resultados.map(({ c, r }) => relatorio(c.nome, r));
  const texto = linhas.join('\n') + (ignoradas ? '\n- ' + ignoradas + ' variável(is) ignorada(s) por vazio/curto.' : '');

  // guarda de vazamento: a saída nunca pode conter o valor de nenhuma credencial
  for (const c of credenciais) {
    if (texto.includes(c.valor)) {
      console.error('ABORTADO: a saída conteria um valor de credencial. Nada foi impresso.');
      return 4;
    }
  }
  console.log(texto);
  const achou = resultados.some((x) => x.r.objetos.length > 0);
  return falhar && achou ? 3 : 0;
}

if (require.main === module) {
  main(process.argv.slice(2)).then((c) => { process.exitCode = c; }).catch((e) => {
    console.error('falha na comparação: ' + (e && e.message ? e.message : e));
    process.exitCode = 1;
  });
}

module.exports = { contarOcorrencias };
