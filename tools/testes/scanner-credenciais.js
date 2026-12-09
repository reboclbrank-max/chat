// Teste preto do scanner de credenciais (09/12/2026): um nome de arquivo de
// relatório em path.join não pode virar achado (o contexto 'pat' veio do word
// 'path'); uma credencial real — inclusive escrita como nome de arquivo —
// precisa continuar sendo achada; e o valor nunca pode aparecer na saída.
'use strict';
const assert = require('assert');
const { spawnSync } = require('child_process');
const fs = require('fs');
const os = require('os');
const path = require('path');

const SCANNER = path.resolve(__dirname, '..', 'scanner-credenciais.js');

function repoTemp(arquivos) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'scan-teste-'));
  for (const [nome, corpo] of Object.entries(arquivos)) {
    fs.mkdirSync(path.dirname(path.join(dir, nome)), { recursive: true });
    fs.writeFileSync(path.join(dir, nome), corpo);
  }
  spawnSync('git', ['init', '-q'], { cwd: dir });
  spawnSync('git', ['add', '-A'], { cwd: dir });
  return dir;
}

function roda(dir) {
  const env = { ...process.env };
  delete env.BLUESKY_APPPASS;
  delete env.GMAIL_CHAT_PASS;
  return spawnSync('node', [SCANNER], { cwd: dir, encoding: 'utf8', env, timeout: 60000 });
}

const casos = [];
function ok(nome, fn) { casos.push({ nome, fn }); }

// Arquivo de relatório do marketing: run alfanumérico longo em path.join.
// Sem o fix, o 'pat' de 'path' satisfazia o contexto e o nome virava achado.
const NOME_RELATORIO = 'relatorio-conteudo-por-alertas-engajamento-20261111T203000-9f3a1b2c4d5e6f7a8b9c.json';

ok('nome de arquivo de relatório em path.join NÃO vira achado', () => {
  const dir = repoTemp({
    'tools/ferramenta-auxiliar.js':
      "const path = require('path');\n" +
      "const MARKETING_DIR = path.join(__dirname, '..', 'posts', 'marketing');\n" +
      `const ARQ = path.join(MARKETING_DIR, "${NOME_RELATORIO}");\n` +
      'console.log(ARQ);\n',
  });
  const r = roda(dir);
  assert.notEqual(r.status, null, 'scanner deve executar');
  assert.match(String(r.stdout) + String(r.stderr), /0 credenciais/,
    `esperava0 achados, veio: status=${r.status} out=${JSON.stringify(r.stdout)} err=${JSON.stringify(r.stderr)}`);
});

// Credencial genérica aparecendo COMO nome de arquivo, mas com contexto real
// de credencial na linha (chave_api) — precisa continuar sendo detectada.
const SEGRENDA_GENERICA = 'K7mP2qR9sT4vW8xY1zA3bC6dE5fG0hJ4nL9wQ2uE7iO3yT6aS8dF0gH1jK4';
ok('credencial genérica como nome de arquivo com contexto real é ACHADA', () => {
  const dir = repoTemp({
    'tools/ferramenta-auxiliar.js':
      "const path = require('path');\n" +
      `const chave_api = path.join(__dirname, "${SEGRENDA_GENERICA}");\n` +
      'console.log(chave_api);\n',
  });
  const r = roda(dir);
  assert.match(String(r.stdout) + String(r.stderr), /1 credenciais/,
    `esperava1 achado, veio: status=${r.status} out=${JSON.stringify(r.stdout)} err=${JSON.stringify(r.stderr)}`);
});

// Padrão específico (GitHub PAT) como nome de arquivo: detectado mesmo sem
// nenhum contexto de credencial na linha.
const SEGRENDA_GHP = 'ghp_' + 'A1b2C3d4E5f6G7h8I9j0K1l2M3n4P5q6R7s8';
ok('PAT do GitHub como nome de arquivo é ACHADO sem depender de contexto', () => {
  const dir = repoTemp({
    'tools/ferramenta-auxiliar.js':
      "const fs = require('fs');\n" +
      `fs.writeFileSync(__dirname + "/${SEGRENDA_GHP}.txt", "x");\n`,
  });
  const r = roda(dir);
  assert.match(String(r.stdout) + String(r.stderr), /1 credenciais/,
    `esperava1 achado, veio: status=${r.status} out=${JSON.stringify(r.stdout)} err=${JSON.stringify(r.stderr)}`);
});

// Regra1 do scanner: nunca loga o valor — nem stdout nem relatório.
ok('valor da credencial nunca aparece na saída nem no relatório', () => {
  const dir = repoTemp({
    'tools/ferramenta-auxiliar.js':
      `const senha = "${SEGRENDA_GENERICA}";\nconsole.log(senha);\n`,
  });
  const r = roda(dir);
  const rel = fs.readFileSync(path.join(dir, 'resultado-seguranca.md'), 'utf8');
  const tudo = String(r.stdout) + String(r.stderr) + rel;
  assert.match(tudo, /1 credenciais/);
  assert.ok(!tudo.includes(SEGRENDA_GENERICA), 'valor vazou na saída');
});

let falhas = 0;
for (const c of casos) {
  try { c.fn(); console.log('✔ ' + c.nome); }
  catch (e) { falhas++; console.log('✘ ' + c.nome + ' → ' + e.message.split('\n')[0]); }
}
console.log(`${casos.length - falhas}/${casos.length} casos do scanner passaram`);
process.exit(falhas ? 1 : 0);
