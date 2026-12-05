# Revisão da baseline 2.1.0

Baseline local `19f21c3632e8c6418ae4b1c70b06d5839c8437a5`. A inspeção cobriu código, scripts, a árvore de dependências e nomes de arquivos no histórico. A validação da baseline ficou restrita à sintaxe e instalação sem scripts. O binding SQLite legado não carregou e nenhuma sessão Discord foi iniciada.

| ID | Comportamento legado observado | Alteração |
| --- | --- | --- |
| SB-01 | Botão de cargo consumia diretamente o ID do componente | Registro por servidor/canal/mensagem e revalidação do alvo |
| SB-02 | Clique em canal com ticket iniciava fechamento sem verificação da equipe/dono | Política explícita e bloqueio contra fechamento concorrente |
| SB-03 | Lembrete apagado antes do resultado da DM | Estado durável e confirmação antes de concluir |
| SB-04 | Tempban ignorava falha e podia desfazer uma sanção posterior | Tarefa persistente, verificação de marca e tratamento de erro |
| SB-05 | Configuração compartilhada | Configuração SQLite por servidor e importação explícita |
| SB-06 | Schema iniciado sem número de versão | Migrações versionadas em transações e backup |
| SB-07 | Apenas SIGINT e exceções fatais ignoradas | SIGINT/SIGTERM, drenagem e código de saída por falha |
| SB-08 | Busca por mensagem/canal sem guild em vários módulos | Predicados de identidade explícitos |

A busca histórica por padrões comuns de tokens e chaves não encontrou ocorrências em arquivos de texto examinados. Arquivos WAL e SHM apareceram por nome em revisões anteriores. O conteúdo deles e credenciais privadas ficaram fora da inspeção.

O npm encontrou GHSA-37g9-w4hg-h9qr em `ws` 8.22.0. A atualização para 8.23.1 preservou a faixa da dependência pai. [Aviso do GitHub](https://github.com/advisories/GHSA-37g9-w4hg-h9qr)
