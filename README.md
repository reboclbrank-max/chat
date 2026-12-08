# 💬 Chat — Assistente Rebocl

Página de conversa com a **IA gratuita da Rebocl Brank**.

- **Endereço:** <https://reboclbrank-max.github.io/chat/>
- Abre no celular ou no computador. Para entrar, a página pede **um token de acesso do GitHub** (criado por você, guardado só no seu navegador — veja as instruções na própria página).
- **Não contém nenhum dado**: as conversas ficam salvas no repositório **privado** `reboclbrank-max/agente`.
- Feita em páginas estáticas locais, sem framework nem dependências externas, hospedada de graça no GitHub Pages.

## O que ela faz

- Lista as conversas abertas (issues do repositório privado), **busca pelo título**, permite marcar favoritas e criar coleções somente neste navegador. Os filtros de favoritas/coleções alcançam apenas conversas já carregadas; eles não buscam tudo nem alteram o GitHub.
- Cria conversa nova e envia mensagens.
- Mostra as respostas do assistente automaticamente quando o trabalhador privado está disponível e avisa por notificação. Se o navegador confirmar que o run correspondente falhou antes de iniciar, tenta uma recuperação local de contingência; isso requer o navegador aberto e não é SLA.
- Mostra **qual motor respondeu** (tag ao lado de "Assistente") e avisa quando a internet cai.
- **Exporta e importa conversas**: tudo em JSON, tudo em texto (.md), ou só uma conversa — para guardar fora do navegador ou levar para outro aparelho.
- **🗂️ Workspace local:** crie projetos e arquivos de texto dentro do Chat, pesquise no projeto atual ou, por escolha, em todos os projetos locais, salve, renomeie sem duplicar o nome que outra guia atualizada acabou de usar, recupere versões e itens da Lixeira local, evite sobrescrita ou descarte silencioso quando outra guia atualizada alterar o mesmo registro, faça backup/importação JSON dos arquivos ativos e leve um projeto escolhido com seu histórico local em um arquivo portátil aditivo. Eles ficam neste navegador; nada é enviado automaticamente. Para revisar um trecho na conversa, selecione-o e use **Levar seleção ao Chat** — isso só preenche o compositor, nunca envia.
- Por conversa: **renomear**, **fechar**, **reenviar** a última mensagem e **copiar** qualquer mensagem.
- Dica: escreva `anotar: <texto>` para guardar algo na memória permanente.
- Escreva `trabalho:` ou `prioridades:` no e-mail, Telegram ou nesta interface para o roteiro local e sanitizado das rotinas da casa, próximo passo seguro e o que — se houver — depende do dono. Nesta interface, o chip `🧭 trabalho` é o atalho local correspondente; ele não cria conversa nem chama a rede. A fotografia técnica dinâmica `status:` continua nos canais de e-mail/Telegram.
- **⚙️ Central segura:** `operar:` (ou `central:`) mostra, nos três canais, capacidades reais, limites e próximo estágio sem aceitar tarefa livre. Na página, `!statuscentral` consulta somente o estado fechado mais recente da barreira aprovada, sem log, dispatch ou retry; `!testarchat` pede somente a barreira aprovada; `!prepararchat` pede somente a auditoria interna fixa que decide `pronto_para_revisao` ou `bloqueado`; `!dossiechat`, após as cinco guardas, pode criar apenas um ramo reversível com dossiê estático sanitizado; e `!reforcardossie`, após guardas e contrato próprios, pode preparar somente o patch literal de reforço do dossiê, seu teste e relatório em ramo isolado. As quatro receitas de ação e a consulta exigem acesso protegido e modo somente-local desligado; não escolhem workflow/ref nem aceitam tarefa livre. A consulta não escreve nem confirma disponibilidade. A 3A valida os destinos literais sem link simbólico nem vínculo físico (`nlink=1`), revalida a identidade dos arquivos lidos e usa substituição atômica para não escrever em inode externo que surja depois; reserva também o relatório sem sobrescrita; não recebe código, patch ou caminho livre, não abre PR, não altera `main` nem promove mudança. Revisão humana e rollback do ramo seguem obrigatórios. O contrato, rollback e etapas seguintes estão em [`OPERACAO-CENTRAL.md`](OPERACAO-CENTRAL.md).
- **Procurar comando:** o próprio campo informa **nome ou comando** e filtra os atalhos já existentes, inclusive sem acento (`caca` encontra `caça`) ou pelo texto que o chip vai preencher (`cambio` encontra o atalho `💱 dólar`). O chip `🧭 trabalho` também aparece ao procurar `prioridades`, seu outro nome local fechado. Cada chip expõe sua sintaxe somente na dica local e ao leitor de tela; ao navegar por teclado, o atalho focado é trazido à visão. Digitar, limpar com Esc ou usar os atalhos globais dentro desse campo não envia mensagem, não salva rascunho e não cria conversa; só clicar em um chip preserva a ação que ele já tinha.
- **Tela compacta:** as ações do cabeçalho da conversa se organizam em linhas quando a largura não comporta todas, em vez de ficarem cortadas fora da tela; voltar à lista também preserva alvo mínimo de 24 px.
- **Memória da conversa melhorada:** o roteador de IA conserva as falas recentes completas dentro do limite existente, em vez de recortar caracteres no meio de uma mensagem. Ignora mensagens internas (`system`, `tool` e papéis desconhecidos) e avisa o motor quando conversas antigas já não cabem. Essa mudança ajuda perguntas de acompanhamento a manterem contexto coerente, sem prometer lembrar todas as mensagens ou aumentar o custo/tempo do provedor.
- **Ações da mensagem:** o controle de copiar aparece ao passar o mouse, ao chegar nele pelo teclado e em telas de toque. Ele preserva espaço no balão e, junto do controle de ouvir respostas, tem alvo mínimo de 24 px; as duas ações continuam locais do navegador.

## Manutenção e continuidade

Antes de qualquer alteração, leia [`CONTINUIDADE.md`](CONTINUIDADE.md), [`AGENTS.md`](AGENTS.md), [`docs/AUTONOMIA.md`](docs/AUTONOMIA.md), [`docs/GOVERNANCA-CHAT-PRIMEIRO.md`](docs/GOVERNANCA-CHAT-PRIMEIRO.md) e, para evolução de capacidade, [`OPERACAO-CENTRAL.md`](OPERACAO-CENTRAL.md). Eles registram o mapa técnico, as proteções, a validação, os limites de autonomia, a ordem fixa de trabalho e o procedimento obrigatório para quem assumir o trabalho.

Toda atualização autorizada que mude comportamento, segurança, workflow, teste ou capacidade do Chat deve atualizar também `CONTINUIDADE.md` no mesmo conjunto de commits; a barreira rápida verifica essa regra em pushes de código. Depois, registre a decisão/estado pertinente na memória privada `base`, faça commit, push e confirme os hashes remotos.

Para mudar o visual ou o texto, confira também as variantes `direto.html`, `ligar.html` e `limpar.html` quando a mudança afetar a interface. O GitHub Pages publica sozinho em ~1 minuto.

A auditoria operacional de 17/10 está em [`docs/AUDITORIA-COMPLETA-2026-10-17.md`](docs/AUDITORIA-COMPLETA-2026-10-17.md): ela documenta evidências, rotas, workflows, segurança, gargalos e limites. A [auditoria prática de 18/10](provas/auditoria-pratica-2026-10-18-1439.md) registrou uma página acessível, mas também que o trabalhador privado falhou antes de iniciar por restrição externa de pagamentos/limite de gasto; por isso foi adicionada uma recuperação no navegador, sem ativar cobrança. É uma contingência técnica controlada, não prova de disponibilidade ou satisfação humana. O protocolo [`docs/AVALIACAO-PROFUNDA.md`](docs/AVALIACAO-PROFUNDA.md) adiciona evidência controlada por dimensão, sem confundir teste técnico com satisfação humana. O piloto [`docs/AVALIACAO-HUMANA-PILOTO.md`](docs/AVALIACAO-HUMANA-PILOTO.md) preserva a única nota voluntária literal N=1, sem completar tarefa, contexto ou escala; ele não converte uma amostra em satisfação universal. O placar em [`docs/CAPACIDADE.md`](docs/CAPACIDADE.md) é operacional, não QI ou SLA.

Para manutenção, use o [procedimento de incidentes](OPERACAO-INCIDENTES.md): fila/duplicidade vira evidência sanitizada e revisão humana, não cancelamento, retry ou dispatch cego. A [política de retenção](POLITICA-RETENCAO-OPERACIONAL.md) preserva estado por padrão e permite somente inventário local de metadados antes de uma decisão humana. A [portabilidade estática](PORTABILIDADE-ESTATICA.md) delimita a casca copiável local/same-origin, verifica que ativos/ícones existem e entram no precache e só usa a página inicial como fallback de navegação; integrações, dados e disponibilidade não passam a funcionar offline por isso. A Central agora expõe `operar: automacao`, `operar: capacidade` e `operar: marketing` como mapa local fechado, sem disparar trabalho; as opções aceitam a forma fechada com dois-pontos ou espaço e `automação` com acento, mas não aceitam texto livre. Páginas, e-mail e Telegram usam o mesmo reconhecimento local, inclusive em `operar:marketing` e na composição Unicode equivalente de `operação: automação`, para que essas formas fechadas não caiam no motor ou na rede; a composição NFC não remove acentos nem aproxima palavras. O mapa de marketing deixa explícito que candidata/aceite técnico não provam publicação, entrega, clique ou conversão; o placar de capacidade explicita a rastreabilidade pendente quando ela ainda não foi certificada. Toda PR humana também segue o checklist em [`.github/PULL_REQUEST_TEMPLATE.md`](.github/PULL_REQUEST_TEMPLATE.md), sem inventar revisor ou `CODEOWNERS`.

## Segurança e privacidade

