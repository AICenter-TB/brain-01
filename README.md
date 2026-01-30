# Brain Platform

Uma plataforma completa de gestão de projetos com inteligência artificial integrada, desenvolvida para otimizar o fluxo de trabalho de equipes e gerenciar projetos de forma colaborativa.

## 🚀 Funcionalidades

### Gestão de Projetos
- **Dashboard Interativo**: Visualização completa de todos os projetos com métricas e status
- **Setup de Projetos**: Formulário guiado para criação de novos projetos
- **Detalhamento de Projetos**: Visão completa com cronograma, equipe e documentação
- **Kanban Board**: Gestão visual de tarefas com drag-and-drop
- **Mind Maps**: Visualização de ideias e estruturas de projeto

### Inteligência Artificial
- **Agentes IA Especializados**: Diferentes agentes para tarefas específicas
- **Chat Inteligente**: Assistente com contexto do projeto
- **Geração de Documentos**: Criação automática de documentação
- **Busca Semântica**: Pesquisa avançada por significado e contexto
- **Vetorização de Conteúdo**: Análise e organização automática de documentos

### Comunicação e Colaboração
- **Sistema de Mensagens**: Chat colaborativo por projeto
- **Notificações em Tempo Real**: Atualizações instantâneas
- **Gestão de Equipe**: Controle de membros e permissões
- **Compartilhamento de Documentos**: Upload e gestão de arquivos

### Administração
- **Painel Admin**: Gestão completa de usuários e configurações
- **Controle de Acesso**: Sistema de roles e permissões granulares
- **Gestão de Clientes**: CRUD completo de clientes
- **Tipos de Projeto**: Configuração de categorias e setores
- **Centro de IA**: Gerenciamento de agentes e etapas

## 🛠️ Tecnologias

### Frontend
- **React 18** - Biblioteca de UI
- **TypeScript** - Tipagem estática
- **Vite** - Build tool e dev server
- **Tailwind CSS** - Framework CSS utility-first
- **Shadcn UI** - Componentes reutilizáveis
- **React Query** - Gestão de estado e cache
- **React Router** - Roteamento
- **React Hook Form** - Gestão de formulários
- **Zod** - Validação de schemas
- **Zustand** - Estado global
- **React Flow** - Visualização de grafos
- **DND Kit** - Drag and drop

### Backend e Infraestrutura
- **Supabase** - Backend-as-a-Service
  - Autenticação
  - PostgreSQL Database
  - Storage
  - Edge Functions
  - Realtime subscriptions
- **OpenAI API** - Processamento de linguagem natural
- **Vector Search** - Busca semântica com embeddings

### Bibliotecas Auxiliares
- **Lucide React** - Ícones
- **date-fns** - Manipulação de datas
- **jsPDF** - Geração de PDFs
- **Recharts** - Gráficos e visualizações

## 📋 Pré-requisitos

- Node.js 18+ e npm
- Conta Supabase configurada
- Chave de API OpenAI (para funcionalidades de IA)

## 🔧 Instalação

1. Clone o repositório:
```bash
git clone <repository-url>
cd brain-platform
```

2. Instale as dependências:
```bash
npm install
```

3. Configure as variáveis de ambiente:
```bash
# Crie um arquivo .env na raiz do projeto
VITE_SUPABASE_URL=your_supabase_url
VITE_SUPABASE_ANON_KEY=your_supabase_anon_key
```

4. Configure os secrets do Supabase:
- `OPENAI_API_KEY` - Para transcrição de áudio e processamento de texto
- `BRAIN_AI_API_KEY` - Para geração de respostas de IA

5. Execute as migrações do banco de dados:
```bash
# Via Supabase CLI ou SQL Editor
```

## 🚀 Desenvolvimento

Inicie o servidor de desenvolvimento:
```bash
npm run dev
```

O aplicativo estará disponível em `http://localhost:8080`

## 🏗️ Build

Gere a versão de produção:
```bash
npm run build
```

Preview da build de produção:
```bash
npm run preview
```

## 📁 Estrutura do Projeto

```
brain-platform/
├── src/
│   ├── components/          # Componentes React reutilizáveis
│   │   ├── admin/          # Componentes da área administrativa
│   │   ├── ai-center/      # Gestão de agentes IA
│   │   ├── kanban/         # Board Kanban
│   │   ├── messages/       # Sistema de mensagens
│   │   ├── permissions/    # Controle de acesso
│   │   ├── project-setup/  # Setup de projetos
│   │   └── ui/            # Componentes base (shadcn)
│   ├── hooks/              # React hooks customizados
│   ├── lib/                # Utilitários e serviços
│   │   ├── services/      # Serviços de API
│   │   ├── stores/        # Stores Zustand
│   │   ├── types/         # Tipos TypeScript
│   │   └── utils/         # Funções auxiliares
│   ├── pages/              # Páginas/rotas da aplicação
│   │   ├── admin/         # Páginas administrativas
│   │   └── projects/      # Páginas de projetos
│   ├── integrations/       # Integrações externas
│   │   └── supabase/      # Cliente e tipos Supabase
│   └── App.tsx            # Componente principal
├── supabase/
│   ├── functions/          # Edge Functions
│   └── migrations/         # Migrações do banco
└── public/                 # Arquivos estáticos
```

## 🔐 Segurança

O projeto implementa diversas práticas de segurança:

- **Row Level Security (RLS)**: Políticas de acesso a nível de linha no banco
- **JWT Authentication**: Autenticação via tokens seguros
- **HTTPS**: Todas as comunicações são criptografadas
- **Sanitização de Logs**: Sem exposição de dados sensíveis
- **Validação de Inputs**: Validação rigorosa com Zod
- **CORS Configurado**: Apenas origens permitidas
- **Rate Limiting**: Proteção contra abuso de APIs
- **Dependências Auditadas**: Atualizações regulares de segurança

## 👥 Tipos de Usuário

- **Admin**: Acesso total ao sistema
- **Project Manager**: Gestão de projetos e equipes
- **Gerente**: Visualização e edição de projetos
- **Agent User**: Acesso padrão de usuário
- **Viewer**: Apenas visualização

## 🔑 Permissões de Projeto

- **Owner**: Controle total do projeto
- **Manager**: Gestão de equipe e etapas
- **Member**: Edição e comentários
- **Viewer**: Apenas visualização
- **Guest**: Acesso limitado

## 📝 Scripts Disponíveis

- `npm run dev` - Inicia servidor de desenvolvimento
- `npm run build` - Build de produção
- `npm run build:dev` - Build de desenvolvimento
- `npm run preview` - Preview da build
- `npm run lint` - Executa linter ESLint

## 🤝 Contribuindo

1. Fork o projeto
2. Crie uma branch para sua feature (`git checkout -b feature/MinhaFeature`)
3. Commit suas mudanças (`git commit -m 'Adiciona MinhaFeature'`)
4. Push para a branch (`git push origin feature/MinhaFeature`)
5. Abra um Pull Request

## 📄 Licença

Este projeto é proprietário e confidencial.

## 📞 Suporte

Para dúvidas ou suporte, entre em contato com a equipe de desenvolvimento.

---

Desenvolvido com ❤️ pela equipe Brain Platform
