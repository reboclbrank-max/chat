#!/usr/bin/env node
/* Boletim de falhas e oportunidades (24h) — varre os repositórios da casa,
 * coleta runs com falha, PRs com checagem vermelha/ausente e issues novas,
 * e publica/atualiza UMA issue única no chat. Não imprime tokens.
 *
 * DESDE 10/12/2026 ele também DECIDE: cada run com falha é classificada (infra, conteúdo, estado,
 * cancelada, sem-passo) e a classificação vira ação recomendada. Uma única categoria é corrigida
 * sozinha — falha de INFRAESTRUTURA na primeira tentativa (checkout/setup), onde repetir a mesma
 * execução é seguro e idempotente. O teto é 3 repetições por boletim e a trava é o próprio
 * `run_attempt`: repetida uma vez, a execução passa a ter tentativa 2 e nunca mais é repetida,
 * mesmo que o boletim rode de novo no mesmo dia. O workflow tem `concurrency: boletim-falhas`,
 * então dois boletins nunca decidem ao mesmo tempo.
 *
 * Uso: BOLETIM_DRY=1 node tools/boletim-de-falhas.js   (só mostra, não repete nada)
 *      node tools/boletim-de-falhas.js                 (publica/atualiza)
 */
'use strict';

const { planejarAcoes } = require('./boletim-acoes');

const OWNER = 'reboclbrank-max';
const REPOS = ['site', 'base', 'chat', 'agente', 'motor'];
const MARCA = 'Boletim de falhas (automático)';
// chat tem issues DESABILITADAS (410) — o boletim vive em `agente`.
const ALVO = process.env.BOLETIM_REPO || 'agente';
const JANELA_H = 24;
const TOKEN = process.env.GHPAT || process.env.GITHUB_TOKEN || '';
const DRY = process.env.BOLETIM_DRY === '1';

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

async function main() {
  const corte = Date.now() - JANELA_H * 3600 * 1000;
  const achados = [];
  const semAcesso = [];

  for (const repo of REPOS) {
    const d = await api(`/repos/${OWNER}/${repo}/actions/runs?per_page=50`);
    if (d.__erro) { semAcesso.push(`${repo} (runs=${d.__erro})`); continue; }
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

  // Aqui é a única parte que AGE. Teto e trava vêm do módulo (teto) e do `run_attempt` (trava).
  const executadas = [];
  if (!DRY) {
    for (const a of automaticas) {
      const r = await fetch(`https://api.github.com/repos/${OWNER}/${a.repo}/actions/runs/${a.run_id}/rerun`, {
        method: 'POST',
        headers: { Authorization: `Bearer ${TOKEN}`, Accept: 'application/vnd.github+json', 'User-Agent': 'boletim-de-falhas' },
      });
      executadas.push(`- **${a.repo}** · run \`${a.run_id}\` · ${a.passo ? 'passo `' + a.passo + '` · ' : ''}repetição ${r.status === 201 ? 'pedida ✅' : 'recusada (HTTP ' + r.status + ')'}`);
    }
  }

  const agora = new Date().toISOString().slice(0, 16).replace('T', ' ');
  const secao = [
    `## ${agora}Z (últimas ${JANELA_H}h)`,
    '',
    `**Runs com falha (${achados.length}) — o que cada uma pede:**`,
    dossies.length ? dossies.join('\n') : '- nenhuma',
    '',
    `**Corrigido sozinho nesta rodada (${executadas.length}):**`,
    executadas.length ? executadas.join('\n') : (automaticas.length ? '- ação planejada, mas em modo seco (BOLETIM_DRY)' : '- nada — nenhuma falha era de infraestrutura na primeira tentativa'),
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

  const lista = await api(`/repos/${OWNER}/${ALVO}/issues?state=open&per_page=100`);
  const existente = (Array.isArray(lista) ? lista : []).find((i) => i.title.includes(MARCA));
  if (existente) {
    let corpo = `${secao}\n\n---\n\n${existente.body || ''}`;
    if (corpo.length > 60000) corpo = corpo.slice(0, 60000) + '\n\n_(histórico truncado)_';
    const r = await fetch(`https://api.github.com/repos/${OWNER}/${ALVO}/issues/${existente.number}`, {
      method: 'PATCH',
      headers: { Authorization: `Bearer ${TOKEN}`, Accept: 'application/vnd.github+json', 'Content-Type': 'application/json', 'User-Agent': 'boletim-de-falhas' },
      body: JSON.stringify({ body: corpo }),
    });
    console.log(r.ok ? `issue #${existente.number} atualizada` : `falha ao atualizar: ${r.status}`);
    if (!r.ok) process.exitCode = 1;
  } else {
    const r = await fetch(`https://api.github.com/repos/${OWNER}/${ALVO}/issues`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${TOKEN}`, Accept: 'application/vnd.github+json', 'Content-Type': 'application/json', 'User-Agent': 'boletim-de-falhas' },
      body: JSON.stringify({ title: `${MARCA} — ${agora}Z`, body: secao }),
    });
    const d = await r.json().catch(() => ({}));
    console.log(r.ok ? `issue #${d.number} criada` : `falha ao criar: ${r.status}`);
    if (!r.ok) process.exitCode = 1;
  }
}

main().catch((e) => { console.error('erro:', e.message); process.exit(1); });
