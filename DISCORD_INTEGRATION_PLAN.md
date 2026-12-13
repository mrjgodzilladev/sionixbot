# DISCORD_INTEGRATION_PLAN — validação real (PENDING/BLOCKED)

> Status: **PENDING** — não há aplicação/comunidade de teste autorizada nem
> credenciais disponíveis neste ambiente. Nada aqui foi executado contra o
> Discord real; mocks e demo **não** substituem esta etapa.
> Executar somente após autorização explícita do mantenedor (Onda 7).

## Pré-requisitos (ambiente descartável)

1. **Aplicação Discord exclusiva de teste** (separada da de produção), bot criado
   pelo mantenedor. Token **somente** no `.env` local da instalação de teste —
   nunca em chat, relatórios, capturas ou issues.
2. **Comunidade/guild descartável** de teste, sem usuários reais além das contas
   de teste do mantenedor (moderador, membro comum, suporte).
3. Credenciais de teste via variáveis (nunca versionadas):
   `DISCORD_TOKEN`, `DISCORD_APPLICATION_ID`, `GUILD_ID` (a guild de teste).
4. Studio (opcional na validação): `ENABLE_STUDIO=1`, `STUDIO_CLIENT_ID/SECRET`
   da aplicação de teste, `STUDIO_OPERATOR_ID` do operador.

## Registro de comandos (mutação remota — requer autorização)

```
npm run build
npm run commands:register -- --guild <GUILD_TESTE> --app <APP_TESTE>
```

Conferir no Discord: comandos de barra aparecem só na guild de teste; anotar
o diff de comandos registrados vs. `COMMAND_MATRIX.md` (39 comandos).

## Matriz de validação (executar e evidenciar cada linha)

| Área | Casos mínimos | Evidência esperada |
| --- | --- | --- |
| Login/gateway | boot, reconexão, SIGTERM limpo | logs redigidos, saída com código 0 |
| Intents | bot sobe com só Guilds; habilitar prefixo exige restart com `ENABLE_PREFIX=1` | `/status` lista intents ausentes corretamente |
| Permissões mínimas | bot sem cargos desnecessários; hierarquia do cargo do bot | negações verdadeiras em moderação |
| Slash + prefixo | amostra de cada categoria nos dois transportes | respostas corretas; cooldown avisa (barra) / silencia (prefixo) |
| Tickets | painel `/ticket-painel`, abrir (menção ao suporte chega), duplicado, fechar por dono/suporte/admin, fechar sem permissão | canais/registros coerentes |
| Painéis de cargos | publicar, clicar, revogar permissão do cargo ⇒ painel suspenso | revalidação por clique |
| Sorteios | criar, participar, encerrar; apagar mensagem antes do fim | estado terminal sem vencedores inventados |
| Lembretes | agendar ≤30d, cancelar alheio (nega), disparar (DM) | job correto |
| Moderação | warn→warns→unwarn; timeout; kick; ban/unban | auditoria no Studio/CLI |
| Softban | cenário normal; unban com rate-limit forçado não é simulável — ao menos o caminho feliz + matar processo entre ban e unban? **não** em guild real sem autorização separada | recuperação/manual conforme estado |
| Tempban | ban + revisão manual no vencimento (não desbana sozinho) | outcome `review_required` |
| Lock/unlock | trancar com deny pré-existente ⇒ unlock restaura; destravar por `!lock unlock` | permissão final = original |
| AutoMod | mensagem com convite (com regra ligada) removida e DM verdadeira; sem permissão de apagar ⇒ DM honesta + log | sem falsa confirmação |
| Studio+OAuth | login PKCE, troca de guild, salvar config, conflito 409, sessão expirada | isolamento entre guilds |
| Revogação | remover permissão do ator/bot no meio ⇒ próxima ação negada com mensagem verdadeira | revalidação |
| Reinicialização | restart com jobs pendentes/running | recuperação por lease, sem duplicar efeitos |

## Critérios de aprovação desta etapa

- Todos os itens acima evidenciados (logs redigidos/capturas fictícias de teste).
- Nenhuma ação contra usuários reais; guild de teste descartada/limpa ao final
  (canais/mensagens de teste removidos pelo mantenedor).
- Problemas encontrados viram achados FILED com reprodução — correções exigem
  novo ciclo de testes locais + esta matriz reduzida.

## Bloqueios atuais

Sem aplicação/guild de teste autorizadas e sem credenciais neste ambiente:
etapa **PENDING/BLOCKED** até o mantenedor aprovar explicitamente o ambiente
descartável acima. Nenhum token deve ser colado em chat ou relatório.
