// Boletim de falhas → AÇÃO. Classificar o achado e decidir o que é seguro fazer sozinho.
//
// MEDIDO (10/12/2026): o boletim listava runs com falha com nome, id, hora e link — e parava aí.
// Quem lia tinha que abrir cada run, descobrir o passo vermelho e decidir o que fazer. Isso é
// relatório, não autonomia.
//
// Este módulo é a parte PURA da decisão: recebe o run (e os jobs com os passos, quando a leitura
// funcionou) e devolve uma categoria fechada, se a correção é segura e automática, e o que fazer.
// Nada aqui fala com a rede, nada aqui publica: quem executa é o `boletim-de-falhas.js`, com teto e
// trava por tentativa.
//
// REGRA DE OURO DO ARQUIVO: categoria fechada + frase predefinida. Nenhum texto vem do log da run
// — nome de passo e conclusão são campos da API, não conteúdo arbitrário. É a mesma lição do
// `entrar-no-main.sh`: o que entra no relatório do dono não pode ser recortado de stderr.
'use strict';

// AUDITORIA DE 10/12 (correção): "repetição pedida" NÃO é "corrigido". Este módulo só AUTORIZA a
// repetição; quem confirma o resultado é o `boletim-de-falhas.js`, olhando a tentativa seguinte, e
// só chama de resolvido quando ela termina VERDE. Categoria == autorização, nunca desfecho.
//
// Passos de infraestrutura: quando o vermelho está AQUI, o código nem chegou a rodar. Repetir a
// mesma execução é seguro, idempotente e é exatamente o que uma pessoa faria na mão.
const PASSOS_DE_INFRA = [
  'set up job',
  'run actions/checkout',
  'run actions/setup-node',
  'post run actions/checkout',
  'post run actions/setup-node',
  'complete job',
  'initialize containers',
  'start container',
  // Nome próprio da sonda de autonomia (chat): o único passo dela, de propósito, para a máquina
  // poder ser provada ponta a ponta sem tocar em nada real. Nenhum workflow de produção usa este nome.
  'preparo (infra da sonda)'
];

// Passos cujo vermelho significa CONTEÚDO do repositório: repetir não conserta nada e só gasta
// runner. Estes viram dossiê para o dono/agente.
const PASSOS_DE_CONTEUDO = [
  'todas as suítes',
  'suites',
  'regressões em cópias isoladas', // barreira offline: suite de contrato, dado real de 10/12
  'regressoes em copias isoladas',
  'regress',
  'testes rápidos',
  'testes rapidos',
  'contratos',
  'verifica',
  'checagens',
  'lint',
  'sintaxe'
];

// REPETIÇÃO SEGURA (auditoria de 10/12): só entra aqui workflow de VALIDAÇÃO/LEITURA, cujo pior
// efeito de repetir é gastar runner. Nada que publique, envie mensagem, altere dado externo ou faça
// ação irreversível entra na lista — nem que falhe no checkout.
const PERMITIDOS = Object.freeze({
  site: Object.freeze(['conferir-tudo.yml', 'barreira-offline.yml']),
  chat: Object.freeze(['testes-rapidos.yml', 'seguranca-chaves.yml', 'sonda-autonomia.yml'])
});

// O aviso do dono, virado em regra: "uma falha no checkout de um job não prova que outros jobs da
// mesma execução não tiveram efeitos". Então, além da lista, exige-se que NENHUM passo fora da
// infraestrutura tenha executado (nem com sucesso) em NENHUM job da execução.
const CATEGORIAS = Object.freeze([
  'infra-transitoria', // caiu no checkout/setup: repetir é seguro
  'conteudo-vermelho', // suite/contrato reprovou: precisa de correção de verdade
  'estado-nao-entrou', // gerou estado e não entrou no main (push recusado)
  'nao-iniciou', // startup_failure: o workflow nem começou (YAML/ação inválida, pin ausente)
  'cancelada', // cancelada por concorrência: não é falha
  'sem-passo-identificado', // leitura de jobs indisponível: não decide no chute
  'nao-falhou' // conclusão diferente de failure
]);

function normalizar(texto) {
  return String(texto || '')
    .normalize('NFD').replace(/[\u0300-\u036f]/g, '')
    .toLowerCase().trim();
}

// O primeiro passo vermelho é o que explica a run; a API devolve os passos em ordem.
function primeiroPassoFalho(jobs) {
  // Aceita tanto a resposta crua da API (`{ total_count, jobs: [...] }`) quanto a lista de jobs.
  const lista = Array.isArray(jobs ? jobs.jobs : null) ? jobs.jobs : (Array.isArray(jobs) ? jobs : []);
  for (const job of lista) {
    for (const passo of job && Array.isArray(job.steps) ? job.steps : []) {
      if (passo && passo.conclusion === 'failure') {
        return { passo: String(passo.name || ''), job: String(job.name || '') };
      }
    }
  }
  return null;
}

