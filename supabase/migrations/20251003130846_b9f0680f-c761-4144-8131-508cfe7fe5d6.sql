-- Adicionar campos para salvar posição customizada dos membros
ALTER TABLE message_block_members 
ADD COLUMN IF NOT EXISTS position_x DOUBLE PRECISION DEFAULT NULL,
ADD COLUMN IF NOT EXISTS position_y DOUBLE PRECISION DEFAULT NULL;