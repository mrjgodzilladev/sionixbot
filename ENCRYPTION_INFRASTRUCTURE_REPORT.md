# ENCRYPTION_INFRASTRUCTURE_REPORT — GOV-SIONIX-017A (Onda 2)

> Decisão do mantenedor (017A §1): **preservar SQLite nativo** e adotar
> criptografia **verificável de infraestrutura e backups**. Sem SQLCipher,
> sem criptografia própria, sem dependência nova. Este relatório define a
> estratégia e o que foi efetivamente verificado — documentação não é
> comprovação de que uma instalação real esteja cifrada.

## 1. Modelo de ameaças (o que a camada protege — e o que não protege)

| Ameaça | Protegida por volume criptografado + permissões? |
| --- | --- |
| Roubo/perda de disco, mídia descartada, cópia de volume desligado | **Sim** (núcleo do controle), se chaves separadas |
| Snapshot de armazenamento/backup perdido (fora do volume vivo) | Só se a cópia também estiver cifrada (backup separado, §9) |
| Acesso indevido ao FS por outro usuário do sistema | Parcialmente (permissões 0700/0600 barram; cifra ajuda se o atacante só obtém a mídia) |
| Administrador do host / processo comprometido / acesso à memória | **Não** — nenhum controle em repouso resolve; limitação declarada |

Permissões POSIX (0700/0600) **não** equivalem a criptografia: são defesa
adicional contra leitura casual no sistema vivo, registradas como tal.

## 2. Domínio protegido (inventário confirmado no código)

| Superfície | Caminho efetivo | Conteúdo | Controle de produto | Controle de infraestrutura exigido |
| --- | --- | --- | --- | --- |
| Banco | `<DATA_DIR>/sionix.db` | IDs, motivos, payloads | dir 0700, arquivo 0600 no boot, lock operacional | Volume criptografado cobrindo o `DATA_DIR` |
| WAL/SHM | `sionix.db-wal/-shm` | Mesmo conteúdo do banco | herdam o dir 0700; 0600 best-effort no boot | Idem (mesmo volume) |
| Outbox | `<DATA_DIR>/audit-outbox.jsonl` ou `AUDIT_OUTBOX_PATH` | Auditoria pendente (motivo minimizado) | criação 0600, teto 5 MiB, guarda de exclusividade + identidade (SB-LOCK-004) | Se externa: **volume próprio protegido** (check 7 do Doctor sinaliza) |
| Quarentena | `audit-outbox.jsonl.bad` | Linhas malformadas | mesmo arquivo 0600 | Idem outbox |
| Backups | onde o operador guarda (`npm run data -- backup`) | Cópia integral | destino `wx` 0600, integridade verificada | **Backup criptografado** (age/GnuPG) + chave separada |
| Restore/migração | destino escolhido pelo operador | Cópia integral | recusa symlink/existente/lock-db; identidade por era | Mesmo volume protegido do destino |
| `.env` / secrets | raiz da instalação | Token, client secrets | fora do Git; Doctor nunca imprime valores | Permissão restritiva + cofre/env do provedor |
| Identidade/marcadores | `.sionix-install-id`, `.sionix-outbox-owner` | UUID opaco / seu hash (sem dado pessoal) | 0600 | Mesmo volume do respectivo domínio |
| Lock operacional | `.sionix.lock.db` | Coordenação (pid/instante descartáveis) | dir 0700 | — (baixa sensibilidade) |
| Logs | stdout do host | Redigidos centralmente | `redact` com teto seguro | Política de rotação/acesso do host |
| Support Reports / recibos | gerados sob demanda | Minimizado por allowlist | `wx` 0600, revisão humana | Guardar como registro administrativo protegido |
| Swap/hibernação/core dumps/snapshots do provedor | fora do produto | fragmentos possíveis | — | **Decisão do operador** (cifra do provedor, swap cifrado, cobertura de snapshot) — não presumir |

## 3. Estratégias suportáveis por ambiente

Guia operacional completo em `docs/seguranca/criptografia-infraestrutura.md`.
Síntese verificável: Linux = LUKS/dm-crypt no volume do `DATA_DIR`; VPS =
garantia pública do provedor **ou** volume do operador (snapshots inclusos);
Docker/Podman = proteção do armazenamento subjacente (volume nomeado **não**
é criptografado por si só); Windows = BitLocker nos caminhos usados; macOS
= FileVault. SquareCloud e congêneres só contam com garantia pública
comprovável para a instalação concreta — nenhuma plataforma é promovida a
oficialmente suportada sem ensaio (nenhum ensaio de hospedagem gerenciada
foi executado nesta etapa: **NOT_RUN**).

## 4. Verificação (Doctor check 7)

`npm run doctor` ganhou o check **7 — Proteção de armazenamento**:

- resolve o mount do `DATA_DIR` real via `/proc/mounts` (maior prefixo);
- **OK** somente com sinal verificável forte: dispositivo `/dev/mapper/*crypt*`
  cobrindo o diretório (dm-crypt/LUKS) — ainda assim o detalhe manda
  confirmar escopo/chaves no host e não prova cópias fora do volume;
- **AVISO (NÃO VERIFICADA)** nos demais casos, incluindo `/dev/mapper` sem
  indicação de cifra, filesystems comuns e ambientes sem `/proc/mounts` —
  ausência de evidência explicitamente **não** é evidência de ausência;
- sinaliza outbox configurada fora do `DATA_DIR` como domínio separado;
- nunca introduz selo por variável (`ENCRYPTION=true` não existe) e o
  Support Report continua incluindo apenas status do Doctor (sem caminhos
  novos do check 7 além dos já abreviados por `disp()`).

**Evidência executada nesta etapa:** Doctor no host de desenvolvimento
(btrfs em `/home`, sem sinal dm-crypt) → check 7 **AVISO/NÃO VERIFICADA**,
comportamento correto e reproduzido; suíte `test/doctor.test.js` (7 checks,
shape estável) verde. **Limitação:** o ramo OK (volume dm-crypt real) é
`NOT_RUN` — nenhum dispositivo criptografado descartável estava disponível
sem privilégios no host; criar/ativar LUKS em dispositivo real está fora da
autorização (§4/§8.7).

## 5. Estados aplicáveis e conclusão honesta

Estados adotados (§8.5): VERIFICADA NO ESCOPO · DECLARADA PELO OPERADOR ·
EVIDÊNCIA DO PROVEDOR REVISADA · NÃO VERIFICADA · NÃO CONFIGURADA ·
INCONCLUSIVA · NÃO APLICÁVEL AO ENSAIO SINTÉTICO.

- **Estratégia definida e documentada; SQLite nativo preservado.**
- **Verificação implementada e exercitada no ramo NÃO VERIFICADA.**
- **Proteção produtiva de qualquer instalação real: pendente de evidência**
  (nenhuma instalação foi migrada/verificada — migração criptográfica de
  instalações reais está fora da autorização desta etapa).
- Banco ativo e backups têm controles **separados** (volume vs. cifra de
  arquivo): cifrar backup não substitui cifrar o banco vivo, nem o inverso.
