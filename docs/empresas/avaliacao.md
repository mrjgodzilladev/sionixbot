# Avaliação para empresas, comunidades profissionais e agências

O SionixBot é software **open-source auto-hospedado** (licença MIT): você roda a sua cópia, com seus dados no seu disco. Não há edição premium, SaaS nem suporte contratado embutido — a avaliação abaixo é para decidir com os olhos abertos.

## O que ele entrega hoje

- Tickets com política única de fechamento (dono ou equipe configurada), moderação com confirmação honesta e histórico auditável localmente, sorteios/enquetes/sugestões/lembretes persistentes.
- Uma instância por conjunto de dados (exclusividade operacional), backup consistente do SQLite com verificação, Doctor e Support Report offline.
- Superfície enxuta: dependências diretas apenas `discord.js` + `dotenv`; sem telemetria; Studio opcional em loopback.
- Evidências públicas no repositório: suíte automatizada ampla, matriz de compatibilidade Node executada (22.18+/24/26), contratos locais simulados — nada disso é validação no Discord real (matriz real continua pendente de execução autorizada).

## Responsabilidades

| Ator | Responsável por |
| --- | --- |
| Mantenedor | Código-fonte, releases e correções que decidir publicar. **Sem SLA, sem prazo garantido de resposta.** |
| Operador da instalação | Hospedagem, credenciais, backups, atualizações, retenção/exclusão e política de privacidade da sua aplicação no Portal do Discord |
| Administrador da guild | Configuração (`/setup`), cargos, permissões, equipe |
| Sua organização | Avaliar adequação jurídica/operacional, treinar a equipe, tratar pedidos de titulares |
| Discord / hospedagem | Plataformas e infraestrutura escolhidas por você |

## Limites que uma operação crítica precisa conhecer

- **Sem SSO corporativo**: o acesso administrativo é o do Discord (cargos/permissões) + operador único configurável para visões globais. Delegação multi-operador formal não existe.
- **Sem executor produtivo de exclusão** nesta versão: pedidos de titulares são tratados pelo planejador (dry-run) + procedimento da sua organização (ver Privacidade).
- **Criptografia em repouso não é do produto**: permissões de arquivo (0600/0700) não são cifra; a camada correta é disco/volume criptografado e backup cifrado do operador. Sem isso, não declare conformidade.
- **Disponibilidade**: processo único por instalação; kill -9/recuperação são tratados (leases, outbox, lock liberado pelo SO), mas não há alta disponibilidade nem failover.
- **Idioma**: interface e documentação em português brasileiro.
- **Dependência de plataforma**: mudanças de API/intents do Discord podem exigir atualização do bot; hospedagens efêmeras sem volume perdem dados por desenho do provedor.

## Checklist de adoção consciente

- [ ] Ambiente de teste separado (guild e aplicação descartáveis) antes de produção.
- [ ] Backup inicial + restore ensaiado (arquivo novo) antes do primeiro atendimento real.
- [ ] Token só no `.env` privado; rotação combinada em caso de troca de operador.
- [ ] Quem é o operador nomeado? Quem substitui nas férias? Onde está o backup mestre?
- [ ] Política de privacidade da aplicação publicada no Portal e caminho de pedidos de exclusão definido.
- [ ] Capacidade real medida (guilds ativas, módulos, Studio) contra o [`npm run doctor`](../manutencao/doctor.md) — não contra números de marketing.
- [ ] Plano de saída: como seus dados saem (backup SQLite portável) se trocar de ferramenta/hospedagem.

**Agências:** uma instalação isolada por cliente (processo + `DATA_DIR` + credenciais próprios) é o desenho suportado; não misture bancos nem outboxes entre clientes, e documente a transferência na entrega (inventário + rotação de credenciais).
