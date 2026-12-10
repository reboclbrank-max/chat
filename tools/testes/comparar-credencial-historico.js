// Contrato do comparador credencial × histórico (tools/comparar-credencial-historico.js).
//
// Tudo aqui usa valores FICTÍCIOS criados no próprio teste, em repositório temporário:
// nenhuma credencial real entra no teste, nenhuma é impressa e nada sai para a rede.
const assert = require('assert');
const fs = require('fs');
const os = require('os');
const path = require('path');
const { spawnSync } = require('child_process');

const SCRIPT = path.resolve(__dirname, '..', 'comparar-credencial-historico.js');
const FICTICIA = 'FICTICIO-teste-igualdade-9f3a';
const AUSENTE = 'FICTICIO-nunca-existiu-2b71';

function repoFicticio() {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'hist-cred-'));
  const git = (args) => spawnSync('git', args, { cwd: dir, encoding: 'utf8' });
  git(['init', '-q', '.']);
  git(['config', 'user.name', 'teste']);
  git(['config', 'user.email', 'teste@local']);
  fs.writeFileSync(path.join(dir, 'cfg.txt'), 'valor = "' + FICTICIA + '"\n');
  git(['add', '.']);
  git(['commit', '-qm', 'entra']);
  fs.writeFileSync(path.join(dir, 'cfg.txt'), 'valor = ""\n'); // sai da árvore, fica no histórico
  git(['commit', '-qam', 'sai']);
  return dir;
}

function roda(dir, valor, extra = []) {
  return spawnSync('node', [SCRIPT, 'CRED_FICTICIA', ...extra], {
    cwd: dir,
    encoding: 'utf8',
    env: Object.assign({}, process.env, valor === null ? {} : { CRED_FICTICIA: valor })
  });
}

const dir = repoFicticio();
let falhas = 0;
const ok = (nome, fn) => {
  try { fn(); console.log('✔ ' + nome); } catch (e) { falhas++; console.log('✘ ' + nome + ' → ' + e.message); }
};

ok('acha no histórico um valor que já saiu da árvore atual', () => {
  const r = roda(dir, FICTICIA);
  assert.equal(r.status, 0, 'código inesperado: ' + r.status + ' ' + r.stderr);
  assert.match(r.stdout, /aparece no histórico\? SIM/, 'não reconheceu o valor presente: ' + r.stdout);
});

ok('diz "não" para um valor que nunca existiu', () => {
  const r = roda(dir, AUSENTE);
  assert.equal(r.status, 0);
  assert.match(r.stdout, /aparece no histórico\? não/, 'falso positivo: ' + r.stdout);
});

ok('nunca imprime o valor comparado (nem parte dele)', () => {
  for (const valor of [FICTICIA, AUSENTE]) {
    const r = roda(dir, valor);
    const saida = r.stdout + r.stderr;
    assert(!saida.includes(valor), 'o valor apareceu na saída');
    assert(!saida.includes(valor.slice(0, 12)), 'um prefixo do valor apareceu na saída');
  }
});

ok('--falhar devolve 3 só quando encontra, e 0 quando não encontra', () => {
  assert.equal(roda(dir, FICTICIA, ['--falhar']).status, 3);
  assert.equal(roda(dir, AUSENTE, ['--falhar']).status, 0);
});

ok('sem credencial no ambiente não inventa resultado', () => {
  const r = roda(dir, null);
  assert.equal(r.status, 0);
  assert.match(r.stdout, /nenhuma variável utilizável/i, 'deveria declarar que nada foi comparado: ' + r.stdout);
});

ok('valor curto demais é ignorado em vez de gerar ruído', () => {
  const r = roda(dir, 'abc');
  assert.equal(r.status, 0);
  assert.match(r.stdout, /nenhuma variável utilizável/i, 'valor curto não deveria ser comparado: ' + r.stdout);
});

fs.rmSync(dir, { recursive: true, force: true });
if (falhas) { console.log('✘ ' + falhas + ' falha(s) no contrato do comparador'); process.exitCode = 1; }
else console.log('✔ contrato do comparador: 6/6');
