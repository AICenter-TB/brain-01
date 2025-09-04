-- Remove all marketing-related tables from the old Planning version
DROP TABLE IF EXISTS marketing_contents CASCADE;
DROP TABLE IF EXISTS marketing_plannings CASCADE; 
DROP TABLE IF EXISTS agent_interactions CASCADE;
DROP TABLE IF EXISTS marketing_sessions CASCADE;
DROP TABLE IF EXISTS marketing_agent CASCADE;