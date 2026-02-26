

# Seção "Similar Projects" na Criação de Projeto

## Contexto
O cliente quer uma seção que busca projetos similares do portfólio existente (baseado no contexto do projeto sendo criado) e os exibe como cards para referência. Já existe infraestrutura no store (`similarProjects`, `setSimilarProjects`, `toggleSimilarProject`) e um hook de busca vetorial (`useProjectVectorization.searchSimilarProjects`).

## Proposta de Implementação

### Posicionamento
- Nova seção ao final da Etapa 1 (`Step1BasicInfo.tsx`), após "Project Structure" e antes dos itens independentes
- Card com título "Similar Projects" e subtítulo explicativo

### Comportamento
1. **Trigger automático**: Ao preencher descrição + setor (ou clicar um botão "Find Similar"), dispara busca vetorial via `searchSimilarProjects`
2. **Botão manual**: Botão "Search Similar Projects" que usa a descrição atual como query
3. **Resultados**: Exibe até 3 projetos em grid horizontal (como no PDF)
4. **Cada card mostra**:
   - Nome do projeto
   - Cliente
   - Trecho da descrição (truncado)
   - Progresso (badge)
   - Botão "View" → abre modal com detalhes completos (deliverables, tasks, equipe)
   - Checkbox de seleção (toggle no store)
5. **Seleção**: 0 a 3 projetos selecionáveis → ficam salvos no store como contexto de referência

### Componentes

**1. `SimilarProjectsSection.tsx`** (novo)
- Seção com botão de busca
- Estado de loading (skeleton cards)
- Estado vazio ("No similar projects found")
- Grid de `SimilarProjectCard`

**2. `SimilarProjectCard.tsx`** (novo)
- Card com nome, cliente, descrição truncada, progresso
- Botão "View" → abre `SimilarProjectDetailModal`
- Toggle de seleção (borda highlight quando selecionado)

**3. `SimilarProjectDetailModal.tsx`** (novo)
- Modal com dados completos do projeto clicado
- Busca deliverables e tasks do projeto via `project_deliverables` e `project_tasks`
- Exibe equipe, cronograma, metodologias
- Apenas leitura (referência)

### Fluxo de dados
```
[Botão "Search"] → useProjectVectorization.searchSimilarProjects(description)
  → Retorna IDs de projetos
  → Fetch detalhes dos projetos (nome, cliente, progresso) via query
  → store.setSimilarProjects(results)
  → Renderiza cards
```

### Integração no Store
Já existe tudo necessário: `SimilarProject`, `similarProjects[]`, `setSimilarProjects`, `toggleSimilarProject`. Basta usar.

### Alterações
1. **Criar** `src/components/project-setup/SimilarProjectsSection.tsx`
2. **Criar** `src/components/project-setup/SimilarProjectCard.tsx`
3. **Criar** `src/components/project-setup/SimilarProjectDetailModal.tsx`
4. **Editar** `src/components/project-setup/Step1BasicInfo.tsx` — importar e posicionar `SimilarProjectsSection` após a seção de estrutura

### UX
- Cards com glassmorphism sutil e borda highlight quando selecionados
- Loading skeleton durante busca
- Badge "Selected" nos cards escolhidos
- Mínimo de informação preenchida exigido para buscar (descrição com > 20 caracteres)
- Projetos selecionados aparecem no Preview Sidebar

