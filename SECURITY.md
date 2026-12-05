# Segurança

Envie descobertas que envolvam dados de comunidades ou permissões pelo canal privado do mantenedor no GitHub, se habilitado. Use registros fictícios e descreva o comportamento esperado. Evite publicar tokens, IDs de comunidades ou conteúdo de tickets.

O histórico Git anterior contém arquivos auxiliares SQLite. Eles foram removidos do checkout antes desta mudança. A inspeção foi feita por nome. A revisão de exposição histórica dos registros cabe ao mantenedor.

A instalação local padrão usa apenas o intent Guilds. Ative módulos opcionais com os intents correspondentes e conceda permissões isoladas por canal. A equipe de tickets precisa do cargo configurado e da permissão Gerenciar Canais. O dono do ticket também pode fechar o próprio atendimento.

A recuperação de mensagens e a transcrição automática ficam desativadas. Nuke e sanções automáticas por contagem de avisos ficam desativados. Use [Permissões](docs/permissoes.md) para definir a função de cada cargo.

Veja a [revisão da baseline](docs/LEGACY-AUDIT.md) e a [validação local](docs/validacao.md).

O Studio fica desativado por padrão e escuta somente em loopback quando habilitado. Consulte [autenticação](docs/autenticacao.md), [privacidade](docs/privacidade.md) e o [relatório da V2](docs/AUDIT-V2.md). Não inclua credenciais, arquivos SQLite históricos ou transcrições em reportes.
