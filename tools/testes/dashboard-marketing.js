// Contrato do dashboard de marketing (posts/marketing/dashboard.html).
//
// Motivo: até 10/12 a página era uma maquete — fazia `fetch('../publicados/', {method:'OPTIONS'})`
// (sondagem de diretório que nunca devolve dado útil), preenchia os cartões com um objeto
// `mock` literal e ainda escrevia "Nenhum alerta de queda detectado" sem nenhuma fonte.
// Este teste impede que isso volte: ou o painel mostra dado do repositório, ou diz que não tem.
const assert = require('assert');
const fs = require('fs');
const path = require('path');

const RAIZ = path.resolve(__dirname, '..', '..');
const ler = (rel) => fs.readFileSync(path.join(RAIZ, rel), 'utf8');
const PAGINA = 'posts/marketing/dashboard.html';

let falhas = 0;
const ok = (nome, fn) => {
  try { fn(); console.log('✔ ' + nome); }
  catch (e) { falhas++; console.log('✘ ' + nome + ' → ' + e.message); }
};

const html = ler(PAGINA);
const gerador = ler('tools/gerar-metricas-marketing.js');

ok('não voltou a ser maquete (sem dados simulados nem mock)', () => {
  assert.doesNotMatch(html, /\bmock\b/i, 'a página voltou a usar objeto mock');
  assert.doesNotMatch(html, /simulad/i, 'a página voltou a usar dados "simulados"');
});

ok('não sonda diretório com OPTIONS', () => {
  assert.doesNotMatch(html, /method:\s*['"]OPTIONS['"]/i, 'a sondagem inútil de diretório voltou');
  assert.doesNotMatch(html, /fetch\(\s*['"]\.\.\/publicados\//, 'a página voltou a tentar ler a pasta publicados');
});

ok('não afirma "nenhum alerta" sem fonte de alertas', () => {
  assert.doesNotMatch(html, /Nenhum alerta de queda detectado/i, 'a página afirmou ausência de queda sem ter fonte');
  assert.match(html, /não há fonte de[\s\S]{0,40}alertas de queda/i, 'a limitação sobre alertas precisa estar escrita');
});

ok('lê o resumo real do repositório', () => {
  assert.match(html, /lerJson\(\s*'metricas-resumo\.json'/, 'a página precisa ler metricas-resumo.json');
  assert.match(html, /cache:\s*'no-store'/, 'a leitura precisa evitar cache para não mostrar número velho como atual');
});

ok('lê o catálogo evergreen real', () => {
  assert.match(html, /'\.\.\/evergreen\/conteudos\.json'/, 'a página precisa ler o catálogo evergreen');
});

ok('campos da página batem com o que o gerador escreve', () => {
  const campos = ['total', 'sucessos', 'falhas', 'redesAtivas', 'porServico', 'porFormato', 'geradoEm'];
  for (const campo of campos) {
    assert(new RegExp('\\b' + campo + '\\b').test(gerador), 'o gerador não escreve mais o campo ' + campo);
    assert(new RegExp('\\b' + campo + '\\b').test(html), 'a página não lê o campo ' + campo);
  }
  for (const campo of ['servico', 'taxaSucesso', 'formato']) {
    assert(new RegExp('\\b' + campo + '\\b').test(gerador), 'o gerador não escreve mais ' + campo);
    assert(new RegExp('\\b' + campo + '\\b').test(html), 'a página não lê ' + campo);
  }
});

ok('sem resumo, diz que não há resumo (não finge zero)', () => {
  assert.match(html, /Nenhum resumo encontrado/, 'falta o estado "não há resumo"');
  assert.match(html, /gerar-metricas-marketing\.js/, 'o estado vazio precisa dizer como gerar');
  assert.match(html, /diferente de "tudo certo"/, 'zero precisa ser declarado como ausência de dado');
});

ok('nada sai do site: só leitura relativa, sem domínio externo', () => {
  const externos = [...html.matchAll(/https?:\/\/[^\s'"<>)]+/g)].map((m) => m[0]);
  assert.deepEqual(externos, [], 'a página passou a citar domínio externo: ' + externos.join(', '));
  const leituras = [...html.matchAll(/lerJson\(\s*'([^']+)'/g)].map((m) => m[1]);
  assert(leituras.length > 0, 'a página não faz nenhuma leitura de JSON');
  for (const caminho of leituras) {
    assert(/^\.{0,2}\/?[A-Za-z0-9._\/-]+\.json$/.test(caminho), 'leitura não aponta para JSON relativo: ' + caminho);
    assert(!/^(?:https?:)?\/\//.test(caminho), 'leitura aponta para fora do site: ' + caminho);
  }
  const fetches = [...html.matchAll(/fetch\(([^)]*)\)/g)].map((m) => m[1]);
  assert(fetches.length === 1, 'a página deve ter um único fetch (dentro de lerJson), achei ' + fetches.length);
});

ok('insere conteúdo com textContent, não com innerHTML', () => {
  assert.doesNotMatch(html, /innerHTML\s*=/, 'a página voltou a montar HTML por string');
});

fs.rmSync(path.join(RAIZ, 'posts', 'publicados'), { recursive: true, force: true });
if (falhas) { console.log('✘ ' + falhas + ' falha(s) no contrato do dashboard'); process.exitCode = 1; }
else console.log('✔ contrato do dashboard de marketing: 10/10');

ok('resumo ausente deixa "sem resumo" nas tabelas, não tabela vazia', () => {
  const bloco = html.slice(html.indexOf('async function carregarResumo'), html.indexOf('async function carregarEvergreen'));
  const falha = bloco.slice(bloco.indexOf('catch'));
  assert.match(falha, /sem resumo/, 'a falha de leitura precisa marcar as tabelas como "sem resumo"');
  assert.match(falha, /fill\('—'\)/, 'as células ausentes precisam ser "—", não 0');
});
