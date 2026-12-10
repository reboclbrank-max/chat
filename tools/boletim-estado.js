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

const INICIO = '<!-- boletim-pendencias:';
const FIM = '-->';
const LIMITE = 20;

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
      passo: String(p.passo || '')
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
      passo: String(p.passo || '')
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

// O que ainda precisa ser conferido numa próxima rodada: só o que não tem desfecho.
function pendenciasQueFicam(avaliadas) {
  return (Array.isArray(avaliadas) ? avaliadas : [])
    .filter((a) => a && (a.situacao === 'pendente' || a.situacao === 'desconhecida'))
    .map((a) => a.pendencia);
}

module.exports = { INICIO, FIM, LIMITE, lerPendencias, comPendencias, avaliarPendencia, pendenciasQueFicam };
