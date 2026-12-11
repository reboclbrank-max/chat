// Contrato da CONVERSA: enviar, falhar, recuperar — em navegador de verdade, sem rede externa.
//
// Medido em 10/12/2026 (Chromium headless, 390x844, servidor falso que responde o que eu mando):
//
//  1. SERVIDOR QUE NUNCA RESPONDE: `api()` não tinha tempo limite. Depois de 40 s o compositor
//     continuava em "Enviando mensagem…" com o botão desativado — e ficava assim para sempre.
//     O texto já tinha saído do campo; recarregar era a única saída e apagava o texto.
//  2. TEXTO PERDIDO NA FALHA: com 422 (recusa), 500 (incerto) ou queda, o compositor ficava
//     vazio. Com os rascunhos desligados (padrão), o que o dono escreveu não existia em lugar
//     nenhum editável — só numa bolha que PARECIA enviada.
//  3. "NA FILA HÁ" ANTES DE EXISTIR FILA: durante o envio a tela dizia "⏱ na fila há 25 s",
//     como se a mensagem já estivesse no GitHub.
//  4. MODO DIRETO (sem token): falha do motor devolvia "travei agora — manda de novo" e apagava
//     o texto, sem devolver nada ao campo.
//
// O que este arquivo prova agora: o pedido tem prazo e estoura em erro honesto; o texto volta
// ao campo e a bolha fica marcada como não confirmada; nada é reenviado sozinho; e um Enter
// repetido não cria dois comentários.
//
// Isolamento: todo fetch é substituído por um falso ANTES dos scripts da página; qualquer https
// está bloqueado no navegador (Network.setBlockedURLs). Nenhum pedido sai da máquina, nenhum
// token real é usado e o "conteúdo" é fictício.
'use strict';
const fs = require('fs');
const os = require('os');
const path = require('path');
const { servir, conectar, esperar, abrirNavegador, matarEClarear, porta, chromium } = require('./cdp.js');

const RAIZ = path.resolve(__dirname, '..', '..');
let certos = 0, falhas = 0;
function ok(nome, cond, detalhe) {
  if (cond) { certos++; console.log('✔ ' + nome); }
  else { falhas++; console.log('✘ ' + nome + (detalhe === undefined ? '' : ' — ' + detalhe)); }
}

// ── Parte estática: o código que sustenta o comportamento ────────────────────────────────
const html = fs.readFileSync(path.join(RAIZ, 'index.html'), 'utf8');
function entre(texto, inicio, fim) {
  const a = texto.indexOf(inicio);
  const b = texto.indexOf(fim, a);
  return a < 0 || b < 0 ? '' : texto.slice(a, b);
}
const blocoEnviar = entre(html, 'async function enviar() {', '\n// Quando o workflow privado falha');

