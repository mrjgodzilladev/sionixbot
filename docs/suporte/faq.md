# Perguntas frequentes

**É gratuito? Preciso saber programar?**
Sim, é open-source (MIT) e você não precisa programar para usar — precisa saber seguir passos num terminal com calma. Programar só se você quiser modificar o código.

**O bot fica online sozinho?**
Não. Ele roda enquanto o processo estiver vivo no seu computador/VPS/container. Fechou o terminal/processo, ele para (volumes e dados permanecem).

**Preciso pagar hospedagem?**
Não necessariamente: um computador comum ligado 24h funciona para comunidades pequenas. Hospedagens existem para ele ficar no ar sem depender do seu PC — compare persistência de disco e Node LTS, não só preço.

**Qual versão do Node?**
22.18+, qualquer 24.x ou 26.13.1+ (recomendado: 26). Outras linhas são recusadas na inicialização com explicação (`SB-RUNTIME-001`).

**Onde obtenho o token? Posso compartilhar?**
No Developer Portal do Discord (guia passo a passo). Compartilhar = dar a senha do bot a outra pessoa. Nunca em issue/print/chat. Vazou? Resete já no Portal.

**Por que o bot não inicia?**
Rode `npm run doctor` primeiro: ele separa ambiente, configuração, dados, banco e dependências — e diz o próximo passo de cada um. Os códigos estão no [catálogo de erros](../erros-operacionais.md).

**Os comandos não aparecem no Discord.**
Faltou registrar (`commands:register` com os IDs do `.env`), ou você está no servidor errado, ou o registro é por guild e você abriu outro servidor. O registro não é automático.

**Um comando não funciona / o bot não modera alguém.**
Confira, nesta ordem: sua permissão no Discord; a posição do cargo do bot na hierarquia (ele só age sobre quem está abaixo dele); o módulo ligado no `/setup`; o canal específico.

**Preciso dar Administrator ao bot?**
Não. Dê só as permissões dos módulos que você usa. *Administrator* como atalho é exatamente o que a documentação pede para evitar.

**Por que os tickets não abrem?**
Cargo de suporte sem *Gerenciar Canais*, categoria errada no `/setup`, ou cargo do bot abaixo do necessário. O [tutorial de tickets](../comandos/tutoriais.md) tem o checklist.

**O Studio é obrigatório?**
Não. É um painel web opcional e desligado por padrão; tudo se faz pelo Discord.

**Posso instalar num PC comum?**
Sim — é o uso doméstico típico. Ele precisa ficar ligado e com rede para “ficar online”.

**Posso usar Docker? Quais hospedagens funcionam?**
Docker tem receita validada localmente. Para provedores específicos (SquareCloud, Discloud, Pterodactyl/Pelican), veja [Hospedagem](../hospedagem.md) — cada um com seu estado honesto de validação.

**Funciona no Windows/macOS?**
Não validado nestes ambientes nesta versão — não afirmamos suporte oficial até haver ensaio. Linux e containers são os caminhos validados.

**Quanto de RAM usa?**
Em instalação pequena sem Studio, a referência histórica é ~70–100 MB de RSS medidos localmente — **não é garantia universal**: guilds, módulos, cache e atividade mudam o consumo. Meça na sua instalação (`/status` mostra a memória do processo) e reserve a partir de 256 MB em hospedagens.

**Onde estão meus dados?**
Em `DATA_DIR` (padrão: pasta `data/`): `sionix.db` (+ `-wal`/`-shm` transitórios) e `audit-outbox.jsonl`. Respostas longas em [Privacidade](../privacidade/dados-pessoais.md).

**Se eu reinstalar, perco tudo?**
Não se o `DATA_DIR` for preservado (mesma pasta/volume) e você não apagar os arquivos. Reinstalar o **programa** não precisa tocar nos dados.

**Como mudo o DATA_DIR?**
Defina `DATA_DIR` no `.env`, pare o bot, **mova** os arquivos de dados (não copie o `.db` com o bot rodando — use backup), suba e rode o Doctor. Se já houver banco no padrão e o novo destino estiver vazio, o bot recusa de propósito (`SB-CONFIG-003`).

**Como atualizo sem perder configurações?**
Siga o [guia de atualização](../atualizacao/guia-atualizacao.md): backup verificado → ensaio em cópia → pasta nova → Doctor → troca. Nunca por cima da única cópia.

**Como faço backup? Como recupero um banco?**
Ver [Backup e recuperação](../manutencao/backup-e-recuperacao.md). Restore sempre para arquivo novo verificado; bot parado.

**Por que existe um arquivo de lock? Posso apagá-lo?**
Ele prova (via transação do SQLite) que só uma instância usa estes dados. Com o bot rodando: **não** apague/mova/substitua — divide a proteção. Arquivo residual após crash **não** significa bot rodando (o sistema libera a posse). Detalhes em [Exclusividade](../manutencao/exclusividade-lock.md).

**Posso iniciar duas instâncias?**
Não sobre os mesmos dados (`SB-LOCK-001`). Instalações independentes (outros `DATA_DIR`s) podem coexistir — inclusive no mesmo host.

**Como uso o Doctor / gero um Support Report?**
`npm run doctor` (diagnóstico) e `npm run support:report` (relatório minimizado para anexar a pedidos de ajuda, após revisar). Guias nas páginas de manutenção.

**Como peço ajuda?**
Com o Support Report revisado + onde travou (passo exato) — nunca com token, `.env`, banco ou prints com credenciais. Veja [Como pedir ajuda](./como-pedir-ajuda.md).

**Meu token vazou. E agora?**
Resete no Portal imediatamente, troque o `.env`, revise ações do bot no histórico. Passo a passo em [Incidentes](../seguranca/incidentes-e-resposta.md).

**Dá para excluir os dados de uma pessoa?**
O planejador (dry-run) inventaria e classifica; a aplicação em produção está **bloqueada** nesta versão. Procedimento e limites em [Privacidade](../privacidade/dados-pessoais.md).

**Posso restaurar um backup antigo?**
Sim, para arquivo novo verificado e com o bot parado — sabendo que ele reintroduz dados removidos depois dele e não desfaz ações no Discord. Replaneje exclusões após restaurar.

**Como personalizo o código / contribuo?**
Veja [Desenvolvimento](../desenvolvimento/desenvolvimento.md) e o `CONTRIBUTING.md` da raiz (testes offline, dados fictícios, sem tokens reais).
