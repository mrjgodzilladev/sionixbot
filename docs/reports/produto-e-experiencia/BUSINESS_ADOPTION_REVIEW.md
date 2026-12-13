# BUSINESS_ADOPTION_REVIEW — GOV-SIONIX-012 (Etapa I)

## 1. Posicionamento honesto

| Categoria | O SionixBot hoje |
| --- | --- |
| Open-source utilizável por empresas | ✅ Sim — MIT, tickets/moderação/auditoria locais, custo de infra mínimo |
| Software certificado p/ uso empresarial | ❌ Não — sem certificações, sem SLA, sem equipe de suporte |
| Serviço gerenciado com SLA | ❌ Não — não há oferta gerenciada; não prometer |

Qualquer material público deve usar a primeira linha e nunca a segunda/terceira.

## 2. O que uma empresa encontra (e o que falta)

| Dimensão | Tem | Falta p/ operação crítica |
| --- | --- | --- |
| Controle de acesso | Permissões Discord por cargo/canal; política única de ticket; sessão Studio 1h + CSRF + origem exata | SSO corporativo; RBAC fino além do Discord; trilha de “quem acessou o Studio” persistente |
| Separação de responsabilidades | Operador (`STUDIO_OPERATOR_ID`) único p/ globais | Delegação multi-operador; aprovação em 4 olhos |
| Revogação | Remover cargo no Discord basta p/ perder poder no bot ✅ | Revogar sessão Studio sem logout do usuário = derrubar processo (documentar) |
| Auditoria | Histórico SQLite + outbox idempotente + replay ✅ | Exportação formal (hoje = backup SQLite); retenção imposta (F1-RET-02 só diretriz) |
| Privacidade | Minimização forte (Guilds-only, sem transcrição/snipe; conteúdo só c/ intent+flag) | Política-vitrine p/ Portal; caminho de exclusão por usuário (§5b Discord Terms) |
| Continuidade | Backup online consistente + restore validado ✅ | Agendamento/rotation automáticos (proposta Fase 3, não implementados) |
| Treinamento | `/help`, `/setup` guiados no Discord | Material fora do Discord (Knowledge Center Fase 5) |
| Troca de operador | — | Checklist de handover inexistente (Fase 5) |
| Credenciais | `.env` local; rotação = trocar no Portal + reiniciar (documentar); token revogado gera loop de login genérico até corrigir (F-44) | Cofre/rotação assistida (fora de escopo por desenho leve) |
| Incidentes | Logs redigidos; SECURITY.md (relato privado se habilitado) | Runbook por código de erro; comunicação a usuários (Fase 3/5) |
| Isolamento entre clientes | 1 processo + 1 DB por cliente (isolamento físico ✅) | Ferramenta multi-cliente (anti-produto: não propor sem demanda) |
| Dependências | Discord (gateway/REST) + hospedagem escolhida | — (declarar, não esconder) |

## 3. Matriz de responsabilidades (proposta de texto público)

| Ator | Responsável por |
| --- | --- |
| Mantenedor (MR Studios) | Código-fonte, releases, correções de segurança quando publicar; **sem SLA** |
| Operador da instalação | Hospedagem, `.env`/tokens, backups, updates, retenção/exclusão, política de privacidade da sua aplicação |
| Admin da guild | Configuração no Discord (`/setup`), cargos, permissões, equipe de suporte |
| Empresa usuária | Definir se tickets/auditoria atendem suas obrigações; treinar equipe |
| Discord | Plataforma, intents review (>10k usuários/ano), termos |
| Hospedagem | Disco persistente, processo, rede; o SionixBot não garante nada sobre ela |

## 4. Veredito

Adequado hoje para: comunidades e pequenas equipes com operador técnico,
atendimento não-crítico, orçamentos mínimos. Não adequado sem camadas
externas: operação crítica 24/7 regulada, múltiplos operadores com
delegação formal, retenção/exclusão imposta por contrato. Essas camadas são
do operador/empresa — o produto deve dizê-lo em vez de fingir atendê-las.
