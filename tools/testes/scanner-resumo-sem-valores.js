// Correção09/12: o valor de uma credencial (fictícia, aqui) pode ser DETECTADO,
// mas nunca pode aparecer no stdout nem no relatório que vai para o step summary
// público do workflow. Preto: roda o scanner num repo temporário de verdade.
'use strict';
const assert = require('assert');
const { spawnSync } = require('child_process');
const fs = require('fs');
const os = require('os');
const path = require('path');

const SCANNER = path.resolve(__dirname, '..', 'scanner-credenciais.js');
const FICTICIA = 'Zq7Xw2Lm9Rt4Yb6Uv1Ic3Od5Sf8Hj0Ke2Np5Qa9Sd1Fg4Hk7Lz0Ry';

function repoTemp(arquivos) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'scan-resumo-'));
  for (const [nome, corpo] of Object.entries(arquivos)) {
    fs.mkdirSync(path.dirname(path.join(dir, nome)), { recursive: true });
    fs.writeFileSync(path.join(dir, nome), corpo);
  }
  spawnSync('git', ['init', '-q'], { cwd: dir });
  spawnSync('git', ['add', '-A'], { cwd: dir });
  return dir;
}

const casos = [];
function ok(nome, fn) { casos.push({ nome, fn }); }

ok('credencial fictícia é detectada (detecção preservada)', () => {
  const dir = repoTemp({
    'tools/ferramenta-auxiliar.js':
      `const senha = "${FICTICIA}";\nconsole.log(senha);\n`,
  });
  const env = { ...process.env };
  delete env.BLUESKY_APPPASS;
  delete env.GMAIL_CHAT_PASS;
  const r = spawnSync('node', [SCANNER], { cwd: dir, encoding: 'utf8', env, timeout: 60000 });
  assert.match(String(r.stdout) + String(r.stderr), /1 credenciais/,
    `esperava1 achado, veio: ${JSON.stringify(String(r.stdout).slice(0, 200))}`);
});

ok('valor fictício NUNCA aparece no stdout nem no relatório do resumo', () => {
  const dir = repoTemp({
    'tools/ferramenta-auxiliar.js':
      `const senha = "${FICTICIA}";\nconsole.log(senha);\n`,
  });
  const env = { ...process.env };
  delete env.BLUESKY_APPPASS;
  delete env.GMAIL_CHAT_PASS;
  const r = spawnSync('node', [SCANNER], { cwd: dir, encoding: 'utf8', env, timeout: 60000 });
  const rel = fs.readFileSync(path.join(dir, 'resultado-seguranca.md'), 'utf8');
  const tudo = String(r.stdout) + String(r.stderr) + rel;
  assert.ok(!tudo.includes(FICTICIA), 'valor vazou no stdout ou no relatório');
  // o relatório continua útil: arquivo:linha e hash presentes
  assert.match(rel, /Arquivo.*ferramenta-auxiliar\.js/);
  assert.match(rel, /SHA-256.*[0-9a-f]{16}/);
  // e nenhuma linha "Trecho" carrega o valor
  for (const linha of rel.split('\n')) {
    if (linha.includes('Trecho')) assert.ok(!linha.includes(FICTICIA));
  }
});

let falhas = 0;
for (const c of casos) {
  try { c.fn(); console.log('✔ ' + c.nome); }
  catch (e) { falhas++; console.log('✘ ' + c.nome + ' → ' + e.message.split('\n')[0]); }
}
console.log(`${casos.length - falhas}/${casos.length} casos do resumo sem valores passaram`);
process.exit(falhas ? 1 : 0);
