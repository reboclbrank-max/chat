// Tela de celular (390px): o que estava quebrado de verdade, preso em contrato.
//
// MEDIDO EM NAVEGADOR DE VERDADE (Chromium headless, 390x844, DPR 2, toque emulado) em 10/12/2026,
// com o chat servido localmente. Três defeitos reais apareceram e são os que este contrato prende:
//
//  1. WORKSPACE: no celular o painel tinha altura FIXA (`min-height:170px`, editor 420px). O conteúdo
//     era mais alto, transbordava e era desenhado ATRÁS do cartão seguinte — inclusive os botões
//     destrutivos "Mover projeto para lixeira" e "Lixeira local". Medido: transbordo de 99px e 96px
//     nos dois painéis, 14 e 13 filhos fora da caixa.
//  2. CABEÇALHO: o subtítulo quebrava em 3 linhas (com 4 no iPhone SE), comendo ~60px de conversa.
//  3. COMPOSITOR: microfone + campo + enviar + contador ocupavam 156 dos 390px; sobravam 190px para
//     escrever e o texto de exemplo era cortado no meio da segunda linha (47px de campo para 67px
//     de texto). Agora o contador desce para a própria linha e o campo recupera a largura.
//
// E um defeito de DADO, que nada tem a ver com CSS: no Console da IA o horário aparecia como
// "22:5" — `toLocaleString('pt-BR').slice(0,16)` cortava o minuto, porque o formato com vírgula tem
// 18 caracteres. Este contrato executa a função de verdade e compara a saída.
//
// Sem navegador, sem rede, sem token: o que roda aqui é leitura de fonte e execução da função de
// data isolada.
'use strict';
const assert = require('assert');
const fs = require('fs');
const path = require('path');
const vm = require('vm');

const RAIZ = path.resolve(__dirname, '..', '..');
const ler = (nome) => fs.readFileSync(path.join(RAIZ, nome), 'utf8');
const estilos = ler('chat-estilos.css');
let certos = 0, falhas = 0;
function ok(nome, cond, detalhe) {
  if (cond) { certos++; console.log('✔ ' + nome); }
  else { falhas++; console.log('✘ ' + nome + (detalhe === undefined ? '' : ' — ' + detalhe)); }
}
function trecho(seletorInicio, seletorFim) {
  const i = estilos.indexOf(seletorInicio);
  const j = estilos.indexOf(seletorFim, i + 1);
  return i < 0 ? '' : estilos.slice(i, j < 0 ? undefined : j);
}

// ── 1. Workspace no celular não pode ter altura fixa ─────────────────────────────────────────
const media900 = trecho('@media (max-width:900px){#tela-workspace', '\n');
ok('o bloco de celular do Workspace existe', media900.length > 0);
ok('no celular o painel cresce com o conteúdo (sem min-height fixo)',
  /\.workspace-painel\{min-height:auto\}/.test(media900), media900.slice(0, 120));
ok('no celular o editor também cresce com o conteúdo',
  /\.workspace-editor\{min-height:auto\}/.test(media900));
ok('não sobrou altura fixa de painel/editor no bloco de celular',
  !/min-height:(170|420)px/.test(media900));
