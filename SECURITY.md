# Segurança

Para relatos confidenciais, use os recursos privados do repositório no GitHub, se habilitados (ex.: *Private vulnerability reporting*). Se não estiverem disponíveis, abra uma issue **sem detalhes sensíveis** (sem tokens, IDs de comunidades ou conteúdo de tickets) pedindo contato do mantenedor. Use registros fictícios e descreva o comportamento esperado.

Histórico do repositório: dois arquivos auxiliares de SQLite (`data/sionix.db-wal`/`-shm`) de um banco de testes do projeto foram publicados por engano em 2026-10-25 e removidos posteriormente. Eles foram inspecionados localmente por agregados (Fase 0 da iniciativa de qualidade): continham apenas registros fictícios/de teste do mantenedor, sem credenciais, e-mails ou conteúdo de comunidades reais. Os blobs foram removidos do histórico por reescrita autorizada; objetos inalcançáveis ainda podem existir no GitHub até a expurgo definitivo pelo suporte (pendência registrada internamente como SEC-HIST-01R). Não compartilhe arquivos de banco de dados (`*.db`, `*-wal`, `*-shm`) nem o outbox de auditoria (`audit-outbox.jsonl`) em reportes públicos.

A instalação local padrão usa apenas o intent Guilds. Ative módulos opcionais com os intents correspondentes e conceda permissões isoladas por canal. A equipe de tickets precisa do cargo configurado e da permissão Gerenciar Canais. O dono do ticket também pode fechar o próprio atendimento.

A recuperação de mensagens e a transcrição automática ficam desativadas. Nuke e sanções automáticas por contagem de avisos ficam desativados. Use [Permissões](docs/permissoes.md) para definir a função de cada cargo.

Veja a [revisão da baseline](docs/LEGACY-AUDIT.md) e a [validação local](docs/validacao.md).

O Studio fica desativado por padrão e escuta somente em loopback quando habilitado. Consulte [autenticação](docs/autenticacao.md), [privacidade](docs/privacidade.md) e o [relatório da V2](docs/AUDIT-V2.md). Não inclua credenciais, arquivos SQLite históricos ou transcrições em reportes.
