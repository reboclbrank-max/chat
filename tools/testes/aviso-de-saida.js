// Contrato do AVISO DE SAÍDA — fechar ou recarregar deixando coisa para trás.
//
// Medido em 10/12/2026 (Chromium headless, rede falsa injetada antes dos scripts): o chat NÃO
// avisava nada. Fechar a aba com uma mensagem em envio, com um texto que só existia no campo
// (rascunhos desligados, o padrão) ou com uma mensagem marcada como não confirmada perdia tudo em
// silêncio. `index.html` não tinha NENHUM `beforeunload`.
//
// O aviso é o do navegador (`beforeunload`), não guarda conteúdo: lê o estado na hora e não
// escreve em localStorage. Este arquivo prova QUANDO ele aparece e QUANDO some:
//
//   aparece: envio em voo · texto no campo que não está guardado (rascunhos desligados, ou
//            diferente do rascunho salvo) · última mensagem do dono marcada como não confirmada
//            e fora do campo.
//   desaparece: campo vazio · o mesmo texto já salvo como rascunho (consentimento) · envio que
//            terminou (deu certo ou falhou e devolveu o texto ao campo) · mensagem confirmada
//            depois da marcada.
//
// LIMITE DECLARADO: navegador só mostra o diálogo com interação prévia do usuário e pode ignorá-lo;
// sistema operacional pode encerrar o processo sem passar por aqui. Isto reduz perda acidental —
// não protege contra todo fechamento. Por isso o teste verifica a DECISÃO do código (evento
// prevenido e mensagem marcada), não a caixa de diálogo do sistema.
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

// ── estático ───────────────────────────────────────────────────────────────────────────
const html = fs.readFileSync(path.join(RAIZ, 'index.html'), 'utf8');
function entre(texto, inicio, fim) {
  const a = texto.indexOf(inicio);
  const b = texto.indexOf(fim, a);
  return a < 0 || b < 0 ? '' : texto.slice(a, b);
}
const bloco = entre(html, '// AVISO DE SAÍDA', 'function avisarRascunhoPreservadoAposFalha()');

