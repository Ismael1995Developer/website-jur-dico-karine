# Agentes de IA — acesso à API por chave

Como um agente de IA (Claude, n8n, um script) opera o sistema em nome próprio.
Decisão do proprietário de 2026-10-07. Código em `src/lib/api-keys/`,
autenticação em `src/lib/auth.ts` (`requireAuth`).

## 1. Criar o agente e a chave

1. **Usuários → Novo usuário → Agente de IA.** Dê nome e e-mail (o e-mail só
   identifica a conta; o agente nunca faz login) e escolha o **cargo**.
2. As permissões do agente funcionam como as de uma pessoa: o cargo dá o
   padrão e a matriz abaixo dele ajusta (ex.: Financeiro completo, Processos
   só leitura). Para liberar "tudo", crie um cargo como "Agente IA" com todos
   os módulos, ou use "Selecionar todas as permissões" na matriz.
3. Ao salvar, o agente abre em edição. Na seção **Chaves de API**, dê um nome
   à chave (ex.: "Claude — financeiro"), escolha a validade (30/90 dias, 1 ano
   ou sem validade) e clique em **Gerar chave**.
4. **Copie a chave na hora.** Ela aparece uma única vez; depois só o começo
   (`lpk_xxxxxxxx…`) fica visível. Perdeu? Revogue e gere outra.

Só **Administrador** gera e revoga chaves. Cada agente tem no máximo 5 chaves
ativas.

## 2. Chamar a API

Mande a chave no header `Authorization`, nas mesmas rotas `/api/painel/*` que a
tela usa:

```bash
# Listar lançamentos financeiros em aberto
curl https://karinepaulinoadvocacia.com.br/api/painel/financeiro?status=aberto \
  -H "Authorization: Bearer $KARINE_API_KEY"

# Criar uma despesa
curl -X POST https://karinepaulinoadvocacia.com.br/api/painel/financeiro \
  -H "Authorization: Bearer $KARINE_API_KEY" \
  -H "Content-Type: application/json" \
  -d '{"type":"despesa","description":"Custas — guia","amount":150.00,"dueDate":"2026-10-15"}'
```

- Guarde a chave em variável de ambiente ou no cofre do agente — **nunca** em
  código, prompt, repositório, log ou mensagem.
- O agente opera sempre no escritório (tenant) em que a chave foi gerada.
- Tudo o que ele cria ou altera fica registrado no nome dele (auditoria e
  campos "criado por").
- Os campos de cada rota são os mesmos da tela; a validação fica em
  `src/lib/<módulo>/validation.ts`.

### Módulos

| Módulo | Rotas | Permissão |
| --- | --- | --- |
| Financeiro | `/financeiro`, `/financeiro/[id]`, `/financeiro/recorrencias/*`, `/financeiro/visao-geral` | Financeiro |
| Rentabilidade | `/rentabilidade/*` | Rentabilidade |
| Clientes | `/clientes`, `/clientes/[id]`, `/clientes/converter` | Clientes |
| Processos | `/processos`, `/processos/[id]/{prazos,audiencias,honorarios,parceiros,sucumbencia,protocolar}` | Processos, Prazos, Audiências |
| Acordos | `/acordos`, `/acordos/[id]/*` | Acordos |
| Contratos | `/contratos`, `/contratos/[id]` | Contratos |
| Ações | `/acoes`, `/acoes/[id]`, `/acoes/[id]/mover` | Ações |
| Agenda | `/agenda`, `/agenda/eventos`, `/agenda/kanban` | Agenda |
| Atendimentos | `/atendimentos`, `/atendimentos/wizard` | Atendimentos |
| CRM | `/crm`, `/crm/[id]`, `/crm/[id]/notes` | CRM |
| Documentos | `/documentos`, `/documentos/modelos` | Documentos |
| Lembretes | `/lembretes` | Lembretes |
| Agendamentos | `/agendamentos/[id]` | Agendamentos |
| Dashboard | `/dashboard`, `/dashboard/executivo` | Dashboard |
| Advogados parceiros | `/advogados-parceiros` | Advogados parceiros |
| Apoio | `/usuarios/basico`, `/advogados`, `/partes-contrarias`, `/publicacoes`, `/tags`, `GET /config/opcoes` | qualquer agente (`/tags` exige cargo) |

Todas as rotas acima ficam sob `/api/painel`.

## 3. Respostas de erro

| Status | Quando |
| --- | --- |
| 401 | Chave ausente, errada, revogada, expirada, agente desativado/suspenso, ou vínculo com o escritório desativado. A resposta nunca diz qual. |
| 403 | O cargo/permissões do agente não liberam aquela ação, ou a rota é de administração. |
| 429 | Mais de 300 requisições por minuto com a mesma chave. Espere e tente de novo. |

## 4. O que o agente nunca faz

Mesmo que o cargo ou a matriz concedam:

- Administrar: usuários, cargos, departamentos, configurações, log de
  auditoria, chaves de API.
- Rotas só de Administrador: importação em massa, integrações (Google, Meta,
  DJEN), cadastrar opções do sistema, criar/editar etapas do quadro de Ações,
  excluir ação, excluir modelo de documento.
- Exportação em massa (`/dados/*`) — ele lê os dados pelas rotas de cada
  módulo.
- Entrar no painel pelo navegador, trocar senha, mexer no próprio perfil ou
  trocar de escritório. Agente não tem senha e o login recusa a conta.

## 5. Rotação e incidente

- **Rotação:** gere a chave nova, troque no agente, revogue a antiga.
- **Vazou?** Revogue na hora (vale na próxima requisição) e gere outra. A
  coluna "último uso" mostra se a chave antiga ainda estava em uso.
- **Pausar o agente inteiro:** mude o status dele para Suspenso ou Inativo —
  todas as chaves param de funcionar até reativar.
