// Boletim de falhas observado pelo vigia — e a prova de que observar não vira rajada.
//
// CONTEXTO MEDIDO (10/12/2026): o `boletim-de-falhas.yml` tem `cron: '23 9 * * *'` e às 13:58Z não
// tinha nenhuma execução agendada (só dois `workflow_dispatch` de 09/12). Ninguém avisava: o vigia
// olhava e-mail, bateria, site, itch e redes — não o boletim. A autorização do dono para usar o
// vigia veio com três condições: (1) sem execução duplicada, (2) sem ciclo de dispatch, (3) sem
// permissão adicional.
//
// Este contrato prende exatamente essas três, e não a intenção:
//   1. a conta (`decidirBoletim`) só pede dispatch quando há atraso de verdade e quando o último
//      boletim não falhou;
//   2. o freio (24h) limita a UM dispatch por dia mesmo no pior caso, e uma execução que aparece
//      depois do dispatch zera o freio — simulado aqui em 48h de pulsos de 15 minutos;
//   3. estático: o `vigia.yml` não ganhou permissão nenhuma, o boletim não dispara workflow
//      nenhum (sem ciclo) e o vigia nunca se dispara a si mesmo.
'use strict';
const assert = require('assert');
const fs = require('fs');
const path = require('path');
const raiz = path.resolve(__dirname, '../..');
const ler = p => fs.readFileSync(path.join(raiz, p), 'utf8');

const { LIMITE_ATRASO_H, decidirBoletim } = require('../vigia-boletim');
const { INTERVALOS_RECUPERACAO_MS, recuperacaoPermitida, registraRecuperacao,
  limpaRecuperacao, registrosDeRecuperacao } = require('../vigia-estado');

let certos = 0;
let falhas = 0;
function ok(nome, fn) {
  try { fn(); certos++; console.log('✔ ' + nome); } catch (e) { falhas++; console.error('✘ ' + nome + ' — ' + e.message); }
}
const H = 3600000;
const BASE = Date.parse('2026-12-10T13:58:00Z');
const emHoras = (h, base = BASE) => new Date(base - h * H).toISOString();
const run = (h, extra = {}) => Object.assign(
  { created_at: emHoras(h), status: 'completed', conclusion: 'success' }, extra);

// ── 1. a conta ───────────────────────────────────────────────────────────────────────────────
ok('boletim de 2h atrás é saudável e NÃO pede dispatch', () => {
  const v = decidirBoletim([run(2)], BASE);
  assert.strictEqual(v.saudavel, true, v.detalhe);
  assert.strictEqual(v.recuperavel, false);
  assert.strictEqual(v.evidencia, 'boletim-recente');
});
ok('boletim de 30h atrás é atraso recuperável (uma janela diária + folga)', () => {
  const v = decidirBoletim([run(30)], BASE);
  assert.strictEqual(v.saudavel, false);
  assert.strictEqual(v.causa, 'boletim-atrasado');
  assert.strictEqual(v.recuperavel, true);
  assert.strictEqual(LIMITE_ATRASO_H, 26);
});
ok('o limite é respeitado na borda (26h não é atraso, 27h é)', () => {
  assert.strictEqual(decidirBoletim([run(26)], BASE).saudavel, true);
  assert.strictEqual(decidirBoletim([run(27)], BASE).saudavel, false);
});
ok('nunca rodou é recuperável (é o caso do boletim criado e nunca agendado)', () => {
  const v = decidirBoletim([], BASE);
  assert.strictEqual(v.causa, 'sem-execucao');
  assert.strictEqual(v.recuperavel, true);
});
ok('execução na fila ou rodando não é atraso — o dispatch JÁ foi atendido', () => {
  for (const estado of ['queued', 'in_progress', 'waiting']) {
    const v = decidirBoletim([run(0.2, { status: estado, conclusion: null })], BASE);
    assert.strictEqual(v.saudavel, true, estado);
    assert.strictEqual(v.evidencia, 'boletim-em-andamento');
  }
});
ok('boletim que FALHOU não é redisparado (nada de laço de dispatch vermelho)', () => {
  const v = decidirBoletim([run(3, { conclusion: 'failure' })], BASE);
  assert.strictEqual(v.saudavel, false);
  assert.strictEqual(v.causa, 'execucao-falhou');
  assert.strictEqual(v.recuperavel, false);
});
ok('API indisponível não vira dispatch', () => {
  const v = decidirBoletim(null, BASE);
  assert.strictEqual(v.causa, 'api-indisponivel');
  assert.strictEqual(v.recuperavel, false);
});
ok('a execução mais recente manda, não a primeira da lista', () => {
  const v = decidirBoletim([run(40), run(1), run(20)], BASE);
  assert.strictEqual(v.saudavel, true, v.detalhe);
  assert.match(v.detalhe, /1\.0h/);
});

