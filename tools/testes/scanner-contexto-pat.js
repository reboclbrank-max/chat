// Regressão do contexto `pat` (09/12): sem bordas, `pat` casava dentro de
// `path` e qualquer path.join com nome de arquivo longo virava achado.
// Com \bpat\b: falso positivo some; contextos legítimos continuam detectados;
// e o limite (meu_pat/pat_token) fica preso aqui como comportamento conhecido.
'use strict';
const assert = require('assert');
const { spawnSync } = require('child_process');
const fs = require('fs');
const os = require('os');
const path = require('path');

const SCANNER = path.resolve(__dirname, '..', 'scanner-credenciais.js');
const NOME_RELATORIO = 'relatorio-conteudo-por-alertas-engajamento-20261111T203000-9f3a1b2c4d5e6f7a8b9c.json';
const CHAVE = 'Qa8Sz2Ed3Rf5Tg7Yh9Uj1Ik3Ol5Pq7Ws9Er1Ty3Ui5Op7As9Df2Gh4Jk6';

function roda(linha) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'scan-pat-'));
  fs.mkdirSync(path.join(dir, 'tools'), { recursive: true });
  fs.writeFileSync(path.join(dir, 'tools/ferramenta-auxiliar.js'), linha + '\n');
  spawnSync('git', ['init', '-q'], { cwd: dir });
  spawnSync('git', ['add', '-A'], { cwd: dir });
  const env = { ...process.env };
  delete env.BLUESKY_APPPASS;
  delete env.GMAIL_CHAT_PASS;
  return spawnSync('node', [SCANNER], { cwd: dir, encoding: 'utf8', env, timeout: 60000 });
}

const casos = [];
function ok(nome, fn) { casos.push({ nome, fn }); }

ok('REGRESSÃO: nome de arquivo em path.join NÃO é achado (pat não casa em path)', () => {
  const r = roda(`const path = require('path');\nconst ARQ = path.join(__dirname, "${NOME_RELATORIO}");\nconsole.log(ARQ);`);
  assert.match(String(r.stdout), /0 credenciais/, 'falso positivo voltou: ' + String(r.stdout).slice(0, 200));
});

ok('contexto legítimo PAT solto ainda é detectado', () => {
  const r = roda(`// uso do PAT do GitHub nesta linha\nconst rotulo = "PAT";\nconst senha = "${CHAVE}";`);
  // pat aqui vem de `senha` — garante detecção com contexto na linha
  assert.match(String(r.stdout), /1 credenciais/);
});

ok('contexto PAT como palavra isolada na própria linha do valor', () => {
  const r = roda(`const PAT = "${CHAVE}";\nconsole.log(PAT);`);
  assert.match(String(r.stdout), /1 credenciais/, 'PAT solto deixou de contar como contexto: ' + String(r.stdout).slice(0, 200));
});

ok('credencial em nome de arquivo com contexto real continua ACHADA (nome não prova não-sensibilidade)', () => {
  const r = roda(`const path = require('path');\nconst chave_api = path.join(__dirname, "${CHAVE}");\nconsole.log(chave_api);`);
  assert.match(String(r.stdout), /1 credenciais/);
});

ok('LIMITE conhecido: meu_pat (sublinhado) não conta como contexto — preso como documentação', () => {
  const r = roda(`const meu_pat = "${CHAVE}";\nconsole.log(meu_pat);`);
  // com \b, `meu_pat` não casa: a linha não tem outro contexto → não achado.
  // Se isto um dia mudar (melhoria), o teste avisa para atualizar a nota.
  assert.match(String(r.stdout), /0 credenciais/,
    'comportamento do limite mudou — atualize a documentação em scanner-credenciais.js');
});

let falhas = 0;
for (const c of casos) {
  try { c.fn(); console.log('✔ ' + c.nome); }
  catch (e) { falhas++; console.log('✘ ' + c.nome + ' → ' + e.message.split('\n')[0]); }
}
console.log(`${casos.length - falhas}/${casos.length} casos do contexto pat passaram`);
process.exit(falhas ? 1 : 0);
