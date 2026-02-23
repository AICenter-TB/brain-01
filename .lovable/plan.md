```markdown
# Redesign Completo da Tela de Criação de Projetos

## Visão Geral

Substituir o fluxo atual de 6 etapas por um novo fluxo de **3 etapas**, baseado na hierarquia do AI Center:

Methodology → Deliverable → Task

Separação obrigatória entre:

- **Template (AI Center)** → Estrutura base reutilizável
- **Instância do Projeto** → Estrutura customizada criada no setup

O projeto nasce como `draft` e só se torna `active` após validação completa.

---

# Nova Arquitetura de 3 Etapas


```

Etapa 1: Basic Info Etapa 2: Team & Schedule Etapa 3: Definition  
+----------------------------+ +-----------------------------+ +-----------------------------+  
| Client | | Team Configuration | | Status + Warnings |  
| Project Name | | Select from Directory | | Preview completo |  
| Sector/Industry | | Team Members table | | - Identidade |  
| Project Description | | | | - Estrutura |  
| + Upload Briefing (AI) | | Schedule Deliverables | | - Team |  
| + Refine Setup AI | | & Tasks | | - Cronograma |  
| | | - Assign members | | - Similar Projects |  
| Upload Documents | | - Start/End por task | | - Network People |  
| Select Methodology | | + Add Deliverables | | |  
| Deliverables | | | | Start Project |  
| Tasks | | Gantt (Task + Macro) | +-----------------------------+  
| Tasks Plus | | Similar Projects |  
| Similar Projects (AI) | | Network People |  
| Preview Sidebar | | Preview Sidebar |  
+----------------------------+ +-----------------------------+

```

---

# Lifecycle do Projeto


```

status: "draft" | "active"

```

- Ao iniciar setup → `draft`
- Ao clicar **Start Project** → `active`
- Registrar `start_date`
- Calcular `completion_date` automaticamente

---

# Separação Template vs Instância

## Template (AI Center)

- methodologies
- stage_categories (Deliverables)
- stages (Tasks)
- agents
- stage_agents

## Instância do Projeto

Estrutura conceitual:


```

project  
projectMethodologies  
projectDeliverables  
projectTasks  
projectTaskAssignments

```

Nunca usar `agent_id` diretamente como task instanciada.  
Sempre criar instância própria no projeto.

---

# 1. Stepper (NewProjectStepper.tsx)

- 3 etapas: Basic Info, Team & Schedule, Definition
- Etapa ativa destacada
- Futuras desabilitadas
- Concluídas clicáveis
- Persistência ao trocar etapa
- Estado salvo como draft

---

# 2. Etapa 1 — Basic Info (Step1BasicInfo.tsx)

Layout:

- Coluna esquerda → formulário
- Coluna direita → `ProjectPreviewSidebar` (sticky)

---

## 2.1 Basic Info Card

- Client (dropdown com busca + criar novo inline)
- Project Name (obrigatório)
- Sector/Industry (obrigatório)

Validação para avançar:

- clientId != null
- projectName != ""
- sectorId != null

---

## 2.2 Project Description

- Textarea expansível
- Upload Briefing → `generate-project-briefing`
- Refine Setup AI → `refine-project-description`
- Loading states obrigatórios

---

## 2.3 Upload Documents

- Multi-upload (.txt, .pdf, .doc, .docx)
- Lista com nome, data, formato, remover
- Pipeline de embedding após upload
- Persistência no draft

---

## 2.4 Select Methodology (MethodologySelector.tsx)

- Grid 2x2
- Multi-seleção
- Card com ícone, nome, journey framework
- Ao selecionar:
  - Carregar deliverables relacionados
- Ao remover:
  - Remover deliverables e tasks vinculadas

---

## 2.5 Deliverables (DeliverableSelector.tsx)

- Filtrados por methodology_id
- Multi-seleção
- Card com:
  - Ícone
  - Cor
  - Nome
  - Descrição
  - Badge com contagem de tasks

---

## 2.6 Tasks (TaskSelector.tsx)

Agrupadas por deliverable.

Para cada task selecionada criar instância:


```

projectTask {  
id  
templateStageId  
deliverableId  
isPlus: boolean  
order: number  
assigneeId: null  
startDate: null  
endDate: null  
}

