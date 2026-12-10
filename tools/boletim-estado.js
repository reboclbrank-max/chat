// Boletim — RESULTADO das repetições, não a promessa delas.
//
// AUDITORIA DE 10/12 (correção do dono): o boletim escrevia "Corrigido sozinho nesta rodada" quando
// só havia pedido a repetição. Pedir não é corrigir. Este módulo guarda a lista de repetições
// PEDIDAS (dentro da própria issue, num marcador HTML) e diz o desfecho de cada uma olhando a
// tentativa seguinte:
//
//   · `resolvido`      — a execução saiu da tentativa 1 e a última terminou VERDE;
//   · `falhou-de-novo` — repetiu e continuou vermelha: o problema SEGUE ABERTO;
//   · `pendente`       — ainda rodando (ou nem começou): não se afirma nada;
//   · `desconhecida`   — não consegui reler a execução: também não se afirma nada.
//
// Módulo puro: sem rede, sem disco, sem console. Quem busca o estado da execução é o boletim.
// O estado mora na issue porque o workflow do boletim tem `contents: read` — gravar arquivo no
// repositório exigiria permissão nova, e permissão nova não entra para deixar automação bonita.
'use strict';

// ESCALADA (melhoria de 10/12): pendência que atravessa rodadas sem desfecho não pode ficar
// repetindo a mesma frase para sempre. A partir de 2 rodadas sem resposta, o item é marcado como
// "precisa do dono" no relatório — sinal claro, em vez de silêncio educado.
const ESCALADA_RODADAS = 2;
const INICIO = '<!-- boletim-pendencias:';
const FIM = '-->';
const LIMITE = 20;
// Execução que passa disso sem terminar está presa de verdade (não é fila normal de runner).
const LIMITE_PRESA_MS = 6 * 3600 * 1000;

function lerPendencias(corpo) {
  const texto = String(corpo || '');
  const i = texto.indexOf(INICIO);
  if (i === -1) return [];
  const j = texto.indexOf(FIM, i + INICIO.length);
  if (j === -1) return [];
  let dados;
  try {
    dados = JSON.parse(texto.slice(i + INICIO.length, j));
  } catch (e) {
    return [];
  }
  if (!Array.isArray(dados)) return [];
  return dados
    .filter((p) => p && typeof p === 'object' && p.repo && Number.isFinite(Number(p.run_id)))
    .map((p) => ({
      repo: String(p.repo),
      run_id: Number(p.run_id),
      tentativa: Number(p.tentativa) || 1,
      pedido_em: String(p.pedido_em || ''),
      passo: String(p.passo || ''),
      rodadas: Number(p.rodadas) || 0
    }))
    .slice(0, LIMITE);
}

function comPendencias(corpo, lista) {
  // remove qualquer marcador anterior (do INICIO até o FIM correspondente)
  let texto = String(corpo || '');
  let i;
  while ((i = texto.indexOf('<!-- boletim-pendencias:')) !== -1) {
    const j = texto.indexOf(FIM, i);
    if (j === -1) { texto = texto.slice(0, i); break; }
    texto = texto.slice(0, i) + texto.slice(j + FIM.length);
  }
  const validas = (Array.isArray(lista) ? lista : [])
    .map((p) => ({
      repo: String(p.repo),
      run_id: Number(p.run_id),
      tentativa: Number(p.tentativa) || 1,
      pedido_em: String(p.pedido_em || ''),
      passo: String(p.passo || ''),
      rodadas: Number(p.rodadas) || 0
    }))
    .slice(0, LIMITE);
  if (!validas.length) return texto.trim();
  return (INICIO + JSON.stringify(validas) + FIM + '\n\n' + texto.trim()).trim();
}

// `execucao` é o que a API devolve para o run (ou `{ __erro }`).
function avaliarPendencia(pendencia, execucao) {
  const p = pendencia || {};
  if (!execucao || execucao.__erro) {
    return { situacao: 'desconhecida', porque: 'não consegui reler a execução — não afirmo resultado' };
  }
  const tentativa = Number(execucao.run_attempt) || 1;
  const status = String(execucao.status || '');
  const conclusao = String(execucao.conclusion || '');
  if (status !== 'completed') {
    return { situacao: 'pendente', tentativa, porque: 'a nova tentativa ainda está rodando' };
  }
  if (tentativa <= (Number(p.tentativa) || 1)) {
    return { situacao: 'pendente', tentativa, porque: 'a repetição pedida ainda não começou' };
  }
  if (conclusao === 'success') {
    return { situacao: 'resolvido', tentativa, porque: 'a tentativa ' + tentativa + ' terminou verde' };
  }
  return {
    situacao: 'falhou-de-novo', tentativa,
    porque: 'repetiu na tentativa ' + tentativa + ' e terminou "' + conclusao + '": o problema SEGUE ABERTO'
  };
}

