# RELEASE_GATE_MATRIX — GOV-SIONIX-012 (critérios de publicação)

Status em 2026-12-12, commit `be8b8e9`. “Gate” = evidência exigida, não
promessa. Nenhum item abaixo autoriza release por si só.

| # | Critério | Status | Evidência/onde |
| --- | --- | --- | --- |
| G-01 | Suíte automatizada verde no commit exato | ✅ | 138/138 (E-01) + Playwright 8/8 |
| G-02 | CI remota verde (push+PR) | ✅ **no commit público**; ❌ para o diff GOV-013 (não publicado — matriz CI só preparada localmente) | runs 49051972071/49051977200 (be8b8e9) |
| G-03 | `npm audit` sem high+ | ✅ | CI + local |
| G-04 | Instalação limpa dev (ci c/ devDeps + build + testes) | ✅ | Pacote 159 arq. revalidado |
| G-05 | Instalação limpa **de produção** (sem devDeps) | ✅ **local GOV-013** (103 payloads c/ `dist/`; tsc ausente; doctor/data-cli/demo OK) | `PRODUCTION_DISTRIBUTION_REPORT.md`; origem ainda não versionada (ver G-18) |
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
| G-17 | Knowledge Center mínimo (instalar/host/update/backup/desinstalar) | ❌ | Fase 5 (acervo atual parcial) |
| G-18 | Artefato c/ checksums (+SBOM) | ⚠️ **local experimental** (SHA256SUMS+SBOM gerados e verificados; **sem origem versionada** — não fecha o gate) | `PRODUCTION_DISTRIBUTION_REPORT.md` |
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
