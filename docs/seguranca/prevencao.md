# Segurança preventiva

## Credenciais

- O token do bot e o client secret do Studio ficam **só** no `.env` privado (permissão restrita) ou no cofre da hospedagem. Nunca em issue, print, commit ou chat.
- Vazou ou trocou de operador? Resete no Portal **antes** de investigar (passos no [guia de incidentes](./incidentes-e-resposta.md)).

## Permissões mínimas

- Dê ao bot só o que cada módulo usa (tabela em [Permissões](../permissoes.md)). *Administrator* genérico está proibido como atalho: ele transforma qualquer erro em dano amplo.
- Mantenha o cargo do bot **acima** apenas dos cargos que ele precisa moderar.
- Intents privilegiadas (conteúdo de mensagens, membros) só com a funcionalidade correspondente ligada — menos dados coletados é menos superfície.

## Dados e backups

- Banco, WAL/SHM, outbox e backups são tratados como informações administrativas: diretório `0700`, arquivos `0600`, cópias **fora** da hospedagem principal.
- Permissões não são criptografia: para dados em repouso, a camada é a criptografia de disco/volume **da sua infraestrutura** (ou backup cifrado por ferramenta sua) — o SionixBot não inclui SQLCipher nem cifra própria. Veja a matriz em `DATA_STORAGE_SECURITY_REPORT.md` (raiz do repositório).
- Antes de compartilhar qualquer arquivo, pergunte: “isto contém token, banco, backups ou dados de usuários?” Se sim, não compartilhe — gere um Support Report revisado em vez disso.

## Dependências e downloads

- Instale só dos canais oficiais do projeto; confira o `SHA256SUMS` do pacote (`sha256sum -c`). Hash prova correspondência com o artefato publicado, não autoria por si só (assinatura é decisão futura registrada).
- Mantenha o lockfile (`package-lock.json`) na instalação: é ele que fixa as versões. Ignorar o lock troca qualidade verificada por “a última versão que o registro serviu”.

## Isolamento entre instalações

- Uma instalação por cliente/conjunto de dados: processo, `DATA_DIR`, outbox e credenciais próprios. Não compartilhe outbox nem banco entre instalações.
- O Studio (quando ligado) escuta em loopback; exposição remota só via proxy https com os cuidados do [manual do Studio](../studio/manual.md).