// ── DIAGNÓSTICO ANTES DO DONO (10/12, correção do dono) ───────────────────────────────────────
// Antes de chamar o dono, o boletim olha o que TEM em mãos. As classes são fechadas e cada uma diz
// exatamente o que se sabe — nunca mais do que isso:
//
//   `nao-verificada`      — a execução não foi encontrada ou não pôde ser lida pela API. Isso NÃO é
//                           desfecho: "não achei" não é "resolvido". O item continua pendente,
//                           marcado como inacessível, até aparecer evidência.
//   `superada-pelo-fluxo` — o fluxo voltou a rodar e a execução mais recente terminou verde. Isso
//                           prova que o FLUXO funciona; NÃO é o desfecho da execução que falhou —
//                           ela continua não verificada, e a frase diz isso com essas palavras.
//   `explicada`           — causa conhecida e sem decisão do dono: ainda rodando, ou a repetição
//                           pedida não chegou a subir (o boletim repete ele mesmo).
//   `precisa-do-dono`     — SÓ com ação concreta que o agente não pode executar: provisionar
//                           segredo/permissão (o boletim não lê segredo), cancelar execução presa
//                           (o boletim não cancela nada), autorizar repetição de execução
//                           cancelada (repetir sozinho desfaria decisão de quem cancelou).
//
// O QUE ELE NÃO FAZ: não inventa causa e não transforma ausência de informação em "resolvido".
// Falta de evidência mantém o estado; nunca vira sucesso e nunca vira tarefa do dono.
function diagnosticar(avaliada, contexto) {
  const a = avaliada || {};
  const p = a.pendencia || {};
  const ctx = contexto || {};
  const execucao = ctx.execucao || null;
  const situacao = String(a.situacao || '');
  if (situacao !== 'pendente' && situacao !== 'desconhecida') {
    return { classe: 'sem-pendencia', porque: 'já tem desfecho: ' + situacao, acao: 'nenhuma', fechar: false };
  }

  // 1. execução não encontrada ou não lida: NÃO é desfecho. Fica não verificada.
  if (situacao === 'desconhecida') {
    const erro = String((execucao && execucao.__erro) || '');
    const naoAchou = /404|not found/i.test(erro);
    return {
      classe: 'nao-verificada', fechar: false, acao: 'reler-na-proxima-rodada',
      porque: naoAchou
        ? 'a execução ' + p.run_id + ' não foi ENCONTRADA na API (apagada ou expirada): não verificada, não afirmo que resolveu — releio quando houver como'
        : 'a execução ' + p.run_id + ' está INACESSÍVEL agora' + (erro ? ' (' + erro.slice(0, 60) + ')' : '') + ': não verificada, não afirmo resultado — releio na próxima rodada'
    };
  }

  const status = String((execucao && execucao.status) || '');
  const conclusao = String((execucao && execucao.conclusion) || '');
  const tentativa = Number((execucao && execucao.run_attempt) || 0);

  // 2. o fluxo voltou a rodar sozinho e a execução mais recente está verde. Prova o FLUXO, não esta
  //    execução — e a pendência se encerra por superação, dizendo isso sem virar "resolvido".
  const ultima = ctx.ultimaDoMesmoFluxo || null;
  if (ultima && ultima.conclusion === 'success' && Number(ultima.id) !== Number(p.run_id)) {
    return {
      classe: 'superada-pelo-fluxo', fechar: true, acao: 'encerrar-por-superacao',
      porque: 'o fluxo voltou a funcionar (execução ' + ultima.id + ' terminou verde). Isso NÃO é o desfecho da execução ' + p.run_id + ', que segue não verificada'
    };
  }

  // 3. execução concluída mas a tentativa pedida não subiu.
  if (status === 'completed' && conclusao === 'success' && tentativa <= (Number(p.tentativa) || 1)) {
    return {
      classe: 'explicada', fechar: false, acao: 'pedir-de-novo',
      porque: 'a repetição pedida não chegou a rodar (a execução parou na tentativa ' + (tentativa || 1) + ') — repito o pedido na próxima rodada, sem envolver o dono'
    };
  }

  // 4. causas do dono — cada uma com a AÇÃO que o agente não executa, nomeada.
  if (conclusao === 'cancelled') {
    return {
      classe: 'precisa-do-dono', fechar: false, acao: 'autorizar a repetição desta execução',
      porque: 'a execução foi CANCELADA e quem cancelou não se descobre pela API; repetir por conta própria desfaria uma decisão alheia — precisa de autorização'
    };
  }
  if (conclusao === 'startup_failure') {
    return {
      classe: 'precisa-do-dono', fechar: false, acao: 'provisionar o segredo ou a permissão que faltou',
      porque: 'a execução nem começou (startup_failure): falta segredo, permissão ou a ação fixada não resolve — o boletim não lê nem cria segredo'
    };
  }

  // 5. execução presa: rodando há muito tempo sem sair do lugar.
  const agora = Number(ctx.agora) || Date.now();
  const desde = Date.parse((execucao && (execucao.run_started_at || execucao.updated_at || execucao.created_at)) || '');
  if (status !== 'completed' && Number.isFinite(desde) && (agora - desde) > LIMITE_PRESA_MS) {
    return {
      classe: 'precisa-do-dono', fechar: false, acao: 'cancelar a execução presa',
      porque: 'a execução está presa há ' + Math.round((agora - desde) / 3600000) + 'h (' + status + ') e não sai sozinha — o boletim não cancela execução de ninguém'
    };
  }

  // 6. ainda rodando / na fila: nada a decidir agora, e nada para o dono.
  return {
    classe: 'explicada', fechar: false, acao: 'esperar',
    porque: 'a execução ainda está ' + (status || 'em andamento') + ' — não afirmo resultado nem chamo o dono por pressa'
  };
}

