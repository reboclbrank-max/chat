// Trava com DONO — o cenário que o dono pediu, em fixture, sem tocar em produção.
//
//   A toma a trava → demora → TTL vence → B limpa e toma outra → A termina.
//
// O que este contrato exige de A, no fim:
//   1. A **não** apaga a trava de B (o `DELETE` antigo, cego, apagava);
//   2. A **não** repete a run depois de vencida (`souDono` falso);
//   3. a trava de B continua válida para B;
//   4. recuperação de trava órfã: quem chega depois limpa a vencida e toma — e avisa que limpou.
//
// A fixture implementa a única coisa que o GitHub garante aqui: **criar referência com nome já
// existente falha** (422). Todo o resto — dono, validade, limpeza — é decidido pelo módulo. É por
// isso que a exclusividade não é declarada pela criação atômica sozinha: ela sozinha não diz de quem
// é a trava, nem por quanto tempo, nem quem pode apagá-la.
'use strict';
const assert = require('assert');
const fs = require('fs');
const path = require('path');
const raiz = path.resolve(__dirname, '../..');
const ler = (p) => fs.readFileSync(path.join(raiz, p), 'utf8');

const { criarGerenciador, donoDaMensagem, NOME_TRAVA, TTL_MIN } = require('../boletim-trava');

let certos = 0;
let falhas = 0;
const fila = [];
function ok(nome, fn) { fila.push([nome, fn]); }

// ── fixture: "GitHub de mentira" com refs, tags anotadas e relógio controlado ──────────────────
function criarFixture(inicioISO = '2026-12-10T19:00:00Z') {
  let relogio = new Date(inicioISO);
  const tags = new Map(); // sha -> {mensagem, data}
  const refs = new Map(); // nome -> tagSha
  let seq = 0;
  return {
    avancar(min) { relogio = new Date(relogio.getTime() + min * 60000); },
    naAgora() { return new Date(relogio); },
    refs,
    cliente: {
      async lerRef(nome) {
        if (!refs.has(nome)) return { existe: false };
        return { existe: true, tagSha: refs.get(nome) };
      },
      async lerTag(sha) {
        const t = tags.get(sha);
        if (!t) return { erro: 404 };
        return { mensagem: t.mensagem, data: t.data };
      },
      async criarTag({ mensagem, data }) {
        const sha = 'tag' + (++seq);
        tags.set(sha, { mensagem, data: new Date(data).toISOString() });
        return { sha };
      },
      async criarRef(nome, sha) {
        if (refs.has(nome)) return { ok: false, status: 422 }; // única garantia do GitHub
        refs.set(nome, sha);
        return { ok: true, status: 201 };
      },
      async apagarRef(nome) {
        if (!refs.has(nome)) return { ok: true, status: 404 };
        refs.delete(nome);
        return { ok: true, status: 204 };
      },
    },
  };
}

async function cenarioAB() {
  const f = criarFixture();
  const g = criarGerente(f);
  const A = g('A'), B = g('B');

  const tA = await A.tomar('runA');
  assert.strictEqual(tA.ok, true, 'A deveria tomar a trava: ' + tA.motivo);
  assert.strictEqual(donoDaMensagem((await f.cliente.lerTag(f.refs.get(NOME_TRAVA))).mensagem), 'runA');

  // A demora mais que o TTL (rodada travada, runner lento, o que for)
  f.avancar(TTL_MIN + 1);
  assert.strictEqual((await A.souDono('runA')).dono, false, 'A vencida não pode se achar dona');

  // B chega depois: limpa a vencida e toma outra
  const tB = await B.tomar('runB');
  assert.strictEqual(tB.ok, true, 'B deveria assumir a trava vencida: ' + tB.motivo);
  assert.match(tB.porque, /vencida/);

  // 1. A termina e tenta soltar: NÃO pode apagar a trava de B
  const soltou = await A.soltar('runA');
  assert.strictEqual(soltou.ok, false, 'A não pode liberar trava alheia');
  assert.match(soltou.motivo, /de outra rodada/);
  assert.strictEqual(f.refs.has(NOME_TRAVA), true, 'a trava de B tem de continuar viva');
  assert.strictEqual(donoDaMensagem((await f.cliente.lerTag(f.refs.get(NOME_TRAVA))).mensagem), 'runB');

  // 2. A não age depois de vencida, e B segue dona
  assert.strictEqual((await A.souDono('runA')).dono, false);
  assert.strictEqual((await B.souDono('runB')).dono, true, 'B acabou de tomar: é dona');

  // 3. B solta normalmente
  const fimB = await B.soltar('runB');
  assert.strictEqual(fimB.ok, true, fimB.motivo);
  assert.strictEqual(f.refs.has(NOME_TRAVA), false);

  return f;
}

