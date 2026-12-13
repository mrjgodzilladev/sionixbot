# RELEASE_GATE_MATRIX — GOV-SIONIX-012 (critérios de publicação)

Status em 2026-12-12, commit `be8b8e9`. “Gate” = evidência exigida, não
promessa. Nenhum item abaixo autoriza release por si só.

| # | Critério | Status | Evidência/onde |
| --- | --- | --- | --- |
| G-01 | Suíte automatizada verde no commit exato | ✅ | 138/138 (E-01) + Playwright 8/8 |
| G-02 | CI remota verde (push+PR) | ✅ **7c0b26a**: runs 49060865894 (push) + 49060870814 (PR) SUCCESS, matriz 22.18.0/24.0.0/26.13.1 | headSha conferido nos dois eventos |
| G-03 | `npm audit` sem high+ | ✅ | CI + local |
| G-04 | Instalação limpa dev (ci c/ devDeps + build + testes) | ✅ | Pacote 159 arq. revalidado |
| G-05 | Instalação limpa **de produção** (sem devDeps) | ✅ local + versionado (109 payloads c/ `dist/`; tsc ausente; doctor/data-cli/demo OK) | `PRODUCTION_DISTRIBUTION_REPORT.md` |
| G-06 | Matriz Node publicada/valida (22/24/26 por major, pisos testados) | ✅ **local GOV-013** (22.18.0/24.0.0/26.13.1 + patches; engines por faixa) | `NODE_COMPATIBILITY_REPORT.md`; CI remota do diff: NOT_RUN (G-02) |
| G-07 | Persistência documentada por tipo de host (volume/efêmero) | ✅ **local GOV-013** (`DATA_DIR` + guarda + `docs/hospedagem.md`; Docker ensaiado; Discloud segue **não suportada**) | `DATA_DIRECTORY_REPORT.md` |
| G-08 | Migração 2.1.0→release ensaiada c/ contagens | ✅ (motor) | E-02 (evidência arquivada) + suíte; processo assistido = Fase 2 |
| G-09 | Rollback por backup verificado ensaiado | ✅ | E-02 passo 4 (arquivado); downgrade por código = divisor conhecido (E-10b) |
| G-10 | Backup/restore em produção (disco cheio, corrupção) | ✅ mecânica | E-06/E-08 (arquivados); disciplina = Fase 3 |
| G-11 | Cobertura medida (metodologia comparável) | ✅ GOV-013C: **79,6% linhas (3845/4832) · 81,4% funções** (merge V8 corrigido; núcleo anterior 81,9% linhas — sem regressão) | `QA_REPORT.md` (GOV-013C) |
| G-12 | Integração real Discord (INT) executada | ❌ P0-4 | Matriz real: 50 NOT_RUN (10 PASS/40 NOT_RUN são só a contabilidade sintética do QA Engine); autorização específica pendente |
| G-13 | Studio real (OAuth/proxy) validado | ❌ | Demo E2E ✅; real 🧪 (P1-7) |
| G-14 | LICENSE detectável na branch padrão | ❌ gate trivial (P1-12) | E-10 (só na candidata; chega com o merge/release) |
| G-15 | SEC-HIST-01R: purge antes do estável, ou aceite formal (suficiente p/ beta controlado) | ⚠️ P1 | Mantenedor/GitHub Support; blobs = WAL/SHM de teste, sem credenciais (SECURITY.md) |
| G-16 | Procedimento de exclusão do operador publicado **e executável** (manual assistido vale p/ estável; ferramenta própria = Fase 4, sob autorização) | ❌ P0-7 p/ estável | Hoje só diretriz (docs/retencao.md); dever de apagar do Discord Terms §5b |
| G-17 | Knowledge Center (guias essenciais, comandos verificados, links, jornadas, revisão) | ✅ **local GOV-015** (estrutura por nível, referência sincronizada, check-docs limpo, jornadas simuladas, V4 aprovado com ressalvas) | Publicação externa não autorizada nesta etapa |
| G-18 | Artefato c/ checksums (+SBOM) | ⚠️ **versionado local** (`7c0b26a`, dirty=false, SHA `9be1e028…`, SBOM+checksums verificados; **publicação não autorizada** — gate não fecha sem ela) | `GOV-SIONIX-013C.md` |
| G-19 | Auditoria independente da rodada | ✅ GOV-013: V4 **aprovado com ressalvas** (M1–M6 corrigidos) | `GOV-SIONIX-013.md`; re-auditar o diff de release futuro |
| G-20 | Decisão explícita de publicação do mantenedor | ❌ | GOV-012 não a concede |

**Leitura:** Beta = distribuição **controlada e privada** a operadores técnicos nomeados, somente Linux/VPS com disco persistente + Node 26 + build completo, com checklist escrita de backup/persistência e aviso “integração real NOT_RUN”. Download público (Preview) só após P0-1/P0-2/P0-3 + LICENSE na default (G-14). Estável só após integração real (Fase 7), sem waiver. G-15 é higiene pré-estável (P1); G-16 virou **P0-7**
só para o rótulo estável. Sem beta controlável (operadores nomeados), vale
NO-GO até P0-1…P0-3.


---

## Atualização GOV-SIONIX-013 (local, não publicado)

Os estados acima distinguem o **commit público be8b8e9** do **diff local
GOV-013** (compatibilidade Node, DATA_DIR, Doctor, pacote de produção,
Safe Update documentado/ensaiado). Nenhum gate foi facilitado: G-12/G-13
(reais), G-14/G-15/G-16/G-17/G-20 seguem abertos; G-18 permanece ⚠️ até
haver origem versionada e autorização de publicação.


