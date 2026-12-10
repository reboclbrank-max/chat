#!/usr/bin/env node
/* Boletim de falhas e oportunidades (24h) — varre os repositórios da casa,
 * coleta runs com falha, PRs com checagem vermelha/ausente e issues novas,
 * e publica/atualiza UMA issue única no chat. Não imprime tokens.
 *
 * DESDE 10/12/2026 ele também DECIDE e AGE — com dois limites que vieram da auditoria do dono:
 *
 *   1. HONESTIDADE DO RESULTADO: "repetição pedida" não é "corrigido". Cada pedido é anotado e o
 *      desfecho é conferido olhando a tentativa seguinte: só vira `resolvido` quando ela termina
 *      VERDE; se falhar de novo, o item continua ABERTO com o resultado escrito. Pedido que ainda
 *      está rodando fica como pendência para a próxima rodada (guardada na própria issue).
 *
 *   2. LIMITE DE SEGURANÇA: só workflows de VALIDAÇÃO/LEITURA (`PERMITIDOS`, em `boletim-acoes.js`)
 *      podem ser repetidos, e só quando NENHUM passo fora da infraestrutura chegou a executar em
 *      NENHUM job — uma falha no checkout de um job não prova que os outros não fizeram efeito.
 *      Publicar, enviar mensagem, alterar dado externo ou ação irreversível: nunca.
 *
 * Além disso: trava de corrida (relê a execução antes de agir), teto de 3 por rodada,
 * `concurrency: boletim-falhas` no workflow e `run_attempt > 1` como trava de laço.
 *
 * CORRIDA ENTRE DUAS RODADAS (medido em 10/12, não suposto): três POSTs de `rerun` simultâneos na
 * MESMA execução voltaram todos 201 e o GitHub criou **uma só** tentativa 2 — ele coalesce. Mas 201
 * é ambíguo (não diz se agiu) e a releitura antes do POST sozinha é TOCTOU: se a tentativa 2 for
 * rápida, um segundo POST chega depois dela e vira tentativa 3.
 *
 * LIMITE EXPLÍCITO (ressalva do dono): `GITHUB_ACTIONS=true` **não é trava**. O `concurrency` é por
 * workflow — outro workflow que chamasse este script rodaria fora do grupo `boletim-falhas`. Por isso
 * a ação automática exige TRÊS coisas, e as três são verificadas em código:
 *   1. identidade: `GITHUB_WORKFLOW_REF` do próprio workflow do boletim (`boletim-trava.js`);
 *   2. credencial própria (`GHPAT`) — sem ela, relata em vez de cair calado no token do workflow;
 *   3. **trava atômica**: tag anotada de nome fixo `refs/tags/trava-boletim` (a segunda criação
 *      recebe 422 do GitHub), com TTL de 15 min para não travar o boletim para sempre. Sem trava,
 *      NÃO age (fail closed).
 * Rodada local (ou script solto) continua detectando, classificando e relatando — e não repete nada.
 *
 * Uso: BOLETIM_DRY=1 node tools/boletim-de-falhas.js   (só mostra, não repete e não publica)
 *      node tools/boletim-de-falhas.js                 (age dentro dos limites acima)
 */
'use strict';

const { planejarAcoes, deveAgirAgora } = require('./boletim-acoes');
const { lerPendencias, comPendencias, avaliarPendencia, pendenciasQueFicam, precisaDoDono, rodadasSemDesfecho, diagnosticar } = require('./boletim-estado');
const { NOME_TRAVA, TTL_MIN, contextoPermitido, criarGerenciador } = require('./boletim-trava');

const OWNER = 'reboclbrank-max';
const REPOS = ['site', 'base', 'chat', 'agente', 'motor'];
const MARCA = 'Boletim de falhas (automático)';
// chat tem issues DESABILITADAS (410) — o boletim vive em `agente`.
const ALVO = process.env.BOLETIM_REPO || 'agente';
const JANELA_H = 24;
const TOKEN = process.env.GHPAT || process.env.GITHUB_TOKEN || '';
const DRY = process.env.BOLETIM_DRY === '1';
// Terceira condição da repetição automática: identidade do workflow (só o boletim age) — porque
// `GITHUB_ACTIONS` sozinho não é trava: qualquer outro workflow que chamasse este script agiria fora
// do grupo `boletim-falhas`.
const CONTEXTO = contextoPermitido(process.env);
const TEM_PAT = Boolean(process.env.GHPAT);
// Repositório onde a trava é tomada (o mesmo que roda o workflow).
const REPO_TRAVA = process.env.GITHUB_REPOSITORY || `${OWNER}/chat`;
// Quanto esperar a tentativa nova terminar, dentro da MESMA rodada. Curto de propósito: se passar,
// o resultado fica como pendência e a próxima rodada confere — melhor do que gastar runner.
const ESPERA_MS = Number(process.env.BOLETIM_ESPERA_MS || 90000);
const PASSO_ESPERA_MS = Number(process.env.BOLETIM_PASSO_ESPERA_MS || 15000);

