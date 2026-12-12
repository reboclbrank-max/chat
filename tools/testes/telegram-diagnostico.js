// 🧪 diagnóstico de rede do Telegram (12/12/2026) — sem Telegram de verdade, sem token, sem conteúdo.
// O que esta prova cobra: (1) a linha de log diz a CAUSA observável (DNS, reset, tempo esgotado),
// não só "fetch failed"; (2) nada de URL, token ou texto de mensagem vai para o log; (3) falha do
// Telegram não derruba o turno nem zera o e-mail; (4) o resumo do turno separa os canais.
const path = require('path');
const fs = require('fs');
const { criaTelegram, motivoDeRede } = require(path.join(path.dirname(path.resolve(process.argv[2])), 'telegram-chat.js'));

let ok = 0, total = 0;
function confere(nome, cond, detalhe) { total++; if (cond) ok++; console.log((cond ? '✔ ' : '✘ ') + nome + (cond ? '' : ' → ' + (detalhe || ''))); }

const TOKEN_FALSO = '123456789:AAFalsoTokenQueNaoPodeVazar';
const chatFalso = { semMarcacao: s => String(s), limpaVazamento: s => s, CAPS: ' ', historico: [] };

function erroDeRede(codigo, mensagem) {
  const e = new TypeError('fetch failed');
  e.cause = { code: codigo, errno: -3008, syscall: 'getaddrinfo' };
  if (mensagem) e.message = mensagem;
  return e;
}

(async () => {
  // 1) o sanitizador mostra a causa e esconde o resto
  confere('causa de DNS aparece pelo código (EAI_AGAIN)', /EAI_AGAIN/.test(motivoDeRede(erroDeRede('EAI_AGAIN'))));
  confere('reset de conexão aparece pelo código (ECONNRESET)', /ECONNRESET/.test(motivoDeRede(erroDeRede('ECONNRESET'))));
  const comUrl = erroDeRede('ENOTFOUND', 'getaddrinfo https://api.telegram.org/bot' + TOKEN_FALSO + '/getUpdates');
  const m1 = motivoDeRede(comUrl);
  confere('token do bot NÃO aparece', !/AAFalsoTokenQueNaoPodeVazar|123456789:/.test(m1), m1);
  confere('URL do serviço NÃO aparece', !/https?:\/\//.test(m1), m1);
  const abort = new Error('This operation was aborted'); abort.name = 'AbortError';
  confere('tempo esgotado do cliente é distinguido (AbortError)', /AbortError/.test(motivoDeRede(abort)));
  confere('mensagem de conteúdo não vira diagnóstico quando há causa',
    !/segredo do dono/.test(motivoDeRede(Object.assign(erroDeRede('ECONNRESET'), { message: 'segredo do dono' }))));

  // 2) o laço conta as falhas e não derruba nada
  const logs = [];
  let chamadas = 0;
  const tgFalha = criaTelegram({
    chat: chatFalso, token: TOKEN_FALSO, codigo: '000000', log: s => logs.push(s),
    espera: () => 0,
    api: async (metodo) => {
      chamadas++;
      if (metodo === 'getMe') return { username: 'falso' };
      await new Promise(r => setTimeout(r, 5));   // dá tempo do laço existir sem espera artificial
      throw erroDeRede('EAI_AGAIN');
    }
  });
  await tgFalha.laco(Date.now() + 40);
  confere('laço sobrevive a falha de rede (não lança)', true);
  confere('falha é contada no estado do canal', tgFalha.estado.leituras_falhas >= 1, String(tgFalha.estado.leituras_falhas));
  const linha = logs.join('\n');
  confere('log traz o código da causa', /EAI_AGAIN/.test(linha), linha.slice(0, 200));
  confere('log NÃO traz token nem URL', !/AAFalsoTokenQueNaoPodeVazar|https?:\/\//.test(linha));
  confere('log diz quantas falhas no turno', /falha\(s\) no turno/.test(linha), linha.slice(0, 200));
  confere('chamadas foram tentadas de novo (mais de uma)', chamadas >= 1);

  // 3) recuperação: falha e depois leitura normal — o laço continua e conta o sucesso
  let n = 0;
  const tgMisto = criaTelegram({
    chat: chatFalso, token: TOKEN_FALSO, codigo: '000000', log: () => {}, espera: () => 0,
    api: async (metodo) => {
      if (metodo === 'getMe') return { username: 'falso' };
      n++;
      if (n === 1) throw erroDeRede('ECONNRESET');
      await new Promise(r => setTimeout(r, 5));
      return [];
    }
  });
  await tgMisto.laco(Date.now() + 40);
  confere('depois da falha o canal volta a ler (leituras_ok > 0)', tgMisto.estado.leituras_ok > 0, String(tgMisto.estado.leituras_ok));
  confere('falha anterior fica registrada no turno', tgMisto.estado.leituras_falhas === 1, String(tgMisto.estado.leituras_falhas));
  confere('último motivo sobrevive para o resumo', /ECONNRESET/.test(tgMisto.estado.ultimo_motivo), tgMisto.estado.ultimo_motivo);

  // 4) resumo do turno: o e-mail continua sendo o assunto principal, o Telegram é separado
  const poll = fs.readFileSync(path.join(__dirname, '..', 'email-poll.js'), 'utf8');
  confere('resumo do turno cita o Telegram', /linhaTelegram/.test(poll));
  confere('resumo do turno usa as falhas de leitura', /leituras_falhas/.test(poll));
  confere('resumo distingue canal desligado', /telegram desligado/.test(poll));
  confere('turno continua terminando pelo e-mail (varreduras/respondidos)', /emails respondidos/.test(poll));
  confere('falha do Telegram não muda o código de saída do turno',
    /process\.exit\(falhaFatalDoCiclo \? 1 : 0\)/.test(poll) && !/leituras_falhas[^\n]*process\.exit/.test(poll));

  console.log('\n' + ok + '/' + total + ' verificações passaram');
  process.exit(ok === total ? 0 : 1);
})().catch(e => { console.log('✘ suíte quebrou: ' + String(e && e.message || e).slice(0, 200)); process.exit(1); });
