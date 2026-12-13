# PRIVACY_REQUIREMENTS_REVIEW — GOV-016 Onda 4 (investigação, sem implementação)

> Não é parecer jurídico. Fontes oficiais consultadas na iniciativa
> (Discord Developer Terms §5/§9b/§11 e Declaração de Privacidade do
> Developer Portal; LGPD/ANPD incl. Resolução CD/ANPD nº 15/2024;
> OWASP Cryptographic Storage & Logging Cheat Sheets). URLs e contratos
> citados nos relatórios GOV-012/014 permanecem a referência.

## Matriz de requisitos

| Requisito | Aplicabilidade ao SionixBot | Controle atual | Lacuna | Evidência necessária p/ fechar |
| --- | --- | --- | --- | --- |
| Criptografia em repouso — "esforços comercialmente razoáveis **incluem** encryption at rest" (Discord Terms §5c) | Alta: o operador da aplicação responde pelos dados que coleta | Permissões 0600/0700 + diretório privado; disco/volume fica por conta do operador | **Banco/backups em texto claro no filesystem** sem cifra do produto | Decisão do mantenedor: aceitar camada do operador (documentada) OU projeto de cifra (SQLCipher/decisão própria) com migração/chaves — **não encerrado por documentação** |
| Não compartilhar API Data (exceto service provider/lei/direção expressa); apagar dado recebido por engano (§5b) | Alta | Sem telemetria/terceiros no código; Support Report por allowlist | Procedimento do operador depende de terceiros fora do produto | Inventário de provedores da instalação (hospedagem) pelo operador |
| Apagar prontamente quando não mais necessário / a pedido / encerramento (§5b; pós-terminação §9b) | Alta | Planejador dry-run + motor sintético confinado; **sem aplicação produtiva** | **G-16 aberto**: não há executor produtivo válido nesta versão | Executor produtivo delimitado + procedimento operacional sob autorização (etapa própria) |
| Política de privacidade pública linkada no Portal + caminho fácil de pedido (§5a) | Alta (do operador da aplicação) | Guias de privacidade nos docs; texto pronto para o operador adaptar | O produto não publica a política do operador (não pode) | Checklist do operador no guia de adoção |
| Notificação de incidentes ao Discord prontamente + cooperação (§5c); ANPD em 3 dias úteis havendo risco (Res. 15/2024) | Alta por papel/jurisdição | Guia de incidentes com matriz calibrada | Processo executável é do operador; produto não envia nada automaticamente | Runbooks por papel (feito);treino/decisão organizacional |
| Minimização de coleta | Alta | Guilds-only default, intents sob flags, sem transcrição/snipe, caches limitados, redação em logs | Coleta de texto de prefixo quando habilitado (opt-in documentado) | — (controle forte e evidenciado) |
| Segurança de credenciais (§2d: cifrar onde acessível a terceiros; nunca embutir em opensource) | Alta | `.env` fora do Git; logs redigidos; canários em testes | Permissão do `.env` é do operador (Doctor avisa formato, não corrige) | Guia já orienta 0600; hospedagem deve usar cofre/env do provedor |
| Transferências internacionais UE (SCCs Módulo 1, §11) | Condicional (provedores/EUA do Discord e da hospedagem) | Nenhum tratamento no produto | Do operador/provedor | Avaliação na escolha de hospedagem (checklist de adoção) |

## Leitura honesta

- **Atendidos pelo produto:** minimização, ausência de telemetria/terceiros, redação, inventário e planejamento de exclusão, bloqueio estrutural de aplicação produtiva.
- **Parciais (camada do operador):** criptografia em repouso via disco/volume/backup cifrado externo; política pública da aplicação; comunicação de incidentes.
- **Não atendidos no produto:** exclusão produtiva (G-16) e cifra do banco/backup embutida.
- **Inconclusivo sem contexto:** exigibilidade concreta de SQLCipher para cada operador — depende de jurisdição, porte e contrato de hospedagem; não declaramos conformidade automática com LGPD/GDPR em nenhum material.

## Decisões necessárias do mantenedor

1. Aceitar formalmente a camada de criptografia do operador/documentada **ou** abrir projeto de cifra no produto (dependência+chaves+migração).
2. Autorizar (ou não) o desenho do executor produtivo de exclusão com impedimentos (`jobs` pendentes etc.) recusando aplicação.
3. Rotina de backups cifrados recomendada/no-go para contextos regulados.

---

## Adendo GOV-SIONIX-017A (fontes reconfirmadas em 2026-12-13)

Matriz completa e papéis em `RELEASE_REQUIREMENTS_REPORT.md`. Mudanças de
estado relevantes:

- **Criptografia (decisão do mantenedor):** SQLite nativo preservado;
  camada verificável = volume criptografado do operador + backup cifrado
  (`age`/GnuPG) com chaves separadas. Banco ativo e backups com controles
  separados. Ensaio GnuPG sintético PASS; `age` NOT_RUN neste host; ramo
  OK do Doctor (dm-crypt real) NOT_RUN por falta de dispositivo descartável.
- **Exclusão produtiva:** executor administrativo implementado e validado
  com fixtures (PE-01…35); G-16 **parcial** — falta consolidação/
  distribuição e decisão formal. Nenhuma exclusão real executada.
- **Retenção:** planejador somente-leitura (RP-01…24 PASS); automática
  desabilitada.
- §5c lido corretamente: esforços comercialmente razoáveis que **incluem**
  criptografia em repouso (sem apagar o qualificador nem o alcance).
