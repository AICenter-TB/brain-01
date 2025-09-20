-- Enable the pgvector extension to work with embedding vectors
CREATE EXTENSION IF NOT EXISTS vector;

-- Create a table to store document vectors for projects
CREATE TABLE documents (
  id bigserial PRIMARY KEY,
  content text NOT NULL, -- corresponds to Document.pageContent
  metadata jsonb NOT NULL DEFAULT '{}', -- corresponds to Document.metadata  
  embedding vector(1536), -- 1536 works for OpenAI embeddings
  project_id uuid REFERENCES projects(id) ON DELETE CASCADE,
  document_type text NOT NULL DEFAULT 'project', -- 'project', 'briefing', etc.
  created_at timestamp with time zone NOT NULL DEFAULT now(),
  updated_at timestamp with time zone NOT NULL DEFAULT now()
);

-- Enable RLS on documents table
ALTER TABLE documents ENABLE ROW LEVEL SECURITY;

-- Create policies for documents table
CREATE POLICY "Users can view their project documents" 
ON documents 
FOR SELECT 
USING (
  EXISTS (
    SELECT 1 FROM projects 
    WHERE projects.id = documents.project_id 
    AND projects.user_id = auth.uid()
  )
);

CREATE POLICY "Users can insert documents for their projects" 
ON documents 
FOR INSERT 
WITH CHECK (
  EXISTS (
    SELECT 1 FROM projects 
    WHERE projects.id = documents.project_id 
    AND projects.user_id = auth.uid()
  )
);

CREATE POLICY "Users can update their project documents" 
ON documents 
FOR UPDATE 
USING (
  EXISTS (
    SELECT 1 FROM projects 
    WHERE projects.id = documents.project_id 
    AND projects.user_id = auth.uid()
  )
);

CREATE POLICY "Users can delete their project documents" 
ON documents 
FOR DELETE 
USING (
  EXISTS (
    SELECT 1 FROM projects 
    WHERE projects.id = documents.project_id 
    AND projects.user_id = auth.uid()
  )
);

-- Create indexes for better performance
CREATE INDEX idx_documents_project_id ON documents(project_id);
CREATE INDEX idx_documents_embedding ON documents USING ivfflat (embedding vector_cosine_ops);
CREATE INDEX idx_documents_metadata ON documents USING gin(metadata);

-- Create a function to search for documents using vector similarity
CREATE OR REPLACE FUNCTION match_documents (
  query_embedding vector(1536),
  match_count int DEFAULT 10,
  filter jsonb DEFAULT '{}',
  user_id_param uuid DEFAULT NULL
) 
RETURNS TABLE (
  id bigint,
  content text,
  metadata jsonb,
  project_id uuid,
  document_type text,
  similarity float
)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  RETURN QUERY
  SELECT
    d.id,
    d.content,
    d.metadata,
    d.project_id,
    d.document_type,
    1 - (d.embedding <=> query_embedding) as similarity
  FROM documents d
  INNER JOIN projects p ON d.project_id = p.id
  WHERE 
    (user_id_param IS NULL OR p.user_id = user_id_param)
    AND (filter = '{}' OR d.metadata @> filter)
  ORDER BY d.embedding <=> query_embedding
  LIMIT match_count;
END;
$$;

-- Create trigger for updating updated_at
CREATE TRIGGER update_documents_updated_at
  BEFORE UPDATE ON documents
  FOR EACH ROW
  EXECUTE FUNCTION update_updated_at_column();