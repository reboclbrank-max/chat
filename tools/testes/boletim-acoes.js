// Boletim de falhas → AÇÃO: o que o chat decide sozinho e o que ele se recusa a fazer sozinho.
//
// CONTEXTO MEDIDO (10/12/2026): o boletim diário listava as runs vermelhas com nome, id, hora e
// link — e parava aí. Transformar isso em ação exigiu uma decisão fechada, e o risco de errar a
// mão é alto: repetir uma run que reprovou conteúdo esconde o defeito e deixa a automação verde
// sem conserto. Este contrato prende as regras, não a intenção:
//   1. só infraestrutura (checkout/setup) é repetida sozinha, e só na primeira tentativa;
//   2. conteúdo vermelho, estado a meio caminho e cancelamento NUNCA são repetidos;
//   3. sem os passos da execução não há decisão no chute;
//   4. o dossiê é montado com campos da API (repo, workflow, run, tentativa, passo, job, URL) —
//      nada de recorte de log/stderr, que é conteúdo arbitrário;
//   5. existe teto (3) por rodada, e o integrador só age fora do modo seco;
//   6. AUDITORIA 10/12: "repetição pedida" não é "corrigido" — o módulo só autoriza; o desfecho é
//      conferido à parte (`boletim-estado.js`) e só vira resolvido com a tentativa nova VERDE;
//   7. AUDITORIA 10/12: só workflow de VALIDAÇÃO (`PERMITIDOS`) é repetido, e só se nenhum passo
//      fora da infraestrutura tiver executado em nenhum job — falha no checkout de um job não prova
//      que os outros não fizeram efeito.
'use strict';
const assert = require('assert');
const fs = require('fs');
const path = require('path');
const raiz = path.resolve(__dirname, '../..');
const ler = p => fs.readFileSync(path.join(raiz, p), 'utf8');

const { CATEGORIAS, TETO_ACOES, PERMITIDOS, primeiroPassoFalho, decidir, dossie, planejarAcoes,
  podeRepetir, deveAgirAgora, rascunho } = require('../boletim-acoes');

let certos = 0;
let falhas = 0;
function ok(nome, fn) {
  try { fn(); certos++; console.log('✔ ' + nome); } catch (e) { falhas++; console.error('✘ ' + nome + ' — ' + e.message); }
}

// ── dados de apoio, no formato que a API devolve ──────────────────────────────────────────────
const runFalho = (extra = {}) => Object.assign({
  id: 48575379204, name: 'conferir-tudo', conclusion: 'failure', run_attempt: 1,
  path: '.github/workflows/conferir-tudo.yml',
  status: 'completed', html_url: 'https://github.com/reboclbrank-max/site/actions/runs/48575379204'
}, extra);
const jobs = (...passos) => ({
  total_count: 1,
  jobs: [{ name: 'testes', steps: passos.map(([name, conclusion]) => ({ name, conclusion })) }]
});
const vermelhoEm = (nome, tentativa = 1) => jobs(['Set up job', 'success'], [nome, 'failure']);

// ── 1. infraestrutura: repetir é seguro (e é o que uma pessoa faria) ─────────────────────────
ok('checkout vermelho na tentativa 1 é repetido sozinho', () => {
  const v = decidir(runFalho(), vermelhoEm('Run actions/checkout'));
  assert.strictEqual(v.categoria, 'infra-transitoria');
  assert.strictEqual(v.auto, true, v.porque);
});

ok('setup do Node vermelho na tentativa 1 também é repetido', () => {
  assert.strictEqual(decidir(runFalho(), vermelhoEm('Run actions/setup-node')).auto, true);
});

ok('mas infraestrutura na tentativa 2 NÃO é repetida: seria laço, não conserto', () => {
  const v = decidir(runFalho({ run_attempt: 2 }), vermelhoEm('Run actions/checkout', 2));
  assert.strictEqual(v.categoria, 'infra-transitoria');
  assert.strictEqual(v.auto, false, 'a trava por tentativa falhou');
  assert.match(v.porque, /laço/);
});

