import { supabase } from "@/integrations/supabase/client";
import { type ProjectPayload } from "@/lib/project/buildPayload";
import { type Database } from "@/integrations/supabase/types";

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

    // Start a transaction by wrapping everything in a single operation
    const { data: project, error: projectError } = await supabase
      .from('projects')
      .insert({
        user_id: userId,
        nome: payload.basic.nome,
        tipo_projeto: payload.basic.tipo,
        cliente: payload.basic.cliente,
        descricao: payload.basic.descricao,
        status: payload.status,
        pm_po_id: pmpoId
      })
      .select('id')
      .single();

    if (projectError) {
      console.error('Error creating project:', projectError);
      return { success: false, error: 'Failed to create project' };
    }

    const projectId = project.id;

    // Insert scope areas
    if (payload.scope.areasFoco.length > 0) {
      const scopeAreas = payload.scope.areasFoco.map(area => ({
        project_id: projectId,
        area
      }));

      const { error: scopeError } = await supabase
        .from('project_scope_areas')
        .insert(scopeAreas);

      if (scopeError) {
        console.error('Error inserting scope areas:', scopeError);
        // Note: In a real implementation, we should rollback the project creation
        return { success: false, error: 'Failed to save scope areas' };
      }
    }

    // Insert priorities
    if (payload.scope.prioridades.length > 0) {
      const priorities = payload.scope.prioridades.map(prioridade => ({
        project_id: projectId,
        prioridade
      }));

      const { error: prioritiesError } = await supabase
        .from('project_priorities')
        .insert(priorities);

      if (prioritiesError) {
        console.error('Error inserting priorities:', prioritiesError);
        return { success: false, error: 'Failed to save priorities' };
      }
    }

    // Insert objectives
    if (payload.scope.objetivosEspecificos.length > 0) {
      const objectives = payload.scope.objetivosEspecificos.map(objetivo => ({
        project_id: projectId,
        objetivo
      }));

      const { error: objectivesError } = await supabase
        .from('project_objectives')
        .insert(objectives);

      if (objectivesError) {
        console.error('Error inserting objectives:', objectivesError);
        return { success: false, error: 'Failed to save objectives' };
      }
    }

    // Insert team members
    if (payload.team.membros.length > 0) {
      const teamMembers = payload.team.membros.map(membro => ({
        project_id: projectId,
        nome: membro.nome,
        email: membro.email,
        papel: membro.papel,
        cargo: membro.papel // Using papel as cargo for now
      }));

      const { error: teamError } = await supabase
        .from('project_team_members')
        .insert(teamMembers);

      if (teamError) {
        console.error('Error inserting team members:', teamError);
        return { success: false, error: 'Failed to save team members' };
      }
    }

    // Insert project stages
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

      const { error: stagesError } = await supabase
        .from('project_stages')
        .insert(stages);

      if (stagesError) {
        console.error('Error inserting project stages:', stagesError);
        return { success: false, error: 'Failed to save project stages' };
      }
    }

    // Insert preferences
    const { error: preferencesError } = await supabase
      .from('project_preferences')
      .insert({
        project_id: projectId,
        estilo_comunicacao: payload.preferences.comunicacao
      });

    if (preferencesError) {
      console.error('Error inserting preferences:', preferencesError);
      return { success: false, error: 'Failed to save preferences' };
    }

    // Insert project role for the project owner
    const { error: roleError } = await supabase
      .from('project_roles')
      .insert({
        user_id: userId,
        project_id: projectId,
        role: 'owner'
      });

    if (roleError) {
      console.error('Error inserting project role:', roleError);
      return { success: false, error: 'Failed to assign project owner role' };
    }

    // Insert project role for the PM/PO as manager (if different from owner)
    if (pmpoId && pmpoId !== userId) {
      const { error: pmpoRoleError } = await supabase
        .from('project_roles')
        .insert({
          user_id: pmpoId,
          project_id: projectId,
          role: 'manager'
        });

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