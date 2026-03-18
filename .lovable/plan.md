

## Plano: Reestruturar Pastas do SharePoint por Projeto ✅ IMPLEMENTADO

### Estrutura Implementada

```text
20. Brain/
  └── [Nome do Projeto - Cliente]/
        ├── Documentos do Setup/          ← arquivos uploaded no setup
        ├── Ficha do Projeto.pdf          ← (a ser gerado futuramente)
        ├── Deliverable 1/
        │     ├── Task 1/
        │     │     └── (docs gerados + uploads)
        │     ├── Task 2/
        │     └── Task 3/
        └── Deliverable 2/
              └── Task 1/
```

### Alterações Realizadas

| Arquivo | Mudança |
|---------|---------|
| `supabase/functions/_shared/sharepointHelper.ts` | Nova `ensureDeliverableTaskFolder()`, `ensureProjectFolder()` atualizado com clientName e setupFolder |
| `supabase/functions/projects-api/index.ts` | Passa cliente no nome da pasta, salva `sharepoint_setup_folder_id` |
| `supabase/functions/generate-agent-pdf/index.ts` | Upload organizado por deliverable/task via `ensureDeliverableTaskFolder` |
| `supabase/functions/stage-requests-api/index.ts` | Upload organizado por deliverable/task via `ensureDeliverableTaskFolder` |
| `src/lib/services/newProjectService.ts` | Upload dos docs do setup para subpasta "Documentos do Setup" |
| Migration SQL | Adicionados campos `sharepoint_setup_folder_id` (projects), `sharepoint_folder_id` (deliverables, tasks) |
