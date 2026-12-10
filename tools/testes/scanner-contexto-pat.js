// Regressão do contexto `pat` (09/12 v2): a regra é lookarounds sem letras
// nos dois lados — `meu_pat`, `pat_token` e `PAT` contam como contexto;
// `path` (path.join) e `capture` não. E nenhum valor pode aparecer na saída.
'use strict';
const assert = require('assert');
const { spawnSync } = require('child_process');
const fs = require('fs');
const os = require('os');
const path = require('path');

const SCANNER = path.resolve(__dirname, '..', 'scanner-credenciais.js');
const NOME_RELATORIO = 'relatorio-conteudo-por-alertas-engajamento-20261111T203000-9f3a1b2c4d5e6f7a8b9c.json';
const CHAVE = 'Qa8Sz2Ed3Rf5Tg7Yh9Uj1Ik3Ol5Pq7Ws9Er1Ty3Ui5Op7As9Df2Gh4Jk6';

function roda(corpo) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'scan-pat-'));
  fs.mkdirSync(path.join(dir, 'tools'), { recursive: true });
  fs.writeFileSync(path.join(dir, 'tools/ferramenta-auxiliar.js'), corpo);
  spawnSync('git', ['init', '-q'], { cwd: dir });
  spawnSync('git', ['add', '-A'], { cwd: dir });
  const env = { ...process.env };
  delete env.BLUESKY_APPPASS;
  delete env.GMAIL_CHAT_PASS;
  const r = spawnSync('node', [SCANNER], { cwd: dir, encoding: 'utf8', env, timeout: 60000 });
  const rel = fs.existsSync(path.join(dir, 'resultado-seguranca.md'))
    ? fs.readFileSync(path.join(dir, 'resultado-seguranca.md'), 'utf8') : '';
  return { stdout: String(r.stdout) + String(r.stderr), rel, dir };
}

const casos = [];
function ok(nome, fn) { casos.push({ nome, fn }); }

// ——— NEGATIVOS: não podem virar achado ———
ok('NEGATIVO: path.join com nome de arquivo longo NÃO é achado', () => {
  const r = roda(`const path = require('path');\nconst ARQ = path.join(__dirname, "${NOME_RELATORIO}");\nconsole.log(ARQ);\n`);
  assert.match(r.stdout, /0 credenciais/, 'falso positivo voltou');
});
ok('NEGATIVO: identificador `capture` com valor longo NÃO usa pat como contexto', () => {
  const r = roda(`const capture = "${CHAVE}";\nconsole.log(capture);\n`);
  assert.match(r.stdout, /0 credenciais/, 'capture não deve casar pat');
});

// ——— POSITIVOS: contextos com pat precisam continuar detectando ———
ok('POSITIVO: meu_pat conta como contexto', () => {
  const r = roda(`const meu_pat = "${CHAVE}";\nconsole.log(meu_pat);\n`);
  assert.match(r.stdout, /1 credenciais/, 'meu_pat deixou de contar: ' + r.stdout.slice(0, 160));
});
ok('POSITIVO: pat_token conta como contexto', () => {
  const r = roda(`const pat_token = "${CHAVE}";\nconsole.log(pat_token);\n`);
  assert.match(r.stdout, /1 credenciais/, 'pat_token deixou de contar: ' + r.stdout.slice(0, 160));
});
ok('POSITIVO: PAT solto na linha do valor é detectado', () => {
  const r = roda(`const PAT = "${CHAVE}";\nconsole.log(PAT);\n`);
  assert.match(r.stdout, /1 credenciais/);
});
ok('POSITIVO: credencial em nome de arquivo com contexto real é achada', () => {
  const r = roda(`const path = require('path');\nconst chave_api = path.join(__dirname, "${CHAVE}");\nconsole.log(chave_api);\n`);
  assert.match(r.stdout, /1 credenciais/);
});

// ——— RESUMO: nenhum valor pode aparecer em nenhum caso ———
ok('RESUMO: em TODOS os positivos o valor fica fora do stdout e do relatório', () => {
  for (const corpo of [
    `const meu_pat = "${CHAVE}";\nconsole.log(meu_pat);\n`,
    `const pat_token = "${CHAVE}";\nconsole.log(pat_token);\n`,
    `const PAT = "${CHAVE}";\nconsole.log(PAT);\n`,
    `const senha = "${CHAVE}";\nconsole.log(senha);\n`,
  ]) {
    const r = roda(corpo);
    assert.match(r.stdout, /1 credenciais/, 'deveria detectar');
    assert.ok(!r.stdout.includes(CHAVE), 'valor vazou no stdout');
    assert.ok(!r.rel.includes(CHAVE), 'valor vazou no relatório do resumo');
  }
});

let falhas = 0;
for (const c of casos) {
  try { c.fn(); console.log('✔ ' + c.nome); }
  catch (e) { falhas++; console.log('✘ ' + c.nome + ' → ' + e.message.split('\n')[0]); }
}
console.log(`${casos.length - falhas}/${casos.length} casos do contexto pat v2 passaram`);
process.exit(falhas ? 1 : 0);