// ── 2. o freio ───────────────────────────────────────────────────────────────────────────────
ok('o freio do boletim existe e é de 24h', () => {
  assert.strictEqual(INTERVALOS_RECUPERACAO_MS.boletim, 24 * H);
});
ok('um dispatch por dia: liberado, registrado, bloqueado, liberado de novo em 24h', () => {
  assert.strictEqual(recuperacaoPermitida({}, 'boletim', BASE), true);
  const r = registraRecuperacao({}, 'boletim', BASE);
  assert.strictEqual(recuperacaoPermitida(r, 'boletim', BASE + 23 * H), false);
  assert.strictEqual(recuperacaoPermitida(r, 'boletim', BASE + 24 * H), true);
  assert.strictEqual(registrosDeRecuperacao(r).boletim.ultima_tentativa_em,
    new Date(BASE).toISOString());
});
ok('o freio do boletim não interfere no do e-mail nem no da bateria', () => {
  const r = registraRecuperacao(registraRecuperacao({}, 'boletim', BASE), 'email', BASE);
  const semBoletim = limpaRecuperacao(r, 'boletim');
  assert.strictEqual(semBoletim.email.ultima_tentativa_em, new Date(BASE).toISOString());
  assert.strictEqual(semBoletim.boletim, undefined);
});

// ── 3. simulação: 48h de pulsos de 15 minutos ───────────────────────────────────────────────
function simular({ ultimoHa, materializa, horas = 48, cron = false }) {
  const passo = 15 * 60 * 1000;
  let agora = BASE;
  let recuperacoes = {};
  const runs = [run(ultimoHa)];
  let despachos = [];
  let despachadoEm = null;
  // O cron entrega uma execução por dia às 09:23Z. Modelar isso é o que separa "o boletim está
  // em dia" de "a última execução envelheceu enquanto eu olhava".
  let cronEm = Date.UTC(2026, 11, 11, 9, 23, 0);
  for (let i = 0; i < (horas * 60) / 15; i++) {
    agora += passo;
    if (cron && agora >= cronEm) {
      runs.unshift({ created_at: new Date(cronEm).toISOString(), status: 'completed', conclusion: 'success' });
      cronEm += 24 * H;
    }
    // o dispatch de verdade vira execução em ~2 minutos — é o que o GitHub faz
    if (despachadoEm !== null && materializa && agora - despachadoEm >= 2 * 60 * 1000) {
      runs.unshift({ created_at: new Date(despachadoEm + 2 * 60 * 1000).toISOString(),
        status: 'completed', conclusion: 'success' });
      despachadoEm = null;
    }
    const v = decidirBoletim(runs, agora);
    if (v.saudavel) {
      recuperacoes = limpaRecuperacao(recuperacoes, 'boletim');
    } else if (v.recuperavel && recuperacaoPermitida(recuperacoes, 'boletim', agora)) {
      despachos.push(agora);
      recuperacoes = registraRecuperacao(recuperacoes, 'boletim', agora);
      despachadoEm = agora;
    }
  }
  return despachos;
}
const intervalos = ds => ds.slice(1).map((d, i) => (d - ds[i]) / H);

