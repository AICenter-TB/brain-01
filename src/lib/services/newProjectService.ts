/**
 * Service para persistir projetos usando o novo store (newProjectSetupStore).
 * 
 * Fluxo:
 * 1. Cria o projeto via projects-api (Edge Function)
 * 2. Persiste metodologias, deliverables, tasks e team via secureClient (data-proxy)
 */

import { entityApi, secureClient } from '@/lib/secureClient';
import type {
  ExecutionBlock,
  ProjectDeliverable,
  ProjectTask,
  TeamMember,
  UploadedDoc,
} from '@/lib/stores/newProjectSetupStore';

export interface NewProjectPayload {
  // Identity
  clientId: string;
  clientName: string;
  projectName: string;
  sectorId: string;
  sectorName: string;
  description: string;

  // Structure (legacy — methodology/deliverable flow)
  selectedMethodologyIds: string[];
  projectDeliverables: ProjectDeliverable[];
  // New flow — execution blocks
  executionBlocks: ExecutionBlock[];
  projectTasks: ProjectTask[];

  // Team
  teamMembers: TeamMember[];

  // Documents
  uploadedDocuments: UploadedDoc[];

  // Status
  status: 'draft' | 'active';
}

export interface SaveNewProjectResult {
  success: boolean;
  projectId?: string;
  error?: string;
}

/**
 * Persiste um novo projeto com todas as entidades relacionadas.
 */
