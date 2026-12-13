# DATA_STORAGE_SECURITY_REPORT — GOV-SIONIX-014 (Etapas G/H)

## Inventário de proteção (categoria → sensibilidade → controles)

| Categoria | Sensibilidade | Controles efetivos hoje |
| --- | --- | --- |
| `.env` (token, secrets) | Crítica | fora do Git (gitignore); Doctor/support nunca imprimem valores; permissão do arquivo é do operador |
| `sionix.db` | Alta (IDs, motivos, payloads) | dir 0700; arquivo apertado p/ 0600 no boot (POSIX, só o próprio arquivo); lock operacional |
| `-wal`/`-shm` | Alta (mesmo conteúdo) | herdam o dir 0700; arquivos temporários do SQLite |
| Outbox JSONL | Média (IDs + motivo redigido ≤500 chars) | criação 0600; existente frouxo apertado sem seguir symlink; tmp atômico 0600 |
| Backups (operador) | Alta (cópia integral) | destino CLI `wx` 0600; **localização/criptografia são do operador** |
| Lock DB (`.sionix.lock.db`) | Baixa (pid+timestamp) | dentro do dir 0700; conteúdo não é prova de posse |
| Logs de terminal/Studio | Baixa–média | redação central (`redact`) em logger e superfícies novas |
| Support Reports | Baixa (minimizado) | allowlist positiva; gravação `wx` 0600; revisão humana antes de compartilhar |
| Artefatos/tarball | Baixa (sem dados por desenho) | allowlist com aborto p/ `.env*`/DB/WAL/outbox na montagem |

## Permissões (POSIX) — o que foi aplicado

- Diretório de dados `0700` na criação/aperto (histórico, sem seguir symlink).
- Arquivo do banco → `0600` no boot quando frouxo (só ele; nunca recursivo).
- Outbox/backups já nasceram `0600`/`wx` e o outbox existente é apertado.
- **Não** prometemos equivalência ACL/Windows: no Windows vale o controle do
  perfil do usuário (não validado).

## Criptografia em repouso — avaliação (Discord Terms §5c exige esforços razoáveis **que incluem encryption at rest**)

| Requisito | Controle existente | Lacuna | Solução proporcional |
| --- | --- | --- | --- |
| Criptografia em repouso (DB) | Permissões 0700/0600 + dir privado | SQLite grava em texto claro no disco | Volume/disco criptografado **do operador** (LUKS/BitLocker/FileVault/provedor) OU backup criptografado externo; SQLCipher exigiria dependência + migração (decisão do mantenedor, não adotado) |
| Backup criptografado | 0600 no destino | conteúdo em claro onde o operador guarda | `age`/gpg simétrico do operador sobre o arquivo de backup (procedimento, fora do bot) + chave separada do backup |
| Chaves junto ao dado | — proibido por desenho | — | nunca gerar/incorporar chaves no código ou no mesmo volume sem avaliação |
| Declaração | nenhuma alegação de conformidade | — | matriz acima é a posição pública honesta |

**Decisão registrada:** sem criptografia caseira, sem formato proprietário,
sem SQLCipher nesta etapa. Se o contexto do operador exigir cifra no nível
do banco, isso é projeto/decisão nova com autorização própria.

## Modelo de ameaças e limites

- **Não** resistimos a administrador do SO/host que já controla a instalação
  (pode ler memória/arquivos) — nenhum software em processo o faria.
- Symlink/junction de volume: avisado, não seguido para chmod; hardlink do
  banco entre DATA_DIRs escapa do domínio do lock **e** diverge os sidecars
  (`-wal/-shm` próprios por caminho sobre o mesmo inode) — escritas
  concorrentes ficam inseguras. **Não crie hardlink de `sionix.db` entre
  DATA_DIRs.**
- Race verificação→abertura permanece classe de risco para *outras*
  ferramentas (mitigada no Doctor por fingerprint; no runtime pelo lock).
- Relatório de suporte vazado acidentalmente: minimizado por desenho
  (sem token/IDs/conteúdo), mas ainda deve ser revisado antes de compartilhar.


---

## Adendo GOV-SIONIX-016

Confirmado por sonda: hardlink de `sionix.db` entre dois `DATA_DIR`s escapa
do domínio do lock **e** diverge `-wal/-shm` por caminho (escritas
concorrentes inseguras) — consequência agora explícita nos guias
("não crie hardlink entre DATA_DIRs"). `chmod` de `-wal/-shm` para 0600 no
boot cobre o mesmo capítulo de permissões; criptografia segue lacuna do
operador (ver `PRIVACY_REQUIREMENTS_REVIEW.md`).

---

## Adendo GOV-SIONIX-017A

Estratégia decidida e documentada em `ENCRYPTION_INFRASTRUCTURE_REPORT.md`
(SQLite nativo; volume do operador + backup cifrado com chave separada).
O Doctor ganhou o check 7 (Proteção de armazenamento): OK apenas com sinal
dm-crypt verificável; demais casos NÃO VERIFICADA honesto, com sinalização
de outbox fora do DATA_DIR. Novos arquivos de coordenação com baixa
sensibilidade: `.sionix-install-id` (UUID opaco da instalação, 0600) e
`.sionix-outbox-owner` (hash SHA-256 dele no diretório da outbox) — vínculo
de pertencimento contra reuso sequencial (SB-LOCK-004), sem dados pessoais.
Backup criptografado ensaiado com GnuPG (sintético); ver
`ENCRYPTED_BACKUP_VALIDATION_REPORT.md`.