ok('48h com o boletim atrasado: no máximo 2 dispatches, nunca dois no mesmo dia', () => {
  const ds = simular({ ultimoHa: 30, materializa: true });
  assert(ds.length >= 1 && ds.length <= 2, 'dispatches: ' + ds.length);
  for (const gap of intervalos(ds)) assert(gap >= 24, 'intervalo curto: ' + gap.toFixed(1) + 'h');
});
ok('execução que aparece depois do dispatch ZERA o freio e não gera repetição', () => {
  const ds = simular({ ultimoHa: 30, materializa: true, horas: 20 });
  assert.strictEqual(ds.length, 1, 'esperava 1 dispatch em 20h, vieram ' + ds.length);
});
ok('pior caso (dispatch nunca materializa): ainda no máximo 1 por dia, sem rajada', () => {
  const ds = simular({ ultimoHa: 30, materializa: false, horas: 48 });
  assert(ds.length <= 2, 'dispatches: ' + ds.length);
  for (const gap of intervalos(ds)) assert(gap >= 24, 'intervalo curto: ' + gap.toFixed(1) + 'h');
});
ok('com o cron entregando todo dia, 48h não geram dispatch nenhum', () => {
  assert.strictEqual(simular({ ultimoHa: 1, materializa: true, cron: true }).length, 0);
});
ok('sem cron entregando (o defeito de 10/12), o vigia entra UMA vez — não 96', () => {
  const ds = simular({ ultimoHa: 30, materializa: true, cron: false, horas: 24 });
  assert.strictEqual(ds.length, 1, 'dispatches em 24h: ' + ds.length);
});

// ── 4. estático: permissão, ciclo e autodisparo ─────────────────────────────────────────────
const vigia = ler('.github/workflows/vigia.yml');
const boletim = ler('.github/workflows/boletim-de-falhas.yml');
const fonte = ler('tools/vigia-casa.js');

ok('o `vigia.yml` não ganhou permissão nenhuma (só contents e actions de escrita)', () => {
  const bloco = vigia.slice(vigia.indexOf('permissions:'), vigia.indexOf('concurrency:'));
  const chaves = (bloco.match(/^\s{2}([a-z-]+):/gm) || []).map(l => l.trim().split(':')[0]);
  assert.deepStrictEqual(chaves.sort(), ['actions', 'contents'], chaves.join(','));
  assert.match(bloco, /actions: write/);
  assert.match(bloco, /contents: write/);
});
ok('o boletim NÃO dispara workflow nenhum (não existe ciclo)', () => {
  assert(!/dispatches/.test(boletim), 'boletim chamando /dispatches');
  assert(!/gh workflow run/.test(boletim), 'boletim chamando gh workflow run');
  assert(!/workflow_dispatch[\s\S]{0,200}\bvigia\.yml\b/.test(boletim), 'boletim referenciando o vigia');
});
ok('o boletim continua single-flight (concurrency própria, sem cancelar a anterior)', () => {
  assert.match(boletim, /concurrency:\n\s+group: boletim-falhas\n\s+cancel-in-progress: false/);
});
ok('o vigia só dispara e-mail, bateria e boletim — nunca a si mesmo', () => {
  const alvos = Array.from(fonte.matchAll(/tentaRecuperar\('[a-z]+', '[^']+', '([^']+)'\)/g)).map(m => m[1]);
  // `email.yml` aparece duas vezes de propósito: turno e caixa compartilham a mesma família/freio.
  assert.deepStrictEqual(alvos.sort(),
    ['boletim-de-falhas.yml', 'email.yml', 'email.yml', 'evolucao.yml'], alvos.join(','));
  assert(!alvos.includes('vigia.yml'), 'o vigia se dispararia: laço infinito');
});
ok('a sonda do boletim existe, usa o freio e não publica nada', () => {
  assert.match(fonte, /boletim-de-falhas\.yml\/runs\?per_page=5/);
  assert.match(fonte, /itens\.push\(await verifica\('Boletim de falhas'/);
  assert.match(fonte, /tentaRecuperar\('boletim', 'Boletim \(24h\)', 'boletim-de-falhas\.yml'\)/);
  assert.match(fonte, /if \(bo && bo\.ok\) recuperacoes = limpaRecuperacao\(recuperacoes, 'boletim'\)/);
  const trecho = fonte.slice(fonte.indexOf("itens.push(await verifica('Boletim de falhas'"),
    fonte.indexOf("for (const par of [['itch Ceifalume'"));
  assert(!/fetch\(|api\.github\.com/.test(trecho), 'a sonda do boletim não deve falar com a rede além da leitura já feita');
});

console.log('\ncontrato do boletim no vigia: ' + certos + '/' + (certos + falhas));
process.exit(falhas ? 1 : 0);
