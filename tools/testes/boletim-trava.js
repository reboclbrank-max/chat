// Boletim — identidade de quem age e exclusividade real (ressalva do dono em 10/12).
//
// "`GITHUB_ACTIONS` não é uma trava por si só": o `concurrency` do workflow não protege o *script*.
// Qualquer outro workflow que chamasse `tools/boletim-de-falhas.js` teria `GITHUB_ACTIONS=true` e
// agiria fora do grupo `boletim-falhas`. Este contrato prende as três defesas que fecham isso:
//
//   1. identidade — só o workflow do boletim age (`GITHUB_WORKFLOW_REF` + job);
//   2. trava atômica — `refs/tags/trava-boletim` de nome FIXO (a segunda criação recebe 422),
//      com TTL, e **sem trava não age** (fail closed);
//   3. varredura do repositório — nenhum OUTRO workflow chama o script (protege o futuro).
'use strict';
const assert = require('assert');
const fs = require('fs');
const path = require('path');
const raiz = path.resolve(__dirname, '../..');
const ler = (p) => fs.readFileSync(path.join(raiz, p), 'utf8');

const { NOME_TRAVA, TTL_MIN, contextoPermitido, idadeMinutos, avaliarTrava } = require('../boletim-trava');

let certos = 0;
let falhas = 0;
function ok(nome, fn) {
  try { fn(); certos++; console.log('✔ ' + nome); } catch (e) { falhas++; console.error('✘ ' + nome + ' — ' + e.message); }
}

const envBoletim = {
  GITHUB_ACTIONS: 'true',
  GITHUB_WORKFLOW_REF: 'reboclbrank-max/chat/.github/workflows/boletim-de-falhas.yml@refs/heads/main',
  GITHUB_JOB: 'boletim'
};

// ── 1. identidade ───────────────────────────────────────────────────────────────────────────
ok('o workflow do boletim, no job certo, é o único contexto que age', () => {
  const v = contextoPermitido(envBoletim);
  assert.strictEqual(v.permitido, true, v.porque);
  assert.strictEqual(v.motivo, 'workflow-do-boletim');
});

ok('outro workflow que chame o script NÃO age (é o caso que o dono apontou)', () => {
  const v = contextoPermitido(Object.assign({}, envBoletim, {
    GITHUB_WORKFLOW_REF: 'reboclbrank-max/chat/.github/workflows/testes-rapidos.yml@refs/heads/main'
  }));
  assert.strictEqual(v.permitido, false);
  assert.strictEqual(v.motivo, 'fora-do-workflow-boletim');
  assert.match(v.porque, /testes-rapidos\.yml/);
  assert.match(v.porque, /boletim-falhas/, 'o motivo explica que sairia do grupo');
});

ok('sem identidade legível, ou com Actions mas sem o arquivo certo, também não age', () => {
  assert.strictEqual(contextoPermitido({ GITHUB_ACTIONS: 'true' }).motivo, 'fora-do-workflow-boletim');
  assert.match(contextoPermitido({ GITHUB_ACTIONS: 'true' }).porque, /identidade ausente/);
  assert.strictEqual(contextoPermitido({
    GITHUB_ACTIONS: 'true',
    GITHUB_WORKFLOW_REF: 'reboclbrank-max/chat/.github/workflows/boletim-de-falhas-copia.yml@refs/heads/main'
  }).permitido, false, 'nome parecido não basta: o sufixo .yml@ tem de casar');
});

ok('fora do Actions (rodada local) não age, e job inesperado tampouco', () => {
  assert.strictEqual(contextoPermitido({}).motivo, 'fora-do-actions');
  assert.strictEqual(contextoPermitido({ GITHUB_ACTIONS: 'false' }).motivo, 'fora-do-actions');
  assert.strictEqual(contextoPermitido(Object.assign({}, envBoletim, { GITHUB_JOB: 'outro' })).motivo, 'job-inesperado');
  assert.strictEqual(contextoPermitido(Object.assign({}, envBoletim, { GITHUB_JOB: '' })).permitido, true,
    'job vazio é aceito: o workflow tem um job só');
});

// ── 2. trava atômica com TTL ────────────────────────────────────────────────────────────────
const AGORA = new Date('2026-12-10T19:00:00Z');
const minutosAtras = (m) => new Date(AGORA.getTime() - m * 60000).toISOString();

ok('trava livre deixa agir; trava fresca bloqueia', () => {
  assert.strictEqual(avaliarTrava(false, null, AGORA).pode, true);
  const fresca = avaliarTrava(true, minutosAtras(2), AGORA);
  assert.strictEqual(fresca.pode, false);
  assert.match(fresca.porque, /em uso há 2 min/);
  assert.strictEqual(fresca.limpar, false, 'trava de outra rodada viva não pode ser apagada');
});

