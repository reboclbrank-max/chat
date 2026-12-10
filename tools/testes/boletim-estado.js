// Boletim — o RESULTADO das repetições, e não a promessa delas (correção da auditoria de 10/12).
//
// O que este contrato prende:
//   1. o estado das pendências mora na própria issue, num marcador HTML — e o marcador é único,
//      sempre substituído, nunca duplicado;
//   2. `resolvido` SÓ quando a execução saiu da tentativa 1 e a última terminou VERDE;
//   3. `falhou-de-novo` mantém o problema ABERTO e diz o resultado, em vez de sumir com ele;
//   4. rodando, sem resposta ou com erro de leitura: nada é afirmado (`pendente`/`desconhecida`), e
//      o item volta para a próxima rodada;
//   5. o módulo é puro: sem rede, sem disco, sem console — quem busca o run é o boletim;
//   6. estático: o relatório não diz "corrigido" para pedido, e pedido repetido não é pedido de novo
//      entre duas rodadas (deduplicação por repo#run).
'use strict';
const assert = require('assert');
const fs = require('fs');
const path = require('path');
const raiz = path.resolve(__dirname, '../..');
const ler = (p) => fs.readFileSync(path.join(raiz, p), 'utf8');

const { lerPendencias, comPendencias, avaliarPendencia, pendenciasQueFicam,
  rodadasSemDesfecho, precisaDoDono, diagnosticar, ESCALADA_RODADAS,
  LIMITE_PRESA_MS } = require('../boletim-estado');

let certos = 0;
let falhas = 0;
function ok(nome, fn) {
  try { fn(); certos++; console.log('✔ ' + nome); } catch (e) { falhas++; console.error('✘ ' + nome + ' — ' + e.message); }
}

const corpoCom = (lista) => comPendencias('## seção de hoje\n\n---\n\nhistórico antigo', lista);
const p1 = { repo: 'chat', run_id: 48594270415, tentativa: 1, pedido_em: '2026-12-10T16:40:00Z', passo: 'Run actions/checkout' };

// ── 1. ida e volta do estado, sem duplicar marcador ─────────────────────────────────────────
ok('pendência vai e volta pela issue, com os campos que interessam', () => {
  const corpo = corpoCom([p1]);
  const lidas = lerPendencias(corpo);
  assert.strictEqual(lidas.length, 1);
  assert.strictEqual(lidas[0].repo, 'chat');
  assert.strictEqual(lidas[0].run_id, 48594270415);
  assert.strictEqual(lidas[0].tentativa, 1);
});

ok('atualizar duas vezes não acumula marcador (senão o corpo cresce e a leitura fica ambígua)', () => {
  const duas = comPendencias(corpoCom([p1]), [p1]);
  assert.strictEqual((duas.match(/boletim-pendencias:/g) || []).length, 1);
  assert.strictEqual(lerPendencias(duas).length, 1);
  const trocada = comPendencias(corpoCom([p1]), [{ repo: 'site', run_id: 7 }]);
  assert.strictEqual(lerPendencias(trocada).length, 1);
  assert.strictEqual(lerPendencias(trocada)[0].run_id, 7, 'o marcador novo substitui o antigo');
});

ok('lista vazia apaga o marcador; corpo sem marcador devolve lista vazia', () => {
  assert(!comPendencias(corpoCom([p1]), []).includes('boletim-pendencias:'));
  assert.deepStrictEqual(lerPendencias('texto qualquer'), []);
  assert.deepStrictEqual(lerPendencias(''), []);
  assert.deepStrictEqual(lerPendencias('<!-- boletim-pendencias: {quebrado -->'), []);
  assert.deepStrictEqual(lerPendencias('<!-- boletim-pendencias: [{"repo":"x"}] -->'), [],
    'entrada sem run_id é descartada');
});

