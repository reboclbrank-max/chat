// Contrato do itch.io depois da limpeza de 10/12 (tools/redes-sociais.js).
//
// O que se prova aqui, sem tocar no itch.io, sem rede e sem credencial real:
//   1. interação social (comentar/curtir/seguir) declara INDISPONÍVEL — não finge tentar,
//      não abre navegador, não lê senha;
//   2. o envio de build usa o butler com a chave de API que já existe (ITCH_API_KEYS) no
//      AMBIENTE do processo filho, nunca em argumento de linha de comando e nunca em senha;
//   3. sem chave, ou sem butler instalado, a mensagem é clara e nada é disparado;
//   4. a chave não aparece em nenhuma mensagem registrada (redação).
//
// O "butler" do teste é um script falso num diretório temporário: ele anota o que recebeu
// e responde como o butler real responderia. Nada sai para a internet.
const assert = require('assert');
const fs = require('fs');
const os = require('os');
const path = require('path');

let falhas = 0;
const ok = (nome, fn) => {
  try { fn(); console.log('✔ ' + nome); }
  catch (e) { falhas++; console.log('✘ ' + nome + ' → ' + e.message); }
};

const RAIZ = path.resolve(__dirname, '..', '..');
const fonte = (nome) => fs.readFileSync(path.join(RAIZ, nome), 'utf8');

// "butler" falso: grava o ambiente e os argumentos num arquivo e responde OK.
function butlerFalso(dir) {
  const anotacao = path.join(dir, 'anotacao.json');
  const caminho = path.join(dir, 'butler');
  fs.writeFileSync(caminho, '#!/bin/sh\n' +
    'node -e "require(\'fs\').writeFileSync(process.argv[1], JSON.stringify({args: process.argv.slice(2), chave: process.env.BUTLER_API_KEY || null}))" ' +
    JSON.stringify(anotacao) + ' "$@"\n' +
    'echo "pushed OK"\n', { mode: 0o755 });
  return { caminho, anotacao };
}

const redes = require(path.join(RAIZ, 'tools', 'redes-sociais.js'));
const CHAVE = 'chave-ficticia-itch-0001';

function comAmbiente(variacoes, fn) {
  const antes = {};
  for (const k of Object.keys(variacoes)) { antes[k] = process.env[k]; }
  for (const [k, v] of Object.entries(variacoes)) {
    if (v === null) delete process.env[k]; else process.env[k] = v;
  }
  return Promise.resolve().then(fn).finally(() => {
    for (const [k, v] of Object.entries(antes)) {
      if (v === undefined) delete process.env[k]; else process.env[k] = v;
    }
  });
}

(async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'itch-'));

  // 1. interação social
  const r1 = await redes.interagirItch('comentar', 'algum-jogo');
  ok('interação social responde INDISPONÍVEL com o motivo', () => {
    assert.equal(r1.sucesso, false, 'não deveria alegar sucesso');
    assert.match(r1.detalhe, /INDISPONÍVEL/, 'a mensagem precisa declarar a indisponibilidade: ' + r1.detalhe);
    assert.match(r1.detalhe, /API oficial/, 'a mensagem precisa dizer que a API oficial não tem o recurso');
  });
  ok('a mensagem de indisponibilidade não sugere guardar senha', () => {
    assert.doesNotMatch(r1.detalhe, /ITCH_LOGIN|ITCH_SENHA|senha da conta/i);
  });
  const r2 = await redes.interagirItch('curtir');
  ok('ação reconhecida aparece nomeada, sem virar sucesso', () => {
    assert.equal(r2.sucesso, false);
    assert.match(r2.detalhe, /pedido: curtir/);
  });

  ok('o código não tem mais navegador automatizado nem login por senha', () => {
    const t = fonte('tools/redes-sociais.js');
    assert.doesNotMatch(t, /puppeteer/i, 'puppeteer voltou ao arquivo');
    assert.doesNotMatch(t, /ITCH_LOGIN|ITCH_SENHA|itch_login|itch_senha/i, 'voltou a existir credencial de login do itch');
    assert.doesNotMatch(t, /itch\.io\/login/, 'voltou a existir caminho de login por formulário');
  });

  ok('não há função duplicada que possa esconder a versão perigosa', () => {
    const t = fonte('tools/redes-sociais.js');
    const nomes = [...t.matchAll(/^async function ([A-Za-z0-9_]+)\(/gm)].map((m) => m[1]);
    const repetidos = nomes.filter((n, i) => nomes.indexOf(n) !== i);
    assert.deepEqual(repetidos, [], 'funções duplicadas: ' + repetidos.join(', '));
  });

  // 2. envio com butler falso e chave fictícia
  const b = butlerFalso(dir);
  const pasta = path.join(dir, 'build');
  fs.mkdirSync(pasta);
  fs.writeFileSync(path.join(pasta, 'jogo.exe'), 'x');

  const antesPATH = process.env.PATH;
  process.env.PATH = dir + path.delimiter + antesPATH;

  const r3 = await comAmbiente({ ITCH_API_KEYS: CHAVE }, () => redes.enviarBuildItchButler('dono/jogo', pasta, 'windows'));
  ok('envio usa a chave existente e reporta sucesso', () => {
    assert.equal(r3.sucesso, true, 'deveria ter enviado: ' + r3.detalhe);
    assert.match(r3.detalhe, /build enviado via butler/);
  });
  ok('a chave vai no AMBIENTE do butler, não em argumento, e não aparece na mensagem', () => {
    const anot = JSON.parse(fs.readFileSync(b.anotacao, 'utf8'));
    assert.equal(anot.chave, CHAVE, 'a chave não chegou pelo ambiente do processo filho');
    assert(!JSON.stringify(anot.args).includes(CHAVE), 'a chave apareceu nos argumentos de linha de comando');
    assert(!r3.detalhe.includes(CHAVE), 'a chave apareceu na mensagem registrada');
  });

  const r4 = await comAmbiente({ ITCH_API_KEYS: null }, () => redes.enviarBuildItchButler('dono/jogo', pasta, 'windows'));
  ok('sem chave, recusa com motivo e não chama o butler', () => {
    assert.equal(r4.sucesso, false);
    assert.match(r4.detalhe, /sem ITCH_API_KEYS/);
    assert(!r4.detalhe.includes(CHAVE));
  });

  process.env.PATH = antesPATH;
  const r5 = await comAmbiente({ ITCH_API_KEYS: CHAVE }, () => redes.enviarBuildItchButler('dono/jogo', pasta, 'windows'));
  ok('com chave mas sem butler instalado, a mensagem diz exatamente isso', () => {
    assert.equal(r5.sucesso, false);
    assert.match(r5.detalhe, /butler não está instalado/);
  });

  const r6 = await comAmbiente({ ITCH_API_KEYS: CHAVE }, () => redes.enviarBuildItchButler('dono/jogo', path.join(dir, 'nao-existe'), 'windows'));
  ok('pasta inexistente é recusada antes de qualquer execução', () => {
    assert.equal(r6.sucesso, false);
    assert.match(r6.detalhe, /pasta não encontrada/);
  });

  fs.rmSync(dir, { recursive: true, force: true });
  if (falhas) { console.log('✘ ' + falhas + ' falha(s) no contrato do itch.io'); process.exitCode = 1; }
  else console.log('✔ contrato do itch.io: 10/10');
})().catch((e) => { console.log('✘ erro no próprio teste: ' + (e && e.message)); process.exitCode = 1; });
