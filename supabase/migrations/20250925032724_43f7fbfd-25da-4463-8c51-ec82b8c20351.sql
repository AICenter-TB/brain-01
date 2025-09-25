-- Add foreign key constraint between project_actions and projects
ALTER TABLE public.project_actions 
ADD CONSTRAINT fk_project_actions_projects 
FOREIGN KEY (project_id) REFERENCES public.projects(id);