// O que ainda precisa ser conferido numa próxima rodada: só o que não tem desfecho — e cada vez que
// fica, o contador de rodadas sobe. O que o diagnóstico já fechou sai do marcador: pendência
// resolvida não pode continuar contando rodada para sempre.
function pendenciasQueFicam(avaliadas) {
  return (Array.isArray(avaliadas) ? avaliadas : [])
    .filter((a) => a && (a.situacao === 'pendente' || a.situacao === 'desconhecida'))
    .filter((a) => !(a.diagnostico && a.diagnostico.fechar))
    .map((a) => Object.assign({}, a.pendencia, { rodadas: (Number(a.pendencia && a.pendencia.rodadas) || 0) + 1 }));
}

// Quantas rodadas esta pendência já atravessou sem desfecho (incluindo a rodada atual).
function rodadasSemDesfecho(pendencia) {
  return (Number(pendencia && pendencia.rodadas) || 0) + 1;
}

// Escalada: depois de ESCALADA_RODADAS rodadas sem resposta, o item deixa de ser "aguardando" e
// passa a ser "precisa do dono" — MAS só se o diagnóstico disser que a causa é dele. Tempo sem
// resposta não é argumento: com diagnóstico, quem manda é ele.
function precisaDoDono(avaliada) {
  if (!avaliada || !avaliada.pendencia) return false;
  if (avaliada.situacao !== 'pendente' && avaliada.situacao !== 'desconhecida') return false;
  if (rodadasSemDesfecho(avaliada.pendencia) < ESCALADA_RODADAS) return false;
  if (avaliada.diagnostico) {
    const d = avaliada.diagnostico;
    // Sem ação concreta nomeada não há o que pedir a ninguém: escalar viraria só barulho.
    return d.classe === 'precisa-do-dono' && !!d.acao && d.acao !== 'nenhuma';
  }
  return true; // sem diagnóstico (chamada antiga) mantém o comportamento anterior
}

module.exports = {
  INICIO, FIM, LIMITE, ESCALADA_RODADAS, LIMITE_PRESA_MS,
  lerPendencias, comPendencias, avaliarPendencia, pendenciasQueFicam,
  rodadasSemDesfecho, precisaDoDono, diagnosticar
};
