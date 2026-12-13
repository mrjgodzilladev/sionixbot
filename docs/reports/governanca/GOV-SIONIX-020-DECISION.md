# GOV-SIONIX-020 — Decisão formal do mantenedor

**Data:** 2026-12-13  
**Canal autorizado:** Beta público / Preview  
**Versão pretendida:** 3.0.0  
**Issue de registro:** https://github.com/mrjgodzilladev/sionixbot/issues/4  
**Base de decisão:** main `8b7d49a49b0ed3870d34c259ec1f15d0a81d09b2`

## 1. Decisão

O mantenedor aprovou explicitamente a **alternativa B**: aceitar o risco residual SEC-HIST-01R para permitir a preparação e eventual publicação do SionixBot 3.0.0 como **Beta público / Preview**.

Esta decisão **não** autoriza chamar a versão de estável e não elimina os requisitos técnicos de Preview.

A tag `v3.0.0` e a GitHub Release estão autorizadas somente depois que todos os requisitos aplicáveis estiverem comprovados no commit exato da publicação.

## 2. Risco aceito e limites

Em 2026-10-25, dois arquivos auxiliares de um banco SQLite de testes (`data/sionix.db-wal` e `data/sionix.db-shm`) foram publicados por engano. Eles foram removidos do histórico visível por reescrita autorizada. A inspeção local registrada não identificou credenciais nem dados reais.

Objetos Git inalcançáveis ainda podem permanecer no armazenamento do GitHub até eventual expurgo pelo GitHub Support.

O aceite:
- vale somente para Beta público / Preview 3.0.0;
- não declara que o purge foi executado;
- não substitui a resposta do GitHub Support;
- não cobre uma futura versão estável;
- reconhece que clones e forks antigos podem conservar os objetos históricos.

O purge continua como ação residual OPEN e pré-requisito para Stable.

## 3. Escopo funcional autorizado

- **INT-01:** permanece PARTIAL. A integração real integral não será anunciada como validada.
- **G-12:** integração real integral adiada; não bloqueia o Preview desde que as limitações sejam destacadas e os testes disponíveis sejam descritos honestamente.
- **Studio / G-13:** adiado, desabilitado e fora do escopo funcional suportado da 3.0.0 até OAuth próprio e validação real.
- **Stable:** não autorizado por esta decisão.

## 4. Requisitos que continuam obrigatórios antes da publicação

1. **P0-1:** asset de usuário com `dist/` pré-compilado; em instalação limpa, `npm ci --omit=dev` e `node dist/index.js` devem chegar à checagem de token sem depender de TypeScript/devDependencies, em Linux e Alpine.
2. **P0-2:** compatibilidade demonstrada nas faixas de Node.js declaradas, com CI verde no commit/tag exato.
3. **P0-3:** persistência demonstrada com volume nomeado após recriação do container e instruções claras para evitar disco efêmero.
4. **G-14:** licença MIT presente na branch padrão.
5. **G-18:** artefato de produção, `SHA256SUMS` e SBOM publicados e verificados; checksums devem corresponder aos assets efetivamente anexados.
6. Notas de lançamento devem identificar claramente o canal como **Beta público / Preview**, explicar limitações e não prometer integração real completa nem Studio funcional.
7. CI verde no commit/tag final.
8. Nenhum segredo ou dado real no pacote.
9. A auditoria final deve confirmar que o pacote publicado corresponde exatamente à origem aprovada.

## 5. Estado verificado nesta abertura da GOV-020

- Repositório público e branch padrão `main`.
- Commit base: `8b7d49a49b0ed3870d34c259ec1f15d0a81d09b2`.
- LICENSE MIT presente na main.
- CI do commit base: run 49169400503 SUCCESS; run 49170271200 SUCCESS.
- `RELEASE_GATE_MATRIX.md` e documentos históricos ainda contêm critérios anteriores de Preview privado/controlado; esta decisão é uma exceção formal específica e deve ser refletida na matriz, sem apagar o histórico.
- A listagem pública de GitHub Releases está vazia.
- Não há artefatos anexados às duas execuções de CI verificadas.
- A listagem pública de tags ainda não apresenta `v3.0.0`.
- O relatório GOV-019 informa um artefato local de 171 payloads, 346.706 bytes, SHA-256 `60ec153fdf765fa56bf34bf1dd4e168d66f968322443762180ba3454e1139f8b`; ele ainda precisa ser regenerado/verificado e publicado como asset de release, junto com SBOM e checksums. Não tratar a existência de um artefato local como publicação G-18 concluída.

## 6. Próxima sequência

1. Atualizar a matriz de gates com esta decisão e estados atuais.
2. Regenerar o asset de usuário a partir de árvore limpa do commit aprovado.
3. Reexecutar os testes P0-1 no asset exato em Linux e Alpine.
4. Reconfirmar P0-2 e P0-3 e registrar as evidências exatas.
5. Gerar SBOM CycloneDX e SHA256SUMS do asset final.
6. Fazer auditoria independente dos assets e das notas.
7. Publicar tag e GitHub Release Beta/Preview somente após G-18 e todos os requisitos acima estarem fechados.

## 7. Ações expressamente não realizadas

Nenhum purge foi executado. Nenhuma solicitação foi enviada ao GitHub Support. Nenhum login ou teste manual no Discord foi realizado. Nenhum dado foi excluído. Nenhuma tag ou release foi criada.

**Decisão do mantenedor:** alternativa B aprovada em 2026-12-13 nesta conversa.