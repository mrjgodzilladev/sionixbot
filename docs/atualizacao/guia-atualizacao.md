# Atualizar sem perder dados

O procedimento completo, passo a passo, está no **[MIGRATION_GUIDE.md](../../MIGRATION_GUIDE.md)** (guia canônico do repositório). Esta página é o resumo para quem chega aqui primeiro.

## A ideia em 6 passos

1. **Identifique** sua instalação (versão, onde moram os dados, o que você modificou).
2. **Pare o bot** e faça backup verificado (com o bot parado, pela CLI da versão nova — a 2.1.0 não tem esse comando).
3. **Ensaie** a migração sobre uma **cópia** do banco e compare as contagens.
4. Prepare a versão nova **em pasta separada**; leve só `.env`, banco/`DATA_DIR`, config legada e suas modificações conferidas.
5. Rode `npm run doctor` na instalação nova antes de subir.
6. Suba, confira no Discord (`/config ver`, um comando de teste) — e guarde a instalação antiga até ter certeza.

## Por perfil

- **Você baixou um ZIP/pacote:** substitua numa pasta nova; nunca descompacte por cima da pasta em uso sem backup — e nunca inclua `data/` no upload para hospedagem (ele pode ser sobrescrito).
- **Você clonou pelo Git:** confira `git status` antes; suas modificações são suas — reaplique conferindo conflitos, sem `reset --hard` cego.
- **Clone anterior à remediação do histórico (out/2026):** ele diverge do histórico público atual. Não force `git pull`; clone novo em pasta separada e copie dados/credenciais manualmente.
- **Você modificou o código:** o inventário de arquivos alterados (passo 1 do guia) é o que impede a atualização de apagar seu trabalho em silêncio. Forks não têm compatibilidade automática prometida.
- **Docker/hospedagem:** troque a imagem mantendo o **mesmo volume** (`DATA_DIR`); veja [Docker](../instalacao/docker.md).

## Exceções que você vai encontrar (e não são perda)

- Tempbans da 2.1.0: revisão manual (nada desbana sozinho).
- Lembretes vencidos: chegam atrasados ao subir (rajada possível; jobs são *at-least-once* — pode repetir um lembrete se o processo cair no envio).
- Painéis de cargos antigos: suspensos até recriar com `/rolebutton`.
- Tickets duplicados: o banco reconcilia (mantém o aberto mais antigo); canais físicos duplicados no Discord você apaga à mão.
- Restaurar um banco **não** desfaz o que já aconteceu no Discord (bans, canais, cargos) — revise lá depois de qualquer rollback.