```

### + More Tasks

- Importar tasks de outros deliverables/metodologias
- Identificação visual distinta

### + Add Tasks Plus

- Tasks horizontais (isPlus = true)
- Inseridas abaixo da task origem

---

## 2.7 Similar Projects (SimilarProjectsSection.tsx)

- Endpoint: `find-similar-projects`
- Top 3
- Seleção 0–3
- Apenas contexto
- Não altera estrutura automaticamente

---

## 2.8 Preview Sidebar (ProjectPreviewSidebar.tsx)

Exibe em tempo real:

- Nome
- Cliente
- Setor
- Metodologias
- Deliverables
- Tasks
- Tasks Plus
- Similar Projects
- Documentos

Sticky após upload documents.

---

# 3. Etapa 2 — Team & Schedule (Step2TeamSchedule.tsx)

Layout:

- Esquerda → configuração
- Direita → Preview Sidebar

---

## 3.1 Team Configuration

- Select from Directory (profiles)
- Tabela:
  - Name
  - Email
  - Role
  - Remove

Roles:

- Admin
- Project Manager / PO
- Especialista
- C-Level
- Designer

Validação obrigatória:

- Pelo menos 1 membro com role = Project Manager / PO

---

## 3.2 Schedule Deliverables & Tasks (ScheduleDeliverables.tsx)

Para cada `projectTask`:

Campos:

- Assignee (dropdown membros do time)
- Start Date
- End Date

Validações:

- End ≥ Start
- Assignee obrigatório antes de ativar projeto

Deliverable sem tasks → warning

---

## 3.3 Cronograma Visual (ProjectGanttChart.tsx)

### View Task

- Barra por task
- Cor do deliverable
- Avatar do responsável

### View Macro

- Consolidado por deliverable
- Início = menor start
- Fim = maior end

### Completion Date

- Maior EndDate de todas as tasks

---

## 3.4 Similar Projects

Permite revisar seleção.

---

## 3.5 Network People Projects

- Lista experts dos projetos similares selecionados
- Apenas visual
- Oculta se nenhum projeto selecionado

---

# 4. Etapa 3 — Definition (Step3Definition.tsx)

Tela centralizada.

---

## 4.1 Warning Engine

Função central:


```

getProjectSetupWarnings(projectState): Warning[]

```

Possíveis warnings:

- Nenhum PM/PO
- Nenhuma metodologia
- Nenhum deliverable
- Deliverable sem tasks
- Task sem responsável
- Task sem datas
- Datas inválidas

Se houver warnings:

- Exibir lista
- Bloquear botão Start Project

Se não houver:

- Exibir mensagem "Congratulations!"

---

## 4.2 Preview Completo

Inclui:

- Identidade
- Descrição
- Documentos
- Metodologias
- Deliverables
- Tasks
- Tasks Plus
- Similar Projects
- Team
- Cronograma
- Network People

---

## 4.3 Start Project

Ao clicar:

1. Revalidar warnings
2. status = active
3. Registrar start_date
4. Calcular completion_date
5. Persistir tudo
6. Redirecionar para dashboard

---

# 5. Store Atualizado (Zustand)


```

{  
// Identidade  
clientId  
projectName  
sectorId  
description

// Estrutura  
selectedMethodologies: string[]  
projectDeliverables: ProjectDeliverable[]  
projectTasks: ProjectTask[]

// IA  
similarProjects: SimilarProject[]

// Time  
teamMembers: TeamMember[]

// Documentos  
uploadedDocuments: UploadedDoc[]

// Lifecycle  
status: "draft" | "active"  
}

```

Schedule deve estar dentro de `projectTasks`.

---

# 6. Persistência

- Salvar draft ao trocar etapa
- Possível auto-save
- Retomar draft se usuário sair

---

# 7. Sequência de Implementação

1. Modelar instância de projeto
2. Criar Warning Engine
3. Refatorar Store
4. Implementar lifecycle draft/active
5. Criar Stepper
6. Criar Sidebar
7. Implementar Step 1
8. Instanciar projectTasks corretamente
9. Implementar Step 2 (schedule baseado em projectTasks)
10. Implementar Gantt (task + macro)
11. Implementar Step 3 + warnings
12. Implementar Edge Functions
13. Ajustar API de persistência
14. Testes de cenários críticos

```