ok('entrada estranha não vira ação: só campos conhecidos, e com teto', () => {
  const suja = comPendencias('', [{ repo: 'chat', run_id: 1, extra: 'ignorar', passo: 7 }]);
  const lidas = lerPendencias(suja);
  assert.strictEqual(lidas[0].passo, '7');
  assert(!('extra' in lidas[0]));
  const muitas = comPendencias('', Array.from({ length: 50 }, (_, i) => ({ repo: 'chat', run_id: i + 1 })));
  assert(lerPendencias(muitas).length <= 20, 'teto de pendências');
});

// ── 2. desfecho: só é resolvido o que terminou verde ────────────────────────────────────────
ok('tentativa 2 verde = resolvido; tentativa 2 vermelha = ABERTO', () => {
  const verde = avaliarPendencia(p1, { status: 'completed', conclusion: 'success', run_attempt: 2 });
  assert.strictEqual(verde.situacao, 'resolvido');
  assert.match(verde.porque, /verde/);

  const vermelho = avaliarPendencia(p1, { status: 'completed', conclusion: 'failure', run_attempt: 2 });
  assert.strictEqual(vermelho.situacao, 'falhou-de-novo');
  assert.match(vermelho.porque, /ABERTO/);
  assert.match(vermelho.porque, /failure/);
});

ok('ainda rodando, nem começou, ou leitura falhou: NÃO se afirma nada', () => {
  assert.strictEqual(avaliarPendencia(p1, { status: 'in_progress', run_attempt: 2 }).situacao, 'pendente');
  assert.strictEqual(avaliarPendencia(p1, { status: 'queued', run_attempt: 1 }).situacao, 'pendente');
  assert.strictEqual(avaliarPendencia(p1, { status: 'completed', conclusion: 'success', run_attempt: 1 }).situacao,
    'pendente', 'sem sair da tentativa 1 nada foi repetido ainda');
  assert.strictEqual(avaliarPendencia(p1, { __erro: 404 }).situacao, 'desconhecida');
  assert.strictEqual(avaliarPendencia(p1, null).situacao, 'desconhecida');
});

ok('só pendente/desconhecida ficam para a próxima rodada', () => {
  const avaliadas = [
    { pendencia: p1, situacao: 'resolvido' },
    { pendencia: { repo: 'site', run_id: 2 }, situacao: 'falhou-de-novo' },
    { pendencia: { repo: 'base', run_id: 3 }, situacao: 'pendente' },
    { pendencia: { repo: 'motor', run_id: 4 }, situacao: 'desconhecida' }
  ];
  const ficam = pendenciasQueFicam(avaliadas).map((p) => p.run_id).sort();
  assert.deepStrictEqual(ficam, [3, 4], 'resolvido e falhou-de-novo têm desfecho: não ficam pendentes');
});

ok('o módulo do estado é puro', () => {
  const fonte = ler('tools/boletim-estado.js').replace(/^\/\/.*$/gm, '');
  for (const proibido of ['fetch(', 'https://', 'console.', 'child_process', "require('fs')", 'process.env']) {
    assert(!fonte.includes(proibido), 'não pode conter: ' + proibido);
  }
});

// ── 3. integração: honestidade e deduplicação no relatório ─────────────────────────────────
ok('o relatório separa "pedida" de "resolvido" e diz o que ficou aberto', () => {
  const fonte = ler('tools/boletim-de-falhas.js');
  assert.match(fonte, /Repetições pedidas nesta rodada/);
  assert.match(fonte, /pedir NÃO é corrigir/);
  assert.match(fonte, /Resultado das repetições anteriores/);
  assert.match(fonte, /resolvido, verificado/);
  assert.match(fonte, /continua ABERTO/);
  assert(!/Corrigido sozinho/i.test(fonte));
});