function ehInfra(nome) {
  const p = normalizar(nome);
  return PASSOS_DE_INFRA.some((x) => p === x || p.startsWith(x));
}

function arquivoDoWorkflow(run) {
  const caminho = String((run && run.path) || '');
  return caminho.includes('/') ? caminho.split('/').pop() : caminho;
}

// Quais passos CHEGARAM A EXECUTAR (sucesso ou falha) na execução inteira.
function passosExecutados(jobs) {
  const lista = Array.isArray(jobs && jobs.jobs) ? jobs.jobs : (Array.isArray(jobs) ? jobs : []);
  const saida = [];
  for (const job of lista) {
    for (const passo of job && Array.isArray(job.steps) ? job.steps : []) {
      const c = passo && passo.conclusion;
      if (c === 'success' || c === 'failure') {
        saida.push({ passo: String(passo.name || ''), job: String(job.name || ''), conclusao: c });
      }
    }
  }
  return saida;
}

// Portão duplo: workflow na lista de repetição segura E nenhum passo de fora da infra executado.
function podeRepetir(repo, run, jobs) {
  const arquivo = arquivoDoWorkflow(run);
  const lista = PERMITIDOS[repo] || [];
  if (!arquivo || !lista.includes(arquivo)) {
    return {
      permitido: false,
      porque: 'workflow fora da lista de repetição segura' + (arquivo ? ' (' + arquivo + ')' : '') +
        ': repetir pode publicar, enviar ou alterar dados fora daqui'
    };
  }
  const fora = passosExecutados(jobs).filter((s) => !ehInfra(s.passo));
  if (fora.length) {
    return {
      permitido: false,
      porque: 'mesmo com falha de infra, ' + fora.length + ' passo(s) já executaram nesta execução (' +
        'ex.: "' + fora[0].passo + '" no job "' + fora[0].job + '"): repetir poderia duplicar efeito'
    };
  }
  return { permitido: true, porque: 'workflow de validação e nenhum passo além da infraestrutura rodou' };
}

// Trava de corrida: relê a execução imediatamente antes de agir. Duas rodadas do boletim ao mesmo
// tempo não podem pedir a mesma repetição duas vezes.
function deveAgirAgora(run) {
  const tentativa = Number(run && run.run_attempt) || 1;
  const conclusao = normalizar(run && run.conclusion);
  if (!run || run.__erro) return { agir: false, porque: 'não consegui reler a execução antes de agir' };
  if (tentativa > 1) return { agir: false, porque: 'a execução já está na tentativa ' + tentativa };
  if (conclusao !== 'failure' && conclusao !== 'timed_out') {
    return { agir: false, porque: 'a execução não está mais vermelha (conclusão "' + conclusao + '")' };
  }
  return { agir: true, porque: 'tentativa 1 e ainda vermelha' };
}

function decidir(run, jobs) {
  const conclusao = normalizar(run && run.conclusion);
  const nome = String((run && (run.name || run.workflow_name)) || 'workflow');
  const tentativa = Number(run && run.run_attempt) || 1;

  if (!conclusao) {
    return { categoria: 'nao-falhou', auto: false, porque: 'a execução ainda não terminou' };
  }
  if (conclusao === 'cancelled' || conclusao === 'cancelled_by_user') {
    return {
      categoria: 'cancelada', auto: false,
      porque: 'cancelada (quase sempre concorrência): não é defeito e repetir gastaria runner'
    };
  }
  // MEDIDO (10/12/2026): uma execução real voltou `startup_failure` (workflow com `uses:` sem SHA
  // completo — a casa exige pin) com 0 jobs e caía em `nao-falhou`, ou seja, o boletim a ignorava
  // em silêncio. Uma execução que NEM COMEÇOU é falha da casa: não se repete (o defeito está no
  // arquivo), mas precisa aparecer com o que fazer.
  if (conclusao === 'startup_failure') {
    return {
      categoria: 'nao-iniciou', auto: false,
      porque: 'o workflow não chegou a iniciar (arquivo inválido ou ação sem SHA completo): repetir não muda nada',
      acao: 'corrigir o arquivo do workflow (pin/SHA completo, YAML) e rodar de novo'
    };
  }
  if (conclusao !== 'failure' && conclusao !== 'timed_out') {
    return { categoria: 'nao-falhou', auto: false, porque: 'conclusão "' + conclusao + '" não é falha' };
  }

  const passo = primeiroPassoFalho(jobs);
  if (!passo) {
    return {
      categoria: 'sem-passo-identificado', auto: false,
      porque: 'não consegui ler os passos desta execução — sem isso, não decido no chute'
    };
  }

  const p = normalizar(passo.passo);
  if (PASSOS_DE_INFRA.some((x) => p === x || p.startsWith(x))) {
    const jaTentou = tentativa > 1;
    return {
      categoria: 'infra-transitoria',
      auto: !jaTentou,
      porque: jaTentou
        ? 'caiu na infraestrutura e já teve repetição (tentativa ' + tentativa + '): repetir de novo é laço, não conserto'
        : 'caiu na infraestrutura antes de rodar o código: repetir a mesma execução é seguro',
      passo: passo.passo,
      job: passo.job,
      acao: jaTentou ? 'olhar o runner e o repositório (já repetiu uma vez)' : 'repetir a execução uma vez'
    };
  }
  if (PASSOS_DE_CONTEUDO.some((x) => p.includes(x))) {
    return {
      categoria: 'conteudo-vermelho', auto: false,
      porque: 'reprovou conteúdo (teste/contrato): repetir não conserta e esconde o defeito',
      passo: passo.passo, job: passo.job,
      acao: 'corrigir o que o passo aponta e só então repetir'
    };
  }
  if (/entrar no main|push|registra|guarda|versiona|estado/.test(p)) {
    return {
      categoria: 'estado-nao-entrou', auto: false,
      porque: 'gerou estado e não entrou no main: repetir pode duplicar o que já foi feito',
      passo: passo.passo, job: passo.job,
      acao: 'ler a categoria do push no log e reconciliar o estado à mão'
    };
  }
  return {
    categoria: 'sem-passo-identificado', auto: false,
    porque: 'passo vermelho fora das categorias conhecidas — não invento causa',
    passo: passo.passo, job: passo.job,
    acao: 'abrir a execução e olhar o passo'
  };
}

