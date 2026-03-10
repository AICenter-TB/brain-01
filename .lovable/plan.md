

## Plano: Redesign da Seção de Usuários com Permissões Granulares por Toggle

### Contexto
Atualmente a tabela de usuários mostra colunas genéricas (User Type, System Role, Created, Actions). O design alvo (imagem anexa) exige:
- Colunas de permissão com **toggles on/off por usuário**: Create Project, Edit Project, Task Execution, View All Projects, My Projects, BackOffice, Admin
- Formulário de criação com dropdown "Tipo de Usuário" mostrando grupos de permissão
- Legenda explicativa abaixo da tabela
- Possibilidade de **override individual** (ex: um Especialista com BackOffice ligado)

### Nova Tabela no Supabase

```sql
-- Armazena overrides de permissão por usuário (independente do role)
CREATE TABLE public.user_permission_overrides (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid REFERENCES auth.users(id) ON DELETE CASCADE NOT NULL,
  permission_group text NOT NULL,
  enabled boolean NOT NULL DEFAULT false,
  updated_at timestamptz DEFAULT now(),
  updated_by uuid REFERENCES auth.users(id),
  UNIQUE(user_id, permission_group)
);

ALTER TABLE public.user_permission_overrides ENABLE ROW LEVEL SECURITY;
```

**Grupos de Permissão** (7 colunas da tabela):

| Grupo | Descrição |
|-------|-----------|
| `create_project` | Criar Projetos, Editar Projetos |
| `edit_project` | Editar Projetos existentes |
| `task_execution` | Executar projetos, Ver Cronograma, Executar Tasks |
| `view_all_projects` | Acessar todos os projetos |
| `my_projects` | Executar projetos próprios, Ver Cronograma |
| `backoffice` | Acessar página Backoffice |
| `admin` | Full Access Brain, Create Deliverables/Tasks/Agents, Add/Edit Users |

### Mudanças por Arquivo

**1. `src/lib/types/permissions.ts`**
- Adicionar constante `PERMISSION_GROUPS` com os 7 grupos, labels, descrições e mapeamento para `SystemPermission[]`
- Adicionar função `getDefaultGroupsForRole(role)` que retorna quais grupos estão ON por default para cada UserRole

**2. `src/pages/admin/Users.tsx`** — Redesign completo da tabela
- Substituir colunas atuais por: Admin Users | E-mail | Create Project | Edit Project | Task Execution | View All Projects | My Projects | BackOffice | Admin | Ações
- Cada célula de permissão renderiza um `Switch` colorido (verde=ON, vermelho=OFF)
- Toggle chama mutation para salvar em `user_permission_overrides`
- Adicionar seção **Legend** abaixo da tabela
- Buscar `user_permission_overrides` junto com profiles na query

**3. `src/components/admin/UserInvitationForm.tsx`**
- Manter dropdown "Tipo de Usuário" existente (já funciona com `UserRoleSelect`)
- Os toggles padrão são definidos automaticamente pelo role selecionado ao criar

**4. `src/components/admin/UserEditDialog.tsx`**
- Adicionar seção de toggles de permissão (mesmos 7 grupos) editáveis
- Carregar overrides existentes e permitir alteração

**5. `src/hooks/useSystemPermissions.ts`**
- Consultar `user_permission_overrides` além da matriz de role
- Override individual tem prioridade sobre o default do role

**6. Migration SQL**
- Criar tabela `user_permission_overrides`
- RLS: admins podem CRUD, usuários podem SELECT own
- Função `get_user_effective_permissions` que combina role defaults + overrides

### Fluxo de Dados

```text
Role (especialista) → Default groups (my_projects=ON, resto=OFF)
                          ↓
              user_permission_overrides (backoffice=ON override)
                          ↓
              Resultado efetivo: my_projects=ON, backoffice=ON
```

### Estimativa: 5 tarefas
1. Criar migration SQL (tabela + RLS + seed defaults)
2. Atualizar `permissions.ts` com grupos de permissão
3. Redesign da tabela de usuários com toggles
4. Atualizar formulários de criação/edição com toggles
5. Integrar overrides no `useSystemPermissions`