function criarGerente(f) {
  return (token) => criarGerenciador(f.cliente, { agora: () => f.naAgora() });
}

ok('A/B: B assume a trava vencida; A não apaga a trava de B nem age vencida', async () => {
  await cenarioAB();
});

ok('trava órfã (rodada que morreu) é limpa por quem chega depois, com aviso', async () => {
  const f = criarFixture();
  const g = criarGerente(f);
  const morta = g('morta');
  assert.strictEqual((await morta.tomar('runMorta')).ok, true);
  f.avancar(TTL_MIN + 5); // a rodada morreu; ninguém soltou
  const nova = await g('nova').tomar('runNova');
  assert.strictEqual(nova.ok, true);
  assert.match(nova.porque, /vencida limpa e tomada/);
  assert.strictEqual(donoDaMensagem((await f.cliente.lerTag(f.refs.get(NOME_TRAVA))).mensagem), 'runNova');
});

ok('duas tomadas ao mesmo tempo: uma ganha, a outra falha fechada', async () => {
  const f = criarFixture();
  const g = criarGerente(f);
  const [x, y] = await Promise.all([g('X').tomar('runX'), g('Y').tomar('runY')]);
  const okCount = [x, y].filter((r) => r.ok).length;
  assert.strictEqual(okCount, 1, 'exatamente uma tomada pode vencer');
  const perdedor = [x, y].find((r) => !r.ok);
  assert.match(perdedor.motivo, /outra rodada tomou|não é mais a minha/);
});

ok('se a ref aponta para outra tag logo depois de tomar, ele não age (falha fechado)', async () => {
  const f = criarFixture();
  const original = f.cliente.criarRef.bind(f.cliente);
  f.cliente.criarRef = async (nome, sha) => { const r = await original(nome, sha); f.refs.set(nome, 'tagIntrusa'); return r; };
  const r = await criarGerenciador(f.cliente, { agora: () => f.naAgora() }).tomar('runZ');
  assert.strictEqual(r.ok, false);
  assert.match(r.motivo, /não é mais a minha/);
});

ok('leitura da trava falhando = não age e não apaga nada', async () => {
  const falho = { lerRef: async () => ({ erro: 500 }), lerTag: async () => ({ erro: 500 }),
    criarTag: async () => ({ sha: 'x' }), criarRef: async () => ({ ok: true }), apagarRef: async () => ({ ok: true }) };
  const g = criarGerenciador(falho, { agora: () => new Date() });
  assert.strictEqual((await g.tomar('t')).ok, false);
  assert.strictEqual((await g.souDono('t')).dono, false);
  assert.strictEqual((await g.soltar('t')).ok, false);
});

ok('o dono é lido da mensagem da tag, com token explícito', async () => {
  assert.strictEqual(donoDaMensagem('trava do boletim · dono=run42-abc · desde=2026-12-10T19:00:00Z'), 'run42-abc');
  assert.strictEqual(donoDaMensagem('sem marca nenhuma'), null);
  assert.strictEqual(donoDaMensagem(''), null);
  assert.strictEqual(donoDaMensagem(null), null);
});

ok('o integrador confere dono antes de CADA repetição e solta com conferência', async () => {
  const fonte = ler('tools/boletim-de-falhas.js');
  const iPosse = fonte.indexOf('await TRAVA.souDono(TOKEN_TRAVA)');
  const iPost = fonte.indexOf('/rerun');
  assert(iPosse > 0 && iPost > 0 && iPosse < iPost, 'souDono tem de vir antes do POST');
  assert.match(fonte, /trava-perdida/);
  assert.match(fonte, /await TRAVA\.soltar\(TOKEN_TRAVA\)/);
  assert(!/git\/refs\/tags\/\$\{NOME_TRAVA\}`, 'DELETE'/.test(fonte.split('const clienteRefs')[0]),
    'não pode haver DELETE cego de trava fora do cliente');
});

ok('o módulo continua puro (sem rede, sem disco, sem console)', async () => {
  const fonte = ler('tools/boletim-trava.js').replace(/^\/\/.*$/gm, '');
  for (const proibido of ['fetch(', 'https://', 'console.', "require('fs')", 'process.env']) {
    assert(!fonte.includes(proibido), 'não pode conter: ' + proibido);
  }
});

(async () => {
  for (const [nome, fn] of fila) {
    try { await fn(); certos++; console.log('✔ ' + nome); }
    catch (e) { falhas++; console.error('✘ ' + nome + ' — ' + e.message); }
  }
  console.log('\ncontrato da trava com dono: ' + certos + '/' + (certos + falhas));
  process.exit(falhas ? 1 : 0);
})();