ok('a lista de projetos continua com teto e rolagem própria',
  /\.workspace-lista\{max-height:190px/.test(media900));
ok('a lista não impõe altura mínima (não sobra buraco com um projeto só)',
  /\.workspace-lista\{[^}]*min-height:0/.test(media900));

// ── 2. Cabeçalho: uma linha no celular ──────────────────────────────────────────────────────
const media600 = trecho('@media (max-width:600px){header>div', '.composer{flex-wrap:wrap}');
ok('no celular o subtítulo do cabeçalho fica em uma linha com reticências',
  /header p\{overflow:hidden;text-overflow:ellipsis;white-space:nowrap\}/.test(estilos));
ok('o cabeçalho não estoura a largura da tela (min-width:0 no bloco de texto)',
  /header>div\{min-width:0\}/.test(estilos));

// ── 3. Compositor: o campo de escrever recupera a largura ───────────────────────────────────
ok('no celular o contador desce para a própria linha',
  /\.composer #contador\{order:4;flex:1 1 100%/.test(estilos));
ok('mic, campo e enviar continuam na mesma linha e na ordem certa',
  /\.composer #btn-mic\{order:1\}/.test(estilos) && /\.composer #entrada\{order:2\}/.test(estilos) &&
  /\.composer #btn-enviar\{order:3\}/.test(estilos));
ok('o contador é legível (12px, não 10.5px)', /\.composer #contador\{font-size:12px/.test(estilos));
ok('o texto de exemplo do campo cabe: nenhuma rota mantém o texto longo de 115 caracteres',
  ['index.html', 'direto.html', 'limpar.html', 'ligar.html'].every((p) => {
    const html = ler(p);
    return html.includes("placeholder=\"Escreva… (ex.: 'noticias:')\"") &&
      !html.includes("'imagem: …', 'lembrar: …') — ou arraste um arquivo");
  }), 'placeholder antigo ainda presente');
ok('o campo mantém rótulo acessível (o exemplo não é a única pista)',
  ['index.html', 'direto.html', 'limpar.html', 'ligar.html'].every((p) => /<label class="visualmente-oculto" for="entrada">Mensagem<\/label>/.test(ler(p))));

// ── 4. Rodapé com contraste suficiente para texto pequeno ──────────────────────────────────
const contraste = (a, b) => {
  const lum = (hex) => {
    const n = parseInt(hex.slice(1), 16);
    const partes = [(n >> 16) & 255, (n >> 8) & 255, n & 255].map((v) => {
      v /= 255; return v <= 0.03928 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4);
    });
    return 0.2126 * partes[0] + 0.7152 * partes[1] + 0.0722 * partes[2];
  };
  const [l1, l2] = [lum(a), lum(b)].sort((x, y) => y - x);
  return (l1 + 0.05) / (l2 + 0.05);
};
const variavel = (nome, tema) => {
  const inicio = tema === 'claro' ? estilos.indexOf('body.claro{') : estilos.indexOf(':root{');
  const bloco = inicio < 0 ? '' : estilos.slice(inicio, estilos.indexOf('}', inicio) + 1);
  const m = bloco.match(new RegExp('--' + nome + ':(#[0-9a-f]{6})', 'i'));
  return m ? m[1] : null;
};
for (const tema of ['escuro', 'claro']) {
  const texto2 = variavel('texto2', tema);
  const fundo = variavel('fundo', tema);
  const razao = contraste(texto2, fundo);
  ok('o rodapé usa a cor de texto secundária e passa de 4.5:1 no tema ' + tema,
    /\.rodape\{color:var\(--texto2\)/.test(estilos) && razao >= 4.5,
    'contraste ' + razao.toFixed(2) + ':1 com ' + texto2 + ' sobre ' + fundo);
}

// ── 5. Console: o horário não pode ser cortado ─────────────────────────────────────────────
const fonteConsole = ler('console.html');
const corpoQuando = fonteConsole.match(/function quando\(iso\) \{[\s\S]*?\n\}/);
ok('a função de horário do Console existe', !!corpoQuando);
ok('não fatia mais o texto do formato local', !/toLocaleString\('pt-BR'\)\.slice/.test(fonteConsole));
if (corpoQuando) {
  const contexto = { Date, Number, String };
  vm.createContext(contexto);
  vm.runInContext(corpoQuando[0] + '\nthis.saida = quando(this.entrada);', contexto);
  const casos = [
    ['2026-12-10T21:07:00Z', null],
    ['2026-01-02T03:04:00Z', null]
  ];
  let todos = true, saidas = [];
  for (const [iso] of casos) {
    contexto.entrada = iso;
    vm.runInContext('this.saida = quando(this.entrada);', contexto);
    const s = contexto.saida;
    saidas.push(s);
    // formato dd/mm/aaaa, hh:mm — 17 caracteres, minuto sempre com dois dígitos
    if (!/^\d{2}\/\d{2}\/\d{4}, \d{2}:\d{2}$/.test(s)) todos = false;
  }
  ok('o horário sai completo, sem cortar o minuto', todos, JSON.stringify(saidas));
  contexto.entrada = 'data invalida';
  vm.runInContext('this.saida = quando(this.entrada);', contexto);
  ok('entrada inválida não vira "Invalid Date" na tela', !/Invalid/.test(String(contexto.saida)), String(contexto.saida));
}

// ── 6. O que NÃO pode voltar ────────────────────────────────────────────────────────────────
ok('nenhuma regra nova fixa altura de painel do Workspace no celular',
  !/\.workspace-painel\{min-height:\d+px\}/.test(media900));
ok('o rodapé não volta à cor antiga de baixo contraste', !/#5f5f6e/.test(estilos));

console.log('\ncontrato da tela de celular: ' + certos + '/' + (certos + falhas));
process.exit(falhas ? 1 : 0);
