

## Plano: Reestruturar Pastas do SharePoint por Projeto

### Situação Atual

Hoje, ao criar um projeto, o sistema cria apenas:
```text
20. Brain/
  └── [Nome do Projeto]/
        └── (todos os documentos ficam na raiz desta pasta)
```

Todos os documentos (aprovados, editados, slides) são salvos diretamente na pasta raiz do projeto, sem organização por deliverable ou task.

### Estrutura Desejada (conforme diagrama)

```text
20. Brain/
  └── [Nome do Projeto - Cliente]/
        ├── Documentos do Setup/          ← arquivos uploaded no setup
        ├── Ficha do Projeto.pdf          ← PDF com info do setup
        ├── Deliverable 1/
        │     ├── Task 1/
        │     │     └── (docs gerados + uploads)
        │     ├── Task 2/
        │     └── Task 3/
        ├── Deliverable 2/
        │     ├── Task 1/
        │     ├── Task 2/
        │     └── Task 3/
        └── Deliverable 3/
              └── Task 1/
```

---

### Alterações Necessárias

#### 1. Atualizar `sharepointHelper.ts` -- Nova função `ensureDeliverableTaskFolder`

Criar uma função que, dado um `projectFolderId`, `deliverableName` e `taskName`, cria (ou encontra) a hierarquia de subpastas:
- `Pasta do Projeto / [Deliverable Name] / [Task Name]`

Atualizar `ensureProjectFolder` para:
- Incluir o nome do cliente no nome da pasta raiz (`Nome do Projeto - Cliente`)
- Criar a subpasta `Documentos do Setup` automaticamente
- Retornar o ID da pasta de setup também

#### 2. Atualizar `projects-api/index.ts` -- `handleCriar`

- Passar o cliente no nome da pasta: `${body.nome} - ${body.cliente}`
- Salvar o ID da pasta de setup no banco (novo campo `sharepoint_setup_folder_id` ou reutilizar metadata)
- Gerar e fazer upload da "Ficha do Projeto" (PDF com dados do setup) na raiz da pasta do projeto

#### 3. Atualizar `newProjectService.ts` -- Upload de documentos do setup

Após criar o projeto, os `uploadedDocuments` do setup devem ser enviados para a subpasta `Documentos do Setup` no SharePoint (via chamada à edge function).

#### 4. Atualizar `stage-requests-api` e `generate-agent-pdf` -- Organizar por Deliverable/Task

Quando um documento é aprovado ou gerado para uma task:
- Buscar o deliverable e task associados
- Usar `ensureDeliverableTaskFolder` para obter/criar a pasta correta
- Fazer upload do arquivo na pasta da task (não mais na raiz do projeto)

#### 5. Migration SQL (opcional)

Adicionar campo `sharepoint_setup_folder_id` na tabela `projects` para guardar referência da pasta de documentos do setup. Opcionalmente, adicionar `sharepoint_folder_id` nas tabelas `project_deliverables` e `project_tasks` para cache dos IDs de pasta.

---

### Resumo de Arquivos a Editar

| Arquivo | Mudança |
|---------|---------|
| `supabase/functions/_shared/sharepointHelper.ts` | Nova função `ensureDeliverableTaskFolder`, atualizar `ensureProjectFolder` para incluir cliente e criar pasta de setup |
| `supabase/functions/projects-api/index.ts` | Passar cliente no nome, gerar Ficha do Projeto PDF |
| `src/lib/services/newProjectService.ts` | Upload dos docs do setup para subpasta SharePoint |
| `supabase/functions/stage-requests-api/index.ts` | Usar pastas de deliverable/task ao fazer upload |
| `supabase/functions/generate-agent-pdf/index.ts` | Usar pastas de deliverable/task ao fazer upload |
| Migration SQL | Campos `sharepoint_setup_folder_id` em projects, opcionalmente `sharepoint_folder_id` em deliverables/tasks |

