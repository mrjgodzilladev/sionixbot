# PRIVACY_AND_DATA_GOVERNANCE — GOV-SIONIX-012 (Etapa J)

> Mapeamento de dados e obrigações. **Não** é declaração de conformidade
> (LGPD/GDPR/certificações): questões jurídicas finais exigem revisão
> profissional do operador/organização. F1-RET-02 = diretriz aprovada;
> nenhuma exclusão automática está implementada ou autorizada.

## 1. Mapa de dados (o que existe, onde, quem acessa, por quanto tempo)

| Categoria | Por que | Onde mora | Quem acessa | Retenção hoje | Exclusão hoje |
| --- | --- | --- | --- | --- | --- |
| IDs (guild/user/canal/cargo/msg) | Operar comandos/scopes | SQLite `data/sionix.db` | Operador do host; Studio loopback autenticado | Indefinida (diretriz F1-RET-02 não aplicada) | Manual via SQL pelo operador (sem ferramenta) |
| Motivos de moderação, warns, histórico | Suporte/auditoria | SQLite + outbox JSONL transiente | Moderadores no Discord; operador offline | Indefinida | Manual |
| Conteúdo de lembrete/sugestão/enquete | A função em si | SQLite; texto exibido no Discord | Membros conforme canal | Indefinida | Cancelar item; residuo na tabela até limpeza manual |
| Conteúdo de tickets | **Não persistido** (sem transcrição) | Só no Discord | Equipe no canal | — (Discord) | Apagar canal no Discord |
| Mensagens apagadas (snipe) | **Desativado** | Nada | — | — | — |
| Presença/conteúdo amplo | Só c/ intent+flag (prefixo/greetings) | Memória/cache limitado (200 membros) | Processo | Sessão | Desligar flags/intents |
| Logs de terminal/Studio | Diagnóstico | stdout do host (redigidos) | Operador | Política do host | Rotação do host |
| Backups | Recuperação | Arquivo `0600` onde o operador guardar | Operador | Manual (proposta Fase 3) | Apagar arquivo (atenção: cópias antigas ressuscitam dados) |
| Dados **no Discord** (mensagens, cargos, bans) | Fora do nosso controle | Discord | Quem tem permissão lá | Política do Discord/servidor | Ferramentas do Discord |

Minimizações já implementadas (destaques): intent `Guilds` por default;
transcrições/snipe/nuke/auto-sanções desligados; Studio loopback + sessão 1h;
redação de segredos em logs/erros do QA e do bot; demo em memória descartável.

## 2. Obrigações da plataforma (Discord Developer Terms §5, consulta 2026-12-12)

O **operador da aplicação** (não o mantenedor do SionixBot) deve, entre outros:
manter política de privacidade pública linkada no Portal e acessível pelo app;
dar caminho fácil de pedir alteração/exclusão e **apagar API Data prontamente**
quando não for mais necessária, quando parar de operar, quando Discord pedir
ou quando o usuário pedir (§5b); não compartilhar API Data com terceiros fora
das exceções (service provider, exigência legal, direção expressa do usuário
com prova) e, se receber dado por engano, avisar o Discord, apagar e provar
(§5b); proteger com **esforços comercialmente razoáveis** — que **incluem**
criptografia em repouso (§5c; correção GOV-017A: o qualificador
"commercially reasonable efforts" existe e governa a obrigação, e
"include" não é "somente"): o operador deve avaliar o disco/cifra do host;
em incidentes, **notificar o Discord prontamente** sobre acesso não autorizado
ou risco à segurança/integridade (+cooperar e remediar) e notificar usuários
no que a lei exigir (§5c); tokens devem ficar criptografados onde acessíveis a
terceiros e nunca embutidos em projeto open source (§2d); transferências
internacionais UE seguem às cláusulas contratuais padrão, Módulo 1 (§11); ao
término, parar de usar credenciais e apagar todo API Data em posse (§9b).
Intents privilegiadas: revisão por limiar de **10.000 usuários** + reavaliação
anual (mudança de jun/2026).

**Lacunas do produto frente a isso (honestas):** não há comando/ferramenta de
exclusão por usuário; não há texto de política-vitrine; retenção é diretriz,
não rotina. Fase 4 propõe procedimento manual assistido + (sob autorização
separada) ferramenta de exclusão com confirmação e relatório — nada disso
foi implementado aqui.

## 3. LGPD — papéis (sem declarar conformidade)

