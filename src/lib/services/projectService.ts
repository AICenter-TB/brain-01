import { type ProjectPayload } from "@/lib/project/buildPayload";
import { entityApi } from "@/lib/secureClient";

export interface SaveProjectResult {
  success: boolean;
  projectId?: string;
  error?: string;
}

export async function saveProject(payload: ProjectPayload, userId: string, pmpoId?: string): Promise<SaveProjectResult> {
  try {
    // Validate that PM/PO is provided
    if (!pmpoId) {
      return { success: false, error: 'A PM/PO must be assigned to the project' };
    }

    // Create the project via secure projects-api Edge Function
    const { data: projectResult, error: projectError } = await entityApi.call<{ id: string }>(
      'projects-api',
      'criar',
      {
        nome: payload.basic.nome,
        tipoProjeto: payload.basic.tipo,
        cliente: payload.basic.cliente,
        descricao: payload.basic.descricao,
        status: payload.status,
        pmPoId: pmpoId
      }
    );

    if (projectError || !projectResult?.id) {
      console.error('Error creating project:', projectError);
      return { success: false, error: projectError || 'Failed to create project' };
    }

    const projectId = projectResult.id;

    // Insert scope areas via data-proxy
    if (payload.scope.areasFoco.length > 0) {
      const scopeAreas = payload.scope.areasFoco.map(area => ({
        project_id: projectId,
        area
      }));

      const { error: scopeError } = await entityApi.call(
        'data-proxy',
        'insert',
        { table: 'project_scope_areas', data: scopeAreas }
      );

      if (scopeError) {
        console.error('Error inserting scope areas:', scopeError);
        return { success: false, error: 'Failed to save scope areas' };
      }
    }

    // Insert priorities via data-proxy
    if (payload.scope.prioridades.length > 0) {
      const priorities = payload.scope.prioridades.map(prioridade => ({
        project_id: projectId,
        prioridade
      }));

      const { error: prioritiesError } = await entityApi.call(
        'data-proxy',
        'insert',
        { table: 'project_priorities', data: priorities }
      );

      if (prioritiesError) {
        console.error('Error inserting priorities:', prioritiesError);
        return { success: false, error: 'Failed to save priorities' };
      }
    }

    // Insert objectives via data-proxy
    if (payload.scope.objetivosEspecificos.length > 0) {
      const objectives = payload.scope.objetivosEspecificos.map(objetivo => ({
        project_id: projectId,
        objetivo
      }));

      const { error: objectivesError } = await entityApi.call(
        'data-proxy',
        'insert',
        { table: 'project_objectives', data: objectives }
      );

      if (objectivesError) {
        console.error('Error inserting objectives:', objectivesError);
        return { success: false, error: 'Failed to save objectives' };
      }
    }

    // Insert team members via data-proxy
    if (payload.team.membros.length > 0) {
      const teamMembers = payload.team.membros.map(membro => ({
        project_id: projectId,
        nome: membro.nome,
        email: membro.email,
        papel: membro.papel,
        cargo: membro.papel // Using papel as cargo for now
      }));

      const { error: teamError } = await entityApi.call(
        'data-proxy',
        'insert',
        { table: 'project_team_members', data: teamMembers }
      );

      if (teamError) {
        console.error('Error inserting team members:', teamError);
        return { success: false, error: 'Failed to save team members' };
      }
    }

    // Insert project stages via data-proxy
    if (payload.schedule.etapas.length > 0) {
      const stages = payload.schedule.etapas.map((etapa, index) => ({
        project_id: projectId,
        nome: etapa.nome,
        descricao: etapa.descricao,
        inicio: etapa.inicio,
        fim_previsto: etapa.fimPrevisto,
        responsavel_email: etapa.responsavelEmail,
        agentes_ia: etapa.agentesIA || [],
        ordem: index + 1
      }));

      const { error: stagesError } = await entityApi.call(
        'data-proxy',
        'insert',
        { table: 'project_stages', data: stages }
      );

      if (stagesError) {
        console.error('Error inserting project stages:', stagesError);
        return { success: false, error: 'Failed to save project stages' };
      }
    }

    // Insert preferences via data-proxy
    const { error: preferencesError } = await entityApi.call(
      'data-proxy',
      'insert',
      {
        table: 'project_preferences',
        data: {
          project_id: projectId,
          estilo_comunicacao: payload.preferences.comunicacao
        }
      }
    );

    if (preferencesError) {
      console.error('Error inserting preferences:', preferencesError);
      return { success: false, error: 'Failed to save preferences' };
    }

    // Insert project role for the PM/PO as manager (if different from owner)
    // Note: Owner role is created automatically by projects-api
    if (pmpoId && pmpoId !== userId) {
      const { error: pmpoRoleError } = await entityApi.call(
        'data-proxy',
        'insert',
        {
          table: 'project_roles',
          data: {
            user_id: pmpoId,
            project_id: projectId,
            role: 'manager'
          }
        }
      );

      if (pmpoRoleError) {
        console.error('Error inserting PM/PO project role:', pmpoRoleError);
        // Don't fail the entire operation, PM/PO can still access via pm_po_id
      }
    }

    return { success: true, projectId };

  } catch (error) {
    console.error('Unexpected error saving project:', error);
    return { success: false, error: 'An unexpected error occurred' };
  }
}
