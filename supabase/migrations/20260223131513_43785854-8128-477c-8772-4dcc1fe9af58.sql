
-- =============================================
-- UPDATE ICONS FOR BETTER UX
-- =============================================

-- Methodologies
UPDATE public.methodologies SET icon = 'briefcase' WHERE name = 'CVB';
UPDATE public.methodologies SET icon = 'telescope' WHERE name = 'Foresight';
UPDATE public.methodologies SET icon = 'share-2' WHERE name = 'Open Innovation';

-- Strategy Extras
UPDATE public.stage_categories SET icon = 'map' WHERE name = 'Definition of Territories';
UPDATE public.stage_categories SET icon = 'list-ordered' WHERE name = 'Prioritization of Territories';
UPDATE public.stage_categories SET icon = 'play-circle' WHERE name = 'Execution';

-- CVB
UPDATE public.stage_categories SET icon = 'search' WHERE name = 'Discovery';
UPDATE public.stage_categories SET icon = 'lightbulb' WHERE name = 'Concept Definition';
UPDATE public.stage_categories SET icon = 'grid' WHERE name = 'Model Business';
UPDATE public.stage_categories SET icon = 'test-tube' WHERE name = 'Test & Validation';
UPDATE public.stage_categories SET icon = 'building' WHERE name = 'Structuring';

-- Foresight
UPDATE public.stage_categories SET icon = 'activity' WHERE name = 'Foresight Diagnosis';
UPDATE public.stage_categories SET icon = 'git-branch' WHERE name = 'Future Scenarios';
UPDATE public.stage_categories SET icon = 'target' WHERE name = 'Strategic Definition';
UPDATE public.stage_categories SET icon = 'pen-tool' WHERE name = 'Future Design';

-- Open Innovation
UPDATE public.stage_categories SET icon = 'stethoscope' WHERE name = 'Innovation Diagnosis';
UPDATE public.stage_categories SET icon = 'globe' WHERE name = 'Ecosystem Mapping';
UPDATE public.stage_categories SET icon = 'users' WHERE name = 'Matchmarketing';
UPDATE public.stage_categories SET icon = 'puzzle' WHERE name = 'Co-creation';