Em uso típico: a comunidade/empresa que opera a instalação é a **controladora**
dos dados dos seus membros; o operador do host/`data/` é quem executa o
tratamento; o mantenedor do software não recebe dados (self-hosted, sem
telemetria). Recomendações ao operador-usuário (não substituem assessoria):
base legal/legítimo interesse documentados, política acessível, caminho de
acesso/exclusão, backups tratados como dados pessoais, atenção a menores,
avaliação de encarregado (DPO) quando aplicável e comunicação de incidente de
segurança à ANPD no prazo regulamentar (3 dias úteis, Resolução CD/ANPD
nº 15/2024) e aos titulares quando cabível. A ANPD é a autoridade brasileira;
o desenho minimiza coleta por padrão — ponto forte a comunicar sem transformar
em selo. Nada aqui é parecer jurídico.

## 4. Procedimentos seguros propostos (Fase 4 — desenho, sem executar)

1. **Pedido de exclusão confirmado**: identificar escopo (usuário×guild),
   parar escritores se necessário, apagar linhas relacionais na ordem
   (votos/entries → itens → warns/histórico conforme política), registrar
   *que* foi feito (sem reter o conteúdo), reexecutar demandas em backups
   antigos se restaurados às pressas.
2. **Órfãos**: relatório de integridade já conta órfãos/essências sem guild;
   limpeza manual revisada, nunca `DELETE` em massa cego.
3. **Saída de guild**: nada apaga automático ao sair (bot nem sabe sem
   intent); procedimento = operador decide prazo e limpa `guild_settings`+
   itens da guild em janela de manutenção.
4. **Desinstalação**: parar → backup final opcional → remover comandos
   registrados (operação remota autorizada) → apagar `data/`+backups →
   revogar token no Portal. (Guia na Fase 5.)
5. **Restauração×exclusão**: restaurar backup antigo **repete** exclusões
   já feitas depois dele (docs/privacidade.md já avisa) — runbook Fase 3.

## 5. Segurança e supply chain (estado)

- Dependências diretas: apenas `discord.js` (lock 14.27.0; 14.28.1 é a
  release v14 atual, v15 segue dev) + `dotenv`. `npm audit --audit-level=high`
  limpo na CI. Sem telemetria/analytics de terceiros.
- Distribuição: tarball com SHA-256 local; **sem assinatura** (Fase 6 trata
  checksums+SBOM+assinatura como decisão de release).
- SEC-HIST-01R segue aberto (objetos removidos recuperáveis por hash até o
  purge do GitHub Support — mantenedor conduz; nada a repetir aqui).
- Resíduo conhecido: DB principal nasce com permissão default do processo
  (backups são 0600); em host compartilhado, tratar `data/` como segredo
  (Doctor Fase 1 aponta).


---

## Adendo GOV-SIONIX-014 — inventário fechado e exclusão experimental

Inventário completado com payloads de jobs (`$.userId`), referências de
moderador (closed_by/moderator_id) e outbox — `user_id` sozinho não basta.
Planejador somente-leitura em produção (`npm run privacy:plan`, dry-run,
SB-PRIVACY-001 para qualquer tentativa de aplicação); motor destrutivo
apenas em `scripts/` para testes sintéticos, fora do pacote de produção.
Detalhes e limites (backups reintroduzem, Discord externo intocado) em
`DATA_SUBJECT_ERASURE_REPORT.md`. Proteção em repouso e criptografia:
`DATA_STORAGE_SECURITY_REPORT.md`.

---

## Adendo GOV-SIONIX-017A

- Criptografia: decisão registrada — SQLite nativo preservado; proteção em
  repouso por camada de infraestrutura do operador (volume) + backups
  cifrados com chave separada; Doctor check 7 verifica sinais sem selo por
  declaração. Detalhes: `ENCRYPTION_INFRASTRUCTURE_REPORT.md`.
- Exclusão: o Privacy Executor administrativo foi implementado localmente
  (plano vinculado ao estado + confirmação + lock + transação), validado
  somente sobre fixtures sintéticas; G-16 parcial (ver
  `PRIVACY_EXECUTOR_REPORT.md`). Nenhuma exclusão real foi executada.
- Retenção: Retention Planner somente-leitura implementado; expurgo e
  retenção automática seguem desautorizados (F1-RET-02 parcial).
- SEC-HIST-01R: inalterado (ação manual do mantenedor).
