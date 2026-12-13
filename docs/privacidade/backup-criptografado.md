# Backup criptografado

Um backup do SionixBot é uma cópia integral dos dados operacionais
(incluindo dados pessoais). Guardá-lo **em claro** fora do volume protegido
anula parte da proteção do banco ativo. O procedimento abaixo cifra o
arquivo de backup com ferramenta consolidada externa (`age` preferencialmente,
ou GnuPG simétrico) — o bot não gera chaves nem cifra nada sozinho.

## Procedimento

1. **Backup consistente** (nunca copie o `.db`/WAL à mão):

   ```bash
   npm run data -- backup <origem> <destino-privado>/sionix-backup.db
   ```

   O destino recusa escrita sobre arquivo existente (preserva cópias
   anteriores) e sai 0600. Guarde-o em diretório restrito ao operador —
   nunca em `/tmp` compartilhado nem na pasta pública do projeto.

2. **Cifrar para um destinatário explícito** (chave pública `age`, gerada e
   guardada separadamente — ver gestão de chaves abaixo). O `age` recusa
   destino existente quando você remove o `-o` implícito; confira antes:

   ```bash
   test ! -e <destino>/sionix-backup.db.age
   age -r age1:<sua-chave-pública> -o <destino>/sionix-backup.db.age <destino-privado>/sionix-backup.db
   sha256sum <destino>/sionix-backup.db.age > <destino>/sionix-backup.db.age.sha256
   ```

   Alternativa equivalente com GnuPG simétrico (passphrase solicitada
   interativamente; nunca passe segredos por argumento de linha de comando
   em host compartilhado):

   ```bash
   gpg --symmetric --cipher-algo AES256 -o <destino>/sionix-backup.db.gpg <destino-privado>/sionix-backup.db
   ```

3. **Verificar de imediato**: decifre para um arquivo **novo**, confira
   `quick_check` e contagens, e só então considere o ciclo completo:

   ```bash
   age -d -i <arquivo-de-chave-identidade> -o <teste>/restaurado.db <destino>/sionix-backup.db.age
   npm run data -- report <teste>/restaurado.db
   ```

   Teste de restauração periódico (mensal, conforme a política) segue
   obrigatório: backup não testado é hipótese, não recuperação.

4. **Limpar o claro intermediário** somente se você criou uma cópia
   temporária desnecessária: remova apenas artefatos seus, com o bot
   parado quando aplicável, e registre o ciclo de vida. Apagar arquivo
   não promete apagamento físico irrecuperável no disco — por isso o
   ideal é **nunca** criar o claro fora do volume já protegido.

## Gestão de chaves (separada dos dados)

- Gere a chave em um ambiente seu, proteja a **identidade** (chave privada)
  com restrição de acesso equivalente à de um segredo: nunca no mesmo
  backup, nunca no repositório, nunca em screenshots/documentação.
- A chave pública pode ficar em notas operacionais; ela não decifra nada.
- Rotacione ao trocar de administrador, ao suspeitar de exposição ou no
  prazo do seu processo; recrie backups sob a nova chave. **Perder a chave
  é perder os backups**: mantenha uma cópia de recuperação da identidade
  em local offline protegido, testada.
- Backups antigos já excluídos por solicitação de titular permanecem
  válidos até sua rotação expirar: ao restaurar qualquer cópia, replaneje
  e reaplique as exclusões determinadas (ver
  [exclusão administrativa](./exclusao-administrativa.md)).

## O que isto não resolve

Cifrar o backup não cifra o banco ativo, o WAL, a outbox ou snapshots do
provedor — cada superfície precisa do seu próprio controle (ver
[criptografia de infraestrutura](../seguranca/criptografia-infraestrutura.md)).
E cifrado ou não, backup continua sendo dado pessoal: retenção, acesso e
descarte seguem a sua política.