ok('duas rodadas não pedem a mesma repetição duas vezes', () => {
  const fonte = ler('tools/boletim-de-falhas.js');
  assert.match(fonte, /const jaPedidas = new Set\(pendenciasAntigas\.map/);
  assert.match(fonte, /if \(jaPedidas\.has\(chave\)\)/);
  // e a trava final antes do POST é a releitura da execução
  assert.match(fonte, /const veredito = deveAgirAgora\(atual\)/);
  assert.match(fonte, /if \(!veredito\.agir\)/);
});

ok('o workflow do boletim serializa as rodadas (sem duplicação em concorrência)', () => {
  const wf = ler('.github/workflows/boletim-de-falhas.yml');
  assert.match(wf, /concurrency:\s*\n\s*group: boletim-falhas/);
  assert.match(wf, /cancel-in-progress: false/, 'não cancelar no meio: a publicação da issue precisa terminar');
  // e não ganhou permissão nova para isso
  assert.match(wf, /permissions:\s*\n\s*contents: read\s*\n\s*issues: write/);
});

ok('a sonda de autonomia é fixture: só dispatch, sem segredo, sem entrega — e está na lista', () => {
  const wf = ler('.github/workflows/sonda-autonomia.yml');
  assert.match(wf, /on:\s*\n\s*workflow_dispatch:/);
  assert(!/schedule:|push:|pull_request:/.test(wf), 'a sonda não pode rodar sozinha');
  assert(!/\$\{\{\s*secrets\./.test(wf), 'a sonda não lê segredo');
  assert(!/curl|wget|gh api|git push|npm publish/i.test(wf), 'a sonda não entrega nada');
  assert.match(wf, /Preparo \(infra da sonda\)/);
  const { PERMITIDOS, PASSOS_DE_INFRA } = require('../boletim-acoes');
  assert(PERMITIDOS.chat.includes('sonda-autonomia.yml'));
  assert(PASSOS_DE_INFRA.includes('preparo (infra da sonda)'),
    'o nome do passo da sonda precisa ser infraestrutura conhecida, senão o portão trava');
});

// ── 4. corrida entre duas rodadas: a releitura sozinha não basta ────────────────────────────
ok('a repetição automática exige identidade do workflow (não basta estar no Actions)', () => {
  // Ressalva do dono: `GITHUB_ACTIONS` não é trava. A identidade e a trava atômica têm contrato
  // próprio em `testes/boletim-trava.js`; aqui só se prende a ORDEM dos portões no integrador.
  const fonte = ler('tools/boletim-de-falhas.js');
  assert.match(fonte, /const CONTEXTO = contextoPermitido\(process\.env\)/);
  const iGate = fonte.indexOf('if (!CONTEXTO.permitido)');
  const iDry = fonte.indexOf('if (DRY) {');
  const iPost = fonte.indexOf('/rerun');
  assert(iGate > 0 && iDry > 0 && iPost > 0);
  assert(iGate < iPost, 'o portão de identidade tem de vir antes do POST');
  assert(iGate < iDry, 'o portão de identidade tem de vir antes do modo seco');
  assert.match(fonte, /fora-do-workflow-boletim/);
});

ok('sem a credencial própria, ele relata e NÃO repete (nada de cair calado no token do workflow)', () => {
  const fonte = ler('tools/boletim-de-falhas.js');
  assert.match(fonte, /const TEM_PAT = Boolean\(process\.env\.GHPAT\)/);
  assert.match(fonte, /if \(!TEM_PAT\)/);
  assert.match(fonte, /sem-credencial/);
  const iPat = fonte.indexOf('if (!TEM_PAT)');
  assert(iPat < fonte.indexOf('/rerun'), 'a checagem de credencial vem antes do POST');
});

ok('o risco medido está escrito na fonte, não só na conversa', () => {
  const fonte = ler('tools/boletim-de-falhas.js');
  assert.match(fonte, /três POSTs de `rerun` simultâneos/);
  assert.match(fonte, /coalesce/);
  assert.match(fonte, /TOCTOU/);
});

// ── 5. pendência que atravessa rodadas não fica muda: escala para o dono ────────────────────
ok('pendência que fica soma rodada; a que resolve não fica', () => {
  const p = { repo: 'chat', run_id: 42, tentativa: 1, rodadas: 0 };
  const ficam = pendenciasQueFicam([{ pendencia: p, situacao: 'pendente' },
    { pendencia: { repo: 'site', run_id: 7, rodadas: 3 }, situacao: 'resolvido' }]);
  assert.strictEqual(ficam.length, 1);
  assert.strictEqual(ficam[0].rodadas, 1, 'cada rodada sem desfecho soma 1');
  const deNovo = pendenciasQueFicam([{ pendencia: ficam[0], situacao: 'desconhecida' }]);
  assert.strictEqual(deNovo[0].rodadas, 2);
});

ok('o contador de rodadas sobrevive à ida e volta pela issue', () => {
  const corpo = comPendencias('', [{ repo: 'chat', run_id: 9, rodadas: 4 }]);
  assert.strictEqual(lerPendencias(corpo)[0].rodadas, 4);
  assert.strictEqual(lerPendencias(comPendencias('', [{ repo: 'chat', run_id: 9 }]))[0].rodadas, 0,
    'pendência antiga sem contador começa em 0');
});

ok('depois de 2 rodadas sem desfecho, a pendência "precisa do dono"', () => {
  const nova = { repo: 'chat', run_id: 1, rodadas: 0 };
  const velha = { repo: 'chat', run_id: 2, rodadas: 1 };
  assert.strictEqual(ESCALADA_RODADAS, 2);
  assert.strictEqual(precisaDoDono({ pendencia: nova, situacao: 'pendente' }), false);
  assert.strictEqual(precisaDoDono({ pendencia: velha, situacao: 'pendente' }), true);
  assert.strictEqual(precisaDoDono({ pendencia: velha, situacao: 'desconhecida' }), true);
  assert.strictEqual(precisaDoDono({ pendencia: velha, situacao: 'resolvido' }), false,
    'quem tem desfecho nunca escala');
  assert.strictEqual(precisaDoDono({ pendencia: velha, situacao: 'falhou-de-novo' }), false);
  assert.strictEqual(precisaDoDono(null), false);
  assert.strictEqual(rodadasSemDesfecho({ rodadas: 1 }), 2);
});

ok('o relatório escreve a escalada e conta quantas precisam do dono', () => {
  const fonte = ler('tools/boletim-de-falhas.js');
  assert.match(fonte, /precisa do dono/);
  assert.match(fonte, /precisaDoDono\(c\)/);
  assert.match(fonte, /conferidas\.filter\(precisaDoDono\)\.length/);
  assert.match(fonte, /rodadasSemDesfecho\(p\)/);
});

ok('a escalada não muda o que o boletim FAZ — só o que ele diz', () => {
  // Nada de ação nova: escalada é texto. Se alguém pendurar um rerun nisso, o contrato pega.
  const fonte = ler('tools/boletim-de-falhas.js');
  const trechoEscalada = fonte.slice(fonte.indexOf('const linhaConferida'), fonte.indexOf('const executaveis'));
  assert(!/rerun|fetch\(/.test(trechoEscalada), 'escalada não pode executar nada');
});

// ── 6. diagnóstico ANTES do dono: só escala o que realmente depende dele ────────────────────
const pend = (extra) => Object.assign({ repo: 'chat', run_id: 100, tentativa: 1, rodadas: 1 }, extra || {});
const run = (extra) => Object.assign({ id: 100, status: 'in_progress', conclusion: null, run_attempt: 1 }, extra || {});
const dit = (situacao, execucao, contexto) => diagnosticar(
  { pendencia: pend(), situacao, tentativa: 1 }, Object.assign({ execucao }, contexto || {}));

ok('execução que não é encontrada NÃO vira resolvida: fica não verificada', () => {
  const d = dit('desconhecida', { __erro: 'HTTP 404' });
  assert.strictEqual(d.classe, 'nao-verificada');
  assert.strictEqual(d.fechar, false, 'não achei ≠ resolvido: o item tem de continuar');
  assert(/não verificada/i.test(d.porque), d.porque);
  assert(!/resolvid/i.test(d.porque), 'não pode afirmar resolução sem evidência: ' + d.porque);
  const ficam = pendenciasQueFicam([{ pendencia: pend(), situacao: 'desconhecida', diagnostico: d }]);
  assert.strictEqual(ficam.length, 1, 'sem evidência a pendência continua no marcador');
});

ok('execução inacessível (erro da API) também fica não verificada, e não escala', () => {
  const d = dit('desconhecida', { __erro: 'HTTP 502' });
  assert.strictEqual(d.classe, 'nao-verificada');
  assert.strictEqual(d.fechar, false);
  assert.strictEqual(d.acao, 'reler-na-proxima-rodada');
  assert.match(d.porque, /INACESSÍVEL/);
  assert.strictEqual(precisaDoDono({ pendencia: pend({ rodadas: 9 }), situacao: 'desconhecida', diagnostico: d }), false,
    'acesso perdido não é tarefa do dono');
});

ok('inacessível com muitas rodadas continua inacessível — tempo não vira evidência', () => {
  const d = dit('desconhecida', { __erro: 'HTTP 404' });
  const antiga = { pendencia: pend({ rodadas: 20 }), situacao: 'desconhecida', diagnostico: d };
  assert.strictEqual(precisaDoDono(antiga), false);
  assert.strictEqual(pendenciasQueFicam([antiga]).length, 1);
  assert.strictEqual(pendenciasQueFicam([antiga])[0].rodadas, 21);
});

ok('fluxo verde depois: supera a pendência SEM chamar isso de desfecho da execução que falhou', () => {
  const p = pend({ run_id: 100 });
  const d = diagnosticar({ pendencia: p, situacao: 'pendente', tentativa: 1 },
    { execucao: run(), ultimaDoMesmoFluxo: { id: 999, conclusion: 'success', created_at: '2026-12-10T20:00:00Z' } });
  assert.strictEqual(d.classe, 'superada-pelo-fluxo');
  assert.strictEqual(d.fechar, true, 'a pendência se encerra por superação');
  assert(/NÃO é o desfecho da execução 100/.test(d.porque), d.porque);
  assert(!/resolvid/i.test(d.porque), 'execução anterior não pode ser chamada de resolvida: ' + d.porque);
  assert(/voltou a funcionar/.test(d.porque), d.porque);
  const ficam = pendenciasQueFicam([{ pendencia: p, situacao: 'pendente', diagnostico: d }]);
  assert.strictEqual(ficam.length, 0, 'pendência superada não pode continuar somando rodadas');
});

ok('o relatório mostra a superação como superação, nunca como sucesso da execução antiga', () => {
  const fonte = ler('tools/boletim-de-falhas.js');
  assert.match(fonte, /superada pelo fluxo\*\* \(não é desfecho desta execução\)/);
  assert.match(fonte, /não verificada\/inacessível/);
  assert(!/resolvida-pelo-agente/.test(fonte), 'classe antiga não pode voltar ao relatório');
  assert(!/fechada pelo próprio boletim/.test(fonte), 'fechar por falta de dado não pode parecer resolução');
});

ok('execução cancelada pede AUTORIZAÇÃO (ação concreta que o agente não dá a si mesmo)', () => {
  const d = dit('pendente', run({ status: 'completed', conclusion: 'cancelled' }));
  assert.strictEqual(d.classe, 'precisa-do-dono');
  assert.match(d.acao, /autorizar a repetição/, 'a ação tem de ser concreta e nomeada: ' + d.acao);
  assert.strictEqual(precisaDoDono({ pendencia: pend(), situacao: 'pendente', diagnostico: d }), true);
});

ok('"precisa do dono" sem ação nomeada não escala — é só barulho', () => {
  const semAcao = { pendencia: pend(), situacao: 'pendente',
    diagnostico: { classe: 'precisa-do-dono', porque: 'x', acao: '', fechar: false } };
  assert.strictEqual(precisaDoDono(semAcao), false);
  const nenhuma = { pendencia: pend(), situacao: 'pendente',
    diagnostico: { classe: 'precisa-do-dono', porque: 'x', acao: 'nenhuma', fechar: false } };
  assert.strictEqual(precisaDoDono(nenhuma), false);
});

ok('toda classe que escala nomeia uma ação que o agente realmente não executa', () => {
  const casos = [
    ['cancelled', run({ status: 'completed', conclusion: 'cancelled' })],
    ['startup_failure', run({ status: 'completed', conclusion: 'startup_failure' })],
  ];
  for (const [rotulo, execucao] of casos) {
    const d = dit('pendente', execucao);
    assert.strictEqual(d.classe, 'precisa-do-dono', rotulo);
    assert(d.acao && d.acao !== 'nenhuma', rotulo + ' sem ação');
  }
  const presa = dit('pendente', Object.assign(run({ status: 'queued' }),
    { created_at: new Date(Date.now() - 7 * 3600 * 1000).toISOString() }), { agora: Date.now() });
  assert.match(presa.acao, /cancelar/, 'execução presa: a ação é cancelar, e o boletim não cancela');
});

ok('startup_failure é do dono (segredo/permissão que o boletim não lê)', () => {
  const d = dit('pendente', run({ status: 'completed', conclusion: 'startup_failure' }));
  assert.strictEqual(d.classe, 'precisa-do-dono');
  assert.match(d.acao, /segredo|permiss/);
});

ok('repetição que não chegou a rodar: repito eu mesmo, sem o dono', () => {
  const d = dit('pendente', run({ status: 'completed', conclusion: 'success', run_attempt: 1 }));
  assert.strictEqual(d.classe, 'explicada');
  assert.strictEqual(d.acao, 'pedir-de-novo');
  assert.strictEqual(precisaDoDono({ pendencia: pend(), situacao: 'pendente', diagnostico: d }), false);
});

ok('ainda rodando agora não é motivo para acordar o dono', () => {
  const d = dit('pendente', run({ status: 'in_progress', run_started_at: new Date().toISOString() }));
  assert.strictEqual(d.classe, 'explicada');
  assert.strictEqual(d.acao, 'esperar');
  assert.strictEqual(precisaDoDono({ pendencia: pend(), situacao: 'pendente', diagnostico: d }), false);
});

ok('execução presa além do limite é do dono, e a frase diz há quanto tempo', () => {
  const velho = new Date(Date.now() - LIMITE_PRESA_MS - 3600000).toISOString();
  const d = dit('pendente', Object.assign(run({ status: 'queued' }), { created_at: velho, updated_at: velho }), { agora: Date.now() });
  assert.strictEqual(d.classe, 'precisa-do-dono');
  assert.match(d.porque, /7h|6h/);
});

ok('tempo sem resposta, sozinho, não escala mais: quem manda é o diagnóstico', () => {
  const antiga = { pendencia: pend({ rodadas: 9 }), situacao: 'pendente',
    diagnostico: { classe: 'explicada', porque: 'x', acao: 'esperar', fechar: false } };
  assert.strictEqual(precisaDoDono(antiga), false);
});

ok('sem diagnóstico (chamada antiga) o comportamento anterior continua', () => {
  assert.strictEqual(precisaDoDono({ pendencia: pend({ rodadas: 1 }), situacao: 'pendente' }), true);
});

ok('o boletim diagnostica ANTES de decidir quem precisa do dono', () => {
  const fonte = ler('tools/boletim-de-falhas.js');
  const iDiag = fonte.indexOf('1b. DIAGNÓSTICO');
  const iEsc = fonte.indexOf('precisaDoDono(c)');
  assert(iDiag > -1 && iEsc > -1, 'faltou o passo de diagnóstico ou a escalada');
  assert(iDiag < iEsc, 'escalou antes de diagnosticar — é exatamente o defeito que isso conserta');
  assert.match(fonte, /c\.diagnostico = diagnosticar\(c, \{ execucao, ultimaDoMesmoFluxo, agora: agoraMs \}\)/);
});

console.log('\ncontrato do resultado das repetições: ' + certos + '/' + (certos + falhas));
process.exit(falhas ? 1 : 0);
