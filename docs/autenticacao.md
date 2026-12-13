# Autenticação do Studio

O Studio usa Discord OAuth2 Authorization Code e escopo `identify`. Registre a URL exata `STUDIO_ORIGIN/auth/callback` na aplicação do bot e informe `STUDIO_CLIENT_ID` e `STUDIO_CLIENT_SECRET` no ambiente do processo.

O state e o verificador PKCE S256 expiram em cinco minutos. Ao retornar do Discord, o servidor consome a tentativa e verifica a aplicação e a identidade no Discord. A sessão autenticada dura uma hora e é invalidada no logout ou no encerramento do processo. O token Discord do usuário é usado somente na verificação server-side. Cookies HttpOnly, SameSite=Lax e, em HTTPS, Secure. Escritas exigem origem exata e o token CSRF ligado à sessão. A aplicação não usa armazenamento no navegador para credenciais.

O servidor escuta em `127.0.0.1`. Para publicar atrás de um proxy administrado, configure explicitamente uma origem `https://`, encaminhe o Host exato ao backend e mantenha a porta restrita a loopback. Redija query strings dos logs do proxy para evitar registrar códigos OAuth. O rate limit local usa o endereço do socket e é compartilhado para clientes que chegam pelo mesmo proxy. Use limites por cliente no proxy. A integração real ainda deve ser validada em uma aplicação e comunidade exclusivas de teste.