// Dossiê: texto fechado, montado só com campos da API (nome, id, hora, passo, job).
function dossie(repo, run, veredito) {
  const linha = [
    '- **' + repo + '** · ' + String((run && run.name) || 'workflow') +
      ' · run `' + String((run && run.id) || '?') + '`' +
      ' · tentativa ' + (Number(run && run.run_attempt) || 1),
    '  · categoria: **' + veredito.categoria + '** — ' + veredito.porque,
    veredito.passo ? '  · passo vermelho: `' + veredito.passo + '` (job `' + veredito.job + '`)' : '',
    veredito.auto
      ? '  · **repetição autorizada** (' + (veredito.liberado || '') + '): ' + veredito.acao
      : '  · o que fazer: ' + veredito.acao,
    veredito.freio ? '  · **freio de segurança**: ' + veredito.freio : '',
    rascunho(repo, run, veredito),
    (run && run.html_url) ? '  · ' + run.html_url : ''
  ];
  return linha.filter(Boolean).join('\n');
}

// Rascunho de correção: só TEXTO de proposta para conteúdo vermelho. Não cria ramo, não abre PR,
// não faz merge e não toca em credencial — é a próxima melhoria, com o limite já definido.
function rascunho(repo, run, veredito) {
  if (veredito.categoria !== 'conteudo-vermelho' || !veredito.passo) return '';
  const slug = normalizar(veredito.passo).replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 40) || 'passo';
  return [
    '  · **rascunho de correção (proposta, sem merge automático):**',
    '    1. ramo `corrige-' + slug + '` em `' + repo + '`',
    '    2. reproduzir: rodar só o passo `' + veredito.passo + '`',
    '    3. escrever o contrato que falha hoje e passa depois — teste antes do conserto',
    '    4. PR em **rascunho**, com o run `' + String((run && run.id) || '?') + '` no corpo; merge é humano'
  ].join('\n');
}

// Planejamento: transforma a lista de achados em (a) dossiês para o dono e (b) a lista curta do
// que é seguro fazer sozinho. Teto de 3 por execução — o boletim roda 1x/dia, mas um dia ruim não
// pode virar 15 repetições de runner.
const TETO_ACOES = 3;
function planejarAcoes(achados, teto = TETO_ACOES) {
  const dossies = [];
  const automaticas = [];
  for (const a of Array.isArray(achados) ? achados : []) {
    const veredito = decidir(a.run, a.jobs);
    // A categoria autoriza; o portão confirma que repetir é seguro AQUI. Sem os dois, não age.
    if (veredito.auto) {
      const portao = podeRepetir(a.repo, a.run, a.jobs);
      if (portao.permitido) veredito.liberado = portao.porque;
      else { veredito.auto = false; veredito.freio = portao.porque; veredito.acao = 'abrir a execução: repetir não é seguro neste caso'; }
    }
    dossies.push(dossie(a.repo, a.run, veredito));
    if (veredito.auto && automaticas.length < teto) {
      automaticas.push({
        repo: a.repo,
        run_id: Number(a.run && a.run.id),
        categoria: veredito.categoria,
        passo: veredito.passo || ''
      });
    }
  }
  return { dossies, automaticas };
}

module.exports = {
  PERMITIDOS,
  TETO_ACOES,
  podeRepetir,
  deveAgirAgora,
  passosExecutados,
  arquivoDoWorkflow,
  ehInfra,
  rascunho,
  planejarAcoes,
  CATEGORIAS,
  PASSOS_DE_INFRA,
  PASSOS_DE_CONTEUDO,
  primeiroPassoFalho,
  decidir,
  dossie,
  normalizar
};
