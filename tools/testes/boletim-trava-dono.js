// Trava com dono, sem retomada por TTL — a corrida que o dono apontou, em fixture.
//
// CENÁRIO EXATO (conferência final, 10/12): A confere a posse (`souDono` = true), é PAUSADA antes de
// agir, o TTL vence, B tenta assumir; depois A continua. O que se verifica são as duas pontas:
//   1. a REF — B não consegue tomar enquanto a rodada de A não terminou (prova pela API);
//   2. o PEDIDO de rerun — quem pede é só quem é dono naquele instante, e A vencida não pede.
//
// A API de refs **não** tem operação condicional ("apague se ainda for esta"), então a retomada por
// tempo foi retirada: trava de outra rodada só cai com PROVA de que a rodada dona terminou.
// A fixture implementa o "GitHub de mentira": refs com 422 em duplicata e runs com status controlado.
'use strict';
const assert = require('assert');
const fs = require('fs');
const path = require('path');
const raiz = path.resolve(__dirname, '../..');
const ler = (p) => fs.readFileSync(path.join(raiz, p), 'utf8');

const { criarGerenciador, donoComRodada, NOME_TRAVA, TTL_MIN } = require('../boletim-trava');

let certos = 0;
let falhas = 0;
const fila = [];
function ok(nome, fn) { fila.push([nome, fn]); }

// ── fixture ────────────────────────────────────────────────────────────────────────────────────
function criarFixture(inicioISO = '2026-12-10T19:00:00Z') {
  const relogio = { t: new Date(inicioISO) };
  const tags = new Map();
  const refs = new Map();
  const runs = new Map();          // "chat#1" -> { status, conclusion }
  const pedidos = [];              // pedidos de rerun: { quem, run }
  let seq = 0;
  const cliente = {
    async lerRef(nome) {
      if (!refs.has(nome)) return { existe: false };
      return { existe: true, tagSha: refs.get(nome) };
    },
    async lerTag(sha) {
      const t = tags.get(sha);
      return t ? { mensagem: t.mensagem, data: t.data } : { erro: 404 };
    },
    async criarTag({ mensagem, data }) {
      const sha = 'tag' + (++seq);
      tags.set(sha, { mensagem, data: new Date(data).toISOString() });
      return { sha };
    },
    async criarRef(nome, sha) {
      if (refs.has(nome)) return { ok: false, status: 422 };
      refs.set(nome, sha);
      return { ok: true, status: 201 };
    },
    async apagarRef(nome) {
      if (!refs.has(nome)) return { ok: true, status: 404 };
      refs.delete(nome);
      return { ok: true, status: 204 };
    },
    async estadoDoRun(repo, runId) {
      const r = runs.get(String(repo) + '#' + runId);
      return r ? { status: r.status, conclusion: r.conclusion } : { erro: 404 };
    },
  };
  return {
    relogio, refs, runs, pedidos, cliente,
    avancar(min) { relogio.t = new Date(relogio.t.getTime() + min * 60000); },
    gerente() { return criarGerenciador(cliente, { agora: () => relogio.t, ttlMin: TTL_MIN }); },
    donoDaRef() {
      if (!refs.has(NOME_TRAVA)) return null;
      return donoComRodada(tags.get(refs.get(NOME_TRAVA)).mensagem);
    },
    // reproduz o que o integrador faz: confere posse e, só então, pede a repetição
    async agir(gerente, token, quem, run) {
      const posse = await gerente.souDono(token);
      if (!posse.dono) { return { pediu: false, motivo: posse.motivo }; }
      pedidos.push({ quem, run });
      return { pediu: true, motivo: posse.motivo };
    },
  };
}

