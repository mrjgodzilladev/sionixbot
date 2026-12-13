# RELEASE_REQUIREMENTS_REPORT — GOV-SIONIX-017A (Onda 1, §§7–8)

Fontes oficiais consultadas em 2026-12-13 (URLs e vigência registradas; sem
artigo secundário como fonte única de obrigação). **Não é parecer jurídico**
e nenhuma conformidade (LGPD/GDPR/ISO) é declarada.

## Fontes primárias

| Fonte | URL | Vigência/versão |
| --- | --- | --- |
| Discord Developer Terms of Service §2d/§5/§9b/§12 | https://support-dev.discord.com/hc/en-us/articles/8562894815383-Discord-Developer-Terms-of-Service | Efetivo 2024-07-08; atualizado 2024-06-06 (página consultada 2026-12-13) |
| Discord Developer Policy | https://support-dev.discord.com/hc/en-us/articles/8563934450327-Discord-Developer-Policy | Incorporada aos Developer Terms (2024-08-02, página consultada 2026-12-13) |
| Discord Developer Documentation (intents/privileged threshold) | https://discord.com/developers/docs/ | consulta contínua; limiar 10.000 usuários + reavaliação anual registrado em 016 |
| LGPD — Lei nº 13.709/2018 | https://www.planalto.gov.br/ccivil_03/_ato2015-2018/2018/lei/l13709.htm | texto oficial vigente |
| Resolução CD/ANPD nº 15/2024 (comunicação de incidentes: 3 dias úteis havendo risco/dano relevante; prazos em dobro p/ pequeno porte) | https://www.in.gov.br/en/web/dou/-/resolucao-cd/anpd-n-15-de-24-de-abril-de-2024-556243024 (DOU 2024-04-26) | vigente |
| OWASP Cryptographic Storage / Key Management / Logging Cheat Sheets | https://cheatsheetseries.owasp.org/cheatsheets/Cryptographic_Storage_Cheat_Sheet.html (+ Key_Management, Logging) | séries vivas, consulta 2026-12-13 |
| SQLite (secure_delete, VACUUM, backup) | https://sqlite.org/pragma.html (§secure_delete), https://sqlite.org/lang_vacuum.html | docs oficiais vigentes |
| Node.js (`node:sqlite`) | https://nodejs.org/api/sqlite.html | conforme majors suportadas |
| age (formato/ferramenta) | https://age-encryption.org/ · https://github.com/FiloSottile/age | spec v1; híbrido pós-quântico nas versões recentes |
| GnuPG | https://gnupg.org/documentation/ | ferramenta consolidada |

## Leitura oficial corrigida (§7.5)

- Developer Terms §5c: *"use **commercially reasonable efforts** … These
  efforts **will include** (i) encryption of the data at rest…"* — o
  qualificador ("commercially reasonable efforts") **existe** e governa a
  obrigação; "include" não é traduzível como "somente". Relatórios anteriores
  que diziam "sem qualificador" foram corrigidos nesta etapa
  (`PRIVACY_AND_DATA_GOVERNANCE.md`).
- Criptografia de **backup** não substitui criptografia do **banco ativo**
  (e vice-versa): controles separados para superfícies separadas.
- §5b: apagar prontamente quando desnecessário/a pedido/no encerramento;
  §5a: política pública linkada no Portal + caminho fácil de pedido;
  §2d: credenciais cifradas onde acessíveis a terceiros, nunca embutidas em
  open source; §9b: pós-terminação, cessar uso e apagar API Data.

## Papéis (§7.3 — dependem da atividade efetiva)

| Papel | Quem é no uso típico | Responsabilidade nuclear |
| --- | --- | --- |
| Mantenedor open-source (MR Studios/projeto) | publica o software self-hosted | código, docs-modelo, advisories; **não recebe** dados das instalações (sem telemetria) |
| Operador da aplicação Discord | quem cadastra o bot e o roda | obrigações §5 (política pública, exclusão, segurança, incidentes) |
| Administrador da comunidade | dono/gestores do servidor | configuração, moderação, decisões locais |
| Controlador (LGPD) | em regra a organização/comunidade operadora | base legal, direitos, comunicação ANPD/titulares |
| Operador de tratamento (LGPD) | quem executa tratamento em nome do controlador (incl. hospedagem) | seguir instruções, segurança |
| Provedor de hospedagem | VPS/SaaS escolhido | infraestrutura/criptografia do provedor, snapshots |
| Prestador de suporte | eventual terceiro contratado | acesso mínimo, confidencialidade |
| Titular | membro da comunidade | direitos de acesso/correção/exclusão |

Não declaramos que a MR Studios *jamais* assumirá responsabilidades sobre
dados pessoais: isso depende das atividades que vier a exercer (suporte
operado, hospedagem própria etc.).

## Matriz de requisitos (síntese; íntegra evolutiva em `PRIVACY_REQUIREMENTS_REVIEW.md`)

| Requisito | Fonte | Responsável | Controle atual | Lacuna | Estado |
| --- | --- | --- | --- | --- | --- |
| Minimização | Terms §5/Policy; LGPD | operador/produto | guilds-only default, flags p/ intents, sem transcrição/snipe, redação | coleta de prefixo é opt-in do operador | ATENDIDO (produto) |
| Criptografia em repouso (banco+auxiliares) | §5c | operador da aplicação | 0700/0600 + Doctor check7 (sinal verificável) | volume real não verificado por instalação | PARCIAL — camada do operador |
| Backup criptografado | §5c (mesmos esforços) | operador | procedimento age/GnuPG + ensaio GnuPG sintético | `age` NOT_RUN neste host; uso real é do operador | PARCIAL — procedimento ensaiado (gpg) |
| Credenciais | §2d | operador | fora do Git, logs redigidos, Doctor não imprime | permissão/cofre do host | ATENDIDO c/ camada do operador |
| Exclusão individual | §5b/§9b | operador | Privacy Executor local + plano vinculado (NE-017A) | distribuição/decisão formal; dados externos ao Discord | **G-16 PARCIAL** |
| Retenção sem excesso | §5b; LGPD art.15/16 | operador | Retention Planner somente-leitura + diretriz F1-RET-02 | manutenção efetiva não autorizada/implementada | PARCIAL |
| Acesso/correção | §5b; LGPD art.18 | operador | inventário/planos por escopo | canal ao titular é do operador (modelo publicado) | PARCIAL (operador) |
| Política de privacidade pública | §5a | operador da aplicação | modelo adaptável versionado (`docs/privacidade/modelo-politica-privacidade.md`) | preenchimento/publicação são do operador | PARCIAL (operador) |
| Incidentes | §5c; RN 15/2024 | controlador/operador | guias/runbooks + Doctor/Support minimizados | processo organizacional do operador | PARCIAL (operador) |
| Compartilhamento/API Data recebida por engano | §5b | operador | sem terceiros/telemetria no código | provedores da instalação | ATENDIDO c/ inventário do operador |
| Transferências internacionais | §11 (SCCs) | operador/provedor | nenhum tratamento no produto | escolha de hospedagem | DO OPERADOR |
| Encerramento | §9b | operador | procedimentos documentados (desinstalação/transferência) | execução é do operador | DOCUMENTADO |

Nenhuma lacuna jurídica foi rebaixada a "recomendação opcional": os itens
PARCIAIS permanecem obrigações do operador da aplicação; o produto entrega
mecanismos e evidência local, não certificação.
