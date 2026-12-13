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

---

## Roteiro prático de preparação (GOV-SIONIX-008 — mantenedor executa)

> Nenhuma etapa abaixo foi executada nesta sessão. Tokens/secrets ficam apenas
> no `.env` local da instalação de teste — nunca no chat ou em relatórios.

1. **Aplicação exclusiva:** discord.com/developers/applications → New Application
   (nome de teste, ex.: "SionixBot Test"). Em **Bot**: criar bot, *desativar*
   Public Bot se a guild for privada, deixar os 3 Privileged Gateway Intents
   **desligados** inicialmente. Copiar o token para o `.env` local (passo 7).
2. **Comunidade descartável:** servidor novo só para o teste, sem membros reais
   além das contas de teste do mantenedor (principal, moderador, suporte).
3. **Canais/cargos sintéticos:** `#welcome`, `#logs`, categoria `Atendimento`,
   canal de painel de tickets, canal de sugestões; cargos `Suporte`, `Moderador`
   (sem Administrator para pessoas de teste além da conta principal).
4. **Permissões mínimas do bot** (nada de Administrator como padrão):
   Ver Canal, Enviar Mensagens, Incorporar Links, Ler Histórico; + Gerenciar
   Canais/Cargos (tickets/painéis/lock), Banir/Expulsar/Castigar (moderação),
   Gerenciar Mensagens (clear/embed), Mencionar Todos **somente** se for testar
   essa regra. Cargo do bot acima dos cargos de teste moderados.
5. **OAuth2:** scopes `bot` + `applications.commands` com as permissões acima;
   gerar URL, autorizar **somente** na guild de teste.
6. **Intents sob demanda:** padrão = só Guilds. Para comandos de prefixo e
   avisos de AFK: ligar Message Content **e** `ENABLE_PREFIX=1` no `.env`.
   Para boas-vindas a novos membros: Server Members **e** `ENABLE_GREETINGS=1`.
   Presence Intent não é necessária a nenhum recurso atual — manter desligada.
7. **Segredos locais (somente no `.env` da instalação de teste):**
   `DISCORD_TOKEN`, `DISCORD_APPLICATION_ID`, `GUILD_ID` (guild de teste),
   `STUDIO_OPERATOR_ID` (sua conta principal de teste) e, se testar o Studio
   real, `ENABLE_STUDIO=1` + `STUDIO_CLIENT_ID/SECRET`. Nunca commitar o `.env`.
8. **Registrar comandos (mutação remota autorizada):**
   `npm run commands:register -- --guild <GUILD_TESTE> --app <APP_TESTE>`
   e conferir os 39 comandos na guild de teste.
9. **Subir o bot de teste:** `npm start` a partir do pacote candidato;
   no Discord: `/setup` (diagnóstico/pendências), `/config ver`, `/status`.
10. **Matriz:** executar os grupos da tabela acima registrando por cenário:
    requisitos → ação → esperado → observado → evidência (prints/logs
    redigidos) → aprovação/falha. Segunda guild descartável somente se for
    validar isolamento multi-guild real (autorização adicional).
11. **Studio/OAuth (se habilitado):** login PKCE, troca entre guilds de teste,
    salvar config, conflito 409, sessão expirada.
12. **Encerrar:** parar o bot (SIGTERM), revogar/remover o bot da guild de
    teste, excluir canais de teste; rotacionar o token da aplicação de teste
    se ele tiver sido exposto em qualquer evidência.

### Modelo de registro por cenário

| Campo | Conteúdo |
| --- | --- |
| Cenário | ex.: "Ticket: duplicado responde com canal existente" |
| Requisitos | intents/permissões/configuração prévia |
| Ação | comandos/cliques executados (sem valores secretos) |
| Esperado | comportamento de `COMMAND_MATRIX.md` |
| Observado | o que aconteceu |
| Evidência | print/log redigido (arquivo local, não versionado) |
| Veredito | aprovado / falha (com reprodução) |