// ── 1. o cenário do dono: A pausada, TTL vencido, B tenta assumir ─────────────────────────────
ok('A confere a posse, é pausada, o TTL vence: B NÃO toma, e A não pede mais nada', async () => {
  const f = criarFixture();
  const g = f.gerente();
  f.runs.set('chat#100', { status: 'in_progress', conclusion: null });   // rodada A, viva
  const tomouA = await g.tomar('runA-1', { repo: 'chat', runId: 100 });
  assert.strictEqual(tomouA.ok, true, tomouA.motivo);

  // A confere a posse e É PAUSADA aqui
  const posseA = await g.souDono('runA-1');
  assert.strictEqual(posseA.dono, true, 'A é dona neste instante');

  // o tempo passa além do TTL, e B chega
  f.avancar(TTL_MIN + 1);
  const tomouB = await g.tomar('runB-1', { repo: 'chat', runId: 200 });
  assert.strictEqual(tomouB.ok, false, 'B não pode assumir: sem prova de que A parou');
  assert.strictEqual(tomouB.sinalizar, true, 'a trava órfã tem de ser sinalizada');
  assert.match(tomouB.motivo, /ainda está in_progress/);
  assert.strictEqual(f.donoDaRef().token, 'runA-1', 'a ref continua de A');

  // A acorda e continua: vencida, ela para (não pede) — e B nunca pediu
  const acaoA = await f.agir(g, 'runA-1', 'A', 48600000001);
  assert.strictEqual(acaoA.pediu, false, 'vencida, A não pede');
  assert.match(acaoA.motivo, /vencida/);
  const acaoB = await f.agir(g, 'runB-1b', 'B', 48600000002);
  assert.strictEqual(acaoB.pediu, false, 'B nem chegou a ser dona');
  assert.deepStrictEqual(f.pedidos, [], 'nenhum rerun pedido no cenário da pausa');
  assert.strictEqual((await g.soltar('runA-1')).ok, true);
  assert.strictEqual(f.refs.has(NOME_TRAVA), false, 'ref liberada por A no fim');
});

ok('dentro da validade, quem pede é a dona — e pede uma vez só', async () => {
  const f = criarFixture();
  const g = f.gerente();
  f.runs.set('chat#110', { status: 'in_progress', conclusion: null });
  assert.strictEqual((await g.tomar('runA-9', { repo: 'chat', runId: 110 })).ok, true);
  const um = await f.agir(g, 'runA-9', 'A', 48600000010);
  const dois = await f.agir(g, 'runA-9', 'A', 48600000010);
  assert.strictEqual(um.pediu, true);
  assert.strictEqual(dois.pediu, true, 'continua dona logo em seguida');
  assert.deepStrictEqual(f.pedidos.map((p) => p.quem), ['A', 'A']);
  const outro = await f.agir(g, 'runZ', 'Z', 48600000011);
  assert.strictEqual(outro.pediu, false, 'quem não é dono não pede');
});

ok('mas A vencida PARA de agir: depois do TTL ela não pede mais nada (e libera)', async () => {
  const f = criarFixture();
  const g = f.gerente();
  f.runs.set('chat#101', { status: 'in_progress', conclusion: null });
  assert.strictEqual((await g.tomar('runA-2', { repo: 'chat', runId: 101 })).ok, true);
  f.avancar(TTL_MIN + 1);
  const acao = await f.agir(g, 'runA-2', 'A', 48600000002);
  assert.strictEqual(acao.pediu, false);
  assert.match(acao.motivo, /vencida/);
  assert.deepStrictEqual(f.pedidos, [], 'nenhum pedido depois de vencida');
  assert.strictEqual((await g.soltar('runA-2')).ok, true);
});

// ── 2. recuperação de trava órfã: só com prova de que a rodada dona terminou ──────────────────
ok('trava órfã: B só assume depois de a rodada de A aparecer como completed', async () => {
  const f = criarFixture();
  const g = f.gerente();
  f.runs.set('chat#102', { status: 'in_progress', conclusion: null });
  assert.strictEqual((await g.tomar('runA-3', { repo: 'chat', runId: 102 })).ok, true);

  f.avancar(TTL_MIN + 30); // A morreu sem soltar
  const semProva = await g.tomar('runB-2', { repo: 'chat', runId: 300 });
  assert.strictEqual(semProva.ok, false, 'sem prova ninguém libera');

  f.runs.set('chat#102', { status: 'completed', conclusion: 'failure' }); // a API agora prova
  const comProva = await g.tomar('runB-2', { repo: 'chat', runId: 300 });
  assert.strictEqual(comProva.ok, true, comProva.motivo);
  assert.match(comProva.porque, /após liberar a anterior com prova/);
  assert.deepStrictEqual(f.donoDaRef(), { token: 'runB-2', repo: 'chat', runId: 300, desde: f.donoDaRef().desde });
});

ok('sem identificação de rodada na trava, ninguém libera e a órfã é sinalizada', async () => {
  const f = criarFixture();
  const g = f.gerente();
  // trava antiga, sem run= (formato anterior)
  const tag = await f.cliente.criarTag({ mensagem: 'trava do boletim · dono=antiga · desde=2026-12-10T18:00:00Z', data: f.relogio.t });
  await f.cliente.criarRef(NOME_TRAVA, tag.sha);
  f.avancar(120);
  const r = await g.tomar('runC', { repo: 'chat', runId: 400 });
  assert.strictEqual(r.ok, false);
  assert.strictEqual(r.sinalizar, true);
  assert.match(r.motivo, /sem identificação de rodada/);
});