// ── 2. conteúdo vermelho: repetir esconderia o defeito ───────────────────────────────────────
ok('"Todas as suítes" vermelho é conteúdo: não repete', () => {
  const v = decidir(runFalho({ name: 'conferir-tudo' }), vermelhoEm('Todas as suítes'));
  assert.strictEqual(v.categoria, 'conteudo-vermelho');
  assert.strictEqual(v.auto, false);
});

ok('barreira offline ("Regressões em cópias isoladas") é conteúdo — caso REAL de 10/12', () => {
  // Duas execuções reais caíram com este passo vermelho; antes da correção o classificador
  // devolvia `sem-passo-identificado`, ou seja, mandava abrir a run na mão.
  const v = decidir(runFalho({ name: 'Barreira offline de operação', id: 48567108115 }),
    vermelhoEm('Regressões em cópias isoladas, sem segredos'));
  assert.strictEqual(v.categoria, 'conteudo-vermelho', 'a lista de conteúdo precisa casar este passo');
  assert.strictEqual(v.auto, false);
});

// ── 3. estado a meio caminho: repetir pode duplicar o que já entrou ──────────────────────────
ok('falha depois de "Entrar no main" é estado, não infra: não repete', () => {
  const v = decidir(runFalho({ name: 'publicar' }), vermelhoEm('Entrar no main e registrar'));
  assert.strictEqual(v.categoria, 'estado-nao-entrou');
  assert.strictEqual(v.auto, false);
});

// ── 4. cancelada / não falhou / sem passos ──────────────────────────────────────────────────
ok('execução cancelada não é defeito e não consome runner de novo', () => {
  const v = decidir(runFalho({ conclusion: 'cancelled' }), null);
  assert.strictEqual(v.categoria, 'cancelada');
  assert.strictEqual(v.auto, false);
});

ok('startup_failure não é "nao-falhou": execução que nem começou aparecia ignorada', () => {
  // Caso REAL de 10/12: uma sonda com `uses:` sem SHA completo voltou startup_failure, 0 jobs, e o
  // classificador dizia "conclusão não é falha" — o boletim ignorava a execução em silêncio.
  const v = decidir(runFalho({ conclusion: 'startup_failure' }), null);
  assert.strictEqual(v.categoria, 'nao-iniciou');
  assert.strictEqual(v.auto, false, 'o defeito está no arquivo: repetir não conserta');
  assert.match(v.acao, /corrigir o arquivo do workflow/);
});

ok('o varredor do boletim não deixa startup_failure nem timeout de fora', () => {
  const fonte = ler('tools/boletim-de-falhas.js');
  assert.match(fonte, /\['failure', 'timed_out', 'startup_failure'\]\.includes\(r\.conclusion\)/);
});

ok('execução verde e execução em andamento são "nao-falhou"', () => {
  assert.strictEqual(decidir(runFalho({ conclusion: 'success' }), null).categoria, 'nao-falhou');
  assert.strictEqual(decidir({ conclusion: null, status: 'in_progress' }, null).categoria, 'nao-falhou');
  assert.strictEqual(decidir({ conclusion: 'skipped' }, null).categoria, 'nao-falhou');
});

ok('sem jobs legíveis não há decisão no chute', () => {
  for (const vazio of [null, undefined, {}, { jobs: [] }, jobs(['Todas as suítes', 'success'])]) {
    const v = decidir(runFalho(), vazio);
    assert.strictEqual(v.categoria, 'sem-passo-identificado', JSON.stringify(vazio));
    assert.strictEqual(v.auto, false);
  }
});

ok('timed_out é tratado como falha, não como conclusão banal', () => {
  const v = decidir(runFalho({ conclusion: 'timed_out' }), vermelhoEm('Run actions/checkout'));
  assert.strictEqual(v.categoria, 'infra-transitoria');
});