- **Token:** informe-o apenas em **⚙️ Configurar acesso**. Por escolha explícita do dono, ele permanece salvo neste navegador para manter as ações autorizadas automáticas após reiniciar; links com `?t=` e comandos `!token` não ativam nem enviam credenciais.
- **Aviso de acesso:** na rota protegida `ligar`, o lembrete visível é anunciado e não bloqueia os controles do cabeçalho enquanto aparece.
- **Limpeza protegida:** a rota `limpar` anuncia a limpeza local antes do redirecionamento deliberado; ela continua sem aceitar token por link.
- **Imagens nas respostas:** a ampliação já existente também pode ser aberta por Enter ou Espaço; o diálogo mantém o foco até Esc ou toque para fechar.
- **Configuração:** o controle **Voltar ao Chat** preserva alvo mínimo de toque sem mudar a navegação nem o token local.
- **Rascunhos locais:** a opção de salvar rascunhos neste aparelho preserva alvo nativo mínimo sem alterar a preferência, seus dados ou o token.
- **Workspace:** usa IndexedDB separado de token, rascunhos e cópias de conversa; tem limites locais e não é cofre de senhas, sincronização, armazenamento de binários ou backup garantido. Apagar cópias offline de conversas não o apaga; limpar dados do site pode apagar arquivos locais.
- **Favoritos de conversa:** guardam apenas o número da Issue em um IndexedDB separado, limitado a 100, só neste navegador. Não guardam título/mensagem/token, não sincronizam nem alteram o GitHub. Apagar cópias offline não os remove; há uma ação confirmada própria em ⚙️. Limpar dados do site pode removê-los.
- **Coleções de conversa:** guardam somente nomes escolhidos pela pessoa e associações entre coleção e número de Issue em outro IndexedDB (até 20 coleções, 100 conversas por coleção e 400 associações). Não copiam título/mensagem/token, não sincronizam, não alteram o GitHub e têm remoção confirmada própria; apagar cópias offline, favoritos ou Workspace não as remove.
- **Console:** o campo de tema para “pensar bem” preserva um nome acessível depois de a dica visual ser preenchida, e o botão de atualizar anuncia sua ação explicitamente; enviar continua sendo uma escolha pelo botão explícito.
- **Enxame:** o canal público só pode sugerir motores. Veja candidatos com `!candidatos` e aprove cada um conscientemente com `!plantar <base> | <modelo> | <nome>`; bases e modelos passam por validação antes de entrar na frota.
- **Dados do dono:** pings automáticos não levam memória/persona e resumos internos não são publicados no canal do enxame.
- **Fotos por e-mail:** toda foto é regravada sem EXIF/metadados antes do processamento. O OCR externo só é usado quando o e-mail trouxer autorização explícita, por exemplo: `ocr externo: sim`; o OCR local continua sendo a primeira opção.

## v1.3 — a máquina (console + cérebro local turbinado)

- **Console da IA** (`console.html`): um painel único que mostra **tudo junto** — motores e placar, cérebro próprio, piloto automático, fila de publicação, métricas ao vivo, avisos — e manda ordens para o agente (medir, postar, ligar/desligar o piloto, `pensar:`).
- **Cérebro local com 3 modelos** para escolher: ⚡ rápido (0.5B), ⚖️ equilibrado (1.5B, padrão), 💪 pesado (3B).
- **Fallback automático:** se a internet cair, o chat liga o cérebro local sozinho.

## v1.4 — mais perto de "nunca ficar na mão"

- **Cache offline:** conversas e a lista ficam salvas no navegador (IndexedDB) — sem internet você **lê tudo** (modo offline com faixa 📦)
- **Sugestões após cada resposta:** 👎 ficou ruim (a IA aprende com seu feedback!), 💡 explique simples, 📝 resuma
- **Atalhos:** Ctrl+Enter envia · `/` foca a caixa · Esc fecha as configurações
- **Voz 100% offline:** o botão 🔊 usa a voz do próprio aparelho (Web Speech) — funciona sem internet

## v1.5 —polimento final

- **Tema claro/escuro** (☀️/🌙 nas configurações, fica salvo)
- **Arraste um arquivo** .txt/.md/.csv/.json/.html/.js/.py para a caixa de texto
- **Ctrl+N** cria conversa nova · **contador de caracteres** · **🖨️ imprimir / salvar como PDF** a conversa
- **Console v3:** mostra a **saúde dos 6 canais** (🟢/🔴) medida pelo piloto 1× por dia

## v1.6 — leitura cada vez melhor

- **Toque nas imagens** das respostas para ver em tela cheia (lightbox)
- **Auto-scroll inteligente:** se você estava lendo uma parte de cima, a página não te arrasta para baixo
- A lista mostra **quantas conversas** você tem


## v1.13 — o canal por e-mail e o Telegram (16/10/2026)

- **Responde os e-mails do dono** em turnos de escuta de até ~6 h que se revezam sozinhos (uma sessão por vez; o turno novo assume quando o anterior termina e já atende ~30 s depois de começar; código novo entra no ar sozinho em até ~10 min) e com um **vigia** que acorda o turno se algo ficar sem resposta.
- **Entende anexos:** foto (motores de visão + olho local), PDF/Word/TXT/CSV/JSON, PDF digitalizado (a página vira imagem), foto e documento na mesma mensagem, e áudio (transcrição local). Responde **falando** quando pedido (`voz: <texto>`).
- **Lê o e-mail como ele chega de verdade (v12.14):** entende a estrutura dos e-mails do Gmail, do iPhone e do Outlook (partes aninhadas, texto em base64 ou quoted-printable, acentos em UTF-8 ou Latin-1). Antes, um e-mail com foto mandado pelo Gmail chegava sem a pergunta e o do iPhone chegava sem a foto.
- **Fotos de celular (v12.14):** até ~22 MB, até 4 fotos por e-mail (viram uma montagem numerada e a resposta fala de cada uma pelo número) e fotos HEIC do iPhone; se uma foto não abrir, a resposta explica como mandar.
- **Leitor de texto local (v12):** o tesseract roda no próprio runner e lê bilhete, placa, rótulo e documento fotografado **sem mandar a foto para terceiros**. A confiança vai junto para o motor de visão; quando divergir do que ele vê, vale a imagem.
- **Resposta cega barrada (v12.2):** se o motor de visão engasga e um modelo só de texto tenta "descrever" a foto sem vê-la, a resposta é descartada; aí vem o fallback honesto (texto lido + olho local).
- **Visão local (v12.6–v12.10):** se os motores de visão da internet caem, um modelo de visão (**Qwen3-VL-4B**, escolhido no exame comparativo: formas 5/5 e horta 4/4, contra 3/5 e 3/4 do 2B) roda na CPU do próprio GitHub e olha a foto; um motor de texto escreve a resposta. Ela começa junto com a 1ª tentativa na internet: em pane real, uma foto sai em **~1–1,5 min** (antes, 4–5 min). Com foto + documento, o arquivo é respondido mesmo se nada conseguir ver a foto. O aviso de origem ("descrição feita pela visão local…", "a foto não pôde ser vista agora…") é acrescentado pelo próprio código, curto e fixo — não depende do modelo.
- **Foto de celular (v12.9):** foto grande ou gravada "deitada" (a marca EXIF que o celular usa) é preparada uma vez antes de tudo: em pé, até 2048 px, JPEG. A internet recebe um arquivo pequeno e a visão local, o leitor de texto e o olho veem a foto em pé. Antes, uma foto de 12 MP estourava os 5 min da visão local.
- **Ordem de chegada (v12.5):** os e-mails são atendidos na ordem em que chegaram; um e-mail problemático fica para o turno seguinte sem travar os outros.
- **Nenhum e-mail perdido (v12.13):** a cada 5 min o chat confere se algum e-mail das últimas 6 h ficou marcado como lido sem resposta na pasta de enviados e o devolve à fila (uma vez por e-mail). Na estreia, recuperou e respondeu 7 e-mails de teste que tinham sumido da fila horas antes.
- **Resposta automática responsável (v12.13):** não responde robôs — avisos de entrega, no-reply, listas, mensagens marcadas como automáticas (RFC 3834) — e marca as próprias respostas como automáticas, para nunca entrar em laço com outro robô.
- **Resposta formatada (v12.14):** a resposta chega com negrito, listas e código formatados (e uma versão em texto puro, sem asteriscos).
- **Memória que não se perde (v12.14):** o chat relê a própria conversa no Gmail para lembrar o que foi combinado — vale mesmo depois da troca de turno.
- **Responde até sem internet (v12.15):** se os motores de texto gratuitos caírem, o próprio modelo da casa (o mesmo da visão local) responde — e avisa.
- **Mais rápido (escutador v4.3):** o Gmail avisa na hora que chegou e-mail; o chat não espera mais a próxima varredura.
- **Comandos novos (v12.16):** `lembrete: amanhã às 7h regar a horta` (também "me lembra daqui a 2 horas…"; `lembretes` lista e `cancelar lembrete 1` cancela — horário de Brasília); `pesquisa: …` (responde com as fontes e seus endereços); "faça uma planilha…" (volta com .xlsx anexo); "…em PDF" (volta com PDF anexo).
- **Mais anexos:** planilhas Excel, PDF escaneado de até 4 páginas, nota de voz (como a do WhatsApp) e vídeo curto (quadros + fala).
- **Telegram (v12.17):** o mesmo chat no bot `@ceifalume_bot`, em conversa privada — texto, foto, nota de voz, documento, vídeo, lembretes (avisam pelo próprio Telegram) e pesquisa. Só o dono usa: ele se apresenta uma vez com `/parear <código>`; quem mais escrever ao bot recebe o link do canal do jogo e do Discord.
- **Olho local (v5):** sem internet, mede rostos, cena em faixas (céu/água/vegetação/areia), blocos de cor, linha de horizonte, "parece ter texto" e nitidez. Para o motor de visão só vai a contagem de rostos, quando a pergunta é sobre pessoas (pista rica no prompt piorava as respostas); o resto garante uma resposta mínima e honesta quando os motores caem.
- **Privacidade:** o `email-log.md` e o log de execução do Actions (ambos públicos) levam o endereço mascarado e só o assunto de e-mails de teste; transcrição de áudio e nome de arquivo do dono não aparecem (v12.12). A memória da conversa é guardada por remetente + assunto (outra pessoa com o mesmo assunto não vê a sua conversa). **Só o dono (e quem ele autorizar) usa o chat:** quem não está autorizado recebe uma resposta curta, sem IA e sem os anexos serem abertos. O endereço do dono fica num segredo do repositório, não no código. O remetente só vale como o dono se o Gmail confirmar que o e-mail é autêntico (DKIM/DMARC) — "De" falsificado recebe a resposta curta.
- **Provas:** robô de teste com 35 casos (`teste-email.yml`) e **exame das ferramentas** de 1 clique (`ferramentas.yml`, que também compara modelos de visão local); os relatórios ficam em `provas/`. Última rodada (27): **35/35 PASS**, com lembrete entregue na hora, pesquisa com fonte, planilha gerada, vídeo, nota de voz, planilha e PDF escaneado lidos, remetente falsificado barrado, e-mails no formato real do Gmail e do iPhone, 3 fotos, HEIC, foto de 6 MB, memória pela conversa, remetente não autorizado, e-mail perdido (chega como lido), e-mail automático (não responder), foto + PDF, bilhete, foto complexa, foto de celular de 12 MP e o modo "sem visão"; falha em modo de pane (motores da internet fora) aparece separada no relatório como "PANE". A cada mudança de código roda uma **barreira de testes rápidos** (`testes-rapidos.yml`) — o turno só troca para o código novo se ela passar. Os workflows ficam fixados no Ubuntu 24.04 (o `ubuntu-latest` migra para o Ubuntu 26 em 19/10/2026).