ok('leitura da rodada dona falhando também bloqueia (não libero no escuro)', async () => {
  const f = criarFixture();
  const g = f.gerente();
  f.runs.set('chat#103', { status: 'in_progress', conclusion: null });
  assert.strictEqual((await g.tomar('runA-4', { repo: 'chat', runId: 103 })).ok, true);
  f.runs.delete('chat#103'); // API some com a rodada
  const r = await g.tomar('runB-3', { repo: 'chat', runId: 500 });
  assert.strictEqual(r.ok, false);
  assert.match(r.motivo, /não consegui ler a rodada dona/);
});

// ── 3. casos de borda que continuam valendo ────────────────────────────────────────────────────
ok('retomada na MESMA execução (outra tentativa) é permitida: tentativas não rodam juntas', async () => {
  const f = criarFixture();
  const g = f.gerente();
  f.runs.set('chat#104', { status: 'in_progress', conclusion: null });
  assert.strictEqual((await g.tomar('runA-5', { repo: 'chat', runId: 104 })).ok, true);
  const retomou = await g.tomar('runA-5b', { repo: 'chat', runId: 104 });
  assert.strictEqual(retomou.ok, true, retomou.motivo);
  assert.strictEqual(f.donoDaRef().token, 'runA-5b');
});

ok('duas tomadas simultâneas: exatamente uma vence', async () => {
  const f = criarFixture();
  const g = f.gerente();
  const [x, y] = await Promise.all([
    g.tomar('runX', { repo: 'chat', runId: 900 }),
    g.tomar('runY', { repo: 'chat', runId: 901 }),
  ]);
  assert.strictEqual([x, y].filter((r) => r.ok).length, 1);
});

ok('A não apaga trava de B e não age como B (dono conferido nas duas pontas)', async () => {
  const f = criarFixture();
  const g = f.gerente();
  f.runs.set('chat#105', { status: 'completed', conclusion: 'failure' });
  const tag = await f.cliente.criarTag({ mensagem: 'trava do boletim · dono=B · run=chat#105 · desde=2026-12-10T19:00:00Z', data: f.relogio.t });
  await f.cliente.criarRef(NOME_TRAVA, tag.sha);
  assert.strictEqual((await g.soltar('A')).ok, false);
  assert.strictEqual(f.refs.has(NOME_TRAVA), true);
  assert.strictEqual((await g.souDono('A')).dono, false);
});

// ── 4. estático: a retomada por TTL saiu do código ─────────────────────────────────────────────
ok('o módulo não tem mais retomada automática por TTL (a licença é a prova do run)', () => {
  const mod = ler('tools/boletim-trava.js');
  const corpo = mod.slice(mod.indexOf('function criarGerenciador'));
  assert(!/idade\s*>=\s*ttlMin/.test(corpo.split('async function souDono')[0]),
    'tomar() não pode mais liberar trava por idade');
  assert.match(corpo, /provaDeOrfa/);
  assert.match(corpo, /status === 'completed'/, 'a prova é o run dono concluído');
  const integrador = ler('tools/boletim-de-falhas.js');
  assert.match(integrador, /trava-orfa/, 'trava órfã tem de ser sinalizada no relatório');
  assert.match(integrador, /estadoDoRun/);
});

ok('o pedido de rerun vem imediatamente depois da conferência de posse', () => {
  const fonte = ler('tools/boletim-de-falhas.js');
  const iPosse = fonte.indexOf('await TRAVA.souDono(TOKEN_TRAVA)');
  const iReleitura = fonte.indexOf('await api(`/repos/${OWNER}/${a.repo}/actions/runs/${a.run_id}`)', iPosse);
  const iPost = fonte.indexOf('/rerun');
  assert(iPosse > 0 && iPost > 0 && iPosse < iPost);
  assert(iReleitura > iPosse && iReleitura < iPost, 'a releitura da run também fica depois da posse');
});

(async () => {
  for (const [nome, fn] of fila) {
    try { await fn(); certos++; console.log('✔ ' + nome); }
    catch (e) { falhas++; console.error('✘ ' + nome + ' — ' + e.message); }
  }
  console.log('\ncontrato da trava com dono (sem TTL de retomada): ' + certos + '/' + (certos + falhas));
  process.exit(falhas ? 1 : 0);
})();
