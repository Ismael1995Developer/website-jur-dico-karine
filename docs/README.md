# ERP Jurídico - Frontend

Interface moderna e responsiva para o sistema de gestão jurídica.

## 🚀 Tecnologias

- **Next.js 15** - Framework React com App Router
- **TypeScript** - Tipagem estática
- **Tailwind CSS** - Framework CSS utilitário
- **React Hook Form** - Gerenciamento de formulários
- **Yup** - Validação de esquemas
- **Axios** - Cliente HTTP
- **React Hot Toast** - Notificações
- **Heroicons** - Biblioteca de ícones


## 📁 Estrutura do Projeto

```
src/
├── app/                    # Páginas (App Router)
│   ├── dashboard/         # Páginas do dashboard
│   │   ├── clients/       # Gestão de clientes
│   │   ├── processes/     # Gestão de processos
│   │   └── documents/     # Geração de documentos
│   └── login/             # Página de login
├── components/            # Componentes reutilizáveis
│   ├── ui/               # Componentes de interface
│   ├── forms/            # Formulários
│   └── layout/           # Layouts
├── contexts/             # Contextos React
├── hooks/                # Hooks customizados
├── lib/                  # Utilitários e configurações
├── types/                # Tipos TypeScript
└── styles/               # Estilos globais
```

## 🎯 Funcionalidades

### ✅ Implementadas

- **Autenticação**
  - Login com email/senha
  - Gerenciamento de sessão
  - Refresh automático de tokens
  - Proteção de rotas

- **Dashboard**
  - Estatísticas em tempo real
  - Ações rápidas
  - Layout responsivo

- **Gestão de Clientes**
  - Listagem com busca e filtros
  - Cadastro completo
  - Visualização detalhada
  - Edição de dados

- **Gestão de Processos**
  - Listagem com filtros avançados
  - Cadastro com classificação
  - Vinculação com clientes
  - Gestão de status e prioridades

- **Geração de Documentos**
  - Contratos de honorários
  - Procurações
  - Declarações de hipossuficiência
  - Preview e download em PDF

### 🔄 Em Desenvolvimento

- Gestão de prazos e agenda
- Relatórios e dashboards avançados
- Notificações em tempo real
- Upload de documentos

## 🎨 Componentes UI

### Componentes Básicos

- `Button` - Botões com variantes
- `Input` - Campos de entrada
- `Select` - Seleção de opções
- `Loading` - Estados de carregamento
- `ErrorBoundary` - Tratamento de erros

### Componentes Avançados

- `ConfirmDialog` - Diálogos de confirmação
- `Pagination` - Paginação de listas
- `ErrorMessage` - Mensagens de erro
- `EmptyState` - Estados vazios

## 🔗 Integração com Backend

### API Client

```typescript
import { clientsApi, processesApi, documentsApi } from "@/lib/api";

// Buscar clientes
const clients = await clientsApi.getAll();

// Criar processo
const process = await processesApi.create(data);

// Gerar documento
const document = await documentsApi.generate(config);
```

### Hooks Utilitários

```typescript
import { useApi, useApiMutation } from "@/hooks/useApi";
import { usePagination } from "@/hooks/usePagination";
import { useDashboardStats } from "@/hooks/useDashboardStats";
```

## 🛡️ Tratamento de Erros

- **ErrorBoundary** - Captura erros React
- **API Interceptors** - Tratamento de erros HTTP
- **Toast Notifications** - Feedback visual
- **Loading States** - Estados de carregamento

## 📱 Responsividade

- **Mobile First** - Design otimizado para mobile
- **Breakpoints** - sm, md, lg, xl
- **Sidebar Responsiva** - Menu adaptável
- **Tabelas Responsivas** - Scroll horizontal

## 🔒 Segurança

- **Proteção de Rotas** - Verificação de autenticação
- **Sanitização** - Validação de inputs
- **HTTPS** - Comunicação segura
- **Tokens JWT** - Autenticação segura

## 🚀 Deploy

### Vercel (Recomendado)

```bash
# Instalar Vercel CLI
npm i -g vercel

# Deploy
vercel
```

### Docker

```bash
# Build da imagem
docker build -t erp-juridico-frontend .

# Executar container
docker run -p 3002:3000 erp-juridico-frontend
```

## 📊 Performance

- **Next.js Optimizations** - SSR, SSG, ISR
- **Code Splitting** - Carregamento sob demanda
- **Image Optimization** - Otimização automática
- **Bundle Analysis** - Análise de bundle

## 🧪 Testes

```bash
# Executar testes
npm test

# Testes com coverage
npm run test:coverage

# Testes E2E
npm run test:e2e
```

## 📝 Contribuição

1. Fork o projeto
2. Crie uma branch (`git checkout -b feature/nova-funcionalidade`)
3. Commit suas mudanças (`git commit -am 'Adiciona nova funcionalidade'`)
4. Push para a branch (`git push origin feature/nova-funcionalidade`)
5. Abra um Pull Request

## 📄 Licença

Este projeto está sob a licença ALL.

## 👥 Equipe

- **Desenvolvedor**: José Ismael Correia
- **Email**: ismael1995internacional@gmail.com

## 🆘 Suporte

Para dúvidas ou problemas:

1. Verifique a documentação
2. Consulte os logs de erro
3. Entre em contato com a equipe de desenvolvimento
