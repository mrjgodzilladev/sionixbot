# SUPPORT_REPORT_DESIGN — desenho e implementação (Etapa J)

Comando: `npm run support:report` (dev: com build; produção: direto, sem devDeps).

## Princípios aplicados

1. **Lista positiva estrita** — campos fixos no código (`tool, generatedOn,
   version, runtime{node,supported,platform}, doctor{exitCode,summary,
   checks[id,name,status]}, modules{3 flags}, storage{present,bytes,wal,
   lockState}, backups{count,ageBucket}, credentials{present,valuesCollected:
   false}, limits[]`). Nada de “coletar tudo e redigir depois”.
2. **Não coleta por desenho:** valores de `.env` (só presença via parser do
   Doctor), conteúdo do banco (só `stat`: tamanho/existência), nomes de
   arquivo de backup (só contagem + faixa de idade), hostname/usuário do SO,
   IPs, IDs de guild/usuário/canal, conteúdo de tickets/mensagens/motivos.
3. **Reaproveita o Doctor** via subprocesso `--json` (mesma fonte de verdade
   diagnóstica; nenhum SQL novo de integridade aqui).
4. **Minimização em profundidade:** toda string do relatório passa por
   `redact()` + substituição da raiz da instalação por `<instalação>` e do
   `$HOME` por `~` antes de sair. Redação é defesa adicional — a garantia
   principal é não coletar.
5. **Saída sob controle do operador:** stdout humano por padrão; `--json`
   p/ máquina; `--out` **explícito** com `wx` + `0600`, recusa sobrescrita e
   recusa destino symlink (`SB-SUPPORT-001`), teto de 64 KiB. Nada é enviado.
6. **Nunca cria lock nem arquivos** (sonda de lock só quando o arquivo já
   existe — adquire-e-libera brevemente para sondar posse no kernel;
   sem banco → só existência/tamanho).

## Exemplo real (fixture sintética, saída humana)

```
SionixBot Support Report

Versão: 3.0.0
Runtime: v26.13.1 (compatível)
Doctor: exit 1 — OK 3, AVISO 1, ERRO 1, BLOQUEADO 1
Banco: presente (172032 bytes)
Exclusividade: livre no momento da leitura
Credenciais: token ausente (valores nunca coletados)

Nenhum relatório foi enviado. Revise as informações antes de compartilhá-las.
```

## Testes de redação (`test/support-report.test.js`)

Canários plantados em `.env` (token), IDs Discord e motivo dentro do banco:
ausentes de stdout/JSON/arquivo; hash do banco inalterado; `--out` 0600 uma
única vez (segunda recusa), symlink recusado sem tocar o alvo; raiz inexistente
gera relatório de falhas em vez de crash; forma JSON = allowlist exata de chaves.
