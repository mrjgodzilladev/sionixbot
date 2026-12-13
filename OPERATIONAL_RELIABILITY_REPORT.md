# OPERATIONAL_RELIABILITY_REPORT — GOV-SIONIX-014 (Etapas O/P/Q)

Continuidade avaliada sobre a matriz F-01…F-45 (GOV-012) com o código final.
Só entram linhas novas quando há lacuna real; o restante é comportamento
comprovado em suíte/contratos existentes.

## O que mudou operacionalmente nesta etapa

| Falha | Antes | Agora | Evidência |
| --- | --- | --- | --- |
| F-17/F-26 Processo duplicado | Jobs por lease ok; gateway/comandos duplicavam | **Segunda instância recusada (SB-LOCK-001)** antes de abrir/migrar/conectar | `test/single-instance.test.js` |
| F-01 (sintoma Doctor em runtime) | BLOQUEADO best-effort por sinais | BLOQUEADO por lock ocupado (prova cooperativa) + sinais p/ escritores não cooperativos | Doctor check4 v2 |
| Restore durante operação | Podia correr em paralelo | **Recusado sob lock** no diretório destino | teste single-instance |
| Backup durante operação | API online consistente | inalterado (sem lock, de propósito) | teste |
| Lembretes vencidos (F-23/jobs) | Rajada não caracterizada | 100 entregues 1× no ensaio; at-least-once documentado | `test/gov013-reminders.test.js` |

## Cenários de continuidade exercitados

- **Dois runtimes simultâneos / B durante A:** B recusado SB-LOCK-001, hash íntegro.
- **Encerramento normal (SIGTERM):** sai 0, libera; próximo boot OK.
- **SIGKILL ×3:** lock livre por construção do kernel; arquivo residual ≠ posse (`probe=free`); DB íntegro.
- **Doctor × runtime vivo / dois Doctors:** check4 BLOQUEADO com lock; checks independentes seguem; Doctor livre adquire e libera.
- **Runtime × backup:** backup online conclui consistente com bot vivo.
- **Runtime × restore:** recusado sem criar destino parcial.
- **Caminho equivalente (symlink/`..`):** mesmo domínio, recusa correta.
- **DATA_DIRs independentes:** coexistem (instalações separadas legítimas).
- **Crash entre envio e settle de lembrete:** reclaim pós-lease entrega de novo — duplicidade possível e documentada (ms de janela; consequência = DM repetida, nunca perda silenciosa).

Não ensaiado (registrado): corrida com escritor **externo não cooperativo**
editando o banco principal por SQLite direto durante o Doctor — os sinais
(WAL/SHM/fingerprint) são a mitigação e o resultado vira BLOQUEADO quando
detectado; um escritor que checkpoint-fecha na janela microssegundo entre
fingerprint final e stats finais é a race residual declarada pelo V4.

## Encerramento lento / scheduler interrompido

Sem mudanças nesta etapa (drenagem com timeout + lease já existentes,
validados nas fases 1–4 e GOV-013C). O lock só é liberado no passo final do
shutdown ordenado — nunca antes de jobs/operações drenarem.

## Resultado externo desconhecido

Semântica preservada (ban/softban confirmam antes de afirmar; lembretes são
at-least-once por natureza da DM — não há idempotência de ponta a ponta com
o Discord, e nenhuma é prometida).
