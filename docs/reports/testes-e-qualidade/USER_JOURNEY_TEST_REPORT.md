# USER_JOURNEY_TEST_REPORT — GOV-SIONIX-015 (Etapa AE)

Método: J-01/J-02/J-12 executadas por **agente independente** com acesso somente a `README.md` + `docs/README.md` e links seguintes (sem relatórios internos, sem instalar/conectar). J-03…J-11/J-13/J-14 simuladas pelo autor seguindo as páginas do KC — rotuladas como tal; nenhuma é avaliação com humanos reais.

## Jornadas independentes (agente separado)

### J-01 Iniciante absoluto — PARCIAL (plano conceitual ok; execução travou fora da documentação)
Achados: pacote sem origem/link (sem release) · ordem Discord↔instalação divergente entre páginas · Windows não validado só aparecia tarde · placeholders sem convenção · intents do prefixo divergentes · Modo Desenvolvedor sem passo a passo · `.env.txt` do Windows só no legado.
**Correções aplicadas:** ordem canônica única (instalar → app Discord → `.env` → Doctor → registrar) alinhada nas 3 páginas; seção “onde obter o pacote” honesta; aviso de SO logo no pacote + convenção de placeholders; `GuildMessages` corrigido no guia do Discord; Modo Desenvolvedor passo a passo; convite OAuth2 como passo explícito antes do registro; glossário com branch/loopback/tar.gz e OAuth2 desambiguado; armadilha `.env.txt` no caminho atual.

### J-02 Usuário 2.1.0 — PARCIAL (completo só no perfil Linux+Git+banco local)
Achados: sem caixa de decisão “candidata sem release” · checkout do backup × instalação final ambíguos · comandos relativos sem `cd` · `node -e` interno no ensaio · sintaxe POSIX (`diff <()`, `mkdir -m`, prefixo de env) · inventário sem Git ausente · desligar flag do legado ambíguo · LEIA-ME contraditório para quem consulta depois.
**Correções aplicadas:** caixa de decisão no §0; `cd` explícito + “este checkout vira a instalação final” no §2; ensaio refeito com comandos públicos (`data report` antes/depois) + nota de CWD; inventário sem Git no §1; flag desligada **no `.env`** + copiar (não mover) o `config.json` no §5.

### J-12 Operador Docker — PARCIAL (conceitos ok; ciclo start/stop/update/backup/restore incompleto)
Achados: **nome do volume divergente** (`sionix-dados` × `sionix-data` — risco de “perder” dados no outro volume) · exemplos só em podman ·recriação sem `stop`+`rm`/`start` · backup copiando só o `.db` (contradiz o próprio glossário) com nome literal `<data>` · Doctor avulso sem contexto · registro em container sem exemplo · token via `-e` como receita.
**Correções aplicadas:** nome único `sionix-dados` em todas as páginas; exemplos primários em `docker` (podman = troca do binário); sequência explícita de atualização (stop → rm → build → run mesmo volume → logs → Doctor) + `docker start`; backup consistente via `data-cli` em container efêmero com data real e restore inverso; registro de comandos em container com bot parado; `--env-file` como receita principal.

## Jornadas simuladas pelo autor (método: seguir o KC como o perfil)

| ID | Perfil | Resultado simulado | Lacuna principal encontrada |
| --- | --- | --- | --- |
| J-03 | Comunidade Minecraft | Completa (tickets/moderação documentados com permissões mínimas) | Nenhuma bloqueante; hierarquia explicada no tutorial |
| J-04 | Comunidade grande | Parcial | Limites de escala declarados (single-process, cache); ensaio real pendente |
| J-05 | Pequena empresa | Completa como avaliação | Checklist de adoção; sem caminho de exclusão produtivo (declarado) |
| J-06 | Organização estruturada | Parcial | Sem SSO/delegação formal — declarado; auditoria local forte |
| J-07 | Agência | Completa como desenho | Um `DATA_DIR` por cliente; transferência documentada |
| J-08 | Operador em incidente | Completa (guia de incidentes por cenário) | Nenhuma bloqueante nos cenários sintéticos |
| J-09 | Desenvolvedor | Completa | Fluxo dev + camadas de teste claras |
| J-10 | Operador sucessor | Completa | Inventário via Doctor/Support + handover documentado |
| J-11 | Acessibilidade | Parcial | Markdown semântico/texto alternativo ok; **não** é avaliação com pessoas com deficiência |
| J-13 | Config personalizada | Completa | Inventário de modificações no guia de atualização |
| J-14 | Privacidade | Completa como planejamento | Aplicação bloqueada declarada; backups reintroduzem (documentado) |

## Síntese

As três jornadas independentes convergiram: conceitos e limites estavam claros; as falhas eram de **junção entre páginas** (ordens, nomes, caminhos relativos) e de **mecânica de terminal para o público declarado**. As correções acima foram aplicadas antes da auditoria focada; nenhuma funcionalidade foi alterada por elas (só documentação, mais o aviso de outbox compartilhada do RES-014C-03, que já existia no código desde o GOV-014).
