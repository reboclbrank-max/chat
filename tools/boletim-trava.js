// Boletim — QUEM pode agir e com que EXCLUSIVIDADE.
//
// RESSALVA DO DONO (10/12): "`GITHUB_ACTIONS` não é uma trava por si só". Certo: qualquer outro
// workflow — hoje ou no futuro — que rodasse `tools/boletim-de-falhas.js` teria `GITHUB_ACTIONS=true`
// e agiria FORA do grupo `boletim-falhas`, porque o `concurrency` é por workflow, não por script.
//
// Então a exclusividade não é mais suposta, é construída. Duas peças, as duas testáveis:
//
//   1. IDENTIDADE (`contextoPermitido`): só age quem é o workflow do boletim — confere
//      `GITHUB_WORKFLOW_REF` (arquivo+ref) e o job. Outro workflow que chame o script relata e não age.
//   2. TRAVA (`avaliarTrava` + tag anotada no repositório): antes de pedir qualquer repetição o
//      boletim toma uma trava de nome FIXO criando uma referência `refs/tags/trava-boletim`. Criar
//      referência é atômico no GitHub (a segunda recebe 422 "Reference already exists") — medido em
//      10/12, não deduzido. A hora da tomada fica na tag anotada (`tagger.date`), então trava órfã de
//      rodada que morreu tem TTL e é limpa em vez de travar o boletim para sempre.
//
// DONO DA TRAVA (última conferência do dono, 10/12): criar referência atomicamente **não** dá
// exclusividade absoluta sozinha. Cenário real: a rodada A toma a trava, demora, o TTL vence, a
// rodada B limpa e toma outra; quando A termina, um `DELETE` ingênuo **apagaria a trava de B** e A
// poderia repetir uma run depois de vencida. Por isso cada tomada grava um **token de dono** dentro
// da tag anotada, e as três operações conferem dono:
//   · `tomar`      — só toma se a trava estiver livre ou vencida; depois confere que a ref aponta
//                    para a NOSSA tag (se não apontar, falha fechado);
//   · `souDono`    — token bate E não venceu; é chamado ANTES DE CADA repetição;
//   · `soltar`     — só apaga se o token da ref for o nosso; trava de outra rodada nunca é tocada.
// SEGUNDA CORREÇÃO (conferência final do dono, 10/12): o TTL como licença de retomada criava uma
// corrida real. A confere a posse (`souDono` = true), é pausada ANTES de agir, o TTL vence, B assume,
// A acorda e pede a repetição — dois donos na mesma janela. Conclusão: **TTL não autoriza ninguém a
// tomar a trava**. A API de refs não dá operação condicional ("apague se ainda for esta"), então:
//   · retomada automática por tempo: **retirada**;
//   · trava de outra rodada só é liberada com PROVA de que a rodada dona não pode mais agir — o run
//     dono aparece como `completed` na API (run concluído não executa mais passo nenhum);
//   · sem prova (run em andamento, ilegível, ou trava sem identificação): falha fechado e a trava
//     órfã é SINALIZADA no relatório, para o dono decidir;
//   · o TTL continua existindo só como freio do próprio dono: passado o prazo, ele para de agir
//     (mesmo que ainda seja o dono) e libera.
// LIMITE DECLARADO (ressalva do dono, 10/12) — não há exclusividade absoluta aqui:
//   · a JANELA entre `souDono` e o `POST` **não foi medida**. Sabe-se que é curta (a conferência é a
//     última coisa antes do pedido, e a única espera no meio é a releitura da execução), mas não há
//     número de milissegundos medido em runner real — não afirmo prazo que não medi;
//   · um pedido JÁ ENVIADO pode ter resultado **incerto** mesmo que a rodada termine: timeout de
//     rede, 5xx, ou o processo morrer logo depois do envio. A resposta pode se perder com o pedido
//     tendo chegado (ou não). Por isso o desfecho é sempre conferido DEPOIS, na tentativa nova
//     (`boletim-estado.js`), e "sem resultado" é um estado legítimo, não um sucesso;
//   · o que este mecanismo garante é o lado seguro: em caso de dúvida, **não repetir**. Nunca
//     "repetir duas vezes por otimismo".
// Regra de bolso: sem trava válida e sem prova, não age (fail closed).
// Módulo puro: sem rede, sem disco, sem console. O cliente HTTP é injetado (`boletim-de-falhas.js`).
'use strict';

const NOME_TRAVA = 'trava-boletim';
const TTL_MIN = 15;
const ARQUIVO = '.github/workflows/boletim-de-falhas.yml';