// ── 5. o primeiro passo vermelho explica a run ──────────────────────────────────────────────
ok('primeiro passo vermelho em ordem, de qualquer job, e aceita lista crua', () => {
  const doisJobs = { jobs: [
    { name: 'a', steps: [{ name: 'Set up job', conclusion: 'success' }] },
    { name: 'b', steps: [{ name: 'Set up job', conclusion: 'failure' }, { name: 'Todas as suítes', conclusion: 'failure' }] }
  ] };
  assert.deepStrictEqual(primeiroPassoFalho(doisJobs), { passo: 'Set up job', job: 'b' });
  assert.deepStrictEqual(primeiroPassoFalho(doisJobs.jobs), { passo: 'Set up job', job: 'b' });
  assert.strictEqual(primeiroPassoFalho({ jobs: [{ name: 'a', steps: null }] }), null);
});

// ── 6. teto por rodada ──────────────────────────────────────────────────────────────────────
ok('teto de 3: 5 falhas de infra elegíveis viram 3 repetições e 5 dossiês', () => {
  const achados = [1, 2, 3, 4, 5].map((n) => ({
    repo: 'site', run: runFalho({ id: 900 + n }), jobs: vermelhoEm('Run actions/checkout')
  }));
  const p = planejarAcoes(achados);
  assert.strictEqual(TETO_ACOES, 3);
  assert.strictEqual(p.automaticas.length, 3);
  assert.strictEqual(p.dossies.length, 5, 'nenhuma falha pode sumir do relatório por causa do teto');
  assert.deepStrictEqual(p.automaticas.map((a) => a.run_id), [901, 902, 903]);
});

ok('o teto é configurável e o que não é elegível nunca entra na lista de ações', () => {
  const achados = [
    { repo: 'site', run: runFalho({ id: 1 }), jobs: vermelhoEm('Todas as suítes') },
    { repo: 'site', run: runFalho({ id: 2, run_attempt: 2 }), jobs: vermelhoEm('Run actions/checkout', 2) },
    { repo: 'site', run: runFalho({ id: 3 }), jobs: vermelhoEm('Run actions/checkout') },
    { repo: 'chat', run: runFalho({ id: 4 }), jobs: vermelhoEm('Run actions/checkout') }
  ];
  const p = planejarAcoes(achados, 1);
  assert.strictEqual(p.automaticas.length, 1);
  assert.strictEqual(p.automaticas[0].run_id, 3);
  assert.strictEqual(p.automaticas[0].repo, 'site');
});

ok('run_id de ação é número (o reticente não escapa para a URL da API)', () => {
  const p = planejarAcoes([{ repo: 'site', run: runFalho({ id: '123' }), jobs: vermelhoEm('Run actions/checkout') }]);
  assert.strictEqual(typeof p.automaticas[0].run_id, 'number');
});

// ── 7. dossiê: só campos da API, sem recorte de log ─────────────────────────────────────────
ok('dossiê traz repo, workflow, run, tentativa, categoria, passo, job e URL', () => {
  const run = runFalho();
  const v = decidir(run, vermelhoEm('Todas as suítes'));
  const d = dossie('site', run, v);
  for (const trecho of ['**site**', 'conferir-tudo', '48575379204', 'tentativa 1',
    'conteudo-vermelho', 'Todas as suítes', 'job `testes`', run.html_url]) {
    assert(d.includes(trecho), 'faltou no dossiê: ' + trecho);
  }
  assert(!d.includes('o que fazer: undefined'), 'dossiê não pode ter campo vazio renderizado');
});

ok('dossiê não inventa nada: para execução sem passos, diz que não leu os passos', () => {
  const run = runFalho();
  const d = dossie('site', run, decidir(run, null));
  assert.match(d, /sem-passo-identificado/);
  assert.match(d, /não consegui ler os passos/);
  assert(!/passo vermelho:/.test(d), 'sem passo lido, não pode imprimir linha de passo');
});