## v12.18 — mais comandos locais e turno à prova de queda (16/10/2026)

- **`conta:`** — conta rápida que responde na hora, sem internet e sem motor: `conta: (1250*0,15)+80`, `conta: 7x8`, `conta: 2^10`, `conta: 20% de 150` (aceita vírgula decimal, "x" como vezes e milhar brasileiro). Conta que não dá para ler devolve uma ajuda amigável em vez de resposta inventada.
- **`feriado:`** — próximos feriados nacionais com dia da semana; `feriado: 2027` lista o ano inteiro. Dados da BrasilAPI (grátis, sem chave).
- **`cep:`** — endereço do CEP (rua, bairro, cidade/UF) pela BrasilAPI; CEP que não existe é avisado em vez de chutar.
- Os três funcionam **por e-mail e pelo Telegram** (as mesmas ferramentas), e já aparecem no `ajuda` e no CAPS da Assistente.
- **Turno à prova de queda (escutador v4.5):** uma rejeição/exceção inesperada (no e-mail, no Telegram ou numa biblioteca) podia derrubar o processo do turno inteiro; agora ela é registrada no log e o turno segue vivo.
- **Testes:** nova suíte `conta-e-comandos.js` na barreira (13 verificações) e 3 casos novos no robô (R3-35 a R3-37) — a rodada agora tem 38 e-mails.

## v12.19 — autonomia observável e web pública segura (16/10/2026)

- **Placar de capacidade, não “QI”:** a bateria diária agora traduz os sinais verificáveis da casa em qualidade, confiabilidade, resiliência, ferramentas, autonomia e pesquisa/criatividade. O painel `docs/CAPACIDADE.md` deixa explícito que nota não é consciência nem promessa de disponibilidade.
- **Navegador público isolado:** o dono pode pedir `navegar: https://...` por e-mail/Telegram e consultar depois com `navegador: estado`; a abertura ocorre em Chrome/Chromium sem perfil e sem os segredos do chat. Ela bloqueia localhost/redes privadas, URLs com credencial e portas incomuns, e grava só título/trecho público sanitizado.
- **Melhoria contínua com freio:** vigia, bateria, oficina e marketing continuam aprendendo e operando com a autorização do dono; mudanças sensíveis, segredos, permissões e ações irreversíveis seguem exigindo revisão, teste e rollback. Tudo continua em **R$ 0** — sem prometer “1 segundo” ou 24 h sem falha de serviços gratuitos.

## v12.20 — `status:` explica o vigia sem expor detalhes (19/10/2026)

- **Estado técnico explicável:** por e-mail e Telegram, `status:` traduz somente os códigos fechados do vigia em rótulos humanos. A mensagem diferencia causas que podem ser elegíveis à recuperação interna de sinais que só devem ser observados, como API indisponível, fila sem executor ou execução que falhou.
- **Freio visível e sanitizado:** quando houver uma contenção persistida, mostra apenas a família conhecida (`e-mail` ou `bateria`) e a janela técnica; não mostra erro bruto, mensagem, endereço, URL autenticada, token, chaves desconhecidas nem campos extras do estado público.
- **Limite honesto:** é a fotografia da última checagem técnica, não uma promessa de resposta, disponibilidade ou SLA. Se a leitura do estado falhar ou vier malformada, devolve um aviso neutro em vez de inventar saúde.

## v12.21 — `status:` não confunde fotografia antiga com saúde atual (19/10/2026)

- **Frescor visível:** como o vigia publica um pulso horário, `status:` avisa quando a última fotografia passa de 1 h 30 min. O aviso não declara pane nem dispara recuperação: só impede que uma leitura antiga pareça disponibilidade presente.
- **Consistência mais rígida:** um item só aparece como saudável quando `ok` e a causa fechada `saudavel` concordam. Estado inconsistente ou data futura recebem diagnóstico neutro; timestamp futuro de recuperação é ignorado, sem ecoar o dado recebido.
- **Compacto nos dois canais:** mesmo com os oito itens, alerta de frescor e freio de recuperação, o texto fica em até 12 linhas para o Telegram. Continua sem nova sonda, canal, conta, custo ou efeito externo.

## v12.22 — falha operacional não recebe selo verde (19/10/2026)

- **Falha agora é observável:** se o turno principal ou a reserva não tiverem as credenciais de e-mail, encerram com erro em vez de aparentar ciclo vazio bem-sucedido. O vigia também devolve falha ao workflow diante de exceção fora das sondas tratadas.
- **Estado recuperável:** `vigia-estado.json` com JSON válido mas formato inválido (como `null`) é reconstruído como fotografia sanitizada, em vez de derrubar o vigia. O passo de salvar estado roda mesmo após erro para preservar uma fotografia que já tenha sido escrita.
- **Sem automação extra:** a mudança não faz dispatch, não envia aviso, não consulta canal real, não muda segredos nem cria custo. Ela só torna mais honesto o sinal de falha já existente.

## v12.23 — trabalhador preso em falha total passa a se declarar falho (19/10/2026)

- **Liveness honesto:** três erros consecutivos que escapem de um ciclo completo de caixa encerram o turno com erro não zero. Assim, um processo incapaz de ler a caixa não fica cinco horas parecendo “em execução”.
- **Tolerância a oscilação:** a primeira e a segunda falha ainda aguardam o próximo ciclo; uma varredura saudável zera o contador. A proteção não reprocessa e-mail, não cria dispatch nem transforma erro de uma mensagem isolada em pane do turno.
- **Adoção segura:** a regra pura entra na barreira e na lista de arquivos que pedem troca de turno após testes. Continua sem canal, conta, segredo, custo ou infraestrutura nova.

## v12.24 — imagens remotas viram escolha explícita (19/10/2026)

- **Privacidade da conversa:** Markdown de imagem externa não cria mais `<img>` automático na tela. Em vez disso, apresenta um link “Abrir imagem”, para que a pessoa decida se quer buscar o recurso remoto.
- **Menos rastreamento passivo:** o link abre isolado, com `noopener`, `noreferrer` e política de não enviar referer. O conteúdo textual e links comuns continuam disponíveis; só a busca automática da imagem foi retirada.
- **Paridade nas quatro rotas:** `index`, `direto`, `ligar` e `limpar` usam a mesma regra, coberta por regressão offline. Não houve nova dependência, canal, conta, custo ou consulta externa.

## v12.25 — envio, importação e links com limites claros (19/10/2026)

- **Erro sem vazar detalhe externo:** mensagens de rede/API na página e no Console agora usam categorias curtas e seguras. Não repetem texto arbitrário devolvido por servidor, URL, cabeçalho ou outro detalhe bruto.
- **Menos risco de duplicar conversa:** a página só repete leitura (`GET`) depois de uma falha transitória. Ao criar conversa, comentar, renomear, fechar ou importar, um resultado incerto não é reenviado automaticamente — atualize a lista antes de tentar de novo.
- **Importação honesta e limitada:** o JSON exportado traz versão; a importação aceita até 25 conversas e 2 MB por vez e cria somente uma nova conversa com a primeira mensagem sua de cada item. Respostas e histórico não são reenviados como se fossem instruções novas. O Chat mostra se a importação parar no meio, sem esconder o que já foi criado.
- **Links externos sob escolha e sem referer:** além das imagens, links Markdown e URLs textuais abrem isolados com `noopener`, `noreferrer` e sem referer. O clique continua sendo uma escolha da pessoa.
- **Quatro rotas e PWA coerentes:** `index`, `direto`, `ligar` e `limpar` passaram a compartilhar um contrato de segurança/fluxo; o cache estático cobre as quatro e verifica atualização periodicamente. Isto não transforma o PWA em fonte de verdade para conversas nem garante disponibilidade.

## v12.26 — entrega honesta e falha isolada observável (19/10/2026)

- **Envio sem adivinhar:** as quatro rotas agora distinguem “criando”, “mensagem criada e aguardando processamento”, resposta recebida, envio recusado e resultado incerto. Em perda de confirmação, a tela pede atualização antes de nova tentativa e não reenvia sozinha; o cartão de nova conversa e o botão de reenviar também bloqueiam duplo toque durante a escrita.
- **Contingência só com evidência:** a resposta local de contingência só começa quando uma falha recente e correlacionada do turno foi confirmada. Demora, fila, êxito, evento alheio ou consulta indisponível continuam aguardando; depois de erros repetidos de consulta, o indicador encerra com orientação explícita em vez de spinner infinito. A casca PWA avançou para `rebocl-chat-v6`, sem cachear API, query ou terceiros.
- **Falhas por mensagem sem expor mensagem:** o turno de e-mail agrega somente classes fechadas (leitura, anexo, processamento, envio, acesso, limite ou serviço) numa janela efêmera de 15 minutos. Três consecutivas viram padrão para **observar**, nunca dispatch/reprocessamento automático; uma conclusão posterior zera apenas a sequência. Não entram UID, remetente, assunto, corpo, URL, nome de anexo, erro bruto ou segredo nesse contador.
- **Cobertura controlada:** a regressão nova passou 27/27 nas quatro rotas e no agregador; a suíte rápida passou 43/43 e o Chromium controlado percorreu as quatro rotas. Foram mocks/fixtures locais, sem caixa, conversa, PAT real, API produtiva, mensagem, dispatch, custo ou nova infraestrutura. Isto não prova worker disponível, entrega real, satisfação, adoção, privacidade absoluta ou SLA.