// Identidade: `GITHUB_WORKFLOW_REF` = "dono/repo/.github/workflows/arquivo.yml@refs/heads/main".
function contextoPermitido(env) {
  const e = env || {};
  if (e.GITHUB_ACTIONS !== 'true') {
    return { permitido: false, motivo: 'fora-do-actions', porque: 'rodada local/script solto: sem concurrency, só relata' };
  }
  const ref = String(e.GITHUB_WORKFLOW_REF || '');
  if (!ref.includes(ARQUIVO + '@')) {
    return {
      permitido: false, motivo: 'fora-do-workflow-boletim',
      porque: 'quem chamou o script não é o workflow do boletim' +
        (ref ? ' (' + (ref.match(/\.github\/workflows\/([^@]+)@/) || [])[1] + ')' : ' (identidade ausente)') +
        ': a repetição não pode sair do grupo boletim-falhas'
    };
  }
  const job = String(e.GITHUB_JOB || '');
  if (job && job !== 'boletim') {
    return { permitido: false, motivo: 'job-inesperado', porque: 'job "' + job + '" não é o job do boletim' };
  }
  return { permitido: true, motivo: 'workflow-do-boletim', porque: 'workflow do boletim, dentro do grupo de concorrência' };
}

function idadeMinutos(criadaEm, agora) {
  if (!criadaEm) return null;
  const t = Date.parse(criadaEm);
  const a = agora instanceof Date ? agora.getTime() : Date.parse(agora);
  if (!Number.isFinite(t) || !Number.isFinite(a)) return null;
  return (a - t) / 60000;
}

// `criadaEm` = data da tag anotada (ou null quando não deu para ler).
function avaliarTrava(existe, criadaEm, agora, ttlMin = TTL_MIN) {
  if (!existe) return { pode: true, limpar: false, porque: 'trava livre' };
  const idade = idadeMinutos(criadaEm, agora);
  if (idade === null) {
    return { pode: true, limpar: true, porque: 'trava sem data legível (formato inesperado): limpo e tomo' };
  }
  if (idade < 0) {
    // Relógio adiantado/atrasado entre runner e GitHub: trata como ocupada, é o lado seguro.
    return { pode: false, limpar: false, porque: 'trava com data no futuro: trato como em uso' };
  }
  if (idade >= ttlMin) {
    return { pode: true, limpar: true, porque: 'trava velha (' + Math.round(idade) + ' min): limpo e tomo' };
  }
  return { pode: false, limpar: false, porque: 'trava em uso há ' + Math.max(1, Math.round(idade)) + ' min' };
}

// ── gerente da trava: dono explícito, tudo falhando fechado ────────────────────────────────────
// `cliente` precisa de: lerRef(), criarRef(nome, sha), apagarRef(nome), criarTag({mensagem, data}),
// lerTag(sha). Assim o mesmo código roda contra a API real e contra a fixture dos testes.
function marcarDono(token, agora, rodada) {
  const r = rodada && rodada.runId ? ' · run=' + (rodada.repo || '?') + '#' + rodada.runId : '';
  return 'trava do boletim · dono=' + token + r + ' · desde=' + new Date(agora).toISOString().replace(/\.\d+Z$/, 'Z');
}

function donoDaMensagem(mensagem) {
  const m = /dono=([A-Za-z0-9_.:-]+)/.exec(String(mensagem || ''));
  return m ? m[1] : null;
}

// Quem é o dono e QUAL rodada ele é — a rodada é o que permite provar que ele não pode mais agir.
function donoComRodada(mensagem) {
  const texto = String(mensagem || '');
  const token = donoDaMensagem(texto);
  const m = /run=([^\s·]+)#(\d+)/.exec(texto);
  return {
    token,
    repo: m ? m[1] : null,
    runId: m ? Number(m[2]) : null,
    desde: (function () { const d = /desde=([^\s·]+)/.exec(texto); return d ? d[1] : null; })()
  };
}

