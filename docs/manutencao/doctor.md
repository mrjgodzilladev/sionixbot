# Doctor: diagnóstico sem tocar em nada

```bash
npm run doctor              # leitura humana
npm run doctor -- --json    # para anexar a um pedido de ajuda (revise antes)
npm run doctor -- /caminho/de/outra/instalacao   # diagnosticar outra pasta
```

O Doctor é **offline e somente-leitura quanto aos seus dados**: não conecta no Discord, não inicia o bot/Studio, não registra comandos, não cria banco nem aplica migração, não imprime valores de segredos. A única coordenação que ele pode fazer é adquirir-e-liberar a exclusividade para ler o banco com segurança — sem arquivo de lock existente, ele nem isso faz (lê com verificações próprias e declara a limitação).

## Quando usar

- Antes do primeiro start e depois de qualquer mudança de configuração.
- Quando o bot não sobe, responde estranho ou o painel/servidor cai.
- Antes de atualizar (baseline) e depois (conferência).

## O que ele verifica (6 checks)

1. **Ambiente** — Node na faixa suportada (22.18+, 24.x, 26.13.1+) e SQLite utilizável.
2. **Configuração** — `.env` presente, token configurado (sem afirmar validade — isso só o Discord confirma ao conectar), formato de IDs, Studio coerente.
3. **Diretório de dados** — caminho resolvido, existência, tipo, permissões, guarda de banco vazio.
4. **Banco SQLite** — identidade, schema, `quick_check`, tamanho/linhas. Com bot ativo: **BLOQUEADO** (leitura de integridade recusada em vez de conclusão insegura).
5. **Permissões e armazenamento** — leitura/escrita do diretório (sem criar arquivo de prova), espaço quando detectável.
6. **Preparação** — código compilado presente, dependências instaladas, versão, backups localizados (existência ≠ integridade verificada).

## Como ler o resultado

- `[OK]` conferido · `[AVISO]` funciona, mas merece atenção · `[ERRO]` corrija antes de iniciar · `[BLOQUEADO]` não deu para verificar com segurança (geralmente bot rodando) · `NÃO VERIFICADO` quando a ferramenta não alcança a informação.
- Códigos de saída: `0` sem erros · `1` com erros · `2` bloqueado sem erros. Avisos não reprovam.
- Cada item com problema traz um **Próximo passo**. Siga-o; se travar, gere um [Support Report](./support-report.md) e peça ajuda com ele (revise antes de anexar).

## O que o Doctor NÃO faz

Não valida token contra o Discord (offline por desenho), não comprova que um volume continuará existindo amanhã, não verifica integridade de backup só pela existência dele, e não substitui o backup — ele aponta onde está o problema e o que fazer.

## Proteção de armazenamento (check 7)

O Doctor verifica sinais de criptografia do volume do `DATA_DIR` e sinaliza outbox fora do diretório de dados. Detalhes e procedimento: [criptografia de infraestrutura](../seguranca/criptografia-infraestrutura.md).