## v12.27 — navegação assistiva e ditado sem controles ambíguos (19/10/2026)

- **Navegação por teclado e leitor de tela:** as quatro rotas agora têm nomes acessíveis nos controles principais, regiões de estado anunciadas, log de mensagens, foco visível, respeito a redução de movimento e retorno de foco ao fechar imagem ampliada. Cartões de conversa e “Nova conversa” respondem a Enter/Espaço; ao trocar de tela, o foco chega ao título da conversa ou à busca.
- **Controles coerentes:** o botão de avisos informa se está aberto, as opções alternáveis expõem estado pressionado e os dois atalhos de ditado passaram a usar um único fluxo. Isso removeu o ID duplicado `btn-mic` e a sobrescrita silenciosa de um dos manipuladores; o ditado só começa por escolha da pessoa e continua sujeito ao suporte do navegador.
- **Cobertura controlada:** novo contrato estático de acessibilidade passou 29/29 nas quatro rotas; a suíte rápida passou 44/44 e o Chromium controlado aprovou as quatro rotas. As provas usam fixtures/mocks locais, sem PAT, conversa, mensagem, API produtiva, caixa, dispatch, custo ou infraestrutura nova. Não provam uso humano, compreensão, acessibilidade absoluta, entrega real, satisfação, disponibilidade ou SLA.

## v12.28 — atualização PWA sob escolha e cópias offline sob controle (19/10/2026)

- **Atualização não interrompe escrita:** o worker v7 instala a nova casca, mas fica aguardando. A página mostra que há versão pronta e só pede ativação quando não há envio, importação, sincronização ou rascunho na caixa. “Atualizar agora” é uma escolha explícita; a página só recarrega depois da ativação escolhida. API, query e terceiros continuam fora do cache.
- **Cópias offline controláveis:** Configurações agora permite apagar a lista/histórico offline de conversas e trocas locais ainda não sincronizadas, após confirmação clara. A ação preserva as conversas no GitHub, o token autorizado, preferências, caderno e chaves locais; ela não apaga conta nem cria tráfego.
- **Cobertura controlada:** contrato PWA passou 16/16; suíte rápida 45/45; a fixture Chromium controlada aprovou as quatro rotas e, nas três rotas de conversa, verificou que rascunho bloqueia a ativação e que o worker só recebe a ordem explícita. Sem PAT, conversa, mensagem, API produtiva, caixa, dispatch, custo ou infraestrutura nova. Isto não prova atualização em dispositivos reais, perda zero em todos os navegadores, uso humano, worker disponível, satisfação, SLA ou disponibilidade contínua.

## v12.29 — limites locais de composição e Markdown (19/10/2026)

- **Texto e arquivo com limite declarado:** o compositor mostra `atual/12.000`, bloqueia envio, criação e reenvio acima disso sem mandar nada, e permite arrastar somente texto de até 1 MB. Do arquivo, acrescenta no máximo o trecho que ainda cabe; arquivo grande não é sequer lido e qualquer corte é informado antes do envio.
- **Renderização previsível:** mensagem recebida com mais de 60.000 caracteres é limitada antes do Markdown, com aviso local e escape preservado. Isto evita trabalho ilimitado de renderização no navegador; não altera a cópia já guardada no GitHub e a exportação continua sendo o caminho para o histórico disponível.
- **Cobertura controlada:** o novo contrato offline passou 19/19 nas quatro rotas; a suíte rápida passou 46/46 e o Chromium controlado continuou 4/4. Foram mocks/VM/fixtures locais, sem PAT, conversa, mensagem, arquivo privado, API produtiva, rede externa, custo ou infraestrutura nova. Não é prova de todos os navegadores, entrega, preservação completa de histórico, uso humano, satisfação, disponibilidade ou SLA.

## v12.30 — rascunho local opt-in e revisão de texto arrastado (19/10/2026)

- **Atualização PWA segura:** a casca avançou para `rebocl-chat-v8`; a mesma escolha explícita de atualização permanece, e um rascunho opt-in já salvo continua local após recarregar.
- **Rascunho só se você escolher:** em ⚙️, a opção começa desligada. Ao ativar, o Chat guarda até oito rascunhos por conversa/nova conversa **somente neste navegador**. Ele não sincroniza, não envia, não aparece sozinho na tela e pode ser restaurado ou apagado conscientemente. Um envio confirmado remove apenas o rascunho correspondente; resultado incerto o preserva para recuperação.
- **Proteção de credencial:** texto que pareça token do GitHub não vira rascunho nem mensagem de nova conversa. Use token exclusivamente no campo protegido de ⚙️.
- **Arquivo de texto revisável:** ao arrastar um `.txt`, `.md` ou outro formato aceito, a tela informa localmente o nome/tamanho e o tamanho do trecho inserido no rascunho. Não é anexo nem envio: a pessoa pode revisar/editar o texto antes de escolher Enviar.
- **Cobertura controlada:** contrato novo 22/22 em quatro rotas, regressões de limites 19/19, PWA 16/16, segurança/fluxo 30/30 e acessibilidade 29/29 passaram sem PAT, conversa, API produtiva, arquivo privado, rede externa, custo ou infraestrutura. O harness de Chromium foi atualizado e sua guarda estática passou 6/6; este sandbox específico não tinha Chromium para repetir a execução visual. Nada disso prova backup permanente, segurança física do navegador, envio/worker real, uso humano, satisfação, disponibilidade ou SLA.

## v12.31 — leitura confortável e início guiado sem ação automática (19/10/2026)

- **Leitura como preferência local:** em ⚙️, “📖 leitura confortável” aumenta fonte, espaçamento e largura de leitura das conversas. Começa desligada, não muda mensagens e não envia/sincroniza preferência alguma.
- **Começar sem decorar comandos:** o cartão “🧭 Comece por uma tarefa” oferece escrever, pesquisar, nota, cálculo e exploração. Ele usa uma lista fechada de sugestões e abre a caixa de criação para a pessoa revisar, editar ou cancelar; nenhuma consulta, conversa ou escrita é iniciada pelo clique sozinho.
- **Cobertura controlada:** novo contrato 15/15 preserva paridade das quatro rotas, preferência local e allowlist do guia. Não houve PAT, conversa, API produtiva, mensagem, rede externa, custo ou infraestrutura. A melhora não prova compreensão humana, acessibilidade universal, entrega, worker, satisfação, disponibilidade ou SLA.

## v12.32 — transparência de rede e modo somente-local temporário (19/10/2026)

- **Sem promessa escondida:** ⚙️ agora esclarece que preparar o cérebro local pode baixar biblioteca/modelo; a mensagem não é enviada por esse preparo e, uma vez pronto, o cálculo da resposta local roda no aparelho. Recursos diferentes do Chat ainda podem usar rede.
- **Controle estrito, porém honesto:** em uma conversa aberta com o cérebro já preparado, a pessoa pode confirmar “🔒 modo somente-local”. Até desligar ou recarregar, o Chat bloqueia novas requisições `fetch` iniciadas pela página, GitHub/sincronização/pesquisa/download, links externos e a ida ao Console; também para polling e a checagem PWA futura desta página. Ao desligar, rotinas que ele interrompeu não são religadas sozinhas. Não é firewall: não cancela conexão anterior nem controla navegador, sistema, extensões ou worker já ativo.
- **Sem aprisionar a navegação:** Configurações ganhou “← Voltar ao Chat”; Esc e o botão ⚙️ retornam à conversa aberta ou à lista, preservando o compositor.
- **Cobertura controlada:** novo contrato 22/22 verifica as quatro rotas, a guarda de `fetch` e novas atribuições externas de imagem/mídia antes da rede, desligamento explícito, preparação/confirmação e limites declarados. A suíte integral ficou 47/49; os mesmos dois limites ambientais de OCR/PDF sem visão permanecem, sem relação atribuída a esta interface. Não houve PAT, conversa, API produtiva, modelo, download, rede externa, custo ou infraestrutura. Isto não prova firewall real, isolamento do navegador, inferência local em aparelho real, entrega, uso humano, satisfação, disponibilidade ou SLA.

## v12.33 — pré-requisitos multimodais visíveis, sem falso verde local (19/10/2026)

- **Resultado local honesto:** quando este sandbox não tem `tesseract` ou `pdftotext`, a suíte não chama OCR/PDF de aprovado nem atribui a ausência ao produto. Ela executa o restante, mostra cada verificação não executada como `SKIP` e informa o pré-requisito ausente.
- **Barreira continua rígida:** no GitHub Actions, `REBOCL_EXIGIR_MULTIMODAL=1` torna esses mesmos pré-requisitos obrigatórios. O workflow já instala Tesseract em português e Poppler; se faltarem, OCR/PDF reprovam a barreira em vez de virar `SKIP`.
- **Evidência controlada:** neste sandbox, **48/48** verificações executadas passaram e **2** foram explicitamente ignoradas por falta de binários locais; a execução forçada com a variável da barreira falhou como esperado, comprovando que o `SKIP` não mascara CI. Nenhum e-mail, caixa, API produtiva, OCR externo, modelo, mensagem, custo ou infraestrutura foi acionado. Isto ainda não prova OCR em dispositivo real, entrega, visão, satisfação, disponibilidade ou SLA.
- **Correção e evidência remota:** a execução `39291420654` bloqueou antes do cenário PDF porque a sonda confundia o retorno não zero de `pdftotext --version` com binário ausente. Ela foi preservada como falha e corrigida com regressão específica: executável localizado segue para o cenário real; caminho ausente, sinal, timeout ou a própria leitura mal-sucedida continuam reprovando. A barreira final `39292459697` passou **50/50**, incluindo OCR 5/5 e o cenário PDF/foto sem visão; Pages `39292459612` também passou no commit `66e23b3`. Isso prova a execução técnica preparada, não OCR em aparelho real, entrega ou satisfação.

