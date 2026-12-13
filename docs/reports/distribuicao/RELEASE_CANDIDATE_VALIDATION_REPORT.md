# RELEASE_CANDIDATE_VALIDATION_REPORT — GOV-016 Onda 5 (jornadas integradas)

Ambiente: host Linux + containers Podman descartáveis, dados 100% sintéticos,
sem Discord real (passos dependentes de presença real = NOT_RUN por desenho).

| Jornada | Resultado | Evidência |
| --- | --- | --- |
| JI-01 Instalação limpa (código-fonte) | PASS | `npm ci`+build+suíte em containers 22.18/24.0 (prep com rede × execução isolada) |
| JI-02 Pacote de produção | PASS | Extração: checksums 0 divergências, `--omit=dev` sem tsc, doctor/support/planner OK, demo 200, boot sem token recusa pré-rede |
| JI-03 Migração 2.1.0 | PASS | Fixture DDL exato da legada → backup CLI nova → migração em cópia → contagens iguais → restore v0 |
| JI-04 Atualização incremental | PASS (suíte) | Matrizes de migração/versionamento existentes + DATA_DIR nos dois modos |
| JI-05 Docker | PASS | Build multi-stage, usuário node, volume persiste entre recriações; dois containers disputando = segundo recusado; volumes independentes coexistem |
| JI-06 Mudança de hospedagem (simulada local) | PASS simulado | Banco copiado p/ novo DATA_DIR: doctor lê (AVISO sem lock), warn preservado, boot offline OK no destino. Nenhuma hospedagem real tocada |
| JI-07 Instalação personalizada | PASS documental / NOT_RUN merge real | Procedimento de inventário existe; merge de fork não executado (sem alvo real) |
| JI-08 Comunidade/módulos (QA Engine) | PASS sintético | Suíte + simulador/contratos; integração real NOT_RUN |
| JI-09 Empresa/agência (2 instalações) | PASS isolado | DATA_DIRs independentes, mesmo usuário em guilds distintas preservado nos testes de privacidade/lock |
| JI-10 Incidente de armazenamento | PASS | Corrompido/ro/disco-cheio/volume-vazio executados em fixtures; restore só p/ arquivo novo verificado |
| JI-11 Incidente de conectividade | PASS (netns) | Boot falha rápido sem rede; login pendente ocioso; SIGTERM limitado; recuperação pós-falha por probe de lock |
| JI-12 Transferência/desinstalação (simuladas) | PASS simulado | Shutdown limpo libera lock; destino abre o mesmo banco; remoção simulada só em cópias descartáveis |

## Falhas operacionais revalidadas (amostra direcionada)

Runtime incompatível (recusa SB-RUNTIME-001 em 25.x/22.17), lock ocupado
(SB-LOCK-001), lock corrompido (SB-LOCK-002), DATA_DIR vazio/guarda,
banco corrompido, schema futuro, disco cheio em backup (tmpfs: recusa +
parcial removido), config legada malformada, executor de privacidade
confinado, Doctor sob escritor vivo (BLOQUEADO), suporte com destinos
inválidos — todos com integridade preservada conferida por contagens/hash,
não só por mensagem.

## O que permanece NOT_RUN por desenho

Integração real Discord (qualquer cenário), OAuth real do Studio, deploy em
hospedagens reais, Windows/macOS/ARM64, filesystem de rede, resistência
além de 5 min. Nada disso é promovido a PASS por analogia.
