// Boletim de falhas: decidir se ele está atrasado — sem disparar nada por conta própria.
//
// MEDIDO EM 10/12/2026: o `boletim-de-falhas.yml` tem `cron: '23 9 * * *'` e, às 13:58Z, não tinha
// NENHUMA execução agendada (só os dois `workflow_dispatch` de 09/12). No mesmo repositório os crons
// de hora fixa chegam horas atrasados (`evolucao.yml`, 11:00 → 01:21Z do dia seguinte), então a
// ausência tanto pode ser atraso quanto descarte — e o vigia não deve decidir isso no chute.
//
// Este módulo é SÓ a conta: recebe as execuções que a API devolveu e o instante de referência, e
// devolve um veredito. Quem dispara (e com freio) é o `vigia-casa.js`, dentro do `tentaRecuperar`,
// que já tem trava por família e estado persistido. Nada aqui faz rede, nada aqui publica.
'use strict';

// O cron é diário. 26h = uma janela + 2h de folga: o atraso do agendador do GitHub é conhecido
// (a casa já mediu 14h21 num cron de hora fixa), mas duas janelas sem nada é sinal, não atraso.
const LIMITE_ATRASO_H = 26;

// O freio do dispatch vive em `vigia-estado.js` (chave `boletim`, 24h): um dia sem o boletim
// aparece, vira um dispatch, e a próxima sonda já vê a execução nova. Se o dispatch não
// materializar, a próxima tentativa é no dia seguinte — nunca a cada 15 minutos.
function decidirBoletim(execucoes, agora = Date.now()) {
  if (execucoes === null || execucoes === undefined) {
    return {
      saudavel: false,
      causa: 'api-indisponivel',
      recuperavel: false,
      detalhe: 'API de execuções indisponível',
      evidencia: ''
    };
  }
  const runs = (Array.isArray(execucoes) ? execucoes : [])
    .filter(r => r && r.created_at && Number.isFinite(Date.parse(r.created_at)));
  if (!runs.length) {
    return {
      saudavel: false,
      causa: 'sem-execucao',
      recuperavel: true,
      detalhe: 'boletim nunca rodou',
      evidencia: ''
    };
  }
  const ultima = runs.slice().sort((a, b) => Date.parse(b.created_at) - Date.parse(a.created_at))[0];
  const horas = Math.max(0, (agora - Date.parse(ultima.created_at)) / 3600000);
  const estado = String(ultima.status || '').toLowerCase();

  // Execução na fila ou rodando não é atraso: o dispatch JÁ foi atendido.
  if (['in_progress', 'queued', 'pending', 'requested', 'waiting'].includes(estado)) {
    return {
      saudavel: true,
      causa: 'saudavel',
      recuperavel: false,
      detalhe: 'boletim em andamento há ' + horas.toFixed(1) + 'h',
      evidencia: 'boletim-em-andamento'
    };
  }

  const conclusao = String(ultima.conclusion || '').toLowerCase();
  if (conclusao && !['success', 'skipped', 'neutral'].includes(conclusao)) {
    // Boletim que FALHOU não se conserta com outro dispatch idêntico: o vigia mostra e para.
    return {
      saudavel: false,
      causa: 'execucao-falhou',
      recuperavel: false,
      detalhe: 'último boletim terminou em ' + conclusao.replace(/[^a-z_]/g, '').slice(0, 24),
      evidencia: ''
    };
  }

  if (horas > LIMITE_ATRASO_H) {
    return {
      saudavel: false,
      causa: 'boletim-atrasado',
      recuperavel: true,
      detalhe: 'último boletim há ' + horas.toFixed(1) + 'h',
      evidencia: ''
    };
  }
  return {
    saudavel: true,
    causa: 'saudavel',
    recuperavel: false,
    detalhe: 'último boletim há ' + horas.toFixed(1) + 'h',
    evidencia: 'boletim-recente'
  };
}

module.exports = { LIMITE_ATRASO_H, decidirBoletim };
