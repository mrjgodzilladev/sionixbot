# ADR V2 — Studio no mesmo processo

O bot mantém o monólito, o arquivo SQLite e seus comandos. Carrega HTTP e os adaptadores web somente com `ENABLE_STUDIO=1`. O modo demo usa um processo separado com SQLite em memória. A persistência e a revisão de configuração são compartilhadas com os comandos no modo real.

Fastify oferece esquemas, encapsulamento e ecossistema de plugins. O HTTP nativo foi escolhido porque a quantidade de rotas do primeiro corte cabe em um dispatcher pequeno e evita dependências de produção. Limites de corpo, tempo e conexões, CSP e respostas HTTP ficam explícitos. Reavaliar Fastify se os próximos módulos exigirem validação uniforme mais abrangente.

Vue oferece templates, reatividade e convenções maduras. Svelte delega parte do trabalho ao compilador. Ambos são candidatos quando os fluxos precisarem de composição mais rica. Módulos DOM, CSS e HTML nativos atendem ao corte inicial e mantêm o build existente e a superfície de dependências pequena. As restrições de CSP favorecem scripts externos e renderização como texto.

Referências oficiais: [Node HTTP](https://nodejs.org/api/http.html), [Fastify](https://fastify.dev/docs/latest/), [Vue](https://vuejs.org/guide/introduction.html), [Svelte](https://svelte.dev/docs/svelte/overview), [Discord OAuth2](https://docs.discord.com/developers/topics/oauth2).
