# Incidentes: reconhecer, conter, recuperar

Versão completa e operacional: **[docs/incidentes.md](../incidentes.md)** (cenários detalhados, comunicação e matriz de obrigações). Este resumo orienta os primeiros minutos.

| Sintoma | Primeiro passo | Não faça |
| --- | --- | --- |
| Token apareceu num lugar público | Resete o token no Portal já; troque o `.env`; revise ações do bot | Não teste o token vazado “para ver se funciona” |
| Banco/backup compartilhado por engano | Remova o acesso/cópia; preserve evidência privada; avalie impacto | Não baixe/republique o arquivo para “conferir” |
| Bot duplicado (`SB-LOCK-001`) | Encerre **uma** instância com calma; revise fila/outbox | Não apague o arquivo de lock com o bot rodando |
| Banco não abre (`SB-DB-001`) | Não force; restaure backup verificado em arquivo novo | Não copie WAL solto de outro estado |
| Volume sumiu | Pare; localize backup e o `DATA_DIR` certo antes de subir qualquer coisa | Não aceite “instalação nova” sem verificar |
| Dependência vulnerável | Identifique no lockfile; atualize com suíte verde | Não exponha detalhes sensíveis em issue público — use o canal privado de segurança (ver Suporte) |

**Comunicação:** incidentes envolvendo dados da API do Discord exigem notificação pronta ao Discord; no Brasil, a comunicação à ANPD segue a Resolução CD/ANPD nº 15/2024 (em regra, 3 dias úteis havendo risco ou dano relevante) conforme o seu papel e jurisdição. Este guia não é parecer jurídico e nenhum prazo único serve para todos os casos — detalhe e condições na página canônica de incidentes.
