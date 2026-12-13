# DOCTOR_DESIGN — diagnóstico offline reutilizando o que já existe (Etapa E)

> Proposta de desenho (Fase 1), **sem implementação** nesta etapa.
> Regra: reaproveitar superfícies existentes antes de criar ferramenta nova.

## 1. O que já existe (inventário honesto)

| Superfície | Onde | Limite atual |
| --- | --- | --- |
| `/status` (capacidade = tamanho/contagens; integridade = órfãos) | No Discord, escopado por guild; **global só p/ `STUDIO_OPERATOR_ID`** | Exige bot no ar + ser admin/operador; iniciante travado não alcança |
| `/setup`, `/config ver` | No Discord | Só leitura de settings; não diagnostica boot/DB |
| `npm run data -- report` | CLI offline (capacityReport read-only) | Funciona até c/ schema novo (E-02); sem checks de ambiente |
| `copyDatabase/restoreDatabase` (identidade+integridade) | CLI offline | Ótimo portão; mensagens cruas do SQLite em EN (E-08) |
| Studio Observabilidade | HTTP loopback opcional | Exige OAuth/config; demo não diagnostica instalação real |
| Logger com redação | `src/core/logger.js`+`redact` | Existe; boot engole causa no login (`index.js:90`) |

## 2. Proposta: `npm run doctor` (offline, somente leitura, sem segredos)

Comando novo **fino** (convenção do projeto é `npm run …`; não há `bin`
instalável), orquestrando as peças acima — nenhuma lógica de negócio nova.
Saída: texto PT-BR p/ terminal + `--json` p/ suporte anexar.

Checks do MVP (1–6; cada um c/ código estável `SB-DIAG-nn`, severidade, e
“o que fazer”):

1. **Runtime**: versão do Node (faixa suportada × instalada; avisa o cliff
   22/24 do alias `Database` até o shim existir), npm presente, arquitetura.
2. **Dependências**: `node_modules` presente/íntegro (`npm ls` leve quando
   disponível), `dist/` presente e mais novo que `src/` crítico.
3. **Configuração**: `.env` existe; chaves obrigatórias presentes (valores
   **nunca** impressos); formato de IDs (`^\d{17,20}$`); token ≠ placeholder.
4. **Dados**: `data/` existe/ gravável; symlink? (avisa, E-05); permissões do
   diretório **e do arquivo do DB** (0600 ideal); espaço livre estimado.
5. **Banco**: pré-checagem **read-only antes de qualquer abertura RW**
   (motivo: `createStore` regrava pragmas/`application_id` antes de checar
   `user_version` — ver UPDATE_AND_MIGRATION_AUDIT §4); depois, `quick_check`,
   `application_id`, capacidade (reusa `capacityReport`). A integridade
   (`getIntegrityReport`) hoje é closure sobre conexão RW que migra: o MVP
   exige **extrair** um helper read-only (refatoração pequena e testável),
   não "reusar direto".
6. **Porta do Studio** (se `ENABLE_STUDIO=1`): livre/ocupada, origem loopback.
   (Futuros, fora do MVP: lock de instância — depende da Fase 3; idade do
   último backup — depende de existir convenção de pasta, hoje inexistente.)

Invariantes: nunca escreve, nunca conecta ao Discord, nunca imprime token/
segredo/conteúdo (redação do logger reutilizada), exit code ≠0 só em erro
grave, e cada achado aponta p/ a seção do Knowledge Center correspondente.

## 3. Reuso × novo (custo mínimo)

- Reusa: `capacityReport`, lógica de identidade do backup, `redact`,
  validadores de ID/settings existentes. Novo: só orquestração + textos.
- O `/status` passa a poder mostrar “rode `npm run doctor`” quando o bot sobe
  mas algo está degradado (decisão de produto da Fase 1).
- Support Report (Etapa N) = saída `--json` do Doctor + versão/OS, revisável
  antes de anexar — um artefato só, sem segunda ferramenta.

## 4. Critérios de aceitação (p/ quando for implementado)

Doctor acerta os cenários E-03 (prod sem build), E-04 (sem token), E-06
(RO/corrompido), E-09 (Node 24) com textos acionáveis, sem vazar segredo —
testados contra fixtures em diretórios temporários, como os ensaios desta etapa.
