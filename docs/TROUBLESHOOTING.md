# Solução de problemas (TROUBLESHOOTING)

Porta de entrada rápida. Cada sintoma aponta para a página com o detalhe.

## Antes de tudo

1. Rode `npm run doctor`: ele aponta o problema provável **offline** (Node errado, `.env` incompleto, pasta de dados errada, banco ocupado) sem tocar no Discord.
2. Confira se o bot aparece online no servidor e rode `/status` — ele mostra o estado real da conexão.
3. Se for pedir ajuda, anexe o Support Report (não vaza segredos): [./manutencao/support-report.md](./manutencao/support-report.md) · como pedir ajuda: [./suporte/como-pedir-ajuda.md](./suporte/como-pedir-ajuda.md).

## Sintomas comuns

| Sintoma | Primeiro passo |
| --- | --- |
| `node`/`npm` não reconhecido | Reinstale o Node.js (versões do INSTALL.md) e abra um terminal novo |
| "Token inválido" ao iniciar | Gere um novo token no Portal e atualize o `.env` sem espaços ([QUICKSTART](./QUICKSTART.md), passo 4) |
| Bot online, mas `/ping` não responde | Re-registre os comandos, aguarde 1–2 min, confira o cargo/permissões no canal e o `/status` |
| "Missing Permissions" / "Missing Access" | Cargo do bot precisa das permissões do recurso **e** de estar acima do alvo na hierarquia de cargos ([./permissoes.md](./permissoes.md)) |
| Erro de lock / "outra instância" | Feche a outra janela do bot antes (Ctrl+C); só uma instância por pasta de dados ([./manutencao/exclusividade-lock.md](./manutencao/exclusividade-lock.md)) |
| Comandos por prefixo (`!ping`) não funcionam | Precisa dos **dois**: `ENABLE_PREFIX=1` no `.env` (e reiniciar) **e** a intent de conteúdo ligada no Portal |
| Bot "esqueceu" tudo após reinstalar | A pasta de dados mudou ou o disco não é persistente; restaure o backup ([BACKUP-RESTORE](./BACKUP-RESTORE.md)) |
| Erro depois de atualizar | Pare o bot e faça rollback pelo backup anterior verificado ([UPDATING](./UPDATING.md)) |

## Catálogos e páginas de detalhe

- Catálogo de erros operacionais (códigos SB-*, o que significam): [./erros-operacionais.md](./erros-operacionais.md)
- Incidentes conhecidos e como agir: [./incidentes.md](./incidentes.md)
- Doctor e diagnóstico: [./manutencao/doctor.md](./manutencao/doctor.md)
- Exclusividade/lock: [./manutencao/exclusividade-lock.md](./manutencao/exclusividade-lock.md)
- Perguntas frequentes: [./suporte/faq.md](./suporte/faq.md)
- Segurança (token vazou? o que fazer): [./seguranca/prevencao.md](./seguranca/prevencao.md) · [../SECURITY.md](../SECURITY.md)