function criarGerenciador(cliente, opcoes) {
  const agora = (opcoes && opcoes.agora) || (() => new Date());
  const ttlMin = (opcoes && opcoes.ttlMin) || TTL_MIN;
  const nome = (opcoes && opcoes.nome) || NOME_TRAVA;

  async function estado() {
    const ref = await cliente.lerRef(nome);
    if (!ref || ref.erro) return { erro: true, motivo: 'não consegui ler a trava (HTTP ' + (ref && ref.erro) + ')' };
    if (!ref.existe) return { existe: false, dono: null, runId: null, criadaEm: null };
    let msg = ref.mensagem;
    let criadaEm = ref.criadaEm || null;
    if (ref.tagSha && (msg == null || criadaEm == null)) {
      const tag = await cliente.lerTag(ref.tagSha);
      if (tag && !tag.erro) {
        if (msg == null) msg = tag.mensagem;
        if (criadaEm == null) criadaEm = tag.data || null;
      }
    }
    const info = donoComRodada(msg);
    return { existe: true, dono: info.token, runId: info.runId, repo: info.repo, desde: info.desde, criadaEm, tagSha: ref.tagSha };
  }

  // A única prova aceita de que o dono anterior não pode mais agir: o run dele terminou.
  // Run `completed` não executa mais passo nenhum — é o que a API garante, e é nisso que me apoio.
  async function provaDeOrfa(atual) {
    if (!atual.runId) {
      return { provada: false, porque: 'trava sem identificação de rodada dona: não libero no escuro (sinalizo)' };
    }
    const st = await cliente.estadoDoRun(atual.repo, atual.runId);
    if (!st || st.erro) {
      return { provada: false, porque: 'não consegui ler a rodada dona (' + (st && st.erro) + '): não libero no escuro (sinalizo)' };
    }
    if (st.status === 'completed') {
      return { provada: true, porque: 'a rodada dona já terminou (' + (st.conclusion || 'sem conclusão') + '): não pode mais agir' };
    }
    return { provada: false, porque: 'a rodada dona ainda está ' + (st.status || '?') + ': pode agir' };
  }

  async function tomar(token, rodada) {
    const info = rodada || {};
    const antes = await estado();
    if (antes.erro) return { ok: false, motivo: antes.motivo };
    if (antes.existe) {
      if (antes.dono === token) return { ok: true, token, porque: 'trava já era minha (retomada na mesma rodada)' };
      // Mesma execução (outra tentativa): tentativas não rodam ao mesmo tempo — seguro retomar.
      if (info.runId && antes.runId === Number(info.runId)) {
        await cliente.apagarRef(nome);
      } else {
        const prova = await provaDeOrfa(antes);
        if (!prova.provada) {
          return { ok: false, orfa: true, sinalizar: true, motivo: 'trava de outra rodada: ' + prova.porque };
        }
        await cliente.apagarRef(nome);
      }
    }
    const tag = await cliente.criarTag({ mensagem: marcarDono(token, agora(), info), data: agora() });
    if (!tag || !tag.sha) return { ok: false, motivo: 'não consegui criar a tag da trava' };
    const criada = await cliente.criarRef(nome, tag.sha);
    if (!criada || !criada.ok) {
      return { ok: false, motivo: 'outra rodada tomou a trava no meio do caminho (HTTP ' + (criada && criada.status) + ')' };
    }
    const conf = await estado();
    if (conf.erro || !conf.existe || conf.dono !== token) {
      return { ok: false, motivo: 'a trava não é mais a minha logo depois de tomar — não ajo' };
    }
    return { ok: true, token, porque: 'trava tomada' + (antes.existe ? ' após liberar a anterior com prova' : ' (estava livre)') };
  }

  // Chamado imediatamente antes de CADA repetição. Sem TTL como licença de terceiro: aqui o TTL só
  // limita o próprio dono (passado o prazo, ele para e libera).
  async function souDono(token) {
    const e = await estado();
    if (e.erro) return { dono: false, motivo: e.motivo };
    if (!e.existe) return { dono: false, motivo: 'a trava não existe mais' };
    if (e.dono !== token) return { dono: false, motivo: 'outra rodada é dona da trava agora' };
    const idade = idadeMinutos(e.criadaEm, agora());
    if (idade === null) return { dono: false, motivo: 'trava sem data legível: não confio' };
    if (idade >= ttlMin) return { dono: false, motivo: 'trava vencida (' + Math.round(idade) + ' min): paro de agir e libero' };
    return { dono: true, motivo: 'dono, vence em ' + Math.max(1, Math.round(ttlMin - idade)) + ' min' };
  }

  async function soltar(token) {
    const e = await estado();
    if (e.erro) return { ok: false, motivo: e.motivo };
    if (!e.existe) return { ok: true, motivo: 'já estava livre' };
    if (e.dono !== token) return { ok: false, motivo: 'a trava é de outra rodada — não apago' };
    const r = await cliente.apagarRef(nome);
    if (!r || !r.ok) return { ok: false, motivo: 'não consegui apagar a trava (HTTP ' + (r && r.status) + ')' };
    return { ok: true, motivo: 'trava liberada' };
  }

  return { tomar, souDono, soltar, estado, provaDeOrfa };
}

module.exports = {
  NOME_TRAVA, TTL_MIN, ARQUIVO, contextoPermitido, idadeMinutos, avaliarTrava,
  marcarDono, donoDaMensagem, donoComRodada, criarGerenciador
};
