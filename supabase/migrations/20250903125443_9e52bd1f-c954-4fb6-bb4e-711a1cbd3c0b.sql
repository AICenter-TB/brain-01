-- Create clients table for persistent client storage
CREATE TABLE public.clients (
  id UUID NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  name TEXT NOT NULL,
  user_id UUID REFERENCES auth.users(id) ON DELETE CASCADE,
  is_default BOOLEAN NOT NULL DEFAULT false,
  created_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
  updated_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now()
);

-- Enable RLS
ALTER TABLE public.clients ENABLE ROW LEVEL SECURITY;

-- Create policies
CREATE POLICY "Users can view their own clients and default clients" 
ON public.clients 
FOR SELECT 
USING (user_id = auth.uid() OR is_default = true);

CREATE POLICY "Users can create their own clients" 
ON public.clients 
FOR INSERT 
WITH CHECK (user_id = auth.uid() AND is_default = false);

CREATE POLICY "Users can update their own clients" 
ON public.clients 
FOR UPDATE 
USING (user_id = auth.uid() AND is_default = false);

CREATE POLICY "Users can delete their own clients" 
ON public.clients 
FOR DELETE 
USING (user_id = auth.uid() AND is_default = false);

-- Add trigger for automatic timestamp updates
CREATE TRIGGER update_clients_updated_at
BEFORE UPDATE ON public.clients
FOR EACH ROW
EXECUTE FUNCTION public.update_updated_at_column();

-- Insert default clients (existing ones from the schema)
INSERT INTO public.clients (name, is_default) VALUES 
('Empresa A', true),
('Empresa B', true),
('Empresa C', true),
('Cliente Corporativo', true),
('Startup Tech', true);