## v12.34 — casca visual compartilhada, sem framework (19/10/2026)

- **Menos cópia, mesma interface:** o CSS comum das quatro entradas passou para `chat-estilos.css`, um arquivo local da mesma origem. `index`, `direto`, `ligar` e `limpar` continuam com seus scripts e fluxos próprios; não houve unificação cega de comportamento, framework, CDN ou dependência nova.
- **Offline coerente:** a casca PWA avançou para `rebocl-chat-v9` e passou a precachear explicitamente essa folha local, mantendo a ativação de atualização sob escolha já existente. API, query e terceiros seguem fora do cache.
- **Cobertura controlada:** contrato novo 4/4 verifica a folha única, as quatro referências, ausência do bloco inline duplicado, precache e a observação da folha pela barreira/porta de continuidade. A suíte rápida integral passou **49/49**, com **2 SKIPs** locais já conhecidos por pré-requisitos multimodais ausentes; smoke HTTP estritamente local respondeu 200 nas quatro rotas e na folha. Sem PAT, conversa, API produtiva, rede externa, custo ou infraestrutura nova.

## v12.35 — atualização PWA em um único cliente local (19/10/2026)

- **Menos duplicação em comportamento sensível:** o cliente que registra o service worker, detecta versão esperando e pede a ativação escolhida saiu das quatro rotas e passou para `chat-pwa.js`, local e da mesma origem. As entradas continuam com seus fluxos específicos; não houve framework, CDN, chamada nova de API ou alteração das regras de atualização.
- **Casca offline completa:** `rebocl-chat-v10` precacheia tanto `chat-estilos.css` quanto `chat-pwa.js`. A nova versão continua aguardando escolha explícita e nunca chama `skipWaiting()` na instalação; API, query e terceiros continuam fora do cache.
- **Cobertura controlada:** contrato PWA **18/18**, segurança/fluxo **30/30** e a suíte rápida **49/49** passaram; permanecem apenas os 2 SKIPs multimodais locais já declarados. As verificações cobrem referências, cliente compartilhado, precache, porta de continuidade e, em VM, que o registro aponta só para `sw.js` e só envia a ordem de ativação após escolha. Smoke HTTP estritamente local respondeu 200 para o cliente e as quatro rotas. Nenhuma conversa, token, API produtiva, rede externa, custo ou infraestrutura foi usada.

## v12.36 — atualização PWA confirma ou devolve o controle (19/10/2026)

- **Sem botão preso:** depois de escolher atualizar, o cliente local aguarda a confirmação de troca do worker por até 15 segundos. Só essa confirmação recarrega a página; se ela não chegar — ou se o aviso ao worker falhar — a página continua aberta, explica o limite e oferece **Tentar atualizar**. Não há recarga, ativação, escrita ou tentativa automática adicional.
- **Uma regra nas quatro entradas:** o estado e o aviso da atualização também passaram para `chat-pwa.js`; `index`, `direto`, `ligar` e `limpar` continuam responsáveis por seus fluxos e por informar escrita/rascunho. A casca avançou para `rebocl-chat-v11`, com os mesmos arquivos locais aprovados; API, query e terceiros seguem fora do cache e `skipWaiting()` continua proibido na instalação.
- **Cobertura controlada:** o contrato PWA passou **20/20**, incluindo VM para escolha explícita, confirmação do worker, prazo sem recarga, tentativa posterior e falha de `postMessage`; segurança/fluxo ficou 30/30. Isto confirma código controlado, não atualização em todo navegador, worker disponível, uso humano, satisfação, disponibilidade ou SLA.

## v12.37 — modo somente-local também segura a atualização PWA (19/10/2026)

- **Uma fronteira coerente:** enquanto 🔒 modo somente-local estiver ligado, uma atualização PWA já pronta não pode ser aplicada nem recarregar a página. O aviso explica que é preciso desligar o modo antes de atualizar; ao voltar, a escolha continua manual. O modo também não pode ser ligado no intervalo curto em que uma atualização já escolhida aguarda confirmação.
- **Sem promessa de firewall:** a guarda impede a ação desta página; não cancela conexão que já começou nem controla navegador, sistema, extensões ou worker já ativo. `rebocl-chat-v12` apenas renova a casca local aprovada, sem API, query ou terceiros no cache e sem ativação silenciosa.
- **Cobertura controlada:** PWA **21/21** cobre o bloqueio e a retomada manual; modo somente-local **22/22**, segurança/fluxo **30/30** e estilos **4/4** preservam as quatro rotas. São VM/arquivos locais, não prova de isolamento de aparelho, atualização em todo navegador, uso humano, satisfação, disponibilidade ou SLA.

## v12.38 — modo somente-local cobre os transportes nativos da página (19/10/2026)

- **Mais cobertura da mesma fronteira:** com 🔒 modo somente-local ativo, o Chat agora bloqueia também novos `XMLHttpRequest`, `WebSocket`, `EventSource` e `sendBeacon` iniciados pela própria página, além de `fetch` e das atribuições novas de recursos já protegidas. Um XHR aberto antes do modo também não pode ser enviado depois dele; ao desligar, os transportes voltam a delegar normalmente.
- **Limite continua explícito:** a proteção vale para chamadas iniciadas pelo JavaScript desta página. Não cancela conexão que já começou, não controla worker, navegador, sistema ou extensões e não é firewall. `rebocl-chat-v13` apenas renova a casca local aprovada, sem API, query ou terceiros no cache e sem ativação silenciosa.
- **Cobertura controlada:** modo somente-local **23/23** cobre `fetch`/API, encadeamentos de cache, XHR, WebSocket, EventSource, beacon, mídia e retorno explícito; PWA **21/21**, segurança/fluxo **30/30** e estilos **4/4** preservam as quatro rotas. São VM/arquivos locais, não prova de isolamento de aparelho, atualização em todo navegador, uso humano, satisfação, disponibilidade ou SLA.

## v12.39 — saúde por evidência e cadência do postador (19/10/2026)

- **Estado técnico mais explicável:** o `vigia-estado.json` continua sanitizado, mas cada item saudável pode registrar somente um código fechado de evidência, como página que respondeu, turno ativo com sucessor, bateria recente ou caixa sem pendência. Texto de plataforma, e-mail, API, segredo ou erro bruto não é salvo nem exibido.
- **Cadência sem promessa falsa:** o vigia consulta a execução recente de `postagem-diaria.yml` no site. Se a última rotina bem-sucedida ficar fora da janela técnica de nove horas, informa **cadência do postador atrasada**; se a última execução falhar, informa a falha. Não tenta publicar, reexecutar nem criar fila no site. Nove horas são tolerância para agenda best-effort, não comprovação de cada cron ou de todos os canais externos.
- **`status:` mais útil:** mostra evidência fechada quando houver, como “rotina agendada recente” ou “turno ativo; sucessor na fila”, e mantém fallback neutro para estado desconhecido. Execução observada não confirma entrega, aceite da plataforma, alcance, disponibilidade ou SLA.

## v12.40 — corrente de e-mail sem cancelamento repetido (19/10/2026)

- **Menos churn, mesma continuidade:** a cada pulso de 40 minutos, o turno consulta a fila de `email.yml`. Se já houver um `workflow_dispatch` pendente ou enfileirado — o sucessor longo da corrente — ele o preserva em vez de disparar outro e cancelar o anterior pelo grupo de concorrência.
- **Reserva não vira sucessor por engano:** execuções agendadas não contam para essa decisão, porque podem ser a reserva curta. Se a consulta da fila estiver indisponível, o comportamento seguro anterior de pedir um sucessor é mantido, sem afirmar que a fila estava vazia.
- **Adoção de código preservada:** somente uma troca de código aprovada pela barreira pode substituir deliberadamente o sucessor pendente para que o próximo turno use o checkout novo. A regra pura entrou nos testes e na lista de arquivos que exigem adoção do turno: fila 5/5, contrato do coordenador 3/3 e suíte rápida 50/50 executados passaram (2 SKIPs multimodais ambientais já declarados). Não envia e-mail, Telegram, mensagem, nem cria conta, custo ou infraestrutura.

## v12.41 — handover testável, sem dispatch acidental (19/10/2026)

- **Contrato executável:** a decisão da fila agora passa por um coordenador injetável. A regressão não apenas procura texto: ela executa o fluxo com uma API falsa e confirma que um sucessor pendente não chama dispatch.
- **Caminhos críticos cobertos:** reserva agendada e turno ativo não contam como sucessor longo; ausência real pede um sucessor; troca de código aprovada ignora a consulta e substitui o checkout; falha da consulta mantém a continuidade sem dizer que a fila estava vazia.
- **Sem novo efeito externo:** o wrapper de produção continua usando a mesma API e o mesmo dispatch já existentes. A mudança só torna a garantia de não cancelar o sucessor por engano verificável offline: fila 5/5, contrato 3/3 e suíte rápida 50/50 executados passaram, com 2 SKIPs multimodais ambientais já declarados.

## v12.42 — pulso do vigia sem repetição desnecessária (19/10/2026)

- **Menos sonda duplicada:** antes de o turno de e-mail pedir o vigia, ele consulta as execuções recentes de `vigia.yml`. Uma sonda bem-sucedida há no máximo 20 minutos — ou ainda em andamento — é preservada; o pulso não cria outra execução por cima dela.
- **Continuidade acima de otimismo:** falha, data malformada/futura, execução velha ou API indisponível não viram saúde. Nesses casos, o pedido de vigia já existente continua, sem afirmar que a casa foi verificada.
- **Cobertura controlada:** a regra é pura/injetável e cobre sucesso recente, sonda ativa, falha, idade, dados inválidos e consulta indisponível. Pulso do vigia 5/5, adoção 4/4 e suíte rápida 51/51 executados passaram, com 2 SKIPs multimodais ambientais já declarados. Não lê caixa, envia mensagem nem cria custo, conta ou infraestrutura.