ok('o cliente da API aplica prazo ao pedido (não existe envio sem fim)',
  /const TEMPO_LIMITE_API_ESCRITA_MS = \d+/.test(html) && /const TEMPO_LIMITE_API_LEITURA_MS = \d+/.test(html) &&
  /function sinalComLimite\(/.test(html) && /signal: sinalComLimite\(metodo, opcoesDaRede\.signal\)/.test(html));
ok('o prazo do envio é generoso o bastante para rede móvel ruim (>= 20 s)',
  Number((html.match(/TEMPO_LIMITE_API_ESCRITA_MS = (\d+)/) || [])[1]) >= 20000);
ok('estouro de prazo vira estado próprio, não "recusado"',
  /'tempo-limite':/.test(html) && /erro\.name === 'TimeoutError'/.test(html) &&
  /estadoEntregaParaErro[\s\S]{0,800}tempo-limite/.test(html));
ok('mensagem de erro do prazo não promete que foi entregue nem que não foi',
  /não respondeu a tempo/.test(html) && /pode ter chegado ou não/.test(html));
ok('o texto volta ao campo nos três caminhos de falha (conversa, conversa nova, modo direto)',
  (blocoEnviar.match(/devolverTextoAoCampo\(texto\)/g) || []).length >= 3,
  String((blocoEnviar.match(/devolverTextoAoCampo\(texto\)/g) || []).length) + ' ocorrência(s)');
ok('a bolha não confirmada é marcada, não fica igual a uma enviada',
  /function marcarBolhaNaoConfirmada/.test(html) && (blocoEnviar.match(/marcarBolhaNaoConfirmada\(bolhaDoDono[,)]/g) || []).length >= 3);
ok('a recuperação nunca sobrescreve o que o dono já está digitando',
  /function devolverTextoAoCampo[\s\S]{0,400}if \(String\(caixa\.value \|\| ''\)\.trim\(\)\) return false;/.test(html));
ok('nada é reenviado automaticamente depois da falha',
  /Só\s*\n?\s*\/\/ leituras idempotentes|metodo !== 'GET' \|\| semRepetir \|\| !erroTransitorio\(e1\)/.test(html));
ok('um envio por vez (Enter repetido não abre dois comentários)',
  /let envioEmAndamento = false/.test(html) && /if \(envioEmAndamento\) return false;/.test(html));
ok('o relógio "na fila" só aparece depois de a mensagem existir',
  /const ESTADOS_EM_FILA = Object\.freeze\(\[/.test(html) &&
  /pensando\(!terminal, textoEstadoEntrega\(chave\), ESTADOS_EM_FILA\.indexOf\(chave\) !== -1\)/.test(html) &&
  !/pensando\(true\)/.test(entre(html, 'function atualizarEstadoEntrega', 'function encerrarEstadoEntrega')));

// ── Parte de comportamento: navegador com rede falsa ────────────────────────────────────
const REDE_FALSA = `
(() => {
  // Prazo encurtado só aqui dentro: o teste não espera 30 s de verdade. Se o app deixar de
  // passar um sinal com prazo, o cenário do servidor pendurado nunca se recupera e o teste falha.
  const prazoReal = AbortSignal.timeout.bind(AbortSignal);
  AbortSignal.timeout = (ms) => prazoReal(Math.min(Number(ms) || 0, 1200));
  const chamadas = [];
  const estado = { modo: 'ok', atraso: 30 };
  const agora = () => new Date().toISOString();
  const issue = (n) => ({ number: n, title: 'Conversa fictícia', body: 'primeira mensagem fictícia',
    created_at: '2026-12-01T10:00:00Z', updated_at: '2026-12-01T10:00:00Z', comments: 0, state: 'open',
    html_url: 'https://exemplo.invalido/issues/' + n, user: { login: 'ficticio', type: 'User' }, labels: [] });
  let id = 900;
  const caminho = (url) => url.split('?')[0].replace(/^https?:..[^/]+/, '');
  const partes = (url) => caminho(url).split('/').filter(Boolean);
  const ehComentario = (p) => p.length >= 2 && p[p.length - 1] === 'comments' && p[p.length - 3] === 'issues';
  const ehIssue = (p) => p.length >= 2 && p[p.length - 2] === 'issues' && /^[0-9]+$/.test(p[p.length - 1]);
  const corpo = (dados, status) => Promise.resolve(new Response(JSON.stringify(dados), { status: status || 200, headers: { 'Content-Type': 'application/json' } }));
  function decidir(url, opcoes) {
    const metodo = String((opcoes && opcoes.method) || 'GET').toUpperCase();
    const p = partes(url);
    if (metodo === 'POST' && ehComentario(p)) {
      if (estado.modo === 'recusa') return corpo({ message: 'Validation Failed' }, 422);
      if (estado.modo === 'erro500') return corpo({ message: 'boom' }, 500);
      if (estado.modo === 'pendura') return new Promise(() => {});
      return corpo({ id: ++id, body: '', created_at: agora(), user: { login: 'ficticio' } }, 201);
    }
    if (metodo === 'POST' && p[p.length - 1] === 'issues') {
      if (estado.modo === 'recusa') return corpo({ message: 'Validation Failed' }, 422);
      if (estado.modo === 'erro500') return corpo({ message: 'boom' }, 500);
      return corpo(issue(++id), 201);
    }
    if (metodo !== 'GET') return corpo({}, 201);
    if (ehIssue(p)) return corpo(issue(Number(p[p.length - 1])));
    if (ehComentario(p)) return corpo([]);
    if (p[p.length - 1] === 'issues') return corpo([issue(1)]);
    if (p.indexOf('actions') !== -1) return corpo({ workflow_runs: [], total_count: 0 });
    if (p[p.length - 1] === 'user') return corpo({ login: 'ficticio' });
    if (p[p.length - 1] === 'completions') return corpo({ error: { message: 'sem motor' } }, 503);
    return corpo({});
  }
  const real = window.fetch.bind(window);
  window.fetch = function (entrada, opcoes) {
    const url = typeof entrada === 'string' ? entrada : String(entrada && entrada.url);
    chamadas.push({ url, metodo: String((opcoes && opcoes.method) || 'GET').toUpperCase() });
    if (url.indexOf(location.origin) === 0) return real(entrada, opcoes);
    const sinal = opcoes && opcoes.signal;
    return new Promise((res, rej) => {
      if (sinal && sinal.aborted) { rej(new DOMException('aborted', 'AbortError')); return; }
      if (sinal) sinal.addEventListener('abort', () => rej(new DOMException('aborted', 'AbortError')));
      if (estado.modo === 'pendura') return;
      setTimeout(() => { if (estado.modo === 'caiu') rej(new TypeError('Failed to fetch')); else decidir(url, opcoes).then(res, rej); }, estado.atraso);
    });
  };
  try { Object.defineProperty(navigator, 'serviceWorker', { value: undefined, configurable: true }); } catch (e) {}
  window.sendBeacon = () => true;
  window.__rede = { estado, chamadas,
    posts: () => chamadas.filter((c) => c.metodo === 'POST' && c.url.split('?')[0].endsWith('/comments')).length,
    limpar: () => { chamadas.length = 0; } };
})();
`;

const VIGIA_MS = 120000;
const vigia = setTimeout(() => {
  console.log('✘ o contrato travou: um cenário ficou esperando para sempre (é o defeito que este arquivo existe para impedir)');
  process.exit(1);
}, VIGIA_MS);
if (vigia.unref) vigia.unref();

(async () => {
  const bin = chromium();
  if (!bin) {
    console.log('contrato da conversa: sem navegador neste ambiente');
    console.log('SKIP: nenhum Chromium disponível para abrir a página');
    process.exit(0);
  }
  const servidor = await servir(0, RAIZ);
  const base = 'http://127.0.0.1:' + servidor.address().port;
  const perfil = fs.mkdtempSync(path.join(os.tmpdir(), 'perfil-conversa-'));
  const { navegador, alvo } = await abrirNavegador({ bin, portaCdp: porta(12), perfil });
  const cdp = conectar(alvo.webSocketDebuggerUrl);
  await cdp.pronto;
  await cdp.enviar('Page.enable');
  await cdp.enviar('Runtime.enable');
  await cdp.enviar('Network.enable');
  await cdp.enviar('Network.setBlockedURLs', { urls: ['https://*'] }); // nada sai desta máquina
  await cdp.enviar('Page.addScriptToEvaluateOnNewDocument', { source: REDE_FALSA });
  const ev = async (expr) => {
    const r = await cdp.enviar('Runtime.evaluate', { expression: expr, returnByValue: true, awaitPromise: true });
    if (r.exceptionDetails) throw new Error('avaliação falhou: ' + (r.exceptionDetails.exception || {}).description);
    return r.result.value;
  };
  const tela = () => ev(`(() => {
    const caixa = document.getElementById('entrada');
    const botao = document.getElementById('btn-enviar');
    const pensando = document.getElementById('pensando');
    const marca = document.querySelector('.bolha.user .marca-falha');
    return {
      caixa: caixa ? caixa.value : null,
      botaoDesativado: !!(botao && botao.disabled),
      pensando: pensando ? (pensando.textContent || '').replace(/\\s+/g, ' ').trim() : null,
      marcada: !!marca,
      ultimaBolha: (() => { const b = document.querySelectorAll('#msgs .bolha'); const u = b[b.length - 1]; return u ? (u.textContent || '').replace(/\\s+/g, ' ').trim().slice(0, 200) : ''; })(),
      posts: window.__rede.posts()
    };
  })()`);

  async function abrirCenario(modo) {
    // localStorage só existe depois de a página carregar: navega, ajusta e recarrega.
    await cdp.enviar('Page.navigate', { url: base + '/index.html' });
    await esperar(2000);
    await ev(`localStorage.setItem('assistente_rebocl_token', 'token-ficticio-de-teste');
              localStorage.setItem('assistente_rebocl_rascunhos_optin_v1', '0');
              localStorage.removeItem('rebocl_conv'); localStorage.removeItem('rebocl_conv_titulo');`);
    await cdp.enviar('Page.navigate', { url: base + '/index.html' });
    await esperar(2500);
    if (await ev('typeof window.__rede') !== 'object') throw new Error('rede falsa ausente — abortado para não tocar a rede real');
    // Abrir a conversa com a rede respondendo; o modo do cenário entra depois, senão a
    // própria carga da conversa ficaria pendurada e o teste esperaria para sempre.
    await ev(`window.abrir(1, 'Conversa fictícia')`);
    await esperar(1200);
    await ev(`window.__rede.estado.modo = ${JSON.stringify(modo)}`);
    await ev(`window.__rede.limpar()`);
  }
  async function enviarTexto(texto, vezes) {
    await ev(`(() => { const c = document.getElementById('entrada'); c.value = ${JSON.stringify(texto)}; c.dispatchEvent(new Event('input', { bubbles: true })); })()`);
    for (let i = 0; i < (vezes || 1); i++) {
      await ev(`document.getElementById('entrada').dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true }))`);
      await esperar(80);
    }
  }

  try {
    // 1. envio que dá certo
    await abrirCenario('ok');
    await enviarTexto('texto fictício de sucesso');
    await esperar(2500);
    const sucesso = await tela();
    ok('envio normal: um único comentário é criado', sucesso.posts === 1, String(sucesso.posts));
    ok('envio normal: o compositor fica vazio', sucesso.caixa === '', JSON.stringify(sucesso.caixa));
    ok('envio normal: nada é marcado como não confirmado', sucesso.marcada === false);
    ok('envio normal: a tela passa a falar em fila, com o motor acordado',
      /Mensagem criada/.test(sucesso.pensando || ''), sucesso.pensando || 'sem estado');

    // 2. recusa fechada (422)
    await abrirCenario('recusa');
    await enviarTexto('texto fictício recusado');
    await esperar(2500);
    const recusa = await tela();
    ok('recusa: o texto volta para o campo de escrever', recusa.caixa === 'texto fictício recusado', JSON.stringify(recusa.caixa));
    ok('recusa: a bolha fica marcada como não confirmada', recusa.marcada === true);
    ok('recusa: o botão de enviar volta a funcionar', recusa.botaoDesativado === false);
    ok('recusa: a mensagem diz que o serviço recusou', /recusou o envio/.test(recusa.ultimaBolha), recusa.ultimaBolha);

    // 3. falha ambígua (500)
    await abrirCenario('erro500');
    await enviarTexto('texto fictício ambíguo');
    await esperar(2500);
    const incerto = await tela();
    ok('falha 500: o texto volta para o campo', incerto.caixa === 'texto fictício ambíguo', JSON.stringify(incerto.caixa));
    ok('falha 500: nada é reenviado sozinho (um único POST)', incerto.posts === 1, String(incerto.posts));

    // 4. servidor que nunca responde
    await abrirCenario('pendura');
    await enviarTexto('texto fictício pendurado');
    const durante = await tela();
    await esperar(4000);
    const depois = await tela();
    ok('servidor mudo: o botão não fica desativado para sempre', depois.botaoDesativado === false);
    ok('servidor mudo: o texto volta para o campo', depois.caixa === 'texto fictício pendurado', JSON.stringify(depois.caixa));
    ok('servidor mudo: a bolha fica marcada como não confirmada', depois.marcada === true);
    ok('servidor mudo: o estado fala de prazo, não de fila', /não respondeu a tempo|Não consegui confirmar/.test(depois.ultimaBolha), depois.ultimaBolha);
    ok('durante o envio a tela não promete fila',
      !/na fila há/.test(durante.pensando || ''), durante.pensando || 'sem estado');
    ok('servidor mudo: nada é reenviado sozinho', depois.posts === 1, String(depois.posts));

    // 5. primeira mensagem de uma conversa nova (cria a conversa): falha devolve o texto
    await cdp.enviar('Page.navigate', { url: base + '/index.html' });
    await esperar(2000);
    await ev(`localStorage.setItem('assistente_rebocl_token', 'token-ficticio-de-teste');
              localStorage.setItem('assistente_rebocl_rascunhos_optin_v1', '0');
              localStorage.removeItem('rebocl_conv'); localStorage.removeItem('rebocl_conv_titulo');`);
    await cdp.enviar('Page.navigate', { url: base + '/index.html' });
    await esperar(2500);
    await ev(`window.__rede.estado.modo = 'recusa'`);
    await ev(`window.__rede.limpar()`);
    await enviarTexto('primeira mensagem fictícia que falha');
    await esperar(2500);
    const primeira = await tela();
    ok('conversa nova recusada: o texto volta para o campo', primeira.caixa === 'primeira mensagem fictícia que falha', JSON.stringify(primeira.caixa));
    ok('conversa nova recusada: a bolha fica marcada como não confirmada', primeira.marcada === true);

    // 6. Enter repetido
    await abrirCenario('ok');
    await enviarTexto('texto fictício enviado três vezes', 3);
    await esperar(3000);
    const repetido = await tela();
    ok('Enter repetido cria um comentário só', repetido.posts === 1, String(repetido.posts));
  } catch (e) {
    falhas++;
    console.log('✘ erro no cenário de navegador — ' + e.message);
  } finally {
    try { cdp.fechar(); } catch (e) {}
    matarEClarear(navegador, perfil, servidor);
  }

  clearTimeout(vigia);
  console.log('\ncontrato da conversa: ' + certos + '/' + (certos + falhas));
  process.exit(falhas ? 1 : 0);
})();
