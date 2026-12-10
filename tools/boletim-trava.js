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
// Regra de bolso: sem trava válida, não age (fail closed), e a recuperação de trava órfã é o TTL —
// quem chega depois limpa a vencida e toma; quem chegou antes descobre que perdeu e não age.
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
function marcarDono(token, agora) {
  return 'trava do boletim · dono=' + token + ' · desde=' + new Date(agora).toISOString().replace(/\.\d+Z$/, 'Z');
}

function donoDaMensagem(mensagem) {
  const m = /dono=([A-Za-z0-9_.:-]+)/.exec(String(mensagem || ''));
  return m ? m[1] : null;
}

function criarGerenciador(cliente, opcoes) {
  const agora = (opcoes && opcoes.agora) || (() => new Date());
  const ttlMin = (opcoes && opcoes.ttlMin) || TTL_MIN;
  const nome = (opcoes && opcoes.nome) || NOME_TRAVA;

  async function estado() {
    const ref = await cliente.lerRef(nome);
    if (!ref || ref.erro) return { erro: true, motivo: 'não consegui ler a trava (HTTP ' + (ref && ref.erro) + ')' };
    if (!ref.existe) return { existe: false, dono: null, criadaEm: null };
    let dono = donoDaMensagem(ref.mensagem);
    let criadaEm = ref.criadaEm || null;
    if (ref.tagSha && (dono === null || criadaEm === null)) {
      const tag = await cliente.lerTag(ref.tagSha);
      if (tag && !tag.erro) {
        if (dono === null) dono = donoDaMensagem(tag.mensagem);
        if (criadaEm === null) criadaEm = tag.data || null;
      }
    }
    return { existe: true, dono, criadaEm, tagSha: ref.tagSha };
  }

  async function tomar(token) {
    const antes = await estado();
    if (antes.erro) return { ok: false, motivo: antes.motivo };
    const veredito = avaliarTrava(antes.existe, antes.criadaEm, agora(), ttlMin);
    if (veredito.limpar) await cliente.apagarRef(nome);
    if (!veredito.pode) return { ok: false, motivo: veredito.porque };
    const tag = await cliente.criarTag({ mensagem: marcarDono(token, agora()), data: agora() });
    if (!tag || !tag.sha) return { ok: false, motivo: 'não consegui criar a tag da trava' };
    const criada = await cliente.criarRef(nome, tag.sha);
    if (!criada || !criada.ok) {
      return { ok: false, motivo: 'outra rodada tomou a trava no meio do caminho (HTTP ' + (criada && criada.status) + ')' };
    }
    const conf = await estado();
    if (conf.erro || !conf.existe || conf.dono !== token) {
      return { ok: false, motivo: 'a trava não é mais a minha logo depois de tomar — não ajo' };
    }
    return { ok: true, token, porque: veredito.limpar ? 'trava vencida limpa e tomada' : 'trava livre tomada' };
  }

  // Chamado antes de CADA repetição: token bate e a trava não venceu.
  async function souDono(token) {
    const e = await estado();
    if (e.erro) return { dono: false, motivo: e.motivo };
    if (!e.existe) return { dono: false, motivo: 'a trava não existe mais' };
    if (e.dono !== token) return { dono: false, motivo: 'outra rodada é dona da trava agora' };
    const idade = idadeMinutos(e.criadaEm, agora());
    if (idade === null) return { dono: false, motivo: 'trava sem data legível: não confio' };
    if (idade >= ttlMin) return { dono: false, motivo: 'trava vencida (' + Math.round(idade) + ' min): não ajo mais' };
    return { dono: true, motivo: 'dono, vence em ' + Math.max(1, Math.round(ttlMin - idade)) + ' min' };
  }

  // Só apaga o que é nosso. Trava de outra rodada fica intacta.
  async function soltar(token) {
    const e = await estado();
    if (e.erro) return { ok: false, motivo: e.motivo };
    if (!e.existe) return { ok: true, motivo: 'já estava livre' };
    if (e.dono !== token) return { ok: false, motivo: 'a trava é de outra rodada — não apago' };
    const r = await cliente.apagarRef(nome);
    if (!r || !r.ok) return { ok: false, motivo: 'não consegui apagar a trava (HTTP ' + (r && r.status) + '); o TTL limpa depois' };
    return { ok: true, motivo: 'trava liberada' };
  }

  return { tomar, souDono, soltar, estado };
}

module.exports = {
  NOME_TRAVA, TTL_MIN, ARQUIVO, contextoPermitido, idadeMinutos, avaliarTrava,
  marcarDono, donoDaMensagem, criarGerenciador
};
