# DESIGN_SYSTEM — identidade visual do SionixBot

## Direção

Continuidade da identidade existente (não é um redesenho): teal profundo
`#102C30` ("oceano") como base escura, superfície clara `#EDF4F1`/`#FBFDFA`,
e o turquesa `#5EEAD4` ("sinal") como único destaque — o mesmo trio dos embeds
do Discord (`embedColor #102C30`, sucesso `#5EEAD4`). O símbolo continua o
círculo duplo ◉/🌀 da marca. Nada de dashboard genérico: cantos amplos nos
blocos-hero, cartões simples, tipografia de sistema.

## Tokens (web/studio.css `:root` / `[data-theme="dark"]`)

| Token | Claro | Escuro | Uso |
| --- | --- | --- | --- |
| `--ocean` | `#102C30` | (mesmo, via tema) | sidebar, hero, botão primário |
| `--ocean-hover` | `#24494A` | `#2A5457` | hover de nav/botões sobre oceano |
| `--signal` | `#5EEAD4` | `#5EEAD4` | destaque, foco sobre oceano, eyebrow |
| `--page` | `#EDF4F1` | `#101E20` | fundo |
| `--surface` | `#FBFDFA` | `#192C2E` | cartões/painéis |
| `--ink` | `#143333` | `#E4EDEA` | texto principal |
| `--muted` | `#475F5D` | `#ACC3BF` | texto secundário |
| `--line` | `#C6D7D1` | `#375252` | bordas |
| `--selected` | `#D7E9E3` | `#264542` | hover/fundo selecionado |
| `--focus` | `#00756D` | `#5EEAD4` | anel de foco visível |
| `--warning`/`--warning-bg` | `#704416`/`#F8EBD7` | `#FFDBAB`/`#453522` | avisos, badge de demonstração, estado degradado |

Espaçamento: escala implícita existente (4/8/12/16/24/48 px via `clamp` e gaps);
raios: 7 px (controles), 13 px (painéis), 18 px (hero), 999 px (pills de estado).
Tipografia: `system-ui` (sem webfonts — zero custo de rede), hierarquia por
tamanho/peso/espaçamento (h1 com tracking negativo, eyebrow em caixa-alta).

## Componentes e estados

- **Status pill** (Fase 3): `Saudável` (contorno foco) · `Degradado — tarefas
  precisam de atenção` (aviso) · `Demonstração — gateway simulado` (neutro).
  Estados “indisponível/desconhecido” aparecem como texto de erro no `#notice`
  (role=status) em vez de métricas inventadas.
- **Cartões de métrica**: link inteiro para a seção correspondente; destaque de
  aviso apenas quando há alertas na fila.
- **Setup agrupado**: fieldsets com legendas — Servidor · Atendimento (tickets) ·
  Sorteios · Moderação de mensagens · Boas-vindas — com dicas curtas de
  dependências; prévia de alterações preservada.
- **Foco**: `:focus-visible` 3 px com token por tema; skip-link “Pular para o
  conteúdo”; `aria-current="page"` na navegação ativa; menu mobile com
  `aria-expanded`/`aria-controls`.
- **Movimento**: transições curtas existentes (140 ms) desligadas em
  `prefers-reduced-motion` (regra já presente, mantida).
- **Temas**: alternância manual claro/escuro + detecção inicial de
  `prefers-color-scheme`; meta `color-scheme: light dark`.

## Embeds do Discord (paridade)

Mesmas três cores: base oceano (`config.embedColor`), sucesso = sinal,
erro/aviso mantêm vermelhos/âmbar legíveis no tema escuro do Discord.
Textos seguem o guia de humanização (Onda 5): curtos, claros, sem piadas em
moderação, erros com próximo passo.

## O que foi evitado de propósito

Sem bibliotecas CSS/JS novas, sem webfonts, sem gradientes decorativos nem
animações contínuas: o Studio continua um par de arquivos estáticos servidos
pelo próprio bot, coerente com a proposta leve do produto.
