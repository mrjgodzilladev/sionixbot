# ACCESSIBILITY_REPORT — Fase 3

Escopo: Studio (demo) — interface pública do produto. Método: leitura do
HTML/CSS/JS + testes Playwright (teclado, responsivo, reduced-motion) +
cálculo de contraste dos tokens. **Não** é declaração de conformidade integral
com WCAG: é evidência do que foi verificado e do que permanece.

## Contraste (WCAG 2.x, cálculo luminância relativa)

| Par | Tema claro | Tema escuro | AA texto normal (≥4,5:1) |
| --- | --- | --- | --- |
| texto principal / fundo | 12,13:1 | 14,33:1 | ✅ |
| texto secundário / superfície | 6,70:1 | 7,85:1 | ✅ |
| foco/link / superfície | 5,45:1 | 9,85:1 | ✅ |
| destaque / oceano | 9,96:1 | 12,35:1 (cloud) | ✅ |
| aviso / fundo do aviso | 7,06:1 | 8,95:1 | ✅ |

Todos os pares texto/fundo acima do mínimo AA para texto normal; o par mais
justo é o foco no tema claro (5,45:1), ainda confortável para anel de foco e links.

## Teclado e foco (teste e2e dedicado)

- Skip-link “Pular para o conteúdo” é o primeiro foco (Tab) e leva ao `#main`
  focável — verificado por Playwright (`page.keyboard.press('Tab')` →
  `.skip` focado → Enter → `#main` focado) nos dois projetos (desktop/mobile).
- `:focus-visible` 3 px com token por tema (não removido em nenhum estado).
- Navegação ativa com `aria-current="page"`; menu mobile é `<button>` real com
  `aria-expanded`/`aria-controls`; controles são elementos nativos
  (button/input/select/textarea) — ordem de tab segue a ordem do DOM.
- Tabelas em região rolável com `tabindex=0` + `role=region` + rótulo acessível;
  cabeçalhos com `scope="col"`.

## Semântica e anúncios

- `lang="pt-BR"`, landmarks (`aside`/`nav aria-label`/`header`/`main`),
  hierarquia de títulos (h1 por tela, h2 nos painéis), labels em todos os
  campos do Setup (incl. grupos `<fieldset>/<legend>` da Fase 3).
- `#notice` com `role="status"` anuncia carregamento, sucesso e erros
  (incl. sessão expirada 401 com instrução de atualizar).
- Valores dinâmicos são inseridos com `textContent` (nunca `innerHTML` com dado
  de servidor) — sem injeção de marcação via nomes/registros.

## Movimento

`prefers-reduced-motion: reduce` desliga todas as transições (regra existente,
mantida); o e2e principal roda com `reducedMotion: 'reduce'` emulado.

## Responsivo

Verificado sem overflow horizontal (`scrollWidth <= innerWidth`) em
320/360/390/768/1024/1440/1920 px (teste dedicado + capturas `artifacts/`).
Breakpoints existentes: 940 px (sidebar estreita, grade 2 colunas) e 650 px
(coluna única, menu recolhível, formulário 1 coluna). Tabelas rolam dentro do
painel (`.table-scroll`), nunca a página.

## Limitações registradas

- Sem testes com leitor de tela real nem auditoria WCAG completa (scanner
  automatizado dedicado não foi instalado — restrição de novas dependências).
- Troca rápida de comunidade: o cliente descarta respostas fora de sequência
  (`sequence` em `render()`); o demo tem uma única comunidade, então a troca
  multi-servidor não é exercitável no e2e — a garantia é por construção de
  código + revisão, não por teste de ponta a ponta.
- Contraste calculado sobre os tokens declarados; cores fora da tabela
  (ex.: pill de status sobre o hero) reusam pares medidos acima.
