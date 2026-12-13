# MIGRATION_GUIDE — atualizar a candidata 3.0.0

Guia operacional para sair da legada 2.1.0 (ou de uma instalação anterior da
candidata) para a candidata atual. **Nunca** aplique sobre o único banco real
sem backup verificado (passo 2).

## 1. Antes de atualizar

1. Pare o bot (Ctrl+C/SIGTERM) e confirme que o processo encerrou.
2. Backup consistente do banco atual:
   `npm run data -- backup data/sionix.db backups/pre-update-<data-hora>.db`
   (cópia via API online do SQLite + verificação de integridade dos dois lados).
3. Confira o inventário prévio: `npm run data -- report data/sionix.db`
   (contagens por tabela — guarde a saída para comparar depois).

## 2. Atualizar o código

1. Substitua os arquivos da instalação pelos do pacote candidato
   (`artifacts/sionixbot-candidate.tar.gz` ou novo checkout), **preservando**
   `.env`, `config.json` (se existir) e a pasta `data/`.
2. `npm ci --ignore-scripts` e `npm run build`.
3. Registre/atualize os comandos na aplicação (operação explícita):
   `npm run commands:register -- --guild <ID> --app <ID>` — isto é uma mutação
   remota no Discord: só com autorização do mantenedor do servidor-alvo.

## 3. Migrações aplicadas automaticamente na subida

O `createStore` aplica, em uma única transação por versão:

- **1–4** (estruturas atuais herdadas): jobs persistentes, settings por guild, índices.
- **5**: reconcilia duplicados de ticket aberto (mantém o mais antigo; fecha os
  demais com motivo registrado — canais duplicados no Discord continuam
  existindo e devem ser removidos manualmente após revisão) + índice único.
- **6**: `stats_mod.op_id` + índice único parcial (idempotência da auditoria).
- **7**: `lock_state` para preservar permissões anteriores em lock/unlock.

Bancos legados pré-versionamento (`user_version=0`) sobem por todas as
migrações preservando linhas (validado com fixture sintética representativa,
incl. lembretes legados virando jobs `legacy-reminder:*`).

## 4. Importar configuração legada (opcional)

Se existir `config.json` da instalação 2.1.0 e você quer importar **uma vez**:

```bash
IMPORT_LEGACY_CONFIG=1 GUILD_ID=<id-da-guild> npm start
```

A importação usa `INSERT OR IGNORE`: não sobrescreve settings já salvos da
guild. Depois remova o `config.json` do ambiente (ele contém referências que
não devem circular) e desligue a flag.

## 5. Painéis antigos

- **Cargos:** painéis criados antes do registro aprovado ficam suspensos de
  propósito; recrie o painel com `/rolebutton` para aprovar o conjunto atual
  de permissões do cargo.
- **Tickets:** o painel antigo continua abrindo tickets (a abertura valida
  contra o estado atual); tickets duplicados pré-existentes foram reconciliados
  pela migração 5 — canais órfãos resultantes aparecem no diagnóstico
  “somente leitura” do Studio (Segurança) para limpeza manual.

## 6. Rollback documentado

1. Pare o bot.
2. Restaure o backup pré-update para arquivo novo e verifique:
   `npm run data -- restore backups/pre-update-<...>.db data/sionix.rollback.db`
   (a restauração valida identidade/integridade e nunca sobrescreve destino).
3. Volte o código para a versão anterior, aponte `data/` para o banco restaurado
   (renomeie com o banco atual degradado preservado para diagnóstico).
4. Re-registre comandos se a versão anterior os tiver alterado (passo 2.3) —
   operação remota, com autorização.

## 7. Recuperação de instalação interrompida

- Queda durante migração: a transação desfaz tudo; subir de novo conclui.
- Queda durante `npm ci`: repetir `npm ci --ignore-scripts` (idempotente).
- `data/` com permissões frouxas: a inicialização ajusta para `0700` apenas
  nesse diretório conhecido; se `data/` for symlink, nada é alterado (aviso).
- Banco acima de 256 MiB ou corrompido: o bot recusa subir com diagnóstico —
  restaure do backup (passo 6) em vez de forçar abertura.
