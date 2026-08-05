# CLAUDE.md

## Delegação ao modelo local (economia de tokens)

Servidor MCP `local-agent` (em `~/.claude/local-agent/`) rodando via Ollama nesta
máquina. As ferramentas leem os arquivos localmente e devolvem só a resposta — o
conteúdo bruto **não entra no contexto**. É daí que vem a economia.

Hardware: Ryzen 5700G, 15 GB RAM, **sem GPU dedicada** → tudo roda em CPU.

### `local_search` — use como PRIMEIRA opção

Busca semântica sobre o índice de embeddings (`nomic-embed-text`). Encontra por
significado, não por texto literal: "cálculo de honorários por percentual" acha o
código mesmo sem essas palavras aparecerem.

- **~4s por busca, custo zero de token**
- Prefira a Grep e a abrir arquivos quando a pergunta for "onde está X?"
- Devolve `arquivo:linha` — leia só o trecho que interessa
- **Confie no top-1/top-2; a cauda é ruído.** Os scores ficam colados
  (0.70 vs 0.68), então score não serve de corte.
- Para perguntas sobre código, filtre: `path_filter: "src/lib|src/components"`.
  Sem filtro, as páginas de marketing em `src/app/servicos/**` poluem.

Índice desatualizado é o único cuidado: rode `local_index` depois de mudanças
grandes (é incremental, só reprocessa o que mudou).

### `local_ask` / `local_digest` / `local_git_review` — use com parcimônia

Rodam o `qwen2.5-coder:7b` em CPU: **~60–90s por arquivo** com modelo quente,
~180s na primeira chamada. Não é interativo.

- `local_git_review` → triagem de diff e mensagem de commit (bom custo-benefício)
- `local_digest` → reconhecer módulo desconhecido; **avise antes**, `max_files<=8`
- `local_ask` → só quando a leitura direta custaria mais de ~5k tokens

### Não delegue ao 7b

- Decisões de arquitetura e trade-offs
- Edição de código (introduz regressões sutis)
- Precisão em Prisma / Next.js App Router

### Regra prática

`local_search` é quase sempre vantajoso — rápido e grátis. Já as ferramentas de
geração (7b) só compensam quando substituem a leitura de bastante código; abaixo
de ~5k tokens, ler direto é mais rápido _e_ mais confiável.

## Manutenção do índice

    ollama pull nomic-embed-text          # embeddings (274 MB)
    ollama pull qwen2.5-coder:7b          # geração (4,7 GB)

Índice em `~/.claude/local-agent/index/`, um par `.meta.json` + `.vec.bin` por
projeto. Reconstrução total ~30 min; incremental, segundos. `package-lock.json`,
minificados e `src/generated/` ficam de fora de propósito.