## v12.43 — Workspace interno local-first (20/10/2026)

- **Trabalho dentro do Chat:** o botão 🗂️ abre projetos e arquivos de texto persistidos somente neste navegador, com busca, criação/renomeação/remoção explícita, autosave, até 12 versões locais e backup/importação JSON. Os limites são 20 projetos, 100 arquivos, 512 KB por arquivo e 5 MB no total.
- **Fronteira explícita:** o Workspace usa IndexedDB separado e não chama API, GitHub, Issue, motor ou rede. A única ponte exige seleção manual e **Levar seleção ao Chat**; ela limita o trecho, tenta bloquear token reconhecível e apenas coloca o texto no compositor para revisão — não clica em enviar.
- **Limite honesto:** os arquivos dependem do navegador/perfil e podem desaparecer se os dados do site forem limpos; não é sincronização, cofre, criptografia de disco, colaboração, armazenamento de binários nem backup garantido. A atualização PWA v67 continua sendo escolhida pela pessoa, sem ativação silenciosa.

## v12.44 — Lixeira local e espaço verificável no Workspace (20/10/2026)

- **Recuperação antes da perda:** mover um arquivo ou projeto agora o coloca na **Lixeira local** deste navegador. É possível restaurar explicitamente; a exclusão definitiva e o esvaziamento continuam ações confirmadas e irreversíveis apenas no aparelho.
- **Espaço contado de verdade:** os 5 MB incluem conteúdo ativo, versões anteriores e itens recuperáveis. A lixeira não finge liberar capacidade; somente o descarte definitivo libera espaço. Para preservar a edição atual, o histórico reduz primeiro as versões locais mais antigas quando necessário — nunca apaga arquivo ativo ou recuperável automaticamente.
- **Mesmas fronteiras:** a lixeira e a conta de espaço continuam no IndexedDB local, sem rede, token, API, GitHub ou envio automático. O backup JSON continua sendo dos projetos e arquivos ativos; lixeira e histórico permanecem locais neste corte. A atualização PWA v68 segue escolhida pela pessoa, sem ativação silenciosa.

## v12.45 — corredor integral e navegador controlado local (20/10/2026)

- **Sem falso verde ambiental:** com `REBOCL_EXIGIR_MULTIMODAL=1`, a rodada controlada passou **74/74** depois de preparar as dependências reais de IMAP, PDF e OCR. Em um ambiente Debian/Ubuntu limpo, a preparação local equivalente é `npm ci --omit=dev` (versões fixadas em `package-lock.json`: `imapflow@2.4.3` e `nodemailer@10.2.1`) e `sudo apt-get update -qq && sudo apt-get install -y -qq poppler-utils tesseract-ocr tesseract-ocr-por chromium-headless-shell`. Isso não configura produção nem envia conteúdo do Chat.
- **Navegador real, fixture local:** `tools/testes/navegador-lista-controlado.sh` passa pelas quatro rotas com API sintética em `127.0.0.1`, perfil e IndexedDB efêmeros, resolução externa bloqueada e token inerte. Ele agora carrega a casca local real, abre o Workspace, cria/versiona e recupera projeto/arquivo sintéticos; também verifica a grade desktop e mobile e descarta as capturas locais ao terminar.
- **Limites da prova:** é evidência de interface e armazenamento controlados, não conversa, conta, PAT, arquivo do dono, rede produtiva, entrega, uso humano, satisfação, disponibilidade ou SLA. O descarte definitivo continua coberto pelo teste de integridade local; não foi substituído por simulação visual.

## v12.61 — e-mail sem sucessor pendente permanente (22/10/2026)

- **Um leitor por vez, sem fila intencional:** o turno longo de e-mail não pede mais outro `email.yml` enquanto ainda está vivo. Ao encerrar naturalmente — inclusive depois de detectar código novo aprovado — ele termina de forma explícita; a reserva curta é a única corretora que pode pedir um novo leitor.
- **Reserva conservadora:** `reserva-turno.js` consulta somente metadados da própria fila e pede o turno longo apenas quando confirma que não há outro run não concluído. Ausência/má-formação da fotografia, falha da API, ID próprio ausente ou estado desconhecido interrompem a reserva sem dispatch cego. Isso reduz a fila permanente, mas não promete cron pontual, runner, atendimento, entrega, disponibilidade ou SLA.
- **Fila deixa de ser normalizada:** o vigia continua exibindo uma fila sem executor como recente ou estagnada, sem cancelamento, retry ou novo pedido automático. Estados públicos antigos com “turno ativo; sucessor na fila” continuam legíveis, mas a rotina nova não produz esse rótulo.
- **Fronteira preservada:** a alteração não lê caixa, não envia mensagem, não cria conta, token, serviço, cobrança ou infraestrutura; ela só troca a coordenação entre componentes já existentes e testados.

## v12.60 — backup ativo salva rascunho e decide pelo banco atual (21/10/2026)

- **Importar não perde a edição que ainda estava no editor:** antes da confirmação do backup ativo comum, o Workspace salva o rascunho pendente somente neste navegador. JSON inválido, cancelamento, conflito ou limite mantêm a tela/texto para decisão da pessoa; não há recarga que apague rascunho.
- **Nome e cotas vêm da mesma fotografia que recebe o lote:** a transação IndexedDB relê projetos, arquivos e versões, conta apenas itens ativos para quantidade e inclui Lixeira/revisões nos 5 MB. Projetos do backup recebem IDs novos e nome local isolado; nenhuma escrita é agendada antes de todas as recusas possíveis serem resolvidas.
- **Escopo deliberadamente estreito:** não há lock persistente, merge, sync, nova loja/migração, conta, token, API, rede ou telemetria. Projeto portátil, arquivo completo e arquivo avulso mantêm seus contratos próprios; o bloqueio temporário de controles não cria reversão nem estado persistente.
- **Prova controlada:** integridade local **28/28**, Workspace **15/15**, PWA **21/21**, continuidade **9/9**, harness estático **10/10** e corredor multimodal obrigatório **82/82** passaram, sem `SKIP`. Chromium controlado nas quatro rotas/layouts inseriu um projeto somente no IndexedDB efêmero enquanto havia rascunho pendente e confirmou rascunho salvo, nome isolado e seleção reconciliada. É evidência controlada, não prova disputa real de abas, persistência física, conteúdo real, uso humano, satisfação, disponibilidade ou SLA. A atualização PWA v83 segue escolhida pela pessoa.

## v12.59 — cópia de conflito decide pelo banco atual (21/10/2026)

- **O rascunho continua sendo salvo, sem disputar o irmão que chegou depois:** ao escolher **Salvar rascunho como cópia**, o Workspace deixa de calcular “minha cópia”, a quantidade e os 5 MB pela tela antiga. A própria transação IndexedDB relê projeto, arquivos e versões; se outra guia já ocupou o primeiro nome, cria a próxima cópia local disponível em vez de substituir qualquer arquivo.
- **Limites e Lixeira continuam reais:** projeto recuperável/inexistente, 100 arquivos ativos, 512 KB por arquivo e 5 MB totais são conferidos na fotografia que vai gravar. Em recusa, não há filho, revisão ou metadado parcial e o rascunho/conflito ficam na tela para decisão da pessoa.
- **Escopo deliberadamente estreito:** o sufixo automático vale apenas para a cópia escolhida como saída de conflito; renomeação normal continua recusando nome ocupado. Não há merge, lock, sync, nova loja/migração, conta, token, API, rede ou telemetria. Importações, projeto portátil, arquivo completo e operações em lote continuam sob contratos próprios.
- **Prova controlada:** integridade local **26/26**, Workspace **14/14**, conflito **7/7**, PWA **21/21**, continuidade **9/9**, harness estático **10/10** e corredor multimodal obrigatório **82/82** passaram, sem `SKIP`. Chromium controlado nas quatro rotas/layouts ocupou o primeiro nome “minha cópia” somente no IndexedDB efêmero e confirmou a cópia `2`, rascunho e irmão intactos. É evidência controlada, não prova disputa real de abas, persistência física, conteúdo real, uso humano, satisfação, disponibilidade ou SLA. A atualização PWA v82 segue escolhida pela pessoa.

## v12.58 — salvamento de arquivo decide nome, espaço e histórico no banco atual (21/10/2026)

- **Renomear não duplica o irmão que acabou de chegar:** ao salvar nome ou conteúdo, o Workspace consulta arquivo-base, projeto, irmãos, Lixeira e versões na mesma transação IndexedDB que escreve. Um nome que outra guia já ocupou é recusado sem mudar o original nem trocar o nome digitado; a pessoa escolhe outro, com o rascunho preservado.
- **Os 5 MB e as versões são atuais:** a cota e a redução de histórico deixam de usar contador/lista antiga. Arquivo, Lixeira e revisão que outra guia persistiu antes do commit entram no cálculo; se a edição atual não cabe, ela não é gravada e continua no editor. Em êxito, os irmãos ativos vistos na transação voltam para a tela.
- **Fronteira conservada:** não há auto-sufixo em renomeação deliberada, merge, lock, contador global, nova loja/migração, sync, conta, token, API, rede ou telemetria. Importação, projeto portátil, arquivo completo e cópia de conflito continuam com contratos próprios. A atualização PWA v81 segue escolhida pela pessoa.
- **Prova controlada:** integridade local **23/23**, Workspace **14/14**, conflito **7/7**, PWA **21/21**, continuidade **9/9**, harness estático **10/10** e corredor multimodal obrigatório **82/82** passaram, sem `SKIP`. Chromium controlado nas quatro rotas/layouts incluiu irmão sintético somente no IndexedDB efêmero antes da renomeação e preservou original, revisão, projeto e irmão; isto não prova disputa real de abas, persistência física, conteúdo real, uso humano, satisfação, disponibilidade ou SLA.

## v12.57 — estrutura do Workspace resistente a fotografia antiga (21/10/2026)