export async function saveNewProject(
  payload: NewProjectPayload,
  userId: string
): Promise<SaveNewProjectResult> {
  try {
    // 1. Criar o projeto via projects-api
    const { data: projectResult, error: projectError } = await entityApi.call<{ id: string }>(
      'projects-api',
      'criar',
      {
        nome: payload.projectName,
        cliente: payload.clientName,
        descricao: payload.description,
        tipoProjeto: payload.sectorName,
        status: payload.status,
        pmPoId: userId, // O criador do projeto é automaticamente o PM/PO
      }
    );

    if (projectError || !projectResult?.id) {
      console.error('Error creating project:', projectError);
      return { success: false, error: typeof projectError === 'string' ? projectError : projectError?.message || 'Failed to create project' };
    }

    const projectId = projectResult.id;

    // 2. Persistir metodologias vinculadas
    if (payload.selectedMethodologyIds.length > 0) {
      const methodologies = payload.selectedMethodologyIds.map(methodologyId => ({
        project_id: projectId,
        methodology_id: methodologyId,
      }));

      const { error: methError } = await secureClient
        .from('project_methodologies')
        .insert(methodologies);

      if (methError) {
        console.error('Error inserting project methodologies:', methError);
        // Não falha a operação inteira por causa de metodologias
      }
    }

    // 3. Persistir deliverables instanciados
    // Mapeia IDs locais para IDs do banco. No fluxo NOVO, cada execution block
    // também é persistido como um project_deliverable (a tabela representa "blocos" no schema atual).
    const deliverableIdMap: Record<string, string> = {};
    const blockIdMap: Record<string, string> = {};

    // 3a. Legacy deliverables (mantemos para compat com fluxos antigos)
    if (payload.projectDeliverables.length > 0) {
      for (let i = 0; i < payload.projectDeliverables.length; i++) {
        const d = payload.projectDeliverables[i];
        const newId = crypto.randomUUID();
        const deliverableData = {
          id: newId,
          project_id: projectId,
          template_category_id: d.templateCategoryId || null,
          methodology_id: d.methodologyId || null,
          name: d.name,
          description: d.description || null,
          color: d.color || '#6366f1',
          icon: d.icon || null,
          icon_url: d.iconUrl || null,
          order: i,
          status: 'not_started' as const,
          completion_percentage: 0,
        };

        const { error: dError } = await secureClient
          .from('project_deliverables')
          .insert(deliverableData);

        if (dError) {
          console.error('Error inserting deliverable:', dError);
          continue;
        }

        deliverableIdMap[d.id] = newId;
      }
    }

    // 3b. Execution blocks → project_deliverables (novo fluxo)
    // Cada execution block é persistido como um project_deliverable.
    // IMPORTANTE: blocos sem tasks também devem ser persistidos para aparecer no dashboard.
    if (payload.executionBlocks.length > 0) {
      const sortedBlocks = [...payload.executionBlocks].sort(
        (a, b) => (a.order || 0) - (b.order || 0)
      );
      const baseOrder = payload.projectDeliverables.length;
      let blockInsertFailures = 0;
      for (let i = 0; i < sortedBlocks.length; i++) {
        const b = sortedBlocks[i];
        const newId = crypto.randomUUID();
        const blockData = {
          id: newId,
          project_id: projectId,
          name: b.name,
          color: '#6366f1',
          order: baseOrder + i,
          status: 'not_started' as const,
          completion_percentage: 0,
          due_date: b.dueDate || null,
        };

        const { error: bError } = await secureClient
          .from('project_deliverables')
          .insert(blockData);

        if (bError) {
          console.error('[saveNewProject] Failed to insert execution block:', b.name, bError);
          blockInsertFailures++;
          continue;
        }

        blockIdMap[b.id] = newId;
        console.log('[saveNewProject] Block persisted:', b.name, '→', newId);
      }
      if (blockInsertFailures > 0) {
        console.warn(`[saveNewProject] ${blockInsertFailures}/${sortedBlocks.length} blocks failed to persist`);
      }
    }

    // 4. Persistir tasks instanciadas
    if (payload.projectTasks.length > 0) {
      const tasksToInsert = payload.projectTasks
        .map(t => {
          // Prioriza blockId (novo flow) sobre deliverableId legacy
          const targetDeliverableId = (t.blockId && blockIdMap[t.blockId])
            || (t.deliverableId && deliverableIdMap[t.deliverableId])
            || null;
          if (!targetDeliverableId) return null;
          return {
            project_id: projectId,
            deliverable_id: targetDeliverableId,
            template_stage_id: t.templateStageId || null,
            template_agent_id: t.templateAgentId || null,
            name: t.name,
            description: t.description || null,
            is_plus: t.isPlus,
            is_external: t.isExternal,
            order: t.order,
            assignee_id: t.assigneeIds?.[0] || null,
            start_date: t.startDate || null,
            end_date: t.endDate || null,
            color: t.color || null,
            icon: t.icon || null,
            status: 'not_started' as const,
          };
        })
        .filter((t): t is NonNullable<typeof t> => t !== null);

      if (tasksToInsert.length > 0) {
        const { error: tasksError } = await secureClient
          .from('project_tasks')
          .insert(tasksToInsert);

        if (tasksError) {
          console.error('Error inserting project tasks:', tasksError);
        }
      }
    }

    // 5. Persistir membros do time
    if (payload.teamMembers.length > 0) {
      const teamData = payload.teamMembers.map(m => ({
        project_id: projectId,
        nome: m.name,
        email: m.email,
        papel: m.role,
        cargo: m.role,
      }));

      const { error: teamError } = await secureClient
        .from('project_team_members')
        .insert(teamData);

      if (teamError) {
        console.error('Error inserting team members:', teamError);
      }
    }

    // 6. Upload real dos documentos do setup para o Storage + project_uploaded_documents
    if (payload.uploadedDocuments.length > 0) {
      for (const doc of payload.uploadedDocuments) {
        if (!doc.fileData) {
          console.warn('Skipping document without file data:', doc.name);
          continue;
        }
        try {
          const { error: uploadError } = await entityApi.documents.uploadDocument({
            project_id: projectId,
            file_name: doc.name,
            file_data: doc.fileData,
            file_type: doc.fileType || 'application/octet-stream',
            file_size: doc.fileSize || 0,
          });
          if (uploadError) {
            console.error('Error uploading setup document:', doc.name, uploadError);
          }
        } catch (uploadError) {
          // Não falhar a criação do projeto por causa de uploads do setup
          console.error('Unexpected error uploading setup document:', doc.name, uploadError);
        }
      }
    }

    // 7. Atribuir PM/PO role se existir no time
    const pmpo = payload.teamMembers.find(m => m.role === 'Project Manager / PO');
    if (pmpo?.profileId && pmpo.profileId !== userId) {
      // Atualizar pm_po_id no projeto
      await entityApi.call('projects-api', 'atualizar', {
        id: projectId,
        pmPoId: pmpo.profileId,
      });

      // Criar role de manager
      await secureClient
        .from('project_roles')
        .insert({
          user_id: pmpo.profileId,
          project_id: projectId,
          role: 'manager',
          assigned_by: userId,
        });
    }

    return { success: true, projectId };

  } catch (error: any) {
    console.error('Unexpected error saving new project:', error);
    return { success: false, error: error.message || 'An unexpected error occurred' };
  }
}