async function api(caminho) {
  const r = await fetch(`https://api.github.com${caminho}`, {
    headers: {
      Authorization: `Bearer ${TOKEN}`,
      Accept: 'application/vnd.github+json',
      'User-Agent': 'boletim-de-falhas',
    },
  });
  if (!r.ok) return { __erro: r.status };
  return r.json();
}

function hora(iso) {
  return iso.slice(11, 16) + 'Z';
}

function agora() {
  return new Date().toISOString();
}

const dormir = (ms) => new Promise((r) => setTimeout(r, ms));

// ── trava atômica, com dono explícito ──────────────────────────────────────────────────────────
async function bruto(caminho, metodo = 'GET', corpo = null) {
  const r = await fetch(`https://api.github.com${caminho}`, {
    method: metodo,
    headers: { Authorization: `Bearer ${TOKEN}`, Accept: 'application/vnd.github+json', 'User-Agent': 'boletim-de-falhas', 'Content-Type': 'application/json' },
    body: corpo ? JSON.stringify(corpo) : undefined,
  });
  let dados = null;
  try { dados = await r.json(); } catch (e) { dados = null; }
  return { status: r.status, dados };
}

// Clientinho que só fala com a API de refs/tags do repositório onde o boletim roda. É injetado no
// gerente da trava (`boletim-trava.js`), que é quem decide — e quem os testes exercitam com fixture.
const clienteRefs = {
  async lerRef(nome) {
    const r = await bruto(`/repos/${REPO_TRAVA}/git/ref/tags/${nome}`);
    if (r.status === 404) return { existe: false };
    if (r.status !== 200) return { erro: r.status };
    const obj = (r.dados && r.dados.object) || {};
    return { existe: true, tagSha: obj.type === 'tag' ? obj.sha : null };
  },
  async lerTag(sha) {
    const r = await bruto(`/repos/${REPO_TRAVA}/git/tags/${sha}`);
    if (r.status !== 200 || !r.dados) return { erro: r.status };
    return { mensagem: r.dados.message, data: r.dados.tagger && r.dados.tagger.date };
  },
  async criarTag({ mensagem, data }) {
    const head = await bruto(`/repos/${REPO_TRAVA}/git/ref/heads/main`);
    const sha = head.dados && head.dados.object ? head.dados.object.sha : null;
    if (!sha) return null;
    const r = await bruto(`/repos/${REPO_TRAVA}/git/tags`, 'POST', {
      tag: NOME_TRAVA, message: mensagem, object: sha, type: 'commit',
      tagger: { name: 'boletim-de-falhas', email: 'boletim@local', date: new Date(data).toISOString().replace(/\.\d+Z$/, 'Z') },
    });
    return r.status === 201 && r.dados ? { sha: r.dados.sha } : null;
  },
  async criarRef(nome, sha) {
    const r = await bruto(`/repos/${REPO_TRAVA}/git/refs`, 'POST', { ref: `refs/tags/${nome}`, sha });
    return { ok: r.status === 201, status: r.status };
  },
  async apagarRef(nome) {
    const r = await bruto(`/repos/${REPO_TRAVA}/git/refs/tags/${nome}`, 'DELETE');
    return { ok: r.status === 204 || r.status === 404, status: r.status };
  },
  // A prova de orfandade: a rodada dona já terminou? Só isso libera trava de outra rodada.
  async estadoDoRun(repo, runId) {
    if (!repo || !runId) return { erro: 'sem identificação' };
    const r = await bruto(`/repos/${repo.includes('/') ? repo : OWNER + '/' + repo}/actions/runs/${runId}`);
    if (r.status !== 200 || !r.dados) return { erro: r.status };
    return { status: r.dados.status, conclusion: r.dados.conclusion };
  },
};

