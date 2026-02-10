
# Plano: Reestruturar AI Center com Metodologias e Agentes Plus

## Resumo

Transformar a aba "AI Center" do painel Admin para suportar a nova hierarquia:
**Metodologia** > **Estagios (ordenados)** > **Agentes (ordenados, com tipo Plus)**

---

## O que muda conceitualmente

A tabela `stage_categories` atual passa a se chamar **Metodologias** (apenas renomeando na UI, a tabela do banco permanece `stage_categories` para evitar migracao destrutiva). Os stages ja pertencem a uma categoria via `category_id` -- isso vira o vinculo com a metodologia. E os agentes ficam vinculados aos stages via `agent_id` + a tabela pivot que vamos criar para suportar **multiplos agentes por stage, com ordem**.

---

## 1. Alteracoes no Banco de Dados (Migrations)

### 1.1 Adicionar campo `is_plus` e `plus_dependencies` na tabela `agents`

```sql
ALTER TABLE agents ADD COLUMN is_plus boolean NOT NULL DEFAULT false;
ALTER TABLE agents ADD COLUMN plus_dependencies uuid[] DEFAULT '{}';
```

- `is_plus`: indica se o agente e do tipo Plus
- `plus_dependencies`: array de UUIDs de agentes que precisam ter suas etapas finalizadas antes deste agente Plus poder atuar

### 1.2 Criar tabela `stage_agents` (pivot para multiplos agentes por stage, com ordem)

```sql
CREATE TABLE stage_agents (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  stage_id uuid NOT NULL REFERENCES stages(id) ON DELETE CASCADE,
  agent_id uuid NOT NULL REFERENCES agents(id) ON DELETE CASCADE,
  order_index integer NOT NULL DEFAULT 0,
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE(stage_id, agent_id)
);

ALTER TABLE stage_agents ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Allow all for authenticated users" ON stage_agents
  FOR ALL USING (true) WITH CHECK (true);
```

Isso permite que cada stage tenha varios agentes, cada um com sua ordem de execucao.

### 1.3 Adicionar `order_index` na tabela `stage_categories` (para ordenar metodologias)

```sql
ALTER TABLE stage_categories ADD COLUMN order_index integer NOT NULL DEFAULT 0;
```

---

## 2. Nova Visualizacao do AI Center (Frontend)

A aba "AI Center" tera **uma unica view integrada** em vez de 3 tabs separadas. O layout sera:

### Layout: Acordeao hierarquico (Accordion)

```text
+--------------------------------------------------+
| AI Center                              [+ Nova Metodologia] |
+--------------------------------------------------+
|                                                    |
| [Busca global...]                                  |
|                                                    |
| v  Internal Diagnosis          (#6366f1)   [Edit] |
|    Descricao da metodologia...                     |
|                                                    |
|    1. Senior Interview Proposal Review   [Edit]    |
|       Agentes:                                     |
|       1. Senior Interview Proposal Review  [Plus]  |
|       2. Outro Agente                              |
|                                                    |
|    2. Senior Interview Transcript Analysis [Edit]  |
|       Agentes:                                     |
|       1. Senior Transcript Analysis                |
|                                                    |
| v  External Diagnosis          (#8b5cf6)   [Edit] |
|    ...                                             |
+--------------------------------------------------+
```

- **Nivel 1**: Metodologias (accordion, expansivel, com cor e icone)
- **Nivel 2**: Estagios ordenados dentro da metodologia (lista numerada)
- **Nivel 3**: Agentes ordenados dentro de cada estagio, com badge "Plus" se aplicavel

### Acoes disponiveis:
- Criar/Editar/Deletar Metodologia (o que hoje e "Stage Category")
- Criar/Editar/Deletar Stage dentro de uma metodologia
- Adicionar/Remover/Reordenar Agentes dentro de um stage
- Marcar agente como Plus e selecionar dependencias

---

## 3. Componentes a Criar/Modificar

### 3.1 `AICenter.tsx` (Modificar)
- Remover as 3 tabs (Agents, Stage Categories, Stages)
- Criar uma view unica com o componente `MethodologiesView`

### 3.2 `MethodologiesView.tsx` (Novo)
- Busca dados de `stage_categories` com `stages` e `stage_agents` aninhados
- Renderiza accordion hierarquico
- Botao "+ Nova Metodologia" no topo
- Busca global por nome

### 3.3 `MethodologyFormDialog.tsx` (Renomear de StageCategoryFormDialog)
- Mesmo formulario atual de categoria, com campo `order_index` adicionado

### 3.4 `StageFormDialog.tsx` (Modificar)
- Remover campo `agent_id` unico
- Adicionar secao para gerenciar multiplos agentes (via `stage_agents`)
- Drag-and-drop ou botoes up/down para reordenar agentes

### 3.5 `AgentFormDialog.tsx` (Modificar)
- Adicionar toggle `is_plus`
- Quando `is_plus = true`, exibir multi-select para `plus_dependencies` (selecionar quais agentes precisam ser finalizados antes)

### 3.6 `StagesManagement.tsx` e `StageCategoriesManagement.tsx`
- Mantidos como fallback mas a visualizacao principal sera a `MethodologiesView`

---

## 4. Edge Function `stages-api` (Modificar)

Adicionar actions:
- `listar_stage_agents`: lista agentes de um stage com ordem
- `adicionar_stage_agent`: vincula agente a um stage com ordem
- `remover_stage_agent`: remove vinculo
- `reordenar_stage_agents`: atualiza ordem dos agentes num stage

---

## 5. Secao Tecnica - Sequencia de Implementacao

1. **Migration**: Adicionar `is_plus`, `plus_dependencies` em `agents` + criar `stage_agents` + `order_index` em `stage_categories`
2. **Edge Function**: Atualizar `stages-api` e `agents-api` para suportar novos campos
3. **Deploy Edge Functions**
4. **Frontend**: Criar `MethodologiesView` com accordion hierarquico
5. **Frontend**: Modificar `AgentFormDialog` para suportar Plus
6. **Frontend**: Modificar `StageFormDialog` para multiplos agentes
7. **Frontend**: Atualizar `AICenter.tsx` para usar nova view
8. **Testes**: Validar CRUD completo da hierarquia

---

## 6. Dados Existentes

Os dados atuais ja seguem a hierarquia desejada:
- 5 metodologias (stage_categories): Internal Diagnosis, External Diagnosis, Ideation Session, Innovation Battlefields, Business Model
- 14 stages ja vinculados com `category_id` e `order_index`
- Cada stage ja tem 1 agente via `agent_id`

A migracao criara registros em `stage_agents` baseados nos vinculos existentes de `stages.agent_id`, garantindo compatibilidade retroativa.
