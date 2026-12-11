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

    // 9. CENÁRIO A/B (12/12/2026): A falha e fica recuperável; depois uma mensagem B com o MESMO
    //    texto é confirmada. Texto igual NÃO é o mesmo envio: A continua sem confirmação, o aviso
    //    continua valendo e nada é reenviado sozinho. O que confirma é o id daquele envio.
    const conversaFicticia = async (n) => { await ev(`window.abrir(${n}, 'Conversa fictícia')`); await esperar(1400); };
    const enviar = async (texto) => {
      await ev(`(() => { const c = document.getElementById('entrada'); c.value = ${JSON.stringify(texto)}; c.dispatchEvent(new Event('input', { bubbles: true })); })()`);
      await ev(`document.getElementById('entrada').dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true }))`);
    };
    const limparCampo = async () => ev(`(() => { const c = document.getElementById('entrada'); c.value = ''; c.dispatchEvent(new Event('input', { bubbles: true })); })()`);
    const retrato = () => ev(`(() => Array.prototype.slice.call(document.querySelectorAll('#msgs .bolha.user')).map(function (b) {
      var m = b.querySelector('.marca-falha');
      var n = b.querySelector('.mesmo-texto');
      return {
        conteudo: String(b.textContent || '').replace(/\\s+/g, ' ').trim().slice(0, 60),
        original: b.getAttribute('data-texto-original') || '',
        envio: b.getAttribute('data-envio-id') || '',
        conversa: b.getAttribute('data-conversa') || '',
        marcada: b.classList.contains('nao-confirmada'),
        confirmada: b.classList.contains('envio-confirmado'),
        descartada: b.classList.contains('aviso-descartado'),
        textoDaMarca: m ? String(m.textContent || '').replace(/\\s+/g, ' ').trim() : '',
        nota: n ? String(n.textContent || '').trim() : '',
        temRecuperar: !!b.querySelector('.recuperar-texto'),
        temDescartar: !!b.querySelector('.descartar-aviso')
      };
    }))()`);
    const registrosDoEnvio = async (texto) => JSON.parse(await ev(`(() => JSON.stringify(enviosDoDono
      .filter(function (x) { return x.texto === ${JSON.stringify(texto)}; })
      .map(function (x) { return { id: x.id, estado: x.estado, idServidor: x.idServidor, conversa: x.conversa }; })))()`));
    const registroEmAberto = async (texto) => (await registrosDoEnvio(texto)).find((r) => r.estado !== 'confirmada') || null;

    // 9a. A recusada pelo serviço: marcada, recuperável, aviso valendo
    await abrir({ texto: '' });
    await conversaFicticia(1);
    await ev(`window.__rede.estado.modo = 'recusa'; window.__rede.limpar()`);
    await enviar('mensagem A que falha');
    await esperar(2500);
    await limparCampo();
    const riscoA = JSON.parse(await ev('JSON.stringify(deveAvisarSaida())'));
    const aMarcada = (await retrato()).find((r) => r.original === 'mensagem A que falha');
    ok('A recusada pelo serviço fica marcada, com aviso de saída e os dois botões',
      riscoA.avisar === true && riscoA.motivo === 'nao-confirmada' && aMarcada && aMarcada.marcada === true &&
      aMarcada.temRecuperar === true && aMarcada.temDescartar === true, JSON.stringify({ riscoA, aMarcada }));
    ok('a marca de A informa a resposta de erro, com o código, sem garantir que não chegou',
      !!aMarcada && /respondeu com erro/.test(aMarcada.textoDaMarca) && /HTTP 422/.test(aMarcada.textoDaMarca) &&
      /não dá para garantir que não chegou/.test(aMarcada.textoDaMarca) && !/nada indica que chegou/.test(aMarcada.textoDaMarca),
      aMarcada && aMarcada.textoDaMarca);

    // 9b. B, com o MESMO texto, é confirmada — e isso não confirma A
    await ev(`window.__rede.estado.modo = 'ok'; window.__rede.limpar()`);
    await enviar('mensagem A que falha');
    await esperar(3000);
    await limparCampo();
    const retratoAB = await retrato();
    const aDepoisDeB = retratoAB.find((r) => r.original === 'mensagem A que falha');
    const bConfirmada = retratoAB.find((r) => r.confirmada === true && /mensagem A que falha/.test(r.conteudo));
    const vereditoDepoisDeB = JSON.parse(await ev('JSON.stringify(deveAvisarSaida())'));
    const postsDepoisDeB = await ev('window.__rede.posts()');
    const registroADepoisDeB = await registroEmAberto('mensagem A que falha');
    ok('B com o mesmo texto é confirmada pelo serviço (id próprio)',
      !!bConfirmada, JSON.stringify(bConfirmada));
    ok('texto igual NÃO confirma A: ela continua marcada e sem confirmação',
      !!aDepoisDeB && aDepoisDeB.marcada === true && aDepoisDeB.confirmada === false, JSON.stringify(aDepoisDeB));
    ok('o aviso de saída continua apontando A como não confirmada',
      vereditoDepoisDeB.avisar === true && vereditoDepoisDeB.motivo === 'nao-confirmada', JSON.stringify(vereditoDepoisDeB));
    ok('A recebe a nota de que B foi confirmada e que isso não é a confirmação dela',
      !!aDepoisDeB && !!bConfirmada && /mesmo texto/.test(aDepoisDeB.nota) && /NÃO confirma/.test(aDepoisDeB.nota),
      aDepoisDeB && aDepoisDeB.nota);
    ok('nada foi reenviado sozinho: um único POST nesta rodada', postsDepoisDeB === 1, String(postsDepoisDeB));
    ok('no registro, A continua em aberto e B tem o id do serviço',
      !!registroADepoisDeB && registroADepoisDeB.estado !== 'confirmada' && registroADepoisDeB.idServidor === null,
      JSON.stringify(registroADepoisDeB));

    // 9c. A continua recuperável e o descarte é consciente
    await ev(`(() => { const b = Array.prototype.slice.call(document.querySelectorAll('#msgs .bolha.user'))
      .find(function (x) { return x.getAttribute('data-texto-original') === 'mensagem A que falha'; });
      if (b) b.querySelector('.recuperar-texto').click(); })()`);
    await esperar(600);
    ok('recuperar A depois de B devolve o texto de A ao campo',
      (await ev("document.getElementById('entrada').value")) === 'mensagem A que falha',
      JSON.stringify(await ev("document.getElementById('entrada').value")));
    await limparCampo();
    const antesDeDescartar = JSON.parse(await ev('JSON.stringify(deveAvisarSaida())'));
    await ev(`(() => { const b = Array.prototype.slice.call(document.querySelectorAll('#msgs .bolha.user'))
      .find(function (x) { return x.getAttribute('data-texto-original') === 'mensagem A que falha'; });
      if (b) b.querySelector('.descartar-aviso').click(); })()`);
    await esperar(400);
    const depoisDeDescartar = JSON.parse(await ev('JSON.stringify(deveAvisarSaida())'));
    const aDescartada = (await retrato()).find((r) => r.original === 'mensagem A que falha');
    const registroADescartado = await registroEmAberto('mensagem A que falha');
    ok('descartar o aviso de A baixa o veredito (escolha do dono)',
      antesDeDescartar.avisar === true && depoisDeDescartar.avisar === false,
      JSON.stringify({ antes: antesDeDescartar, depois: depoisDeDescartar }));
    ok('descartar não apaga o texto: A continua na tela com o registro do descarte',
      !!aDescartada && /aviso descartado por você/.test(aDescartada.textoDaMarca) && !!registroADescartado &&
      registroADescartado.estado === 'descartada', JSON.stringify({ aDescartada, registroADescartado }));

    // 10. A CHEGOU ao servidor, mas a resposta se perdeu (e B igual também chegou)
    await abrir({ texto: '' });
    await conversaFicticia(1);
    await ev(`window.__rede.servidor.comentarios.length = 0; window.__rede.estado.modo = 'perde-resposta'; window.__rede.limpar()`);
    await enviar('mensagem A com resposta perdida');
    await esperar(3500);
    const chegouNoServidor = await ev('window.__rede.servidor.comentarios.length');
    const aPerdida = (await retrato()).find((r) => r.original === 'mensagem A com resposta perdida');
    await limparCampo();
    const vereditoPerdida = JSON.parse(await ev('JSON.stringify(deveAvisarSaida())'));
    ok('o servidor fictício recebeu A mesmo com a resposta perdida', chegouNoServidor === 1, String(chegouNoServidor));
    ok('A sem resposta fica marcada e admite que pode já ter chegado',
      !!aPerdida && aPerdida.marcada === true && /pode já ter chegado/.test(aPerdida.textoDaMarca), aPerdida && aPerdida.textoDaMarca);
    ok('sem resposta, o aviso de saída continua valendo', vereditoPerdida.avisar === true, JSON.stringify(vereditoPerdida));
    await ev(`window.__rede.estado.modo = 'ok'; window.__rede.limpar()`);
    await enviar('mensagem A com resposta perdida');
    await esperar(3000);
    await limparCampo();
    const depoisDaPerdida = (await retrato()).find((r) => r.original === 'mensagem A com resposta perdida');
    const vereditoDepoisDaPerdida = JSON.parse(await ev('JSON.stringify(deveAvisarSaida())'));
    const postsPerdida = await ev('window.__rede.posts()');
    ok('B igual chegando NÃO transforma A em confirmada (a resposta perdida continua em aberto)',
      !!depoisDaPerdida && depoisDaPerdida.marcada === true && depoisDaPerdida.confirmada === false,
      JSON.stringify(depoisDaPerdida));
    ok('e o aviso continua valendo depois de B igual', vereditoDepoisDaPerdida.avisar === true, JSON.stringify(vereditoDepoisDaPerdida));
    ok('nenhum reenvio automático de A: um único POST', postsPerdida === 1, String(postsPerdida));
    ok('com A sem resposta, a nota de B igual avisa que A pode já ter chegado',
      !!depoisDaPerdida && /mesmo texto/.test(depoisDaPerdida.nota) && /pode já ter chegado/.test(depoisDaPerdida.nota),
      depoisDaPerdida && depoisDaPerdida.nota);

    // 11. A NÃO chegou (a rede caiu) e B igual chegou
    await abrir({ texto: '' });
    await conversaFicticia(1);
    await ev(`window.__rede.servidor.comentarios.length = 0; window.__rede.estado.modo = 'caiu'; window.__rede.limpar()`);
    await enviar('mensagem A que não chegou');
    await esperar(2500);
    const naoChegouNoServidor = await ev('window.__rede.servidor.comentarios.length');
    const aCaiu = (await retrato()).find((r) => r.original === 'mensagem A que não chegou');
    ok('no cenário de queda o servidor fictício não recebeu A', naoChegouNoServidor === 0, String(naoChegouNoServidor));
    ok('A sem resposta de rede também fica marcada e sem promessa de entrega',
      !!aCaiu && aCaiu.marcada === true && /pode já ter chegado/.test(aCaiu.textoDaMarca), aCaiu && aCaiu.textoDaMarca);
    await ev(`window.__rede.estado.modo = 'ok'; window.__rede.limpar()`);
    await enviar('mensagem A que não chegou');
    await esperar(3000);
    await limparCampo();
    const depoisDaQueda = (await retrato()).find((r) => r.original === 'mensagem A que não chegou');
    const vereditoQueda = JSON.parse(await ev('JSON.stringify(deveAvisarSaida())'));
    ok('B igual chegando não confirma A, mesmo quando A não chegou',
      !!depoisDaQueda && depoisDaQueda.marcada === true && depoisDaQueda.confirmada === false,
      JSON.stringify(depoisDaQueda));
    ok('o aviso continua valendo no cenário de queda', vereditoQueda.avisar === true && vereditoQueda.motivo === 'nao-confirmada', JSON.stringify(vereditoQueda));

    // 12. MENSAGENS IGUAIS EM CONVERSAS DIFERENTES: a nota só vale dentro da mesma conversa
    const notaPorConversa = await ev(`(() => {
      const msgs = document.getElementById('msgs');
      const b = document.createElement('article');
      b.className = 'bolha user nao-confirmada';
      b.setAttribute('data-conversa', '1');
      b.setAttribute('data-envio-id', 'envio-ficticio-1');
      const m = document.createElement('div');
      m.className = 'marca-falha';
      m.textContent = 'marca fictícia';
      b.appendChild(m);
      msgs.appendChild(b);
      enviosDoDono.push({ id: 'envio-ficticio-1', texto: 'mensagem igual em outra conversa', conversa: '1', estado: 'incerta', idServidor: null, quando: new Date().toISOString() });
      const fora = anotarMesmoTextoConfirmado('mensagem igual em outra conversa', 4242, 2);
      const notaFora = !!b.querySelector('.mesmo-texto');
      const dentro = anotarMesmoTextoConfirmado('mensagem igual em outra conversa', 4242, 1);
      const notaDentro = !!b.querySelector('.mesmo-texto');
      const estado = envioDoDono('envio-ficticio-1').estado;
      b.remove();
      return { fora: fora, notaFora: notaFora, dentro: dentro, notaDentro: notaDentro, estado: estado };
    })()`);
    ok('texto igual em OUTRA conversa não gera nota nem mexe no estado',
      notaPorConversa.fora === 0 && notaPorConversa.notaFora === false, JSON.stringify(notaPorConversa));
    ok('na mesma conversa a nota aparece — e o estado continua em aberto',
      notaPorConversa.dentro === 1 && notaPorConversa.notaDentro === true && notaPorConversa.estado === 'incerta',
      JSON.stringify(notaPorConversa));
    // e no fluxo real: A falha na conversa 1, B igual é confirmada na conversa 2
    await abrir({ texto: '' });
    await conversaFicticia(1);
    await ev(`window.__rede.estado.modo = 'recusa'; window.__rede.limpar()`);
    await enviar('mensagem igual em conversas diferentes');
    await esperar(2500);
    await conversaFicticia(2);
    await ev(`window.__rede.estado.modo = 'ok'; window.__rede.limpar()`);
    await enviar('mensagem igual em conversas diferentes');
    await esperar(3000);
    const registrosConversas = await ev(`(() => JSON.stringify(enviosDoDono.filter(function (r) { return r.texto === 'mensagem igual em conversas diferentes'; })
      .map(function (r) { return { conversa: r.conversa, estado: r.estado, idServidor: r.idServidor }; })))()`);
    const lista = JSON.parse(registrosConversas);
    const naConversa1 = lista.find((r) => String(r.conversa) === '1');
    const naConversa2 = lista.find((r) => String(r.conversa) === '2');
    ok('na conversa 1 o envio que falhou continua em aberto; na conversa 2 o envio é o confirmado',
      !!naConversa1 && naConversa1.estado !== 'confirmada' && naConversa1.idServidor === null &&
      !!naConversa2 && naConversa2.estado === 'confirmada' && Number(naConversa2.idServidor) > 0,
      registrosConversas);

    // 13. a confirmação legítima existe e é amarrada ao envio (resposta daquele pedido, com id)
    await abrir({ texto: '' });
    await conversaFicticia(1);
    await ev(`window.__rede.estado.modo = 'ok'; window.__rede.limpar()`);
    await enviar('envio normal com prova');
    await esperar(2500);
    const provaDoEnvio = (await registrosDoEnvio('envio normal com prova')).pop();
    const bolhaConfirmada = (await retrato()).find((r) => r.confirmada === true && /envio normal com prova/.test(r.conteudo));
    ok('envio com resposta do serviço fica confirmado COM o id daquele envio',
      !!provaDoEnvio && provaDoEnvio.estado === 'confirmada' && Number(provaDoEnvio.idServidor) > 0, JSON.stringify(provaDoEnvio));
    ok('a bolha confirmada não pede aviso nem mostra botão de recuperar',
      !!bolhaConfirmada && bolhaConfirmada.marcada === false && bolhaConfirmada.temRecuperar === false, JSON.stringify(bolhaConfirmada));

    // 14. CONTRATO DA RESPOSTA: 201 sem id não confirma nada
    await abrir({ texto: '' });
    await conversaFicticia(1);
    await ev(`window.__rede.estado.modo = 'sem-id'; window.__rede.limpar()`);
    await enviar('resposta sem identificador');
    await esperar(2500);
    await limparCampo();
    const retratoSemId = await retrato();
    const bolhaSemId = retratoSemId.find((r) => r.confirmada === true && /resposta sem identificador/.test(r.conteudo));
    const marcaSemId = retratoSemId.find((r) => r.marcada === true && /resposta sem identificador/.test(r.conteudo));
    const registroSemId = await registroEmAberto('resposta sem identificador');
    const vereditoSemId = JSON.parse(await ev('JSON.stringify(deveAvisarSaida())'));
    ok('resposta 201 sem id NÃO confirma a mensagem', !bolhaSemId && !!marcaSemId, JSON.stringify({ bolhaSemId, marcaSemId }));
    ok('ela fica como "sem o identificador desta mensagem", com resultado incerto',
      !!marcaSemId && /sem o identificador desta mensagem/.test(marcaSemId.textoDaMarca), marcaSemId && marcaSemId.textoDaMarca);
    ok('no registro o estado é "sem-prova" e não há id do serviço',
      !!registroSemId && registroSemId.estado === 'sem-prova' && registroSemId.idServidor === null, JSON.stringify(registroSemId));
    ok('e o aviso de saída continua valendo', vereditoSemId.avisar === true && vereditoSemId.motivo === 'nao-confirmada', JSON.stringify(vereditoSemId));

    // 15. id que veio com o corpo de OUTRA mensagem também não confirma
    await abrir({ texto: '' });
    await conversaFicticia(1);
    await ev(`window.__rede.estado.modo = 'id-de-outra-mensagem'; window.__rede.limpar()`);
    await enviar('resposta com corpo trocado');
    await esperar(2500);
    await limparCampo();
    const retratoTrocado = await retrato();
    const bolhaTrocada = retratoTrocado.find((r) => r.confirmada === true && /resposta com corpo trocado/.test(r.conteudo));
    const marcaTrocada = retratoTrocado.find((r) => r.marcada === true && /resposta com corpo trocado/.test(r.conteudo));
    const registroTrocado = await registroEmAberto('resposta com corpo trocado');
    ok('resposta cujo corpo não é o que enviamos não confirma (id de outra mensagem)',
      !bolhaTrocada && !!marcaTrocada && !!registroTrocado && registroTrocado.idServidor === null,
      JSON.stringify({ bolhaTrocada, registroTrocado }));

    // 16. falha COMPROVADAMENTE local mantém a distinção: nada saiu do navegador
    const marcaLocal = await ev(`(() => {
      const msgs = document.getElementById('msgs');
      const b = document.createElement('article');
      b.className = 'bolha user';
      msgs.appendChild(b);
      marcarBolhaNaoConfirmada(b, true, 'texto fictício local', { estado: 'nao-enviada' });
      const m = b.querySelector('.marca-falha');
      const t = m ? String(m.textContent || '').replace(/\\s+/g, ' ').trim() : '';
      b.remove();
      return t;
    })()`);
    ok('falha local comprovada diz que nada saiu deste navegador (e não sugere que chegou)',
      /não chegou a sair deste navegador/.test(marcaLocal) && !/pode já ter chegado/.test(marcaLocal) &&
      !/respondeu com erro/.test(marcaLocal), marcaLocal);
    ok('a distinção dos quatro estados está no código, não só no texto',
      /estado === 'recusada'/.test(html) && /estado === 'nao-enviada'/.test(html) && /estado === 'sem-prova'/.test(html) &&
      /idDaRespostaConfirmada/.test(html));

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
