# SAFE_UPDATE_DESIGN — assistente de atualização (proposta, Fase 2)

> Desenho técnico **sem implementação** nesta etapa. Requisitos do GOV-012
> Etapa F. Nenhum mecanismo de auto-update remoto é proposto.
>
> **Observação de proporcionalidade (pós-V4):** a v1 recomendada é só
> **checklist assistido** — inventário (§3) + backup verificado (§7–8) +
> ensaio em staging (§11) reusando a CLI existente (`npm run data`). A troca
> automática por renomeação (§12–14 automatizados) fica **opcional sob
> demanda real** e **não** é pré-requisito de release estável.

## 1. Princípios (inegociáveis)

1. Nunca sobrescrever a única cópia de dados; nunca promover backup inválido.
2. Nunca tocar modificações do usuário sem mostrar antes (diff/inventário).
3. Parar antes de trocar: processo rodando = aborta (WAL + comandos duplicados).
4. Integridade (SHA-256) ≠ autenticidade (assinatura): o assistente verifica
   checksums do pacote; assinatura de release é decisão separada (Fase 6).
5. Restaurar SQLite **não** desfaz ações no Discord — o relatório final diz isso.
6. Sem rede por padrão (offline; registro de comandos continua explícito/separado).
7. Toda etapa intermediária é resumível/retomável após queda de energia.

## 2. Fluxo proposto (17 etapas → 7 comandos do operador)

| # | Etapa interna | Saída p/ operador |
| --- | --- | --- |
| 1 | Reconhecer instalação (raiz, `package.json` versão, `data/`) | “Instalação encontrada: X, versão Y” ou erro SB-UPDATE-01 |
| 2 | Identificar versão atual × alvo (schema `user_version`, `application_id`) | Matriz legível: de → para, migrações envolvidas |
| 3 | Inventário (tabelas/contagens via `capacityReport`, `.env`/`config.json` presentes s/ ler valores, outbox pendente) | Tabela antes (salva p/ comparação) |
| 4 | Compatibilidade (schema alvo ≥ atual; downgrade recusado c/ explicação; app-id estrangeiro recusado) | OK ou bloqueio fundamentado |
| 5 | Arquivos personalizados (hashes de `src/`+`web/` vs pacote atual quando disponível; lista de arquivos fora do pacote) | “3 arquivos diferem do pristine — serão preservados/revisados” |
| 6 | Processo em execução? (lock/arquivo-pid proposto + tentativa de escrita exclusiva) | “Pare o bot (Ctrl+C)” com instrução por SO |
| 7 | Backup consistente (API online, destino `0600`, fora de `data/`) | Caminho + tamanho |
| 8 | Verificar restauração (restore p/ temporário + `quick_check` + contagens iguais ao inventário) | “Backup verificado” (só então avança) |
| 9 | Validar origem/integridade do pacote (SHA256SUMS ao lado do asset) | OK/divergente → aborta |
| 10 | Preparar em área isolada (`staging/` irmã, nunca sobre a instalação) | — |
| 11 | Ensaio de migração (copiar DB p/ staging, abrir **só a cópia** com o código novo — abrir schema recusado já toca `application_id`/pragmas, `store.js:135-138` —, comparar contagens/invariantes, relatório de órfãos reconciliados) | Relatório de ensaio legível |
| 12 | Plano de alterações (arquivos substituídos × preservados; o que muda no Discord **não** muda ainda) | Diff resumido |
| 13 | Autorização explícita (digitar CONFIRMAR; padrão = não) | — |
| 14 | Troca controlada (renomear instalação atual inteira p/ `backup-inst-<ts>/`, mover staging, preservar `.env`/`data/`/backups/customizados) | — |
| 15 | Validar pós-atualização (`npm ci` se aplicável, build, boot até antes do login c/ dados sintéticos? — só checagens offline: schema v7, integridade, contagens) | Checklist verde/vermelho |
| 16 | (Separado, manual) Registrar comandos — o assistente **não** registra sozinho | Comando exato p/ copiar |
| 17 | Recuperação assistida (rollback = restaurar backup verificado + recolocar `backup-inst-<ts>`) | Botão/procedimento de volta em 1 comando |

Falhas entre etapas: 6, 8 e 11 são os portões duros (processo vivo, backup
não-verificado, ensaio divergente → nada é tocado). Queda em 14: instalação
antiga permanece renomeada e íntegra; retomar = repetir a partir de 12.

## 3. Casos especiais cobertos pelo desenho

- **ZIP manual / SquareCloud commit**: o assistente roda *dentro* da instalação
  após extração isolada; no SquareCloud, o guia manda excluir `data/` do upload
  (`squarecloud.ignore`) — o desenho não resolve upload destrutivo sozinho,
  documenta (§4 instalação).
- **Git checkout**: `git status` limpo/explicável antes; customizações viram
  lista da etapa 5; nunca `git reset --hard` silencioso.
- **Disco cheio**: ensaio mede espaço (Doctor) antes do backup; falha = E-08
  (parcial removido, nada promovido).
- **Schema mais novo que o código** (E-02 v99): recusa na etapa 4 com caminho
  de saída (“atualize o código ou restaure backup mais antigo”).
- **Downgrade**: recusado por desenho; rollback só via restauração do backup
  pré-update verificado (E-10b provou por quê).

## 4. O que NÃO é proposto

Auto-update pela rede, “update em 1 clique” sem ensaio, assinatura de pacote
sem gestão de chaves decidida, qualquer escrita com o bot rodando, e tocar em
`main`/releases (fora de escopo desta etapa).