## Pós-consolidação GOV-SIONIX-013C

Commit `7c0b26a` publicado na branch candidata com CI verde nos dois
eventos. Contagem: **12 aprovados** (G-01…G-11, G-19), **2 condicionados**
(G-15, G-18), **6 pendentes** (G-12, G-13, G-14, G-16, G-17, G-20).
Detalhes em `GOV-SIONIX-013C.md` (local).


---

## Atualização GOV-SIONIX-014 (local, não publicado)

G-16 ganha corpo experimental (planejador dry-run + motor sintético
validados), mas **permanece aberto por definição**: procedimento executável
em produção não existe nesta versão (SB-PRIVACY-001). G-02 do diff local:
CI remota NOT_RUN até autorização de push (a verde de `7c0b26a` cobre só
aquele commit). Demais estados inalterados.


## Pós-consolidação GOV-SIONIX-014C

Commit `6918243` publicado na branch candidata com CI verde nos dois
eventos (49066655311 push + 49066659214 PR, matriz completa). Contagem
inalterada: **12 aprovados, 2 condicionados, 6 pendentes** — G-16 segue
aberto (motor experimental sintético ≠ procedimento produtivo), G-18
condicionado (artefato versionado local OK; publicação pendente).
Detalhes em `GOV-SIONIX-014C.md` (local).

## Pós-GOV-SIONIX-015 (local, não publicado)

G-17 aprovado **localmente** (conteúdo pronto para futura publicação estática;
nenhuma publicação foi feita). Contagem: **13 aprovados, 2 condicionados,
5 pendentes** (G-12, G-13, G-14, G-16, G-20). G-02 do diff GOV-015: CI remota
NOT_RUN (sem commit nesta etapa).


## Pós-consolidação GOV-SIONIX-015C

Commit `f207cfd` publicado na branch candidata com CI verde nos dois
eventos (49070436751 push + 49070440966 PR, matriz completa). G-17 aprovado
**sobre a candidata versionada** (documentação verificada, auditoria sem
bloqueadores, commit confirmado); G-02 atualizado para o novo SHA.
Contagem: **13 aprovados, 2 condicionados, 5 pendentes**. Detalhes em
`GOV-SIONIX-015C.md` (local).


## Pós-validação GOV-SIONIX-016 (local, diff não publicado)

O diff local (isolamento, lifecycle, confinamento, docs) foi validado
localmente (suíte 202/202 no host; matriz em containers registrada nos
relatórios da etapa). **G-02 deste diff: NOT_RUN** até autorização de
push; **G-01/G-03/G-05/G-06/G-07/G-19** revalidados localmente sobre o diff
(sem alteração de contagem: 13 aprovados, 2 condicionados, 5 pendentes).
G-16 segue aberto por definição.


## Pós-consolidação GOV-SIONIX-016C

Commit `61cbc8f` publicado na branch candidata com CI verde **com
isolamento obrigatório** nos dois eventos. Contagem inalterada:
**13 aprovados, 2 condicionados, 5 pendentes**. Detalhes em
`GOV-SIONIX-016C.md` (local).

## Atualização GOV-SIONIX-017A (local, diff não publicado)

Sem alteração de critérios formais. Leituras locais do diff:

- **G-01/G-03/G-05/G-06/G-07/G-11/G-19:** revalidados localmente sobre o
  diff (suíte 251; matriz containers; cobertura segregada; auditoria focada
  da rodada — ver `GOV-SIONIX-017A.md`).
- **G-02 deste diff: NOT_RUN** até autorização de consolidação (a CI verde
  de `61cbc8f` cobre só aquele commit).
- **G-16: PARCIAL** — executor implementado e validado com fixtures,
  procedimento publicado nos guias, escopo/impedimentos/backup-externo
  tratados; **não** encerrado: falta versão consolidada/distribuída e
  decisão do mantenedor (procedimento "publicado e executável" só se
  completa sobre a distribuição).
- Criptografia tem matriz complementar em `RELEASE_REQUIREMENTS_REPORT.md`
  (proteção efetiva por instalação continua exigindo demonstração).
- Contagem local: **13 aprovados, 3 condicionados (G-15, G-16, G-18),
  4 pendentes (G-12, G-13, G-14, G-20)** — G-16 migra de pendente para
  condicionado-parcial sem inflar aprovados.

## Atualização GOV-SIONIX-017AC — reconciliação por camada (pré-commit)

Camadas separadas (V4-017A-05): **(1)** commit publicado `61cbc8f` — CI
verde histórica (runs 49074265599/49074268492); **(2)** diff GOV-017A local
— validado localmente; **(3)** diff GOV-017AC final — suíte de 270 testes
(host 269 PASS + 1 skip `age`; containers 22.18.0/22.24.0/24.0.0/24.24.0
258 PASS + 12 skips de ambiente nomeados);
**(4)** novo commit + CI do SHA efetivo — pendentes até o push autorizado;
**(5)** distribuição versionada de árvore limpa — gerada após o commit;
**(6)** requisitos produtivos por instalação (infra criptografada, política
da aplicação, contato, SEC-HIST-01R) — abertos por desenho.

- **G-02 deste diff: NOT_RUN** (a aprovação histórica de `61cbc8f` não se
  transporta para a working tree).
- **G-16:** implementação + validação sintética + procedimento documentado
  cumpridos localmente; o encerramento formal exige a camada (4)+(5)
  (executor versionado e distribuído na candidata) — até lá, **parcial**.
- Contagem pré-commit inalterada: **13 aprovados, 3 condicionados
  (G-15, G-16, G-18), 4 pendentes (G-12, G-13, G-14, G-20)**.
