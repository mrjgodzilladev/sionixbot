# Crie sua aplicação no Discord (passo a passo)

> Sem essa etapa o bot não tem identidade nem token. Você faz isso na sua conta do Discord, no navegador — o SionixBot não faz por você. Os nomes abaixo seguem o Discord Developer Portal atual; se algum rótulo mudar, use a busca do Portal pelos termos indicados.

## 1. Criar a aplicação

1. Abra <https://discord.com/developers/applications> e entre com sua conta.
2. Clique em **New Application**, dê um nome (ex.: "SionixBot da Comunidade") e confirme.
3. Anote o **Application ID** (página *General Information*). Ele é público, mas trate-o como identificador da instalação: vai para o `.env` como `DISCORD_APPLICATION_ID`.

## 2. Criar o bot e copiar o token

1. No menu lateral, abra **Bot**.
2. Clique em **Add Bot** (se ainda não existir) e confirme.
3. Em **Token**, clique em **Copy** (ou *Reset Token* se precisar trocar). Cole **só** no seu `.env` como `DISCORD_TOKEN`.
   - Nunca cole o token em issues, chats, capturas ou qualquer documento público. Token vazou = resete na hora (guia de incidentes).
4. Em **Privileged Gateway Intents**, o padrão do SionixBot é **não ligar nenhuma**. Ligue somente se for usar:
   - `SERVER MEMBERS INTENT` (no código: `GuildMembers`) — apenas com `ENABLE_GREETINGS=1` (boas-vindas).
   - `MESSAGE CONTENT INTENT` (no código: `MessageContent`, junto da intent `GuildMessages`, que não tem interruptor separado além dessas) — apenas com `ENABLE_PREFIX=1` (comandos de texto).
   Flag ligada sem a intent no Portal faz o bot falhar ao conectar; intent ligada sem a flag apenas expõe capacidade desnecessária (desligue). O Doctor sinaliza flags; a conferência final é no Portal. Desde junho/2026, aplicações com mais de 10.000 usuários acessíveis passam por revisão anual de intents privilegiadas — instalações pequenas apenas ligam o interruptor.

## 3. Autorizar o bot no seu servidor (OAuth2)

1. Abra **OAuth2 → URL Generator**.
2. Em *Scopes*, marque `bot` e `applications.commands`.
3. Em *Bot Permissions*, conceda **o mínimo dos módulos que você vai usar** (a tabela está em [Permissões](../permissoes.md)). Não marque *Administrator* como atalho: permissão ampla demais transforma qualquer bug em estrago amplo.
4. Copie a URL gerada, abra no navegador, escolha o servidor (você precisa ser administrador dele) e autorize.

## 4. IDs que você vai precisar

| Valor | Onde encontrar | Vai para |
| --- | --- | --- |
| Application ID | *General Information* | `DISCORD_APPLICATION_ID` no `.env` |
| Token do bot | *Bot* | `DISCORD_TOKEN` (segredo) |
| ID do servidor (guild) | clique direito no nome do servidor → *Copy Server ID*. Se a opção não aparecer, ligue o **Modo Desenvolvedor**: avatar → Configurações do usuário → Avançado → *Modo Desenvolvedor* | `GUILD_ID` e `--guild` no registro |

## 5. (Opcional) Studio: Redirect URI

Se for usar o painel web (Studio), em **OAuth2 → Redirects** cadastre exatamente:

```
http://127.0.0.1:3840/auth/callback
```

(use o `STUDIO_ORIGIN` que você configurar; atrás de proxy https, o endereço público correspondente — veja o manual do Studio).

## 6. Autorizar o bot no servidor (antes de registrar)

O registro de comandos (próximo passo) só funciona se o bot **já estiver no servidor**. A autorização é o passo 3 acima (URL OAuth2 com `bot` + `applications.commands`): abra a URL, escolha o servidor e confirme. Sem esse convite aceito, `commands:register` falha na API.

## 7. Registrar os comandos (depois da instalação)

Com o bot ainda parado, o registro usa os mesmos IDs do `.env`:

```bash
npm run commands:register -- --guild ID_DO_SERVIDOR --app ID_DA_APLICACAO
```

Isso cria/atualiza os comandos **naquele servidor** (registro por guild = aparece na hora; o registro global pode levar tempo e não é o padrão do projeto). Mais detalhes na [referência de configuração](../configuracao/referencia-env.md).

## Hierarquia de cargos (o erro mais comum)

O bot só consegue punir/alterar quem está **abaixo** do cargo dele na lista de cargos do servidor. Se um comando responder que não pode agir, arraste o cargo do bot para cima na hierarquia e confira as permissões do canal — antes de mexer em permissões, confira se o alvo não está acima do bot.

```mermaid
flowchart TD
    A[Servidor] --> B[Aplicação no Portal]
    B --> C[Bot + token]
    C --> D[OAuth2: bot entra no servidor]
    D --> E[Registro de comandos na guild]
    E --> F["/setup no Discord"]
```
