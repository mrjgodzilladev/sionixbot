# Desinstalar e transferir a administração

## Desinstalação (sem perder dados por acidente)

1. **Pare o bot** (Ctrl+C/SIGTERM ou pare o serviço/container) e confirme o encerramento — nada de `kill -9` como rotina.
2. **Decida o destino dos dados antes de apagar qualquer coisa:** preservar (backup completo fora da pasta), arquivar ou eliminar por decisão sua. Apagar a pasta sem backup é a forma mais comum de perder a comunidade inteira.
3. Desabilite a inicialização automática (serviço systemd/PM2/agendador da hospedagem) para o bot não voltar sozinho.
4. Revogue/rotacione credenciais que não serão mais usadas: reset do token no Portal (ou remova o bot do servidor em Integrações, se a decisão for sair de vez). Tokens em backups antigos continuam válidos até o reset — trate cópias restantes como segredo ou apague-as junto.
5. Só então remova os arquivos do programa. Os dados que você decidiu preservar ficam nos backups/`DATA_DIR` — lembre que eles contêm informações da comunidade e merecem o mesmo cuidado que o `.env`.
6. No Discord, comandos registrados por guild podem permanecer visíveis até serem removidos/desregistrados pela aplicação; remover o bot do servidor limpa o ambiente visual.

Exclusão definitiva de uma instalação é uma decisão separada e irreversível — este guia não executa nada por você.

## Transferência de administração (outro operador assume)

1. **Inventário:** versão, `DATA_DIR`, onde está o `.env`, onde ficam os backups (e quando foram testados), hospedagem/volumes, módulos ligados, pendências conhecidas (Doctor + Support Report geram a fotografia).
2. **Acessos:** conta do Discord dona da aplicação, painel da hospedagem, repositório (se for contribuidor). Nada de “senha compartilhada por mensagem”: transfira titularidade pelos mecanismos das próprias plataformas quando existirem.
3. **Credenciais:** ao trocar de responsável, **rotacione o token do bot** e o client secret do Studio; o antecessor não deve manter cópias.
4. **Teste de retomada:** suba com o novo responsável presente, rode o Doctor, execute um comando inofensivo (`/ping`) e um ciclo de backup/restore em arquivo temporário antes de aposentar a instalação antiga.
5. Registre por escrito quem é o operador atual e onde está o backup mestre — daqui a um ano, essa nota é a diferença entre recuperação e arqueologia.