ok('trava órfã (rodada que morreu) tem TTL e é limpa antes de tomar', () => {
  const velha = avaliarTrava(true, minutosAtras(TTL_MIN + 1), AGORA);
  assert.strictEqual(velha.pode, true);
  assert.strictEqual(velha.limpar, true);
  assert.match(velha.porque, /trava velha/);
  assert.strictEqual(avaliarTrava(true, minutosAtras(TTL_MIN), AGORA).pode, true, 'no limite do TTL já libera');
});

ok('data ilegível libera (limpa), data no futuro bloqueia — lado seguro', () => {
  const semData = avaliarTrava(true, null, AGORA);
  assert.strictEqual(semData.pode, true);
  assert.strictEqual(semData.limpar, true);
  const futuro = avaliarTrava(true, new Date(AGORA.getTime() + 5 * 60000).toISOString(), AGORA);
  assert.strictEqual(futuro.pode, false);
  assert.match(futuro.porque, /futuro/);
});

ok('idadeMinutos não inventa idade com entrada ruim', () => {
  assert.strictEqual(idadeMinutos(null, AGORA), null);
  assert.strictEqual(idadeMinutos('não é data', AGORA), null);
  assert.strictEqual(idadeMinutos(minutosAtras(3), AGORA), 3);
});

// ── 3. integração: fail closed, solta sempre, e nada de outro caminho ──────────────────────
ok('o boletim usa a identidade (não `GITHUB_ACTIONS` cru) e a trava antes do POST', () => {
  const fonte = ler('tools/boletim-de-falhas.js');
  assert.match(fonte, /const CONTEXTO = contextoPermitido\(process\.env\)/);
  assert(!/process\.env\.GITHUB_ACTIONS === 'true'/.test(fonte), 'a decisão não pode ficar solta no arquivo');
  assert.match(fonte, /if \(!CONTEXTO\.permitido\)/);
  const iTrava = fonte.indexOf('trava = await TRAVA.tomar(TOKEN_TRAVA, NOSSA_RODADA)');
  const iPost = fonte.indexOf('/rerun');
  assert(iTrava > 0 && iPost > 0 && iTrava < iPost, 'a trava vem antes do POST de repetição');
  assert.match(fonte, /if \(!trava\.ok\)/, 'fail closed: sem trava, não age');
  assert.match(fonte, /trava-ocupada/);
  assert.match(fonte, /\} finally \{/, 'a trava tem de ser solta sempre');
  assert.match(fonte, /await TRAVA\.soltar\(TOKEN_TRAVA\)/, 'e solta com conferência de dono');
});

ok('a trava é referência de nome FIXO (atômica), com tag anotada, dono e TTL', () => {
  const fonte = ler('tools/boletim-de-falhas.js');
  assert.match(fonte, /ref: `refs\/tags\/\$\{nome\}`/, 'o nome da referência é fixo — é o que dá exclusividade');
  assert.match(fonte, /return \{ ok: r\.status === 201, status: r\.status \}/, 'conflito (422) significa que outra rodada ganhou');
  assert.match(fonte, /git\/tags`, 'POST'/, 'a tag anotada é criada pelo cliente do boletim');
  const mod = ler('tools/boletim-trava.js');
  assert.match(mod, /mensagem: marcarDono\(token, agora\(\), info\)/, 'a tag carrega o dono e a rodada dona');
  assert.match(mod, /run=' \+ \(rodada\.repo/, 'a rodada vai identificada (repo#id) — é a base da prova de orfandade');
  assert.match(mod, /const idade = idadeMinutos\(e\.criadaEm, agora\(\)\)/, 'dono só vale enquanto não vence');
  assert.strictEqual(NOME_TRAVA, 'trava-boletim');
  assert(TTL_MIN > 0 && TTL_MIN <= 60, 'TTL tem de ser curto e existir: ' + TTL_MIN);
});

ok('nenhum OUTRO workflow do repositório chama o boletim (o caminho paralelo não existe)', () => {
  const dir = path.join(raiz, '.github/workflows');
  const chamam = fs.readdirSync(dir).filter((f) => {
    if (!/\.ya?ml$/.test(f)) return false;
    return /boletim-de-falhas\.js/.test(ler('.github/workflows/' + f));
  });
  assert.deepStrictEqual(chamam, ['boletim-de-falhas.yml'],
    'só o workflow do boletim pode executar o script; achados: ' + chamam.join(', '));
});

ok('o vigia dispara o WORKFLOW (entra no grupo), não roda o script', () => {
  const vigia = ler('tools/vigia-casa.js');
  assert(!/boletim-de-falhas\.js/.test(vigia), 'o vigia não pode executar o script do boletim');
  assert.match(vigia, /tentaRecuperar\('boletim', 'Boletim \(24h\)', 'boletim-de-falhas\.yml'\)/);
});

console.log('\ncontrato da trava e da identidade: ' + certos + '/' + (certos + falhas));
process.exit(falhas ? 1 : 0);
