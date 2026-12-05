# Migração e recuperação

1. Pare o bot legado e preserve um backup privado dos arquivos de configuração e SQLite.
2. Em um checkout novo, instale pelo lockfile. Copie o banco legado e seus arquivos auxiliares apenas se eles pertencerem ao mesmo estado do banco após parada consistente. Prefira um snapshot produzido pela API de backup.
3. Se você confirmar a comunidade de origem de `config.json`, defina seu ID em `GUILD_ID` e `IMPORT_LEGACY_CONFIG=1` para uma inicialização. A importação só cria a configuração se ela ainda não existir para esse servidor. Em seguida, volte para `IMPORT_LEGACY_CONFIG=0`.
4. Se a origem for incerta, deixe a importação desabilitada. Use `/setup` em cada servidor. Canais e cargos específicos devem ser selecionados novamente. Recrie painéis de cargos antigos.
5. Lembretes e sorteios legados com guild explícita entram na fila. Tempbans antigos ficam registrados na tabela legada para revisão manual, pois eles não trazem uma marca verificável do ban ativo. Auto-lockdown, cargos automáticos e transcrições antigas não são aplicados.

## Backup e restauração

```bash
mkdir -p -m 700 backups
npm run data -- backup data/sionix.db backups/sionix-antes-da-atualizacao.db
npm run data -- restore backups/sionix-antes-da-atualizacao.db backups/sionix-verificado.db
```

O comando restaura em um arquivo novo e valida a cópia. Pare o processo antes da troca. Preserve o conjunto anterior do banco e seus auxiliares em uma pasta separada para investigação. Mova a cópia validada para `data/sionix.db` com o bot parado. Se o banco estiver ilegível, mantenha a instalação fora do ar até restaurar um backup conhecido. Para voltar à 2.1.0, use o backup anterior à migração.

## Migração local para Studio V2

Pare os escritores e faça backup pelos comandos de dados antes da primeira inicialização. A migração incrementa o schema para gravar revisões de configuração e aprovações de painéis. Recrie os painéis legados após revisar o cargo. Tempbans agendados compatíveis passam à revisão manual. Para voltar ao software anterior, restaure um backup compatível com ele em arquivo novo, seguindo o procedimento offline acima. Revise exclusões efetuadas após o backup antes de retomar a operação.
