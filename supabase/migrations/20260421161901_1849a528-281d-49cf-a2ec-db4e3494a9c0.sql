-- Permite jobs standalone (sem projeto) na tabela moda_slide_jobs
ALTER TABLE public.moda_slide_jobs ALTER COLUMN project_id DROP NOT NULL;

-- Índice para queries por usuário sem projeto
CREATE INDEX IF NOT EXISTS idx_moda_slide_jobs_user_standalone
  ON public.moda_slide_jobs (user_id, created_at DESC)
  WHERE project_id IS NULL;

-- Política adicional: usuário pode ler/criar/atualizar/deletar seus próprios jobs standalone
-- (as políticas existentes baseadas em project_id não cobrem esse caso)
DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_policies
    WHERE schemaname = 'public' AND tablename = 'moda_slide_jobs'
      AND policyname = 'Users manage own standalone moda jobs'
  ) THEN
    CREATE POLICY "Users manage own standalone moda jobs"
      ON public.moda_slide_jobs
      FOR ALL
      TO authenticated
      USING (project_id IS NULL AND user_id = auth.uid())
      WITH CHECK (project_id IS NULL AND user_id = auth.uid());
  END IF;
END $$;