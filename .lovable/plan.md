

# Plano: Reestruturar o Setup de Projetos (Metodologia Bespoke - 4 Steps)

## Resumo

Reorganizar o wizard de criação de projetos de **3 steps para 4 steps**, separando o conteúdo conforme os mockups fornecidos. A lógica e os componentes existentes serão reaproveitados, mas redistribuídos entre os novos steps.

---

## Estrutura Atual vs Nova

```text
ATUAL (3 steps)                    NOVO (4 steps)
─────────────────                  ──────────────────
Step 1: Basic Info                 Step 1: Basic Info
  - Client, Name, Sector             - Client, Name, Sector
  - Description + Briefing           - Description + Briefing
  - Upload Documents                 - Upload Documents
  - Methodologies                    - Preview sidebar
  - Deliverables
  - Tasks                          Step 2: Execution Blocks
  - Independent Items                - Execution Blocks (blocos com deliverables/tasks)
  - Similar Projects                 - Create Task modal (novo)
  - Preview sidebar                  - Independent Items / Free Tasks
                                     - Similar Projects
Step 2: Team & Schedule
  - Team Configuration             Step 3: Team & Schedule
  - Schedule Deliverables             - Team Configuration
  - Gantt Chart                      - Execution Blocks com datas
  - Preview sidebar                  - Auto-fill Dates AI
                                     - Gantt Chart
Step 3: Definition                   - Preview sidebar
  - Review + Launch
                                   Step 4: Definition
                                     - Review + Launch
```

---

## Etapas de Implementação

### 1. Atualizar o Stepper para 4 steps

**Arquivo**: `src/components/project-setup/NewProjectStepper.tsx`

- Alterar o array `STEPS` de 3 para 4:
  1. "Basic Info" / "Identity, Structure & documents"
  2. "Execution Blocks" / "Choose methodology and tasks"
  3. "Team & Schedule" / "Members, dates & timeline"
  4. "Definition" / "Review & Launch"

### 2. Refatorar Step1BasicInfo (simplificar)

**Arquivo**: `src/components/project-setup/Step1BasicInfo.tsx`

- **Remover** as seções: Methodologies, Deliverables, Tasks, Independent Items, Similar Projects
- **Manter** apenas: Header, Basic Information card, Project Description card, Upload Documents card, Preview sidebar
- Resultado: step leve com apenas identidade do projeto

### 3. Criar Step2ExecutionBlocks (novo componente)

**Novo arquivo**: `src/components/project-setup/Step2ExecutionBlocks.tsx`

- Título: "Project Structure" / "Select methodologies, deliverables, and tasks..."
- **Mover** para cá: MethodologySelector, DeliverableSelector, TaskSelector
- **Adicionar conceito de "Execution Block"**: card numerado com nome editável, contendo deliverables e tasks
  - Drag para reordenar blocos
  - Botão duplicar bloco
  - Botão remover bloco (com confirmação modal)
  - Botão "Add Default Tasks" (insere tasks do template)
  - Botão "Create Task" (abre modal novo)
  - Botão "+ Add Block" (adiciona bloco vazio)
- **Mover** para cá: Independent Items (StandaloneDeliverablesSection, FreeTasksSection)
- **Mover** para cá: SimilarProjectsSection

### 4. Criar modal "Create Task" (novo componente)

**Novo arquivo**: `src/components/project-setup/CreateTaskModal.tsx`

Conforme mockup (TELA 3), com:
- Task title (input, 80 chars, obrigatório)
- Description (textarea, 80 chars)
- Type of execution (radio): "Add AI agent" / "No AI agent"
- Data scope (checkbox múltiplo): "Internal Analysis" / "External Search"
- Botões Cancel e Save Task
- Mensagem "Tasks can be edited later."
- Salva task no store vinculada ao bloco ativo

### 5. Atualizar o store para suportar Execution Blocks

**Arquivo**: `src/lib/stores/newProjectSetupStore.ts`

- Adicionar type `ExecutionBlock` com: `id`, `name`, `order`, `deliverableIds[]`
- Adicionar campo `executionBlocks: ExecutionBlock[]` ao store
- Adicionar actions: `addBlock`, `removeBlock`, `updateBlock`, `reorderBlocks`, `duplicateBlock`
- Manter compatibilidade com deliverables/tasks existentes (blocos referenciam deliverableIds)

### 6. Renumerar Step2TeamSchedule → Step3TeamSchedule

**Arquivo**: `src/components/project-setup/Step2TeamSchedule.tsx` (rename lógico)

- Nenhuma mudança funcional, apenas será renderizado no step 3 agora
- O conteúdo de "Execution Blocks com datas" já existe lá (DeliverableScheduleCard)
- Renomear seção header para "Execution Blocks" conforme mockup

### 7. Atualizar Step3Definition → Step4

**Arquivo**: `src/components/project-setup/Step3Definition.tsx`

- Nenhuma mudança funcional, será renderizado no step 4

### 8. Atualizar ProjectSetup.tsx (orquestrador)

**Arquivo**: `src/pages/projects/ProjectSetup.tsx`

- `totalSteps = 4`
- Adicionar `Step2ExecutionBlocks` no `renderStep` case 2
- Mover `Step2TeamSchedule` para case 3
- Mover `Step3Definition` para case 4
- Ajustar validação `canProceed()` para 4 steps
- Ajustar navegação (botões Previous/Next aparecem nos steps 1-3)

---

## Detalhes Técnicos

- **Execution Blocks**: Estrutura local no Zustand store. Cada bloco agrupa deliverableIds. Na persistência final (saveNewProject), os blocos são convertidos em metadata ou na hierarquia existente.
- **Create Task modal**: Tasks criadas manualmente terão `templateAgentId` vazio e flags `hasAgent`, `dataScope` (internal/external).
- **Reorder**: Usar `@dnd-kit` já instalado no projeto para drag-and-drop de blocos.
- **Duplicate block**: Clona o bloco e suas tasks associadas com novos IDs.

