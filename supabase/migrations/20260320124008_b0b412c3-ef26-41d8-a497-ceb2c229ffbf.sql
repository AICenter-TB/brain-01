-- Fix FK constraints that block user deletion with NO ACTION
-- Change them to SET NULL so the referenced columns become NULL when a user is deleted

-- 1. project_roles.assigned_by -> SET NULL
ALTER TABLE public.project_roles
  DROP CONSTRAINT project_roles_assigned_by_fkey,
  ADD CONSTRAINT project_roles_assigned_by_fkey
    FOREIGN KEY (assigned_by) REFERENCES auth.users(id) ON DELETE SET NULL;

-- 2. message_block_members.added_by -> SET NULL
ALTER TABLE public.message_block_members
  DROP CONSTRAINT message_block_members_added_by_fkey,
  ADD CONSTRAINT message_block_members_added_by_fkey
    FOREIGN KEY (added_by) REFERENCES auth.users(id) ON DELETE SET NULL;

-- 3. message_blocks.created_by -> SET NULL
ALTER TABLE public.message_blocks
  DROP CONSTRAINT message_blocks_created_by_fkey,
  ADD CONSTRAINT message_blocks_created_by_fkey
    FOREIGN KEY (created_by) REFERENCES auth.users(id) ON DELETE SET NULL;

-- 4. project_actions.approved_by -> SET NULL
ALTER TABLE public.project_actions
  DROP CONSTRAINT project_actions_approved_by_fkey,
  ADD CONSTRAINT project_actions_approved_by_fkey
    FOREIGN KEY (approved_by) REFERENCES auth.users(id) ON DELETE SET NULL;

-- 5. projects.pm_po_id -> SET NULL
ALTER TABLE public.projects
  DROP CONSTRAINT projects_pm_po_id_fkey,
  ADD CONSTRAINT projects_pm_po_id_fkey
    FOREIGN KEY (pm_po_id) REFERENCES auth.users(id) ON DELETE SET NULL;

-- 6. user_permission_overrides.updated_by -> SET NULL
ALTER TABLE public.user_permission_overrides
  DROP CONSTRAINT user_permission_overrides_updated_by_fkey,
  ADD CONSTRAINT user_permission_overrides_updated_by_fkey
    FOREIGN KEY (updated_by) REFERENCES auth.users(id) ON DELETE SET NULL;