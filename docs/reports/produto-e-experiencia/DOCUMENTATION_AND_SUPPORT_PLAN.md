# DOCUMENTATION_AND_SUPPORT_PLAN — GOV-SIONIX-012 (Etapas H, M e N)

## 1. Diagnóstico do acervo atual (46 .md no HEAD: 29 na raiz + 17 em docs/, + skill; contados via `git ls-tree`)

Pontos fortes: README de entrada curto e honesto; `docs/migracao.md` +
`MIGRATION_GUIDE.md` operacionais; `permissoes/configuracao/dashboard/
autenticacao/privacidade/retencao/validacao` cobrem o essencial; reports de
fase preservam evidências (não são docs do usuário).

Lacunas e atritos comprovados:

- **Dois guias de migração** sobrepostos (raiz × `docs/`) com públicos mistos;
  LEIA-ME (2.1.0) ainda é o arquivo que um iniciante pode abrir primeiro.
- **Zero** guia de: instalação por SO/host, desinstalação, troca de
  hospedagem, transferência de admin, rotação de token, “o `/` não lista
  comandos”, erros de boot decodificados.
- Capturas: **nenhuma** (correto não fingir; o Knowledge Center precisa de
  capturas reais futuras do Portal/Studio em ambiente de teste autorizado).
- `.github/` só tem `ci.yml`: sem templates de issue/PR, sem CODEOWNERS.
- Wiki do GitHub habilitada e vazia; Discussions habilitada sem pauta;
  sem homepage/topics; link de contato já relatado como inválido **não foi
  localizado no repositório** (nenhum destino foi inventado aqui).
- SECURITY.md diz “se habilitados” p/ relato privado — confirmar o recurso no
  repo real é passo de 2 minutos p/ o mantenedor (Fase 5).

## 2. Knowledge Center proposto (20 seções da Etapa M → destino no acervo)

Markdown organizado no repo (sem site novo, sem dependência pesada), em 3
níveis: **Guia rápido** (iniciante absoluto), **Manual operacional**
(admin/operador), **Referência** (dev). Mapa seção→origem:

1 Comece aqui → novo índice (substitui “por onde começar” do README)
2 O que é → README (trecho) · 3 Requisitos → **novo** (matriz E-09 honesta)
4 Aplicação Discord → **novo visual** (passo a passo Portal + intents jun/2026)
5 Instale o primeiro bot → README passos 1–6 expandidos por perfil de host
6 Configure módulos → `docs/configuracao.md` · 7 Tickets → configurações/tickets (parcial)
8 Moderação → `docs/permissoes.md` expandido · 9 Comandos → COMMAND_MATRIX (gerado?)
10 Studio → `docs/dashboard.md`+`autenticacao.md` · 11 Hospedagem → **novo por host**
12 Atualize sem perder dados → MIGRATION_GUIDE (canônico único) · 13 Backups → BACKUP doc
14 Recupere → docs/migracao.md (fundir no canônico) · 15 Problemas → catálogo de erros (§3)
16 Proteja dados → `docs/privacidade.md`+`retencao.md` (resumo operador)
17 Limites → Fases suspensas + “não suportado” explícito · 18 Personalize → arquitetura/validacao
19 Contribua → CONTRIBUTING expandido · 20 Desinstale → **novo**

Ensaios de usabilidade com voluntários: planejar (tarefas cronometradas:
instalar do zero, achar onde registrar comandos, fazer backup) — **não
executados** nesta etapa; nada de “usuários reais aprovaram”.

## 3. Erros e humanização (Etapa H)

Estado: mensagens ao membro são boas (PT-BR, embeds de erro/sucesso, sem
stack) — suíte Fase 3. Pontos fracos são **operador/terminal**: boot engole a
causa do login (`index.js:90`); SQLite/Discord vazam inglês cru (E-08:
`disk I/O error`); register resume tudo numa linha; stacks completos no boot.

Catálogo proposto (prefixo novo p/ não colidir com os IDs `SB-01…` de auditoria
legada já usados em docs/): `SB-BOOT`, `SB-CONFIG`, `SB-AUTH`, `SB-PERM`,
`SB-DB`, `SB-TICKET`, `SB-MOD`, `SB-GW`, `SB-API`, `SB-UPDATE`, `SB-BACKUP`,
`SB-STUDIO` — cada código com: o que aconteceu, recurso afetado, se algo mudou,
o que fazer, quando escalar. Regras: nunca stack/token/caminho privado p/
membro; nunca “dê Administrator” como remendo; causa técnica só no log do
operador (redigida). Implantação incremental nos pontos de boot/backup/
register/Doctor (Fase 3) — não reescrever todas as mensagens de uma vez.

## 4. Suporte e comunidade (Etapa N)

- **Support Report** = `npm run doctor -- --json` (DOCTOR_DESIGN §3): versão,
  runtime, SO, schema, contagens, checks; **sem** tokens/conteúdo/IDs
  desnecessários; usuário revisa antes de anexar; nada automático.
- Canais: Issues (bug/perf) + Discussions (uso) + relato privado (SECURITY).
  Templates curtos de bug/feature com checklist “use dados fictícios”.
- Política pública mínima (1 página): versões suportadas (matriz honesta),
  tempo de resposta **sem promessa de SLA**, o que é P0 de segurança.
- Governança: CONTRIBUTING já existe (curto/guarda as regras certas);
  CODE_OF_CONDUCT + processo de revisão + sucessão do mantenedor = Fase 5,
  com decisão do mantenedor sobre tom/ferramentas (não impor agora).
- Link de contato: enquanto não houver destino verificado, o correto é
  **não exibir** — inventar URL proibido pelo princípio do projeto.

## 5. Veredito

Documentação de engenharia é sólida; documentação de **instalação-operação
do público** é a lacuna. O remédio é consolidação + 6 guias novos guiados por
ensaios reais — não mais relatórios de fase.
