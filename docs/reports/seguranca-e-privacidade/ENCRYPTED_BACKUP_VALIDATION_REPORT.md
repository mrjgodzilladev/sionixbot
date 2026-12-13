# ENCRYPTED_BACKUP_VALIDATION_REPORT — GOV-SIONIX-017A (Seção 9)

Procedimento reproduzível em `docs/privacidade/backup-criptografado.md`
(backup consistente → destino privado → cifra com ferramenta consolidada
→ verificação por restore de teste → descarte do claro intermediário só de
artefatos próprios). Nenhuma solução criptográfica própria; nenhuma
dependência residente no bot; nenhuma chave produtiva gerada nesta etapa.

## Validação sintética executada (`test/encrypted-backup.test.js`, 5 testes)

Ambiente: fixtures sintéticas em `tmpdir` próprio; backup via API oficial
(`copyDatabase`, destino `wx` 0600); cifra/decifra com **GnuPG simétrico**
(AES256 padrão do GnuPG moderno) e passphrase sintética de teste em arquivo
0600 temporário removido ao fim. Resultados:

| Cenário | Resultado |
| --- | --- |
| Backup íntegro → cifrar → decifrar p/ arquivo novo → `quick_check ok` + contagens | **PASS** (round-trip; ciphertext sem marcador em claro do conteúdo) |
| Passphrase incorreta | **FAIL esperado** (decifra recusada, exit ≠ 0) |
| Arquivo adulterado (byte invertido) | **FAIL esperado** (autenticação do formato) |
| Arquivo truncado (~50%) | **FAIL esperado** |
| Destino existente (guarda `wx` do procedimento) | **RECUSADO**; cópia válida anterior com hash intacto |
| Falha de escrita (`/dev/full`, ENOSPC simulado) | **FAIL** sem sobrescrever origem/backups válidos |
| Origem após todo o fluxo | hash intacto em todos os cenários |
| Artefato de backup | criado `wx` 0600 |
| **`age`** (caminho preferencial documentado) | **NOT_RUN** neste host (binário ausente) — ensaio roda automaticamente se `age`/`age-keygen` estiverem instalados |
| Interrupção de processo durante a cifra | **NOT_RUN** explícito (truncado cobre artefato incompleto; kill no meio não foi ensaiado) |

## Gestão de chaves (documentada no guia; nada gerado aqui)

Geração em ambiente do operador, identidade privada protegida como segredo
em local **separado** dos backups (nunca no mesmo artefato/repositório/
screenshot), pública pode ser anotada; rotação ao trocar administrador ou
suspeitar de exposição com recifra dos vigentes; perda da chave = perda dos
backups (cópia de recuperação offline testada); revogação = nova chave +
recifra. Comandos nunca recebem segredo por argumento em host compartilhado
na alternativa GnuPG interativa documentada.

## Classificação honesta (§9.6)

- **Procedimento documentado:** sim (guia + este relatório).
- **Procedimento ensaiado:** sim para GnuPG simétrico (sintético); **não**
  para `age` neste host (NOT_RUN declarado).
- **Infraestrutura real verificada:** não (nenhum backup real tocado).
- **Requisito produtivo aberto:** cada instalação futura deve cifrar e
  testar restauração de fato; a capa do produto não cifra por si só.
