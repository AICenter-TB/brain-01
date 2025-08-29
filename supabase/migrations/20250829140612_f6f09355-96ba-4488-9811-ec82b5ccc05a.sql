-- Create a comprehensive view that consolidates all project data
CREATE OR REPLACE VIEW public.project_complete_view AS
SELECT 
    p.id,
    p.nome,
    p.descricao,
    p.cliente,
    p.tipo_projeto,
    p.status,
    p.user_id,
    p.created_at,
    p.updated_at,
    
    -- Aggregate scope areas as JSON array
    COALESCE(
        (SELECT json_agg(json_build_object('id', psa.id, 'area', psa.area))
         FROM project_scope_areas psa 
         WHERE psa.project_id = p.id), 
        '[]'::json
    ) AS scope_areas,
    
    -- Aggregate priorities as JSON array
    COALESCE(
        (SELECT json_agg(json_build_object('id', pp.id, 'prioridade', pp.prioridade))
         FROM project_priorities pp 
         WHERE pp.project_id = p.id), 
        '[]'::json
    ) AS priorities,
    
    -- Aggregate objectives as JSON array
    COALESCE(
        (SELECT json_agg(json_build_object('id', po.id, 'objetivo', po.objetivo))
         FROM project_objectives po 
         WHERE po.project_id = p.id), 
        '[]'::json
    ) AS objectives,
    
    -- Aggregate team members as JSON array
    COALESCE(
        (SELECT json_agg(json_build_object(
            'id', ptm.id, 
            'nome', ptm.nome, 
            'email', ptm.email, 
            'cargo', ptm.cargo, 
            'papel', ptm.papel
        ))
         FROM project_team_members ptm 
         WHERE ptm.project_id = p.id), 
        '[]'::json
    ) AS team_members,
    
    -- Aggregate project stages as JSON array
    COALESCE(
        (SELECT json_agg(json_build_object(
            'id', ps.id,
            'nome', ps.nome,
            'descricao', ps.descricao,
            'inicio', ps.inicio,
            'fim_previsto', ps.fim_previsto,
            'responsavel_email', ps.responsavel_email,
            'agentes_ia', ps.agentes_ia,
            'ordem', ps.ordem
        ) ORDER BY ps.ordem)
         FROM project_stages ps 
         WHERE ps.project_id = p.id), 
        '[]'::json
    ) AS stages,
    
    -- Aggregate preferences as JSON object
    (SELECT json_build_object('estilo_comunicacao', ppr.estilo_comunicacao)
     FROM project_preferences ppr 
     WHERE ppr.project_id = p.id 
     LIMIT 1) AS preferences,
    
    -- Calculate team member count
    COALESCE(
        (SELECT COUNT(*) FROM project_team_members ptm WHERE ptm.project_id = p.id), 
        0
    ) AS team_count,
    
    -- Calculate stage count
    COALESCE(
        (SELECT COUNT(*) FROM project_stages ps WHERE ps.project_id = p.id), 
        0
    ) AS stage_count,
    
    -- Calculate project duration in days
    COALESCE(
        (SELECT 
            CASE 
                WHEN MIN(ps.inicio) IS NOT NULL AND MAX(ps.fim_previsto) IS NOT NULL 
                THEN MAX(ps.fim_previsto) - MIN(ps.inicio)
                ELSE NULL
            END
         FROM project_stages ps 
         WHERE ps.project_id = p.id), 
        NULL
    ) AS duration_days,
    
    -- Get project start and end dates
    (SELECT MIN(ps.inicio) FROM project_stages ps WHERE ps.project_id = p.id) AS project_start_date,
    (SELECT MAX(ps.fim_previsto) FROM project_stages ps WHERE ps.project_id = p.id) AS project_end_date

FROM projects p;

-- Add RLS policy for the view
ALTER VIEW public.project_complete_view SET (security_invoker = true);

-- Create a comment explaining the view
COMMENT ON VIEW public.project_complete_view IS 'Comprehensive view of projects with all related data aggregated as JSON for easy querying';