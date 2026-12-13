# UX_REVIEW — Fase 3 (experiência e humanização)

## Antes → depois (evidência)

Capturas comparativas locais em `artifacts/estudio-fase3/` (desktop/mobile/320px,
antes e depois, dados fictícios da demonstração — artefatos não versionados).

Principais mudanças percebidas pelo usuário:

1. **Visão geral honesta:** pill de estado no hero — `Demonstração — gateway
   simulado` no demo (antes: só o texto corrido), `Degradado` quando há alertas
   na fila, `Saudável` só com gateway real e sem alertas. Módulos desativados
   aparecem esmaecidos com o estado explícito.
2. **Setup por propósito:** grupos Servidor / Atendimento / Sorteios /
   Moderação de mensagens / Boas-vindas com dicas de dependências (intents),
   em vez de campos soltos + bloco único de toggles. A prévia e o salvar
   (revisão otimista + validação de servidor) ficam intactos.
3. **`/status` de verdade:** saúde derivada de sinais (gateway pronto?, fila,
   integridade, módulos, intents) — avisos reais em vez de “Tudo certo”; detalhes
   de instalação só para quem tem Gerenciar Servidor.
4. **`/help` que não mente:** comandos de módulo desligado somem da lista e a
   consulta direta responde “está desativado”; exemplos usam o prefixo real.
5. **Sem silêncios:** cooldowns agora avisam (“aguarde alguns segundos”);
   `/sorte` sem pool responde em vez de sumir; prefixo em comando só-barra
   (`/warns`, `/historico`) orienta à barra; `!lock unlock` destrava restaurando
   a permissão anterior do @everyone.
6. **Humanização (Onda 5):** mensagens de moderação curtas e objetivas, sem
   piadas (“silenciado por N min” no lugar de “tá de castigo… Bora ver se
   aprende”); erros dizem o que aconteceu, se concluiu, próximo passo e se
   precisa de intervenção (padrão aplicado em status/lock/help/enquete).

## Jornada de tickets (revisada inteira)

Configuração pendente aparece em `/setup` e no Setup Studio com o próximo passo;
painel avisa quando o módulo está desligado; abertura notifica o cargo de
suporte (corrigido na Fase 1); duplicidade responde com o canal existente;
falha de envio compensa sem deixar órfão; encerramento tem política única
visualizável no Studio. Simplicidade preservada: nenhum recurso novo de CRM —
só coerência e mensagens verdadeiras.

## O que não mudou de propósito

- Nenhum comando novo; Studio continua opcional; transcrições seguem off.
- Densidade visual e identidade (teal/sinal) preservadas — evolução, não troca.
- Nenhuma métrica fictícia fora da demonstração (tudo vem das consultas reais).

## Limitações

- Sem teste com usuários reais nem integração Discord real nesta fase.
- Troca rápida entre comunidades no Studio: proteção por sequência no cliente,
  não exercitável no demo mono-comunidade (registrado em ACCESSIBILITY_REPORT).
- Referência de produto (“experiência do Recicle”): usada apenas como régua de
  simplicidade; nenhum depoimento foi publicado.