ok('a página registra um aviso de saída uma vez só', /avisoDeSaidaInstalado/.test(bloco) &&
  /addEventListener\('beforeunload'/.test(bloco) && /instalarAvisoSaida\(\);/.test(html));
ok('o aviso usa preventDefault + returnValue (o que o navegador reconhece)',
  /evento\.preventDefault\(\)/.test(bloco) && /evento\.returnValue = MENSAGEM_SAIDA/.test(bloco));
ok('o aviso NÃO grava conteúdo nenhum',
  !/localStorage\.setItem/.test(bloco) && !/salvarRascunhoAtual|gravarRascunhosLocais/.test(bloco));
ok('o código declara o limite: o navegador pode não exibir o diálogo',
  /pode não exibir diálogo/.test(bloco) && /não protege\s*\n?\/\/\s*contra todo fechamento|não protege/.test(bloco));
ok('o aviso considera envio em voo, campo não guardado e mensagem não confirmada',
  /envioEmAndamento/.test(bloco) && /escritaEmAndamento/.test(bloco) &&
  /optinRascunhosAtivo/.test(bloco) && /nao-confirmada/.test(bloco));
ok('o texto da bolha marcada fica no DOM, não no armazenamento',
  /setAttribute\('data-texto-original', textoOriginal\)/.test(html) &&
  !/data-texto-original/.test(entre(html, 'function salvarRascunhoAtual', 'function limparRascunhoPorChave')));

// ── comportamento ─────────────────────────────────────────────────────────────────────
const REDE_FALSA = fs.readFileSync(path.join(__dirname, 'conversa-envio.js'), 'utf8')
  .match(/const REDE_FALSA = `([\s\S]*?)\n`;/)[1];

// Um travamento vira falha explícita em vez de consumir o tempo do CI.
const vigia = setTimeout(() => {
  console.log('✘ o contrato travou: um diálogo ficou aberto ou uma navegação nunca terminou');
  process.exit(1);
}, 150000);
if (vigia.unref) vigia.unref();

(async () => {
  const bin = chromium();
  if (!bin) {
    console.log('contrato do aviso de saída: sem navegador neste ambiente');
    console.log('SKIP: nenhum Chromium disponível para abrir a página');
    process.exit(0);
  }
  const servidor = await servir(0, RAIZ);
  const base = 'http://127.0.0.1:' + servidor.address().port;
  const perfil = fs.mkdtempSync(path.join(os.tmpdir(), 'perfil-saida-'));
  const { navegador, alvo } = await abrirNavegador({ bin, portaCdp: porta(14), perfil });
  const cdp = conectar(alvo.webSocketDebuggerUrl);
  await cdp.pronto;
  await cdp.enviar('Page.enable');
  await cdp.enviar('Runtime.enable');
  await cdp.enviar('Network.enable');
  await cdp.enviar('Network.setBlockedURLs', { urls: ['https://*'] });
  await cdp.enviar('Page.addScriptToEvaluateOnNewDocument', { source: REDE_FALSA });
  const ev = async (expr) => {
    const r = await cdp.enviar('Runtime.evaluate', { expression: expr, returnByValue: true, awaitPromise: true });
    if (r.exceptionDetails) throw new Error((r.exceptionDetails.exception || {}).description);
    return r.result.value;
  };
  // Dispara um beforeunload de verdade na página e devolve o que o handler fez.
  const dispararSaida = () => ev(`(() => {
    const evento = new Event('beforeunload', { cancelable: true });
    const continuou = window.dispatchEvent(evento);
    return { prevenido: evento.defaultPrevented, continuou, returnValue: String(evento.returnValue || '') };
  })()`);

  const contarDialogos = () => cdp.eventos.filter((e) => e.method === 'Page.javascriptDialogOpening').length;
  // Navegação que não trava: se um diálogo abrir, ele é respondido e a navegação segue.
  async function navegar(url, aceitar) {
    cdp.enviar('Page.navigate', { url }).catch(() => {});
    await esperar(1800);
    if (contarDialogos() > dialogosRespondidos) {
      dialogosRespondidos = contarDialogos();
      await cdp.enviar('Page.handleJavaScriptDialog', { accept: aceitar !== false }).catch(() => {});
      await esperar(900);
    }
    return contarDialogos();
  }
  let dialogosRespondidos = 0;

  async function abrir({ texto, optin }) {
    // limpa o campo antes de navegar, senão o próprio aviso abre diálogo e bloqueia o teste
    await ev(`(() => { const c = document.getElementById('entrada'); if (c) { c.value = ''; c.dispatchEvent(new Event('input', { bubbles: true })); } })()`).catch(() => {});
    await navegar(base + '/index.html');
    await ev(`localStorage.setItem('assistente_rebocl_token', 'token-ficticio-de-teste');
              localStorage.setItem('assistente_rebocl_rascunhos_optin_v1', ${JSON.stringify(optin || '0')});
              localStorage.removeItem('rebocl_conv'); localStorage.removeItem('rebocl_conv_titulo');
              localStorage.removeItem('assistente_rebocl_rascunhos_v1');`);
    await navegar(base + '/index.html');
    await esperar(600);
    if (await ev('typeof window.__rede') !== 'object') throw new Error('rede falsa ausente');
    if (texto) {
      await ev(`(() => { const c = document.getElementById('entrada'); c.value = ${JSON.stringify(texto)}; c.dispatchEvent(new Event('input', { bubbles: true })); })()`);
    }
  }

  try {
    // 1. nada em risco: não avisa
    await abrir({ texto: '' });
    const limpo = await dispararSaida();
    ok('sem nada em risco o aviso não aparece', limpo.prevenido === false && limpo.continuou === true, JSON.stringify(limpo));
    ok('sem nada em risco o veredito é "não avisar"', (await ev('JSON.stringify(deveAvisarSaida())')) === '{"avisar":false,"motivo":""}');

    // 2. texto no campo, rascunhos desligados
    await ev(`(() => { const c = document.getElementById('entrada'); c.value = 'texto fictício no campo'; c.dispatchEvent(new Event('input', { bubbles: true })); })()`);
    const comTexto = await dispararSaida();
    const vereditoCampo = JSON.parse(await ev('JSON.stringify(deveAvisarSaida())'));
    ok('texto no campo (rascunhos desligados) avisa', comTexto.prevenido === true && comTexto.continuou === false);
    ok('o motivo é o campo', vereditoCampo.motivo === 'campo', JSON.stringify(vereditoCampo));
    // `Event.returnValue` (legado) lê `false` quando o evento foi cancelado — o texto em si só o
// BeforeUnloadEvent nativo carrega, e ele não é construível em teste. O cancelamento é a prova.
ok('o evento é cancelado (é o que faz o navegador perguntar)',
  comTexto.prevenido === true && comTexto.continuou === false, JSON.stringify(comTexto));

    // 3. nada foi gravado ao avisar
    const guardado = await ev(`JSON.stringify(localStorage)`);
    ok('avisar não grava conteúdo no navegador', !/texto fictício no campo/.test(guardado), guardado.slice(0, 80));

    // 4. campo esvaziado: para de avisar
    await ev(`(() => { const c = document.getElementById('entrada'); c.value = ''; c.dispatchEvent(new Event('input', { bubbles: true })); })()`);
    ok('campo vazio: o aviso para', (await ev('JSON.stringify(deveAvisarSaida())')) === '{"avisar":false,"motivo":""}');

    // 5. rascunhos LIGADOS e o texto salvo: consentimento cobre, não avisa
    await abrir({ texto: '', optin: '1' });
    await ev(`(() => { const c = document.getElementById('entrada'); c.value = 'texto fictício guardado'; c.dispatchEvent(new Event('input', { bubbles: true })); })()`);
    await esperar(500);
    const comRascunho = JSON.parse(await ev('JSON.stringify(deveAvisarSaida())'));
    ok('texto já salvo como rascunho (com consentimento) não gera aviso', comRascunho.avisar === false, JSON.stringify(comRascunho));
    await ev(`(() => { const c = document.getElementById('entrada'); c.value = 'texto fictício guardado e mudado'; c.dispatchEvent(new Event('input', { bubbles: true })); })()`);
    const mudado = JSON.parse(await ev('JSON.stringify(deveAvisarSaida())'));
    ok('texto mudado depois do rascunho salvo volta a avisar', mudado.avisar === true && mudado.motivo === 'campo', JSON.stringify(mudado));

    // 6. envio em voo
    await abrir({ texto: '' });
    await ev(`window.abrir(1, 'Conversa fictícia')`);
    await esperar(1200);
    await ev(`window.__rede.estado.modo = 'pendura'; window.__rede.limpar()`);
    await ev(`(() => { const c = document.getElementById('entrada'); c.value = 'texto fictício em envio'; c.dispatchEvent(new Event('input', { bubbles: true })); })()`);
    await ev(`document.getElementById('entrada').dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true }))`);
    await esperar(400);
    const emVoo = JSON.parse(await ev('JSON.stringify(deveAvisarSaida())'));
    ok('mensagem em envio avisa antes de sair', emVoo.avisar === true && emVoo.motivo === 'envio', JSON.stringify(emVoo));

    // 7. depois do prazo: o envio acabou (o texto voltou ao campo — então o motivo muda, não some)
    await esperar(4000);
    const depoisDoPrazo = JSON.parse(await ev('JSON.stringify(deveAvisarSaida())'));
    ok('envio terminado deixa de ser "envio"', depoisDoPrazo.motivo !== 'envio', JSON.stringify(depoisDoPrazo));
    ok('com o texto de volta no campo, o aviso continua (mas pelo motivo certo)',
      depoisDoPrazo.avisar === true && depoisDoPrazo.motivo === 'campo', JSON.stringify(depoisDoPrazo));

    // 8. texto removido do campo: o motivo passa a ser a mensagem não confirmada
    await ev(`(() => { const c = document.getElementById('entrada'); c.value = ''; c.dispatchEvent(new Event('input', { bubbles: true })); })()`);
    const naoConfirmada = JSON.parse(await ev('JSON.stringify(deveAvisarSaida())'));
    ok('mensagem não confirmada, fora do campo, mantém o aviso', naoConfirmada.avisar === true && naoConfirmada.motivo === 'nao-confirmada', JSON.stringify(naoConfirmada));

    // 9. CENÁRIO A/B (10/12/2026): A falha e fica recuperável; DEPOIS uma mensagem DIFERENTE (B)
    //    é confirmada. A continua em risco — antes, uma B confirmada apagava o aviso e A morria
    //    em silêncio no primeiro recarregamento.
    await abrir({ texto: '' });
    await ev(`window.abrir(1, 'Conversa fictícia')`);
    await esperar(1200);
    await ev(`window.__rede.estado.modo = 'recusa'; window.__rede.limpar()`);
    await ev(`(() => { const c = document.getElementById('entrada'); c.value = 'mensagem A que falha'; c.dispatchEvent(new Event('input', { bubbles: true })); })()`);
    await ev(`document.getElementById('entrada').dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true }))`);
    await esperar(2500);
    await ev(`(() => { const c = document.getElementById('entrada'); c.value = ''; c.dispatchEvent(new Event('input', { bubbles: true })); })()`);
    const aEmRisco = JSON.parse(await ev('JSON.stringify(deveAvisarSaida())'));
    ok('A (que falhou) fora do campo mantém o aviso', aEmRisco.avisar === true && aEmRisco.motivo === 'nao-confirmada', JSON.stringify(aEmRisco));

    await ev(`window.__rede.estado.modo = 'ok'`);
    await ev(`(() => { const c = document.getElementById('entrada'); c.value = 'mensagem B confirmada'; c.dispatchEvent(new Event('input', { bubbles: true })); })()`);
    await ev(`document.getElementById('entrada').dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true }))`);
    await esperar(3000);
    const depoisDeB = JSON.parse(await ev('JSON.stringify(deveAvisarSaida())'));
    ok('B confirmada NÃO apaga o risco da A que falhou', depoisDeB.avisar === true && depoisDeB.motivo === 'nao-confirmada', JSON.stringify(depoisDeB));
    const aAindaRecuperavel = await ev(`(() => {
      const bolhas = Array.prototype.slice.call(document.querySelectorAll('#msgs .bolha.user'));
      const a = bolhas.find((b) => (b.getAttribute('data-texto-original') || '').indexOf('mensagem A que falha') === 0);
      return a ? { existe: true, temRecuperar: !!a.querySelector('.recuperar-texto'), temDescartar: !!a.querySelector('.descartar-aviso'), marcada: a.classList.contains('nao-confirmada') } : { existe: false };
    })()`);
    ok('A continua na tela, marcada e com botões depois de B confirmada',
      aAindaRecuperavel.existe === true && aAindaRecuperavel.marcada === true &&
      aAindaRecuperavel.temRecuperar === true && aAindaRecuperavel.temDescartar === true, JSON.stringify(aAindaRecuperavel));

    await ev(`(() => {
      const bolhas = Array.prototype.slice.call(document.querySelectorAll('#msgs .bolha.user'));
      const a = bolhas.find((b) => (b.getAttribute('data-texto-original') || '').indexOf('mensagem A que falha') === 0);
      if (a) a.querySelector('.recuperar-texto').click();
    })()`);
    await esperar(600);
    ok('recuperar A depois de B devolve o texto de A ao campo',
      (await ev("document.getElementById('entrada').value")) === 'mensagem A que falha',
      JSON.stringify(await ev("document.getElementById('entrada').value")));

    // 10. descarte consciente: o dono diz que não quer mais o aviso sobre A
    await ev(`(() => { const c = document.getElementById('entrada'); c.value = ''; c.dispatchEvent(new Event('input', { bubbles: true })); })()`);
    const antesDeDescartar = JSON.parse(await ev('JSON.stringify(deveAvisarSaida())'));
    await ev(`(() => {
      const bolhas = Array.prototype.slice.call(document.querySelectorAll('#msgs .bolha.user'));
      const a = bolhas.find((b) => (b.getAttribute('data-texto-original') || '').indexOf('mensagem A que falha') === 0);
      if (a) a.querySelector('.descartar-aviso').click();
    })()`);
    await esperar(400);
    const depoisDeDescartar = JSON.parse(await ev('JSON.stringify(deveAvisarSaida())'));
    ok('descartar o aviso de A para o aviso de saída', antesDeDescartar.avisar === true && depoisDeDescartar.avisar === false,
      JSON.stringify({ antes: antesDeDescartar, depois: depoisDeDescartar }));
    const aAindaNaTela = await ev(`(() => {
      const bolhas = Array.prototype.slice.call(document.querySelectorAll('#msgs .bolha.user'));
      const a = bolhas.find((b) => (b.getAttribute('data-texto-original') || '').indexOf('mensagem A que falha') === 0);
      return a ? (a.textContent || '').indexOf('aviso descartado por você') !== -1 : false;
    })()`);
    ok('descartar não apaga o texto: A continua na tela, com o registro do descarte', aAindaNaTela === true);

    // 11. mesma mensagem reenviada: B é a confirmação da própria A (não é mensagem nova)
    await abrir({ texto: '' });
    await ev(`window.abrir(1, 'Conversa fictícia')`);
    await esperar(1200);
    await ev(`window.__rede.estado.modo = 'recusa'; window.__rede.limpar()`);
    await ev(`(() => { const c = document.getElementById('entrada'); c.value = 'texto fictício repetido'; c.dispatchEvent(new Event('input', { bubbles: true })); })()`);
    await ev(`document.getElementById('entrada').dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true }))`);
    await esperar(2500);
    const antesDoReenvio = JSON.parse(await ev('JSON.stringify(deveAvisarSaida())'));
    await ev(`window.__rede.estado.modo = 'ok'`);
    await ev(`document.getElementById('entrada').dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true }))`);
    await esperar(3000);
    const depoisDoReenvio = JSON.parse(await ev('JSON.stringify(deveAvisarSaida())'));
    const marcaResolvida = await ev(`(() => {
      const b = Array.prototype.slice.call(document.querySelectorAll('#msgs .bolha.user'))
        .find((x) => (x.getAttribute('data-texto-original') || '').indexOf('texto fictício repetido') === 0);
      return b ? { confirmada: b.classList.contains('confirmada-depois'), texto: (b.textContent || '').slice(0, 120) } : null;
    })()`);
    ok('reenviar o MESMO texto resolve a pendência (é confirmação da própria mensagem)',
      antesDoReenvio.avisar === true && depoisDoReenvio.avisar === false, JSON.stringify({ antes: antesDoReenvio, depois: depoisDoReenvio }));
    ok('a bolha antiga passa a dizer que foi confirmada depois',
      marcaResolvida && marcaResolvida.confirmada === true && /confirmada depois/.test(marcaResolvida.texto), JSON.stringify(marcaResolvida));

    // 10. o aviso é instalado uma vez só
    ok('instalar de novo não duplica o ouvinte', (await ev('instalarAvisoSaida()')) === false);

    // 11. PROVA REAL: navegação de verdade abre o diálogo beforeunload do navegador
    // (Chrome só abre com interação prévia do usuário; por isso o focus() com userGesture).
    await abrir({ texto: '' });
    await cdp.enviar('Runtime.evaluate', { expression: `(() => { const c = document.getElementById('entrada'); c.focus(); c.value = 'texto fictício com aviso real'; c.dispatchEvent(new Event('input', { bubbles: true })); })()`, userGesture: true });
    await esperar(300);
    const antes = contarDialogos();
    cdp.enviar('Page.navigate', { url: base + '/console.html' }).catch(() => {});
    await esperar(2500);
    const abertos = contarDialogos() - antes;
    ok('navegação de verdade abre o diálogo do navegador quando há texto no campo', abertos >= 1, 'diálogos: ' + abertos);
    if (abertos) {
      dialogosRespondidos = contarDialogos();
      await cdp.enviar('Page.handleJavaScriptDialog', { accept: false }).catch(() => {});
      await esperar(800);
      ok('cancelar o diálogo mantém a pessoa na página (o texto não é perdido)',
        (await ev('location.pathname')) === '/index.html');
    }

    // 12. e sem nada em risco a navegação passa direto, sem diálogo
    await abrir({ texto: '' });
    await cdp.enviar('Runtime.evaluate', { expression: "document.getElementById('entrada').focus()", userGesture: true });
    await esperar(200);
    const antesLimpo = contarDialogos();
    cdp.enviar('Page.navigate', { url: base + '/console.html' }).catch(() => {});
    await esperar(2500);
    const abertosLimpo = contarDialogos() - antesLimpo;
    if (abertosLimpo) { dialogosRespondidos = contarDialogos(); await cdp.enviar('Page.handleJavaScriptDialog', { accept: true }).catch(() => {}); await esperar(800); }
    ok('sem nada em risco a navegação não é interrompida', abertosLimpo === 0 && (await ev('location.pathname')) === '/console.html',
      'diálogos: ' + abertosLimpo);
  } catch (e) {
    falhas++;
    console.log('✘ erro no cenário de navegador — ' + e.message);
  } finally {
    try { cdp.fechar(); } catch (e) {}
    matarEClarear(navegador, perfil, servidor);
  }

  clearTimeout(vigia);
  console.log('\ncontrato do aviso de saída: ' + certos + '/' + (certos + falhas));
  process.exit(falhas ? 1 : 0);
})();
