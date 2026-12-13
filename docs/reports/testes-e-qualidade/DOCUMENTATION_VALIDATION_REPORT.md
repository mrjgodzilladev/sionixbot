# DOCUMENTATION_VALIDATION_REPORT — GOV-SIONIX-015 (Etapa AF)

## Verificador

`scripts/check-docs.js` (sem dependências, offline): links relativos e âncoras (slug de heading) de `docs/**/*.md` + `README.md` + `MIGRATION_GUIDE.md`; fences fechadas; scripts `npm run` citados × `package.json`; variáveis da referência × código/`.env.example`.

Resultado: **limpo** (exit 0). Achados iniciais corrigidos: 2 links quebrados entre páginas novas e 1 fence duplicada no guia canônico (detectada pelo verificador). Extensões pós-auditoria: detecção de páginas órfãs do KC e confronto comandos documentados × loader real (39) — o que pegou a forma inexistente `/unlock` e a omissão de `/nuke`/`/snipe` nas tabelas, ambos corrigidos. Limitações declaradas: links externos não são buscados em runtime; contexto do pacote é conferido por inventário do tar (links do KC resolvem dentro do pacote; legados linkados foram incluídos na allowlist).

Escopo declarado: relatórios de governança na raiz não são verificados pelo script (são evidência histórica, não documentação de usuário) — limitação registrada, não falha oculta. Links externos oficiais não são buscados em runtime (verificação separada/manual quando aplicável, sem endpoints autenticados).

**Contexto do pacote (GOV-015C):** a extração real do pacote de produção foi percorrida com o mesmo critério de links relativos — 4 quebras iniciais corrigidas (inclusão de SECURITY/CHANGELOG/LEGACY-AUDIT na allowlist e remoção do link ao documento de estado local do README) → **nenhum link quebrado no contexto do pacote**.

## Comandos citados (classificação)

| Classe | Exemplos nos guias | Tratamento |
| --- | --- | --- |
| Executável offline (fixture) | `npm run doctor`, `support:report`, `privacy:plan` (dry-run), `data report/backup/restore` em fixture, `npm run demo` | Executados nos ensaios das etapas anteriores e no pacote extraído |
| Dependente de configuração | `commands:register`, `npm start` com `.env` real | Documentados como passo do operador; **não executados** contra Discord nesta etapa |
| Dependente de SO | blocos bash (Linux/macOS), equivalentes Docker/Windows pontuais | Estados declarados por página |
| Destrutivo/não autorizado | qualquer exclusão real, `rm` amplo | Inexistentes nos guias; o único `rm` citado é dentro de exemplos delimitados (container/volume de ensaio) |

## Consistência conferida

- Variáveis: referência de configuração × `process.env`/`env.` no código + `.env.example` (16 variáveis reais, nenhuma inventada).
- Comandos: 39 do loader conferidos e listados por nome/descrição reais; `snipe`/`nuke` documentados como indisponíveis (resposta real do código).
- Versões Node e faixas: engines do `package.json` × guias × Doctor.
- Suspensas: transcrições/snipe/nuke/sanções automáticas fora das páginas de uso como disponíveis.
- Estado de publicação: candidata sem release declarada no README, quick start e guia de atualização.
