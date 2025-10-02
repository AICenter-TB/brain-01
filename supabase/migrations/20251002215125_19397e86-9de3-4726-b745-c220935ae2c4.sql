-- Remove duplicates and set all as non-default for project_types
DELETE FROM project_types a USING project_types b
WHERE a.id < b.id AND a.name = b.name;

UPDATE project_types SET is_default = false WHERE is_default = true;

-- Remove duplicates and set all as non-default for sectors
DELETE FROM sectors a USING sectors b
WHERE a.id < b.id AND a.name = b.name;

UPDATE sectors SET is_default = false WHERE is_default = true;

-- Remove duplicates and set all as non-default for clients
DELETE FROM clients a USING clients b
WHERE a.id < b.id AND a.name = b.name;

UPDATE clients SET is_default = false WHERE is_default = true;