- **Criar e renomear não reativam projeto recuperável:** criação de projeto, nome inicial, renomeação e criação de arquivo passam a conferir o estado corrente dentro da própria transação IndexedDB que grava. Se outra guia levou o projeto à Lixeira, uma tela antiga não cria filho nem regrava a cópia sem as marcas recuperáveis; ela informa o conflito e recarrega somente quando não há rascunho a preservar.
- **Limites e nomes são decididos no banco:** projetos iniciais paralelos não duplicam o “Meu workspace”; criação de projeto escolhe nome disponível e limite de projetos na transação. Para arquivo, projeto ativo, nome livre, quantidade de arquivos e os 5 MB que incluem histórico/Lixeira são relidos juntos. Quando o projeto só foi renomeado na outra guia, a criação conserva esse nome persistido em vez de regravar a fotografia da tela.
- **Escolha conservadora, sem colaboração escondida:** renomeação exige que o registro ainda seja a base vista pela pessoa; divergência preserva a outra escrita e não descarta o editor. Não há lock, merge, recarga que apague texto, contador global, nova loja/migração, `meta`, sync, conta, token, API, rede ou telemetria. Importações em lote e cópias de conflito mantêm seu contrato próprio e não foram alargadas neste corte.
- **Cobertura controlada:** integridade local **20/20**, Workspace **14/14**, Lixeira **6/6**, conflito de arquivo **7/7**, arquivo completo **6/6**, concorrência do arquivo completo **4/4**, PWA **21/21**, harness estático **10/10** e corredor multimodal obrigatório **82/82** passaram. Chromium controlado nas quatro rotas/layouts moveu projetos vazios somente no IndexedDB efêmero antes de tentar criar arquivo ou renomear pela tela antiga e confirmou que não houve reativação nem filho novo. A PWA v80 chega apenas pela atualização escolhida; é evidência controlada, não disputa real de abas, persistência física, conteúdo real, uso humano, satisfação, disponibilidade ou SLA.

## v12.56 — recuperação completa sem apagar escrita de outra guia (21/10/2026)

- **Restauração completa só troca a fotografia confirmada:** antes do diálogo, o Workspace lê projetos, arquivos e versões em uma única fotografia local. Depois da confirmação, ele relê e compara tudo dentro da mesma transação IndexedDB que faria a limpeza. Se outra guia mudou, criou, removeu ou levou algo à Lixeira nesse intervalo, não executa `clear`, não substitui conteúdo e atualiza a tela somente se não houver rascunho local a preservar.
- **Desfazer também não volta por cima de trabalho novo:** o ponto temporário continua só na memória da página, mas passa a lembrar a fotografia que acabou de ser recuperada. O retorno único é bloqueado se o conteúdo mudou depois; nesse caso, a escrita concorrente fica intacta e o ponto continua disponível. Edição pendente no editor precisa ser salva ou resolvida, nunca some para desfazer.
- **Fronteira preservada:** a comparação cobre conteúdo recuperável, não cria loja/migração, conta, sync, lock, merge, telemetria, token ou rede. A seleção local continua sendo redefinida pela recuperação deliberada e não vira dado de backup. A proteção vale para guias deste corte, não promete colaboração, aparelhos sincronizados, persistência física, recuperação de perfil apagado ou SLA.
- **Cobertura controlada:** arquivo completo **6/6**, concorrência do arquivo completo **4/4**, Workspace **14/14**, integridade **15/15**, Lixeira **6/6**, acessibilidade **54/54**, PWA **21/21**, harness estático **10/10** e corredor multimodal obrigatório **82/82** passaram. Chromium controlado simulou uma escrita concorrente apenas no IndexedDB efêmero: bloqueou o desfazer sem apagar o projeto e preservou o ponto até uma nova recuperação sem alteração posterior permitir a reversão. A PWA v79 chega apenas pela atualização escolhida pela pessoa.

## v12.55 — Lixeira do Workspace resistente a estado desatualizado (21/10/2026)

- **Excluir não reaproveita fotografia velha:** mover um arquivo para a Lixeira agora confere o registro dentro da própria transação IndexedDB; se outra guia atualizada o alterou, o arquivo fica intacto e o mesmo painel preserva o texto local para baixar, copiar ou recarregar. Mover um projeto também exige que o projeto e todos os seus filhos ainda coincidam antes de marcar qualquer registro.
- **Recuperar e descartar pela fotografia atual:** restaurar, excluir definitivamente e esvaziar a Lixeira derivam os registros dentro da transação. Um item restaurado por outra guia não é apagado por uma tela antiga; um projeto recuperável que ganhou filho ativo também não é descartado em silêncio. Antes de alterar a Lixeira, uma edição pendente precisa ser salva ou resolvida.
- **Fronteira preservada:** não há lock global, merge, colaboração, sincronização, conta, nuvem, rede, token, telemetria, nova loja ou armazenamento legado. A guarda vale para as guias que usam esta versão e não promete resolver páginas antigas, sincronizar aparelhos, recuperar perfil apagado ou mesclar textos.
- **Cobertura controlada:** concorrência da Lixeira **6/6**, integridade **15/15**, conflito de arquivo **7/7**, Workspace **14/14**, acessibilidade **54/54**, PWA **21/21**, harness estático **10/10** e corredor multimodal obrigatório **81/81** passaram. Chromium controlado passou quatro rotas e layouts; em `index`, a fixture alterou somente o IndexedDB efêmero antes das exclusões de arquivo e projeto e comprovou que nenhum registro persistido recebeu marca de Lixeira. A PWA v78 chega apenas pela atualização escolhida pela pessoa.

## v12.54 — proteção de conflito local no Workspace (21/10/2026)

- **Sem “último gravador vence” silencioso:** antes de salvar um arquivo alterado, o Workspace confere a mesma versão em uma transação IndexedDB. Se outra guia com a versão atual já mudou, moveu ou removeu o registro, a escrita pendente não substitui o que está salvo.
- **Rascunho preservado e escolhas claras:** o texto permanece no editor. A pessoa pode **Salvar meu texto como cópia**, **Baixar meu rascunho** ou, após confirmação, **Recarregar versão salva**. O original não é mesclado, apagado ou enviado automaticamente.
- **Fronteira preservada:** não adiciona colaboração, sincronização, conta, índice, telemetria, rede ou armazenamento legado. A proteção vale para as guias que já usam esta versão; não promete mesclar edições, resolver páginas antigas ainda abertas, sincronizar aparelhos ou recuperar um perfil apagado.
- **Cobertura controlada:** contrato de conflito **7/7**, Workspace **14/14**, acessibilidade **54/54**, PWA **21/21**, harness estático **10/10** e corredor multimodal obrigatório **80/80** passaram. Chromium controlado passou quatro rotas e layouts; em `index`, a fixture simulou uma escrita concorrente somente no IndexedDB efêmero, comprovou bloqueio do original, preservação/download do rascunho, cópia explícita e recarga confirmada. A PWA v77 chega apenas pela atualização escolhida pela pessoa.

## v12.53 — busca global explícita no Workspace (21/10/2026)

- **Produtividade sem varredura escondida:** o campo de busca continua limitado ao projeto atual por padrão. O botão **Todos os projetos** é uma escolha explícita: com uma consulta digitada, ele encontra somente arquivos ativos dos projetos locais e identifica o projeto de origem em cada resultado.
- **Navegação coerente:** abrir um resultado de outro projeto salva primeiro a edição pendente; somente se isso der certo troca projeto e arquivo juntos. Itens da Lixeira e versões anteriores ficam deliberadamente fora da busca global, para não expor material recuperável como resultado de trabalho ativo.
- **Fronteira preservada:** não cria índice persistente, cache de conteúdo, conta, sincronização, telemetria ou rede. A busca é local, usa o conteúdo já carregado no navegador e volta ao escopo do projeto atual quando a escolha é desligada.
- **Cobertura controlada:** contrato da busca global **6/6**, Workspace **13/13**, integridade **8/8**, harness estático **10/10** e corredor multimodal obrigatório **79/79** passaram. O Chromium sintético passou as quatro rotas e os layouts; na fixture de `index`, comprovou escopo padrão, ativação explícita, resultado com origem, troca entre projetos, exclusão da Lixeira e retorno ao contexto local, sem rede externa. A PWA v76 chega apenas pela atualização escolhida pela pessoa.

## v12.52 — projeto portátil aditivo com histórico local (21/10/2026)

- **Resolve a lacuna entre cópia simples e restauração completa:** o novo detalhe **Projeto portátil e histórico** baixa apenas o projeto atual, incluindo seus arquivos ativos, versões locais e itens daquele projeto na Lixeira. Ao escolher um JSON portátil para importar, o Chat cria **outro projeto local**; não substitui o Workspace inteiro, o projeto de origem ou os demais trabalhos.
- **Formato estrito e sem colisão:** `rebocl-workspace-projeto` v1 aceita no máximo 8 MiB, 500 arquivos e 4.000 revisões, além dos limites locais vigentes. Antes da confirmação, confere chaves exatas, IDs, datas, relações, bytes, versões, lixeira e capacidade. Na adição, remapeia os IDs e ajusta o nome local se necessário, preservando a origem e evitando referências cruzadas.
- **Fronteira preservada:** a transferência é manual, local e aditiva; não inclui token, conversa, Issue, GitHub, telemetria, conta, rede ou sincronização. Foram recusados merge de arquivos, substituição implícita, inclusão de outro projeto, backup automático, nuvem/conta e criptografia improvisada. O JSON pode conter texto de trabalho e deve ser guardado conscientemente.
- **Cobertura controlada:** contrato portátil **6/6**, Workspace **12/12**, integridade **8/8**, harness estático **10/10** e corredor multimodal obrigatório **78/78** passaram. Chromium sintético exportou o projeto com arquivo, versão e Lixeira, rejeitou arquivo inválido, preservou cancelamento e adicionou uma cópia com nome isolado sem rede externa. A PWA v75 chega apenas pela atualização escolhida pela pessoa.

## v12.51 — desfazer temporário da recuperação completa (21/10/2026)

