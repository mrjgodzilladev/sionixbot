# Relatórios, auditorias e evidências

Esta pasta reúne os relatórios técnicos e registros de avaliação do SionixBot. Eles documentam como o projeto foi testado, quais decisões foram tomadas e quais limitações continuam abertas.

**Importante:** estes documentos são evidências de engenharia e governança. Para instalar, configurar e usar o bot, comece pelo [guia principal](../README.md) ou pelo [tutorial passo a passo](../../LEIA-ME.txt).

## Por assunto

| Pasta | O que você encontra |
| --- | --- |
| [Governança](./governanca/) | Decisões, aprovações, riscos aceitos e histórico das etapas. |
| [Distribuição](./distribuicao/) | Versões, compatibilidade, pacote de produção e critérios de lançamento. |
| [Segurança e privacidade](./seguranca-e-privacidade/) | Proteção de dados, retenção, exclusão, criptografia e auditorias de segurança. |
| [Operação e confiabilidade](./operacao-e-confiabilidade/) | Backup, recuperação, armazenamento, Doctor, atualizações e funcionamento contínuo. |
| [Testes e qualidade](./testes-e-qualidade/) | Testes, acessibilidade, desempenho, isolamento e validações. |
| [Discord e integrações](./discord-e-integracoes/) | Integração com Discord, automações e matriz de comandos. |
| [Produto e experiência](./produto-e-experiencia/) | Experiência de uso, arquitetura, adoção, documentação e estado do produto. |

## Como ler os relatórios

- Os resultados descrevem o que foi realmente testado; **PASS**, **PARTIAL**, **NOT_RUN** e **OPEN** não são a mesma coisa.
- Um relatório antigo pode registrar um estado que já mudou. Confira a data, o commit e a matriz de lançamento antes de tomar decisões.
- Relatórios não substituem os guias de instalação, hospedagem, backup ou segurança.
- Não coloque tokens, senhas, dados pessoais reais ou arquivos de banco de usuários em relatórios ou exemplos.

## Documentos de entrada

- [Matriz de requisitos de lançamento](./governanca/RELEASE_GATE_MATRIX.md)
- [Decisão GOV-020 — Beta público / Preview 3.0.0](./governanca/GOV-SIONIX-020-DECISION.md)
- [Auditoria geral de prontidão](./distribuicao/PRODUCTION_READINESS_MASTER_AUDIT.md)
- [Relatório de QA](./testes-e-qualidade/QA_REPORT.md)
