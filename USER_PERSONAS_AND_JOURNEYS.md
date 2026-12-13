# USER_PERSONAS_AND_JOURNEYS — GOV-SIONIX-012 (Etapas C e D)

> Personas **hipotéticas e simuladas** para avaliação de prontidão. Nenhuma
> pessoa real foi observada nesta etapa; os bloqueios citados são verificáveis
> no repositório/ensaios (E-01…E-10), não relatos de usuários.

## 1. Personas (resumo operacional)

| # | Persona | Objetivo | Bloqueio/dot principal hoje | Suporte necessário |
| --- | --- | --- | --- | --- |
| 1 | Iniciante absoluto | Bot próprio sem programar | README pede Node 26.13.1 + npm 12.2.3 (engines é `^26.13.1`; npm exato é só texto); token/IDs manuais; sem assistente; erros de boot com stack | Guia visual passo a passo + Doctor; hoje: **depende de terceiro** |
| 2 | Admin de Minecraft | Tickets/moderação baratos | Idem ao instalar; hospedagem gratuita geralmente Node 22/24 ou imagem sem 26 → crash `Database is not a constructor` (E-09) | Guia por hospedagem + compat 24 (shim) |
| 3 | Comunidade pequena | Rodar com 1–2 admins | Instalação ok se seguir README à risca em VPS própria; backup manual sem lembrete | Checklist pré-update + backup agendado externo |
| 4 | Comunidade grande | Volume/equipes | Single-process; cache de membros limitado a 200 (deliberado); sem ensaio real de carga no Discord; intents privilegiadas >10k usuários exigem revisão anual (Discord, jun/2026) | Ensaio real INT; limites documentados |
| 5 | Pequena empresa | Atendimento por tickets | Sem política de privacidade-vitrine pronta p/ o Portal; sem exclusão por usuário (Discord Terms §5); Studio real não validado em produção | Pacote operador-empresa (§8 do master audit) |
| 6 | Organização estruturada | Auditoria/privacidade | Auditoria local forte (SQLite+outbox); faltam: exportação formal, exclusão formal, SSO/RBAC além do Discord, relatório de incidente | Fase 4 (Security & Privacy) |
| 7 | Desenvolvedor independente | Fork/manutenção própria | README dev bom; testes offline bons; `dist/`+build exigidos; sem `.nvmrc` | `.nvmrc`/docs dev (P2) |
| 8 | Agência | Vários clientes isolados | Um processo/banco por cliente (isolamento ok por desenho); sem ferramenta multi-cliente; risco: misturar DBs em upload manual | Procedimento de inventário por cliente (Safe Update) |
| 9 | Provedor de hospedagem | Oferecer instalação confiável | Sem Dockerfile/hosting guides; tarball não inicia em modo produção (E-03); persistência depende de volume/symlink (E-05) | Fase 1: pacote produção + guias Square/Discloud/Pterodactyl |
| 10 | Usuário de versão antiga (2.1.0) | Atualizar sem perder dados | Migração comprovada (E-02); backup pré-update manual; config.json legado opcional e confuso | Safe Update assistido (Fase 2) |
| 11 | Operador em incidente | Recuperar rápido | Docs de recuperação existem (migracao); sem Doctor/runbook por código de erro; restore exige parar processo (correto, mas manual) | Catálogo de erros + runbooks (Fases 1/3) |
| 12 | Admin sucessor | Assumir instalação alheia | Sem “inventário da instalação” (quais módulos/guilds/backups); `/status` ajuda dentro do Discord | Relatório de inventário offline (Doctor/Support Report) |
| 13 | Acessibilidade | Operar com teclado/TA | Studio testado c/ teclado+Playwright, foco visível, `prefers-reduced-motion` (Fase 3); docs sem audiodescrição de screenshots (não há screenshots); instalação é terminal puro | Knowledge Center acessível; teste com voluntários (planejado, não executado) |
| 14 | Internacional | Usar fora do PT-BR | UI/mensagens 100% PT-BR hardcoded; docs PT-BR; formatos de data/arquivos ok | Declarar “PT-BR only” no README (P2) ou i18n futuro (P3) |

## 2. Jornada completa do produto (24 etapas)

Legenda: ✅ comprovado · ⚠️ parcial/manual · ❌ lacuna · 🧪 não ensaiado (real)

