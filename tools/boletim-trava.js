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
// Regra de bolso: sem trava, não age (fail closed). Melhor não repetir do que repetir duas vezes.
// Módulo puro: sem rede, sem disco, sem console. Quem fala com a API é o `boletim-de-falhas.js`.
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

module.exports = { NOME_TRAVA, TTL_MIN, ARQUIVO, contextoPermitido, idadeMinutos, avaliarTrava };
