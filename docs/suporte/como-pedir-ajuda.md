# Como pedir ajuda (e a política de suporte)

## Antes de abrir um pedido

1. Rode `npm run doctor` e leia o item marcado — metade dos problemas se resolve ali.
2. Confira o [catálogo de erros](../erros-operacionais.md) pelo código (`SB-...`) ou a [árvore por sintoma](./erros.md).
3. Gere o Support Report (`npm run support:report`) e **revise** o conteúdo.

## O que incluir

- Versão (do Support Report ou `package.json`), sistema e faixa do Node.
- Saída do Doctor (ou o Support Report revisado).
- Passo exato em que travou + mensagem recebida (sem token/IDs desnecessários).
- Se envolver dados: **somente** descrição_classificada (contagens/categorias), nunca o banco.

**Nunca inclua:** token, `.env` integral, `sionix.db`/WAL/SHM, backups, outbox, cookies, client secret, prints com credenciais ou conteúdo privado de tickets/mensagens. Pedidos com esses anexos serão orientados a remover e rotacionar credenciais.

## Canais (estado verificado nesta etapa)

- **GitHub Issues** — habilitada (repositório público). Bugs e perguntas operacionais.
- **GitHub Discussions** — habilitada no repositório; útil para dúvidas de uso. *(Habilitação conferida via API ao preparar esta documentação; não houve alteração remota nesta etapa.)*
- **Segurança privada** — veja `SECURITY.md` na raiz: use o relato privado de vulnerabilidade **se estiver habilitado**; caso contrário, abra issue *sem detalhes sensíveis* pedindo contato do mantenedor. A habilitação do recurso não foi alterada nesta etapa — se o seu caso for urgente, não publique o explorável.
- **Link de contato antigo:** não localizado no repositório (pendência registrada) — nenhum destino foi inventado aqui. Enquanto não houver canal verificado, Issues/ Discussions + SECURITY.md são os caminhos.

## O que está dentro / fora do suporte

Dentro: defeitos reproduzíveis na candidata, dúvidas de instalação/operação cobertas por esta documentação, sugestões (botão de proposta nos templates). Fora: credenciais vazadas em público (resete no Portal primeiro), hospedagem de terceiros (suporte é do provedor), pedidos de funcionalidade sem caso de uso, e qualquer pedido que exija acessar a sua instalação (o mantenedor não recebe seus dados).

**Sem prazos prometidos:** o mantenedor é uma pessoa; triagem acontece no melhor esforço, sem SLA. Prioridade prática: segurança > perda de dados > bot parado > dúvidas.

## Modelos

Em `.github/ISSUE_TEMPLATE/` (bug, feature, ajuda) e `PULL_REQUEST_TEMPLATE.md` — preparados para adoção quando os arquivos forem publicados; até lá, um pedido bem montado à mão com os itens acima funciona igual.