| # | Etapa | Procedimento atual | Erro típico e consequência | Evidência | Lacuna → proposta |
| --- | --- | --- | --- | --- | --- |
| 1 | Descoberta | GitHub + README PT-BR | Wiki vazia habilitada; LICENSE invisível na `main` (E-10) | gh API | Topics/homepage; release com LICENSE na default (gate) |
| 2 | Avaliação de requisitos | README lista Node 26.13.1/npm 12.2.3 | Hospedagem do usuário só tem 22/24 → abandona ou crasha (E-09) | E-09 | Matriz de compat honesta + shim (Fase 1) |
| 3 | Escolha de versão | CHANGELOG: candidata vs 2.1.0 | Confundir candidata c/ estável; LEIA-ME (legado) lido como atual | README:43 avisa | Canal Stable/Preview explícito nos assets |
| 4 | Download | ZIP/tarball do repo ou clone | Baixar branch errada; ZIP sem `dist/` | E-03 | Asset de usuário c/ `dist/` pré-compilado |
| 5 | Instalação | `npm ci --ignore-scripts` | Interromper `npm ci` → repetir resolve (idempotente) | CI | Doctor valida `node_modules` |
| 6 | Criar aplicação Discord | Portal manual (README 1 linha) | Token de outra app; intents esquecidas | register.js valida app | Wizard visual no Knowledge Center |
| 7 | Credenciais | `.env` manual | Colar token no lugar errado; placeholder → recusa clara (E-04) | E-04 | `doctor` formato/IDs sem imprimir segredo |
| 8 | Autorizar bot | OAuth2 scopes/permissões manuais | Permissão faltando → erros genéricos em runtime | docs/permissoes.md | Checklist por módulo (existe, disperso) |
| 9 | Registrar comandos | `commands:register -- --guild --app` | IDs trocados → recusa com mensagem única | register.js | Dry-run visual; guia com onde achar IDs |
| 10 | Primeiro início | `npm start` | Sem token → mensagem boa; DisallowedIntents → “Falha ao iniciar a sessão” genérica (sem causa) | E-04, index.js:90 | Catálogo de erros de boot (Fase 3) |
| 11 | Configurar comunidade | `/setup` no Discord | Pular setup → módulos respondem “não configurado” | Fase 3 | OK; onboarding guiado já existe |
| 12 | Uso cotidiano | Slash/prefixo opcional | Dois processos abertos → respostas duplicadas | E-07 (jobs ok; gateway não) | Trava single-instance (Fase 3) |
| 13 | Manutenção | Atualizar alheio | Misturar DB de clientes | — | Inventário por instalação (Fase 2) |
| 14 | Diagnóstico | `/status`, `/config ver`, `data report` | Iniciante não sabe qual preset; global só p/ operador | status.js | Doctor offline unificado (Fase 1) |
| 15 | Backup | `npm run data -- backup` manual | Esquecer; backup na mesma hospedagem | E-02/E-08 | Perfis de backup documentados (Fase 3) |
| 16 | Atualização | Guia manual MIGRATION_GUIDE | Sobrescrever `.env`/`data/` no ZIP; commit SquareCloud sobrescreve DB | E-03 | Safe Update (Fase 2) |
| 17 | Recuperação | Restore validado p/ arquivo novo | Restaurar por cima com bot rodando → WAL inconsistente | sqlite-backup.js | Doctor detecta processo/DB ocupado |
| 18 | Troca de hospedagem | Copiar `data/` + `.env` | Disco efêmero “some” com DB na reconstrução da imagem | E-05 | Guia volume/symlink por host |
| 19 | Transferência | Manual | Sucessor sem mapa de credenciais/backups | — | Handover checklist (Fase 5) |
| 20 | Modificar código | Fork + build + testes | Node errado → crash críptico | E-09 | `.nvmrc` + matriz |
| 21 | Contribuir | CONTRIBUTING.md curto | Sem templates de PR/issue | .github só CI | Templates (Fase 5) |
| 22 | Desinstalação | **Inexistente** | Apagar pasta e perder DB sem saber; deixar comandos registrados | grep: zero menções | Guia de desinstalação (Fase 5) |
| 23 | Exportação/descarte | Backup SQLite = exportação de fato | Descarte formal (LGPD/Discord) sem ferramenta | F1-RET-02 | Procedimento Fase 4 |
| 24 | Retomada antiga | Abrir 2.1.0 ou migrar | Downgrade por troca de código diverge (jobs invisíveis, E-10b) | ensaio downgrade | Rollback só via backup pré-migração |

### 2.1 Pulos de etapa e diretório errado (testado)

- Rodar de outro `cwd`: caminhos são `__dirname`-relativos (`.env`, `data/`,
  comandos) → funciona igual. ✅ por construção + E-04/E-05 em cópia temporária.
- Pular `commands:register`: bot sobe, slash commands não aparecem no servidor
  (guild-scoped). Sintoma silencioso p/ iniciante → guia deve mostrar
  “se o `/` não lista, faltou registrar” (Fase 5).
- Pular build em produção: falha total (E-03) — hoje é o maior atrito de hospedagem.
- Token placeholder do `.env.example` copiado sem edição: recusa imediata e
  compreensível (E-04). ✅