ok('o módulo da decisão é puro: sem rede, sem disco, sem console, sem ler log', () => {
  const fonte = ler('tools/boletim-acoes.js');
  for (const proibido of ['require(', 'fetch(', 'process.env', 'console.', 'child_process',
    'readFileSync', 'stderr', 'stdout', '\.log']) {
    assert(!new RegExp(proibido.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')).test(fonte.replace(/^\/\/.*$/gm, '')),
      'decisão não pode conter: ' + proibido);
  }
});

// ── 8. integração: quem executa só age fora do modo seco, com trava de concorrência ─────────
ok('o boletim usa a decisão pura e não repete run por conta própria fora dela', () => {
  const fonte = ler('tools/boletim-de-falhas.js');
  assert.match(fonte, /require\('\.\/boletim-acoes'\)/);
  assert.match(fonte, /planejarAcoes\(/);
  const usaRerun = fonte.match(/\/rerun/g) || [];
  assert.strictEqual(usaRerun.length, 1, 'só um ponto de repetição, para poder ser auditado');
  const trecho = fonte.slice(fonte.lastIndexOf('\n', fonte.indexOf('/actions/runs/') - 60),
    fonte.indexOf('/rerun') + 400);
  assert(/DRY/.test(trecho), 'o ponto de repetição precisa estar atrás do modo seco');
});

ok('a decisão devolve sempre categoria fechada', () => {
  const casos = [runFalho(), runFalho({ conclusion: 'cancelled' }), runFalho({ conclusion: 'success' }),
    { conclusion: null }, runFalho({ run_attempt: 2 })];
  for (const c of casos) {
    assert(CATEGORIAS.includes(decidir(c, vermelhoEm('Run actions/checkout')).categoria));
    assert(CATEGORIAS.includes(decidir(c, null).categoria));
  }
  assert.strictEqual(new Set(CATEGORIAS).size, CATEGORIAS.length, 'categorias não podem repetir');
});

// ── 9. AUDITORIA: limite de segurança da repetição automática ───────────────────────────────
ok('só workflow de validação da lista é repetido; publicação/entrega NUNCA', () => {
  const infraSó = jobs(['Set up job', 'success'], ['Run actions/checkout', 'failure']);
  const permitido = podeRepetir('site', runFalho({ path: '.github/workflows/conferir-tudo.yml' }), infraSó);
  assert.strictEqual(permitido.permitido, true, permitido.porque);
  for (const arquivo of ['postagem-diaria.yml', 'enviar-itch.yml', 'marketing-24h.yml', 'email.yml']) {
    const v = podeRepetir('site', runFalho({ path: '.github/workflows/' + arquivo }), infraSó);
    assert.strictEqual(v.permitido, false, arquivo + ' não pode ser repetido');
    assert.match(v.porque, /fora da lista de repetição segura/);
  }
  // repositório sem lista nenhuma: nada é repetido
  assert.strictEqual(podeRepetir('motor', runFalho(), infraSó).permitido, false);
});

ok('falha no checkout de UM job não autoriza repetir se OUTRO job já executou algo', () => {
  // O aviso do dono, literal: "uma falha no checkout de um job não prova que outros jobs da mesma
  // execução não tiveram efeitos".
  const doisJobs = { jobs: [
    { name: 'a', steps: [{ name: 'Set up job', conclusion: 'success' },
      { name: 'Run actions/checkout', conclusion: 'failure' }] },
    { name: 'publica', steps: [{ name: 'Set up job', conclusion: 'success' },
      { name: 'Publicar post no site', conclusion: 'success' }] }
  ] };
  const v = podeRepetir('site', runFalho({ path: '.github/workflows/conferir-tudo.yml' }), doisJobs);
  assert.strictEqual(v.permitido, false);
  assert.match(v.porque, /publicar post no site/i);
  assert.match(v.porque, /duplicar efeito/);
});

ok('passos de infraestrutura (setup, checkout, post, complete) não bloqueiam a repetição', () => {
  const soInfra = jobs(['Set up job', 'success'], ['Post Run actions/checkout', 'success'],
    ['Complete job', 'success'], ['Run actions/checkout', 'failure']);
  assert.strictEqual(podeRepetir('site', runFalho({ path: '.github/workflows/barreira-offline.yml' }), soInfra).permitido, true);
});

ok('o dossiê mostra o freio e a lista de ações fica vazia quando o workflow está fora', () => {
  const p = planejarAcoes([{ repo: 'site', run: runFalho({ path: '.github/workflows/postagem-diaria.yml' }),
    jobs: jobs(['Run actions/checkout', 'failure']) }]);
  assert.strictEqual(p.automaticas.length, 0);
  assert.match(p.dossies[0], /freio de segurança/);
  assert.match(p.dossies[0], /fora da lista de repetição segura/);
});

ok('a lista de permissões é curta, explícita e só de validação', () => {
  assert.deepStrictEqual(Object.keys(PERMITIDOS).sort(), ['chat', 'site']);
  for (const [repo, arquivos] of Object.entries(PERMITIDOS)) {
    assert(Array.isArray(arquivos) && arquivos.length >= 1 && arquivos.length <= 5, repo);
    for (const a of arquivos) {
      assert(/\.yml$/.test(a), 'nome de arquivo explícito: ' + a);
      assert(!/post|enviar|public|email|marketing|coment|curtir|video|instagram|threads|itch|youtube/i.test(a),
        'entrega/publicação não entra na lista: ' + a);
    }
  }
});

// ── 10. AUDITORIA: trava de corrida e desfecho ──────────────────────────────────────────────
ok('antes de agir, a execução é relida: tentativa 2 ou já não-vermelha não repetem', () => {
  assert.strictEqual(deveAgirAgora(runFalho()).agir, true);
  assert.strictEqual(deveAgirAgora(runFalho({ run_attempt: 2 })).agir, false);
  assert.strictEqual(deveAgirAgora(runFalho({ conclusion: 'success' })).agir, false);
  assert.strictEqual(deveAgirAgora({ __erro: 404 }).agir, false);
  assert.match(deveAgirAgora({ __erro: 404 }).porque, /reler/);
});

ok('a autorização não promete resultado: o dossiê não diz "corrigido"', () => {
  const run = runFalho({ path: '.github/workflows/conferir-tudo.yml', name: 'conferir-tudo' });
  const p = planejarAcoes([{ repo: 'site', run, jobs: jobs(['Run actions/checkout', 'failure']) }]);
  assert.strictEqual(p.automaticas.length, 1, 'infra de workflow permitido continua autorizada');
  assert.match(p.dossies[0], /repetição autorizada/);
  assert(!/corrigido/i.test(p.dossies[0]), 'dossiê não pode afirmar correção');
  const fonte = ler('tools/boletim-de-falhas.js');
  assert(!/Corrigido sozinho/i.test(fonte), 'o relatório não pode dizer "Corrigido sozinho"');
  assert.match(fonte, /pedir NÃO é corrigir/);
});

ok('rascunho de correção só existe para conteúdo, e é proposta (sem merge)', () => {
  const run = runFalho();
  const conteudo = decidir(run, vermelhoEm('Todas as suítes'));
  const texto = rascunho('site', run, conteudo);
  assert.match(texto, /sem merge automático/);
  assert.match(texto, /teste antes do conserto/);
  assert.match(texto, /48575379204/);
  assert(!/corrige-.*[^a-z0-9-]/.test(texto.split('`')[1] || ''), 'nome do ramo é slug, sem lixo');
  assert.strictEqual(rascunho('site', run, decidir(run, vermelhoEm('Run actions/checkout'))), '',
    'rascunho não se aplica a falha de infraestrutura');
});

console.log('\ncontrato do boletim → ação: ' + certos + '/' + (certos + falhas));
process.exit(falhas ? 1 : 0);
