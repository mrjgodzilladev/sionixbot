# Comece do zero: o que é o SionixBot

## O que é um bot do Discord?

Um bot é um programa que você mantém rodando num computador ou servidor. Ele entra no seu servidor do Discord com um nome e um avatar próprios e responde a comandos (`/ping`, por exemplo) e botões (abrir um ticket).

**Self-hosted** significa: o programa roda por sua conta, com seus dados no seu disco. Não há servidor central do SionixBot guardando suas conversas — desligou o programa, ele para; os dados continuam nos arquivos da sua instalação.

## Para que ele serve?

- **Atendimento:** painel de tickets com canais privados por pessoa.
- **Moderação:** avisos, banimentos com confirmação honesta, histórico.
- **Comunidade:** sorteios, enquetes, sugestões, lembretes, avisos de AFK.
- **Organização:** cargos por botão com aprovação, lock de canal, modo lento.

Ele **não** é: um serviço pronto para usar sem instalar nada; um sistema de atendimento empresarial certificado; uma ferramenta de coleta de mensagens (transcrições e leitura de mensagens apagadas ficam desligadas de propósito).

## Conceitos que você vai encontrar

- **Node.js** — o programa que executa o código do bot. Instale uma versão suportada (22.18+, 24.x ou 26.13.1+; recomendado: 26).
- **npm** — o instalador de peças do programa (`npm ci` baixa exatamente o que o projeto pede).
- **Terminal** — a janela de texto onde você digita comandos. No Windows: "Prompt de Comando" ou "PowerShell". No macOS/Linux: "Terminal".
- **`.env`** — arquivo de texto privado com o token e as configurações. É como a chave da sua casa: nunca compartilhe.
- **Token** — a senha do bot. Quem tem o token age como o bot. Se vazar, troque no Portal (veja o guia de incidentes).
- **Guild** — é o "servidor" do Discord (a comunidade). Um bot pode atender várias guilds com configurações separadas, guardadas no banco.
- **SQLite** — um banco de dados em **um único arquivo** (`sionix.db`). Simples de fazer backup: é copiar o arquivo com o bot parado (ou usar o comando de backup).
- **DATA_DIR** — a pasta onde ficam banco e arquivos auxiliares. Por padrão é a pasta `data/`; pode apontar para um volume persistente na hospedagem.
- **Backup** — uma cópia guardada em outro lugar. Sem backup, qualquer erro de disco vira perda de dados.
- **Permissões e cargos** — quem pode usar cada comando e onde o bot pode agir. O bot só faz o que as permissões permitem — e recusa o resto com explicação.
- **Intents** — interruptores no Portal do Discord que liberam certos tipos de eventos (ex.: ver conteúdo de mensagens para comandos de texto). O padrão do SionixBot usa o mínimo (só `Guilds`); ligar funcionalidades como prefixo ou boas-vindas pede intents específicas — o guia de configuração explica cada uma.

## O caminho completo (visão geral)

```mermaid
flowchart TD
    A[Instalar o Node.js] --> B[Baixar o pacote]
    B --> C[Criar aplicação no Discord]
    C --> D[Preencher o .env]
    D --> E[Doctor: conferir]
    E --> F[Registrar comandos]
    F --> G[Iniciar o bot]
    G --> H[/setup no Discord/]
    H --> I[Testar e fazer backup]
```

1. Instale o Node.js (passo detalhado no guia de instalação do seu ambiente).
2. Baixe o **pacote de produção** (já vem compilado) ou clone o código-fonte.
3. Crie a aplicação no Discord Developer Portal e copie o token (guia dedicado).
4. Preencha o `.env` com token, ID da aplicação e ID do servidor.
5. Rode `npm run doctor` — ele confere ambiente/configuração/banco **sem alterar nada** e diz o que corrigir.
6. Registre os comandos no servidor (operação no Discord, feita por você com o comando documentado).
7. Inicie com `npm start`, abra `/setup` no Discord e configure os módulos.
8. Faça o primeiro backup e guarde-o fora da pasta do bot.

## Estado atual (honestidade)

O SionixBot 3.0.0 está em **candidata** na branch `feature/sionixbot-v2` — ainda não há release pública. Os procedimentos deste Knowledge Center descrevem o código dessa candidata; o pacote de produção usado nos exemplos é gerado localmente a partir dela. Antes de usar em produção, confira a versão real disponível no repositório.
