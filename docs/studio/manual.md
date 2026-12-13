# Community Operations Studio (manual)

O Studio é o **painel web opcional**: mesmos dados e mesma autorização do bot, numa interface visual. Desligado por padrão (`ENABLE_STUDIO=0`). Sem ele, tudo funciona pelo Discord.

![Studio demo — visão geral sintética](../../docs/assets/studio-desktop.png)

*Captura da demonstração local com dados fictícios (versão candidata) — não é uma instalação real nem prova de login OAuth.*

## Demo sem compromisso (recomendado primeiro)

```bash
npm run demo        # sobe só a demonstração, em http://127.0.0.1:3840
```

A demo usa banco em memória com registros inventados, sem login e sem Discord. Serve para conhecer as telas (visão geral, moderação, tickets, fila, segurança) e testar navegação por teclado. Ao fechar, os dados somem.

## Ligar de verdade (loopback)

1. No Portal do Discord: **OAuth2 → Redirects**, cadastre exatamente `http://127.0.0.1:3840/auth/callback` (ou a origem pública equivalente).
2. No `.env`: `ENABLE_STUDIO=1`, `STUDIO_CLIENT_ID`, `STUDIO_CLIENT_SECRET`, `STUDIO_ORIGIN` e opcionalmente `STUDIO_OPERATOR_ID` (seu ID, para enxergar métricas globais) e `STUDIO_PORT`.
3. Inicie o bot (`npm start`) e acesse a origem configurada. Login é OAuth2 do Discord (escopo `identify`); sessões duram 1 hora e toda escrita exige CSRF + origem exata.

## Segurança de exposição

- Por padrão o Studio escuta **só em loopback** (`127.0.0.1`). Não exponha a porta diretamente à internet.
- Para acesso remoto: publique **atrás de um proxy reverso https de sua confiança**, com a origem https correspondente, e mantenha a porta do Studio restrita a loopback na máquina. Redija query strings nos logs do proxy (códigos OAuth não devem ficar em log).
- Quem administra pelo Studio usa **as mesmas permissões do Discord** — o painel não concede poder novo. Revogar acesso = remover o cargo/permissão no Discord (e o logout encerra a sessão).
- O limite de requisições local é por endereço de socket; atrás de proxy compartilhado, configure o limite no proxy.

## O que o Studio mostra (e o que não faz)

Visão geral e saúde, Setup seguro (prévia antes de salvar), moderação e histórico, tickets, cargos com aprovação, fila de automações, segurança (referências órfãs em modo somente-leitura) e os dados de operação. Backup/restore continuam sendo pela CLI offline (`npm run data`) — pela segurança de todos, inclusive dos seus dados.

## Estado de validação (honesto)

Demo e navegação: validadas por testes automatizados (Playwright) com dados sintéticos. **OAuth real e exposição via proxy: ainda não validados** contra o Discord real nesta etapa — trate a primeira subida como teste em ambiente controlado, com o bot parado como plano B.