const TRAVA = criarGerenciador(clienteRefs, { ttlMin: TTL_MIN, nome: NOME_TRAVA });
// Token de dono: identifica ESTA rodada. Quem não é dono não repete e não apaga a trava alheia.
const TOKEN_TRAVA = 'run' + (process.env.GITHUB_RUN_ID || 'local') + '-' +
  Math.random().toString(36).slice(2, 10);
// A rodada dona vai gravada na trava: é o que permite PROVAR (API) que ela não pode mais agir.
const NOSSA_RODADA = { repo: REPO_TRAVA, runId: Number(process.env.GITHUB_RUN_ID) || null };

async function main() {
  const corte = Date.now() - JANELA_H * 3600 * 1000;

  // ── 0. o que ficou pendente de rodadas anteriores (estado mora na issue) ────────────────────
  const listaIssues = await api(`/repos/${OWNER}/${ALVO}/issues?state=open&per_page=100`);
  const existente = (Array.isArray(listaIssues) ? listaIssues : []).find((i) => i.title.includes(MARCA));
  const pendenciasAntigas = lerPendencias(existente && existente.body);

  const conferidas = [];
  for (const p of pendenciasAntigas) {
    const execucao = await api(`/repos/${OWNER}/${p.repo}/actions/runs/${p.run_id}`);
    // `execucao` fica aqui até a hora do diagnóstico (passo 1 precisa listar os runs de cada repo).
    conferidas.push(Object.assign({ pendencia: p, execucao }, avaliarPendencia(p, execucao)));
  }

  // ── 1. o que falhou nas últimas 24h ─────────────────────────────────────────────────────────
  const achados = [];
  const semAcesso = [];
  const runsPorRepo = {};   // para o diagnóstico: "o mesmo fluxo rodou depois e terminou verde?"
  for (const repo of REPOS) {
    const d = await api(`/repos/${OWNER}/${repo}/actions/runs?per_page=50`);
    if (d.__erro) { semAcesso.push(`${repo} (runs=${d.__erro})`); continue; }
    runsPorRepo[repo] = Array.isArray(d.workflow_runs) ? d.workflow_runs : [];
    for (const r of d.workflow_runs || []) {
      // `startup_failure` também é falha da casa (o workflow nem começou) e antes ficava de fora.
      if (['failure', 'timed_out', 'startup_failure'].includes(r.conclusion) && Date.parse(r.created_at) > corte) {
        // Os PASSOS dizem onde caiu; sem eles a decisão seria chute. Se a leitura falhar, o run
        // entra como "sem-passo-identificado" e não vira ação automática.
        const jobs = await api(`/repos/${OWNER}/${repo}/actions/runs/${r.id}/jobs`);
        achados.push({ repo, run: r, jobs: jobs && !jobs.__erro ? jobs : null });
      }
    }
  }

  // ── 1b. DIAGNÓSTICO antes de chamar o dono ────────────────────────────────────────────────
  // Ordem importa: só agora existem os runs recentes de cada repositório, e é com eles que o
  // boletim descobre se o problema morreu sozinho. Escalar primeiro e diagnosticar depois é o que
  // transformava "não sei" em tarefa do dono.
  const agoraMs = Date.now();
  for (const c of conferidas) {
    const execucao = c.execucao || null;
    const fluxo = execucao && execucao.workflow_id;
    const ultimaDoMesmoFluxo = (runsPorRepo[c.pendencia.repo] || [])
      .filter((r) => fluxo && r.workflow_id === fluxo)
      .sort((x, y) => Date.parse(y.created_at) - Date.parse(x.created_at))[0] || null;
    c.diagnostico = diagnosticar(c, { execucao, ultimaDoMesmoFluxo, agora: agoraMs });
    delete c.execucao;
  }

  // ── 2. PRs e issues ─────────────────────────────────────────────────────────────────────────
  const prs = [];
  for (const repo of REPOS) {
    const d = await api(`/repos/${OWNER}/${repo}/pulls?state=open&per_page=30`);
    if (d.__erro) continue;
    for (const p of Array.isArray(d) ? d : []) {
      const ch = await api(`/repos/${OWNER}/${repo}/commits/${p.head.sha}/check-runs`);
      const runs = Array.isArray(ch.check_runs) ? ch.check_runs : [];
      const vermelho = runs.filter((c) => c.conclusion === 'failure').map((c) => c.name);
      const pendente = runs.filter((c) => c.status !== 'completed').map((c) => c.name);
      prs.push(`- **${repo}** #${p.number} ${p.title.slice(0, 80)} · merge=${p.mergeable_state || '?'}${vermelho.length ? ` · ❌ ${vermelho.join(', ')}` : ''}${pendente.length ? ` · ⏳ ${pendente.join(', ')}` : runs.length === 0 ? ' · sem checks' : ' · ✅'}`);
    }
  }

  const issues = [];
  for (const repo of REPOS) {
    const d = await api(`/repos/${OWNER}/${repo}/issues?state=open&sort=created&direction=desc&per_page=20`);
    if (d.__erro) continue;
    for (const i of Array.isArray(d) ? d : []) {
      if (i.pull_request) continue;
      if (Date.parse(i.created_at) > corte) {
        issues.push(`- **${repo}** #${i.number} ${i.title.slice(0, 80)} (${i.created_at.slice(0, 10)})`);
      }
    }
  }

  const { dossies, automaticas } = planejarAcoes(achados);

  // ── 3. agir: só o que passou nos dois portões, nunca duas vezes na mesma execução ───────────
  const jaPedidas = new Set(pendenciasAntigas.map((p) => `${p.repo}#${p.run_id}`));
  const pedidos = [];
  let trava = null;
  try {
  for (const a of automaticas) {
    const chave = `${a.repo}#${a.run_id}`;
    if (jaPedidas.has(chave)) {
      pedidos.push({ a, situacao: 'ja-pedida', detalhe: 'já havia um pedido de repetição em aberto — não repito o pedido' });
      continue;
    }
    // Identidade: `GITHUB_ACTIONS` não é trava — outro workflow rodando este script agiria fora do
    // grupo `boletim-falhas`. Só o próprio workflow do boletim age.
    if (!CONTEXTO.permitido) {
      pedidos.push({ a, situacao: 'fora-do-workflow-boletim', detalhe: CONTEXTO.porque + ' — nada foi repetido' });
      continue;
    }
    if (!TEM_PAT) {
      pedidos.push({ a, situacao: 'sem-credencial', detalhe: 'sem a credencial que fala com a API de Actions nesta rodada — nada foi repetido' });
      continue;
    }
    if (DRY) {
      pedidos.push({ a, situacao: 'seca', detalhe: 'modo seco: mostraria o pedido e não faria' });
      continue;
    }
    // Trava atômica: sem ela, outra rodada (de qualquer origem) poderia agir ao mesmo tempo.
    if (!trava) {
      trava = await TRAVA.tomar(TOKEN_TRAVA, NOSSA_RODADA);
      if (!trava.ok) {
        pedidos.push({
          a, situacao: trava.sinalizar ? 'trava-orfa' : 'trava-ocupada',
          detalhe: trava.sinalizar ? trava.motivo + ' — trava órfã SINALIZADA (não libero sem prova)' : trava.motivo
        });
        continue;
      }
    }
    // Dono antes de CADA repetição: se o TTL venceu no meio, ou outra rodada assumiu, não age.
    const posse = await TRAVA.souDono(TOKEN_TRAVA);
    if (!posse.dono) {
      pedidos.push({ a, situacao: 'trava-perdida', detalhe: posse.motivo });
      continue;
    }
    // E relê a execução imediatamente antes de agir.
    const atual = await api(`/repos/${OWNER}/${a.repo}/actions/runs/${a.run_id}`);
    const veredito = deveAgirAgora(atual);
    if (!veredito.agir) {
      pedidos.push({ a, situacao: 'nao-agiu', detalhe: veredito.porque });
      continue;
    }
    const r = await fetch(`https://api.github.com/repos/${OWNER}/${a.repo}/actions/runs/${a.run_id}/rerun`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${TOKEN}`, Accept: 'application/vnd.github+json', 'User-Agent': 'boletim-de-falhas' },
    });
    pedidos.push({
      a,
      situacao: r.status === 201 ? 'pedida' : 'recusada',
      detalhe: r.status === 201 ? 'pedido aceito pela API' : 'a API recusou (HTTP ' + r.status + ')',
      pedido_em: agora()
    });
  }

  // ── 4. conferir o desfecho, aqui e agora (curto; o que não terminar fica pendente) ─────────
  const fim = Date.now() + ESPERA_MS;
  for (const p of pedidos.filter((x) => x.situacao === 'pedida')) {
    let execucao = null;
    while (Date.now() < fim) {
      execucao = await api(`/repos/${OWNER}/${p.a.repo}/actions/runs/${p.a.run_id}`);
      const v = avaliarPendencia({ repo: p.a.repo, run_id: p.a.run_id, tentativa: 1 }, execucao);
      if (v.situacao === 'resolvido' || v.situacao === 'falhou-de-novo') { p.desfecho = v; break; }
      await dormir(PASSO_ESPERA_MS);
    }
    if (!p.desfecho) {
      const v = avaliarPendencia({ repo: p.a.repo, run_id: p.a.run_id, tentativa: 1 }, execucao);
      p.desfecho = v.situacao === 'desconhecida'
        ? { situacao: 'desconhecida', porque: 'não deu para reler a execução agora — confiro na próxima rodada' }
        : { situacao: 'pendente', porque: 'ainda rodando quando esta rodada terminou — confiro na próxima' };
    }
  }
  } finally {
    // Solta a trava mesmo se algo estourar no meio. Trava órfã também tem TTL (15 min).
    if (trava && trava.ok) await TRAVA.soltar(TOKEN_TRAVA);
  }

  // ── 5. texto do relatório ───────────────────────────────────────────────────────────────────
  const linhaPedido = (p) => {
    const a = p.a;
    const base = `- **${a.repo}** · run \`${a.run_id}\`${a.passo ? ' · passo `' + a.passo + '`' : ''}`;
    if (p.situacao === 'pedida') {
      const d = p.desfecho || {};
      if (d.situacao === 'resolvido') return `${base} · repetição pedida · **resolvido, verificado**: ${d.porque}`;
      if (d.situacao === 'falhou-de-novo') return `${base} · repetição pedida · **NÃO resolvido**: ${d.porque}`;
      return `${base} · repetição pedida · **sem resultado ainda** (${d.porque || 'aguardando'}) — não é correção`;
    }
    if (p.situacao === 'recusada') return `${base} · pedido **recusado** pela API (nada foi repetido)`;
    if (p.situacao === 'ja-pedida') return `${base} · ${p.detalhe}`;
    if (['fora-do-workflow-boletim', 'sem-credencial', 'trava-ocupada', 'trava-perdida', 'trava-orfa'].includes(p.situacao)) return `${base} · não repeti: ${p.detalhe}`;
    if (p.situacao === 'nao-agiu') return `${base} · não repeti: ${p.detalhe}`;
    return `${base} · ${p.detalhe}`;
  };

  const linhaConferida = (c) => {
    const p = c.pendencia;
    const base = `- **${p.repo}** · run \`${p.run_id}\``;
    if (c.situacao === 'resolvido') return `${base} · **resolvido, verificado**: ${c.porque}`;
    if (c.situacao === 'falhou-de-novo') return `${base} · **continua ABERTO**: ${c.porque}`;
    const rodadas = rodadasSemDesfecho(p);
    const d = c.diagnostico || {};
    const escalada = precisaDoDono(c)
      ? ` · **precisa do dono** (${rodadas}ª rodada sem desfecho) → ${d.acao || 'decidir'}`
      : (d.classe === 'superada-pelo-fluxo'
        ? ' · **superada pelo fluxo** (não é desfecho desta execução): ' + d.porque
        : (d.classe === 'nao-verificada'
          ? ' · **não verificada/inacessível**: ' + d.porque
          : (d.porque ? ` · diagnóstico: ${d.porque}` : '')));
    if (c.situacao === 'desconhecida') return `${base} · resultado **desconhecido** — ${c.porque}${escalada}`;
    return `${base} · ainda sem resultado: ${c.porque}${escalada}`;
  };

  const executaveis = pedidos.filter((p) => p.situacao === 'pedida');
  const resolvidos = executaveis.filter((p) => p.desfecho && p.desfecho.situacao === 'resolvido');
  const naoResolvidos = executaveis.filter((p) => p.desfecho && p.desfecho.situacao === 'falhou-de-novo');

  const secao = [
    `## ${new Date().toISOString().slice(0, 16).replace('T', ' ')}Z (últimas ${JANELA_H}h)`,
    '',
    `**Runs com falha (${achados.length}) — o que cada uma pede:**`,
    dossies.length ? dossies.join('\n') : '- nenhuma',
    '',
    `**Repetições pedidas nesta rodada (${executaveis.length}) — pedir NÃO é corrigir:**`,
    executaveis.length
      ? executaveis.map(linhaPedido).join('\n') +
        `\n- resumo: **${resolvidos.length} resolvido(s) com tentativa nova verde**, ` +
        `**${naoResolvidos.length} continuam ABERTOS**, ` +
        `${executaveis.length - resolvidos.length - naoResolvidos.length} sem resultado ainda.`
      : (pedidos.length ? pedidos.map(linhaPedido).join('\n') : '- nenhuma — nenhuma falha passou nos dois portões (workflow de validação + nenhum efeito executado)'),
    '',
    `**Resultado das repetições anteriores (${conferidas.length})${conferidas.filter(precisaDoDono).length ? ' · ' + conferidas.filter(precisaDoDono).length + ' precisa(m) do dono' : ''}${conferidas.filter((c) => c.diagnostico && c.diagnostico.classe === 'explicada').length ? ' · ' + conferidas.filter((c) => c.diagnostico && c.diagnostico.classe === 'explicada').length + ' explicada(s) sem o dono' : ''}${conferidas.filter((c) => c.diagnostico && c.diagnostico.classe === 'nao-verificada').length ? ' · ' + conferidas.filter((c) => c.diagnostico && c.diagnostico.classe === 'nao-verificada').length + ' não verificada(s)' : ''}${conferidas.filter((c) => c.diagnostico && c.diagnostico.classe === 'superada-pelo-fluxo').length ? ' · ' + conferidas.filter((c) => c.diagnostico && c.diagnostico.classe === 'superada-pelo-fluxo').length + ' superada(s) pelo fluxo (não é desfecho)' : ''}:**`,
    conferidas.length ? conferidas.map(linhaConferida).join('\n') : '- nenhuma pendência de rodada anterior',
    '',
    `**PRs abertos (${prs.length}):**`,
    prs.length ? prs.join('\n') : '- nenhum',
    '',
    `**Issues novas (${issues.length}):**`,
    issues.length ? issues.join('\n') : '- nenhuma',
    '',
    semAcesso.length ? `> sem acesso: ${semAcesso.join(', ')}` : '',
  ].filter(Boolean).join('\n');

  if (DRY) { console.log(secao); return; }

  // ── 6. gravar: a seção nova no topo + as pendências que ainda precisam ser conferidas ───────
  const ficam = pendenciasQueFicam(conferidas).concat(
    executaveis
      .filter((p) => p.desfecho && (p.desfecho.situacao === 'pendente' || p.desfecho.situacao === 'desconhecida'))
      .map((p) => ({ repo: p.a.repo, run_id: p.a.run_id, tentativa: 1, pedido_em: p.pedido_em || agora(), passo: p.a.passo || '' }))
  );

  if (existente) {
    let corpo = comPendencias(`${secao}\n\n---\n\n${existente.body || ''}`, ficam);
    if (corpo.length > 60000) corpo = corpo.slice(0, 60000) + '\n\n_(histórico truncado)_';
    const r = await fetch(`https://api.github.com/repos/${OWNER}/${ALVO}/issues/${existente.number}`, {
      method: 'PATCH',
      headers: { Authorization: `Bearer ${TOKEN}`, Accept: 'application/vnd.github+json', 'Content-Type': 'application/json', 'User-Agent': 'boletim-de-falhas' },
      body: JSON.stringify({ body: corpo }),
    });
    console.log(r.ok ? `issue #${existente.number} atualizada · ${executaveis.length} pedido(s) · ${resolvidos.length} resolvido(s) verificado(s)` : `falha ao atualizar: ${r.status}`);
    if (!r.ok) process.exitCode = 1;
  } else {
    const corpo = comPendencias(secao, ficam);
    const r = await fetch(`https://api.github.com/repos/${OWNER}/${ALVO}/issues`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${TOKEN}`, Accept: 'application/vnd.github+json', 'Content-Type': 'application/json', 'User-Agent': 'boletim-de-falhas' },
      body: JSON.stringify({ title: `${MARCA} — ${new Date().toISOString().slice(0, 16).replace('T', ' ')}Z`, body: corpo }),
    });
    const d = await r.json().catch(() => ({}));
    console.log(r.ok ? `issue #${d.number} criada` : `falha ao criar: ${r.status}`);
    if (!r.ok) process.exitCode = 1;
  }
  console.log(executaveis.length
    ? executaveis.map(linhaPedido).join('\n')
    : 'nenhuma repetição pedida nesta rodada');
}

main().catch((e) => { console.error('erro:', e.message); process.exit(1); });
