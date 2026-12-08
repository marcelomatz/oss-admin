# Release & Download Control (`oss-admin`)

Painel unificado de controle de downloads, auditoria de binários multiplataforma e telemetria real de releases para o ecossistema de softwares (open-source e proprietários) de [Marcelo Matz](https://github.com/marcelomatz), construído sobre o design system **`@matz/ui`** (`Specular Obsidian` & `Satin Alabaster`).

## Softwares Monitorados

A lista inclui projetos open-source e softwares proprietários; novos produtos podem entrar a qualquer momento. Os binários vêm de repositórios de releases públicos.

- **[Writtt](https://github.com/marcelomatz/writtt)** — Estúdio editorial offline com cofre criptografado local (`https://www.writtt.com/`)
- **[MyTerm](https://github.com/marcelomatz/myterm)** — Terminal acelerado por GPU e gerenciador SSH (`https://myterm.marcelomatz.com.br/`)
- **[ByCode](https://github.com/marcelomatz/bycode-releases)** — Ambiente MDE / IDE nativo (`https://bycode.marcelomatz.com.br/`)
- **[Heapi](https://github.com/marcelomatz/Heapi)** — Cliente REST, GraphQL e API Studio (`https://heapi.marcelomatz.com.br/`)
- **[localAUDIO](https://github.com/marcelomatz/localaudio-releases)** — Console de áudio digital 5x4 para Windows (`https://audio.marcelomatz.com.br/`)
- **[loccalTERM](https://github.com/marcelomatz/loccalterm)** — Terminal local para Windows com assistente de IA local (`https://loccalterm.marcelomatz.com.br/`)

## Política Estrita de Telemetria Real (Zero Dados Sintéticos)

Todas as métricas exibidas no painel são calculadas deterministicamente a partir dos dados públicos oficiais retornados pela **GitHub REST API v3**:

- **Downloads Verificados**: Soma exata de `download_count` em cada binário publicado (preservando inclusive binários recém-lançados com `0` downloads para auditoria fiel de disponibilidade).
- **Volume Binário Entregue**: Cálculo exato $\sum (\text{downloads} \times \text{size})$ por ativo, versão, sistema operacional e software.
- **Matriz de Controle de Downloads (`5 formatos canônicos`)**: Auditoria imediata da versão ativa (`Windows Instalador .exe`, `Windows Portátil .exe`, `macOS .dmg`, `macOS .zip`, `Linux x64`), com download direto, cópia em 1 clique da URL permanente `/releases/latest/download/...`, URL fixa da versão e hash `SHA-256`.
- **Analytics Verificados (`@matz/ui`)**: Participação real por Sistema Operacional, preferência por formato de instalação (`Instaladores` vs `Portáteis` vs `Compactados`), trajetória cronológica por lançamento e evolução real do tamanho dos binários (`MB`) entre versões.
- **Exportação Auditável**: Exportação instantânea em `CSV` e `JSON`, além de atualização ao vivo (`?refresh=1`).

## Arquitetura em 4 Camadas

```text
oss-admin/
├── api/stats.mjs                      # Endpoint Serverless (Vercel Edge/Node cache + ?refresh=1)
├── api/history.mjs                    # Série diária acumulada do GitHub (/api/oss/history)
├── api/cron-snapshot.mjs              # Vercel Cron diário: grava o snapshot de downloads do GitHub
├── api/_lib/                          # Coleta compartilhada (telemetry.mjs) e cliente Redis REST (store.mjs)
├── main.go                            # Servidor HTTP autônomo em Go (/api/oss/stats + ./dist)
└── src/
    ├── domain/                        # Camada 1: Modelos puros, classificação OS/formato e motor determinístico
    ├── application/                   # Camada 2: Estado de visão, filtros, ordenação, CSV e parser seguro de notas
    ├── adapters/                      # Camada 3: Cliente HTTP (/api/oss/stats + fallback GitHub REST + cache local)
    └── presentation/                  # Camada 4: Views @matz/ui, cartões de controle, gráficos e livro-razão
```

## Execução Local

### Desenvolvimento Frontend (Vite + TypeScript)

```bash
npm install
npm run dev
```

### Testes Unitários e Build de Produção

```bash
npm test
npm run build
```

### Servidor Go Autônomo (Opcional)

```bash
npm run build
go run main.go
```

### Histórico de Downloads do GitHub (Vercel + Redis)

A API do GitHub só informa o contador **acumulado** de cada binário, sem série temporal. Para ter downloads por dia, semana, mês e ano, o painel grava uma leitura diária e calcula as diferenças entre leituras consecutivas. O histórico começa no dia da primeira leitura; o passado anterior nunca é estimado (o NPM, por outro lado, já traz 365 dias).

1. No projeto da Vercel, adicione um Redis pelo Marketplace (Upstash). As variáveis `KV_REST_API_URL`/`KV_REST_API_TOKEN` ou `UPSTASH_REDIS_REST_URL`/`UPSTASH_REDIS_REST_TOKEN` são injetadas automaticamente.
2. (Recomendado) Defina `CRON_SECRET` com um valor aleatório; a Vercel o envia como `Authorization: Bearer` ao cron.
3. Faça o deploy. O cron em `vercel.json` roda todos os dias às 23:55 UTC (`/api/cron-snapshot`). Além disso, a primeira chamada de `/api/oss/stats` de cada dia grava uma leitura caso o cron ainda não tenha rodado.

Somente deploys de **Production** (`VERCEL_ENV=production`) gravam no histórico; Preview e ambientes customizados (staging) apenas leem, então podem compartilhar o mesmo Redis sem alterar a série de produção.

Sem o Redis configurado, `/api/oss/history` responde `{ "enabled": false }` e o hero mostra apenas o NPM ao longo do tempo. O servidor Go autônomo e o Vite dev não têm histórico.

### Token da API do GitHub (Opcional)

O painel opera sem credenciais consumindo os endpoints públicos do GitHub (com cache inteligente no servidor e navegador). Para elevar o limite de requisições de `60 req/h` para `5.000 req/h` no ambiente Vercel ou Go local, defina a variável de ambiente:

```env
GITHUB_TOKEN=seu_github_pat_somente_leitura
```