- **Retorno imediato, sem esconder outra cópia:** depois de uma restauração completa confirmada, o Workspace guarda em memória, apenas naquela página, o estado que existia imediatamente antes. O botão **Desfazer última restauração** volta uma única vez para esse ponto local; alterações feitas depois da restauração são substituídas somente após nova confirmação.
- **Limite honesto da reversão:** o ponto não vai para IndexedDB, `localStorage`, rede, GitHub ou arquivo automático. Ele desaparece ao desfazer, atualizar ou fechar o Chat. Para uma cópia duradoura, a pessoa continua usando **Baixar arquivo completo** antes da troca. Arquivo inválido ou restauração cancelada não criam ponto de retorno.
- **Cobertura controlada:** arquivo completo **6/6**, Workspace **11/11**, integridade **8/8** e corredor multimodal obrigatório **77/77** passaram. Chromium sintético comprovou restauração, rejeição, cancelamento, uma alteração posterior descartada pela reversão e consumo do ponto temporário, sem rede externa. A PWA v74 chega apenas pela atualização escolhida pela pessoa.

## v12.50 — arquivo completo recuperável do Workspace (21/10/2026)

- **Recuperação que não descarta o histórico por acidente:** o backup normal continua levando apenas projetos e arquivos ativos e os adiciona ao Workspace atual. Dentro do próprio Workspace, **Arquivo completo e recuperação** agora oferece um download separado que inclui arquivos ativos, versões locais e itens recuperáveis da lixeira. É uma escolha manual porque o arquivo pode conter o seu texto de trabalho.
- **Formato fechado e limites claros:** o arquivo v1 `rebocl-workspace-arquivo-completo` valida estrutura, IDs, relações entre projeto/arquivo/revisão, datas, tamanhos reais e estado da lixeira antes de escrever. Aceita no máximo 12 MiB no arquivo, 200 projetos, 500 arquivos e 4.000 revisões, além dos limites normais de 20 projetos ativos, 100 arquivos ativos, 12 versões por arquivo e 5 MB de conteúdo local. Não inclui token, conversa, Issue, GitHub, telemetria ou rede.
- **Restauração deliberada e atômica:** a pessoa escolhe o JSON completo e confirma que ele substitui projetos, arquivos ativos, versões e lixeira somente neste navegador. Durante a troca, os controles do Workspace ficam bloqueados; arquivo inválido, cancelamento ou falha anterior à transação não alteram nada. A seleção visual volta a ser escolhida localmente após a recuperação. A PWA v73 chega apenas pela atualização escolhida pela pessoa.
- **Cobertura controlada:** contrato do arquivo completo **5/5**, Workspace **11/11**, integridade **8/8** e corredor multimodal obrigatório **77/77** passaram. Chromium sintético exportou/restaurou uma fixture com arquivo, versão e lixeira, rejeitou JSON inválido e preservou a fixture no cancelamento, comprovando a substituição local sem rede externa. Isso não prova armazenamento físico, conteúdo real, uso humano, entrega, disponibilidade ou SLA.

## v12.49 — backup manual de favoritos locais (21/10/2026)

- **Recupera a outra preferência de organização:** em ⚙️, **Baixar backup dos favoritos** gera um JSON local somente com os números das conversas estreladas. **Restaurar backup dos favoritos** exige escolha do arquivo, confere seu formato e pede confirmação antes de substituir todos os favoritos deste navegador. O backup das coleções continua separado; não há pacote combinado, sincronização, conta, nuvem, rede, telemetria ou mudança no GitHub.
- **Esquema fechado e pequeno:** o arquivo v1 usa `formato`, `versao` e até 100 números em `favoritos`; a interface recusa arquivo acima de 32 KiB, campos extras, duplicatas, strings no lugar de número, formato/versão incompatíveis ou valores inválidos antes de gravar. Não entram título, mensagem, comentário, token, ID interno, data ou histórico.
- **Restauração explícita:** a troca é atômica somente no banco dos favoritos, depois de confirmação, e desativa temporariamente a gestão concorrente. Ela preserva coleções, cópias offline, token e Workspace. O JSON não é cifrado nem backup garantido: guarde-o conscientemente, pois números podem revelar quais conversas você escolheu organizar. A PWA v72 chega apenas pela atualização escolhida pela pessoa.
- **Cobertura controlada:** o contrato passou **11/11**, o corredor multimodal obrigatório passou **76/76**, e o Chromium sintético exportou/restaurou favoritos e coleções nas quatro rotas, além dos layouts Workspace desktop/mobile, com resolução externa bloqueada. Isso é prova técnica controlada; não prova persistência física, conta, conversa real, uso humano, satisfação, disponibilidade ou SLA.

## v12.48 — backup manual de coleções locais (21/10/2026)

- **Portabilidade escolhida, não sincronização:** em ⚙️, **Baixar backup das coleções** gera um JSON local com somente os nomes escolhidos e os números das conversas associados. **Restaurar backup das coleções** exige a escolha do arquivo, confere seu formato e pede confirmação antes de substituir todas as coleções deste navegador. Não há backup automático, conta, nuvem, rede, telemetria ou mudança no GitHub.
- **Esquema mínimo e fechado:** o arquivo v1 usa `formato`, `versao` e até 20 entradas `{ nome, numeros }`; os mesmos limites locais continuam valendo (48 caracteres, 100 números por coleção, 400 associações no total), e a interface rejeita arquivos acima de 128 KB, campos extras, duplicatas, formato/versão incompatíveis ou dados inválidos antes de gravar. IDs internos, títulos, mensagens, comentários, token, data e histórico não entram no arquivo.
- **Restauração reversível e honesta:** ela substitui atomicamente somente o banco das coleções depois de confirmação, reinicia a coleção/filtro escolhidos e preserva favoritos, cópias offline, token e Workspace. O JSON não é criptografado nem backup garantido: quem o baixar deve guardá-lo com cuidado, porque nomes podem revelar sua organização. A PWA v71 chega apenas pela atualização escolhida pela pessoa.
- **Cobertura controlada:** o contrato passou **11/11**, o corredor multimodal obrigatório passou **76/76**, e o Chromium sintético exportou e restaurou uma fixture nas quatro rotas, além dos layouts Workspace desktop/mobile, com resolução externa bloqueada. Isso é prova técnica controlada; não prova persistência física, conta, conversa real, uso humano, satisfação, disponibilidade ou SLA.

## v12.47 — coleções locais de conversa (21/10/2026)

- **Organização sem compartilhar conversas:** em ⚙️, crie, renomeie ou remova coleções locais; na lista, escolha uma coleção e use **＋/−** para associar conversas. O módulo separado `chat-colecoes-local.js` guarda somente o nome que você digitou e números de Issues, nunca título, mensagem, conteúdo ou token; não faz rede, sincronização ou alteração no GitHub.
- **Limites e filtro honestos:** há no máximo 20 coleções, 48 caracteres por nome, 100 associações por coleção e 400 no total. **⌁ coleção** filtra somente cartões já carregados, pode ser combinado com favoritas e mantém **Carregar mais** para ampliar voluntariamente o conjunto; não pagina a conta automaticamente.
- **Controle e reversão claros:** apagar uma coleção ou todas pede confirmação e não altera GitHub, token, cópias offline, favoritos ou Workspace. A PWA v70 chega somente pela atualização que a pessoa escolher; versão anterior ignora o banco separado, que não é apagado automaticamente por revert. Naquela versão, coleções eram preferências locais sem exportação; não eram backup, nuvem, cofre, colaboração, uso humano ou garantia de persistência.
- **Cobertura controlada:** contrato das coleções **10/10** e corredor multimodal obrigatório **76/76** passaram. Chromium headless, com API/lista/IndexedDB/perfil sintéticos e resolução externa bloqueada, criou, associou, filtrou e apagou coleção nas quatro rotas; também preservou os layouts Workspace desktop/mobile. Isso não prova conta, conversa real, persistência física, entrega, uso humano, satisfação, disponibilidade ou SLA.

## v12.46 — favoritos locais de conversa (21/10/2026)

- **Organização sem compartilhar dados:** a estrela de cada conversa marca/desmarca um favorito somente neste navegador. O banco separado guarda só o número da Issue, com teto de 100; não guarda título, mensagem ou token, não chama rede, não sincroniza e não modifica o GitHub.
- **Filtro honesto e acessível:** **☆ favoritas** mostra apenas estrelas entre as conversas já carregadas e mantém **Carregar mais** disponível; ele não varre a conta toda. Abrir e favoritar são botões nativos separados, com rótulo de leitor de tela e alvo de toque amplo.
- **Controle e limite claros:** em ⚙️ é possível apagar todos os favoritos locais após confirmação. Essa ação não mexe em conversas no GitHub, token, cópias offline ou Workspace; apagar cópias offline também não remove favoritos. Naquela versão, favoritos ainda não tinham exportação manual; a PWA v69 chegava somente pela atualização que a pessoa escolher.
- **Cobertura controlada:** o contrato local 10/10 verifica limite, armazenamento mínimo, reabertura controlada, falha sem fallback, paridade e limpeza; o navegador headless usa somente API/lista sintéticas para marcar, filtrar e apagar, e a rodada multimodal passou 75/75 testes rápidos. Não é prova de conversa, conta, uso humano, sincronização, entrega ou SLA.

## 🚀 ATUALIZAÇÃO 13/10 — A CASA NA SUA FORMA MÁXIMA
- **~165 comandos** em 15+ famílias — o comando `!ferramentas` lista TUDO
- **47 motores de IA** — incluindo GIGANTES de 550B e 397B parâmetros (rota dupla) e um especialista em código
- **38 comandos LOCAIS** que funcionam SEM INTERNET: caderno de notas, lista de tarefas, pomodoro, tabuada, regra de três, senha, hash, conversor, morse…
- Saúde (IMC, água, respiração guiada com anel visual) · Cozinha (!cozinho frango) · Música (!piano) · Radares (aviões, asteroides, cheias de rio, ondas) · Brasil completo (CEP, CNPJ, loteria, IBGE, SELIC, tabela do Brasileirão) · Gutenberg · Xadrez · Tarô · D&D · Estúdio Ghibli
- **Auto-melhora distribuída:** os aparelhos se falam (canal ntfy), adotam motores provados entre si (!plantar) e a casa SEMEA o resumo do próprio diário todos os dias (!semear)
- **R$ 0,00 · sem conta · sem chave · offline quando precisa** → [abrir o chat](https://reboclbrank-max.github.io/chat/)
