# Comparativo local V1 e V2

Node 26.13.1, Linux x64 e dados sintéticos. As medições de núcleo usam os scripts do projeto, 5.000 amostras SQLite por operação e 500 tarefas sem Discord. Inicialização, RSS e heap abaixo são pontos de uma execução por versão. Variações pequenas de uma execução são insuficientes para inferir regressão permanente.

| Medida | V1 reproduzida | V2 local |
| --- | ---: | ---: |
| Inicialização SQLite e módulos | 2,492 ms | 3,105 ms |
| Leitura p95 | 0,023 ms | 0,033 ms |
| Escrita p95 | 0,017 ms | 0,020 ms |
| 500 tarefas no núcleo acionado diretamente | 56,912 ms | 59,706 ms |
| RSS final no núcleo | 71.774.208 B | 71.929.856 B |
| Heap final no núcleo | 4.290.064 B | 4.314.568 B |
| CPU em ~2,5 s de sondagem ociosa do núcleo | 2,453 ms | 2,073 ms |

O loop V2 com 500 tarefas foi medido separadamente em cinco repetições, com mediana de 673,048 ms e p95 amostral de 678,889 ms. O loop V1 tinha uma espera fixa de 500 ms entre tarefas. A execução V1 acima mediu somente o núcleo, portanto falta uma série operacional V1 equivalente.

O benchmark do Studio usa um servidor local, dados fictícios e o HTTP real. Três repetições por volume, 100 requisições por repetição, com alternância entre visão geral e moderação. Os relatórios JSON em `artifacts/` incluem latência, memória, CPU, tamanho lógico e tamanho comprimido. A memória é do processo que também executa o cliente HTTP. A comparação com bot autenticado e medições de capacidade operacional real permanece pendente. O gzip mede JavaScript e CSS essenciais em arquivos separados.

| Registros por tabela | Faixa de mediana HTTP | Faixa de p95 HTTP | SQLite lógico |
| ---: | ---: | ---: | ---: |
| 20 | 0,270–0,329 ms | 0,508–0,794 ms | 155.648 B |
| 200 | 0,217–0,514 ms | 0,449–2,628 ms | 221.184 B |
| 2.000 | 0,245–0,269 ms | 0,428–0,554 ms | 901.120 B |

JavaScript e CSS iniciais somaram 6.660 bytes gzip (~6,5 KiB). Foram medidos sem considerar navegador, conexão Discord ou proxy TLS.
