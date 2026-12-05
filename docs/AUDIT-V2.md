# Segurança da V2

| Achado | Estado local |
| --- | --- |
| SB-04 | Tempban mantém a leitura do ban atual e marca o resultado para revisão. A API do Discord não oferece remoção condicional e atômica de um ban específico. O agendador deixa a decisão de desbanir com a moderação. |
| SB-10 | Transcrições desabilitadas. Autorização de leitura, limites, retenção, exclusão, renderização segura e trilha de acesso compõem a condição de reativação. |
| SB-13 | Lote serial de até 20 por ciclo, pausa de 25 ms entre lotes, espera ociosa adaptativa de 250 ms a 4 s. Um rate limit interrompe o lote e o retry individual preserva seu prazo. |
| SB-14 | WAL de 333.752 bytes e SHM de 32.768 bytes foram adicionados em `88abb61` e removidos em `43e06ea`. As referências remotas locais contêm o histórico. Nenhum blob histórico foi aberto. A presença de conteúdo privado permanece indeterminada, com distribuição pública definitiva suspensa até avaliação autorizada. |
| SB-15 | Integração Discord real pendente. |
| SB-16 | Runtime validado em Node 26.13.1. O manifesto mantém `^26.13.1`. |
| SB-17 | Build local sujeito à validação. Publicação e release fora do escopo autorizado. |
| SB-18 | Painéis V1 ficam suspensos. Novos painéis aprovam um conjunto de permissões e sobrescritas do cargo. A alteração invalida o painel no uso seguinte. Sobrescritas de visibilidade e cargos que acrescentam visibilidade global são rejeitados. |

O Studio real exige sessão válida e membro verificado na guild com Gerenciar Servidor. Moderação, tickets e cargos têm verificações adicionais por ação. A API responde 404 a consultas sem autorização para a guild. A interface usa texto do DOM para valores armazenados. O banco usa parâmetros para IDs, filtros, revisões e gravações. Instruções de reporte em [SECURITY.md](../SECURITY.md).

Se a inspeção autorizada confirmar dados privados no histórico, interrompa a distribuição, coordene a remoção de históricos e cópias com quem mantém os remotos e revogue credenciais afetadas quando aplicável. Trate caches e forks separadamente.
