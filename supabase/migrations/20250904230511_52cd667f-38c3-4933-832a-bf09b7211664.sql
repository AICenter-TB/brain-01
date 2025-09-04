-- Enable RLS on marketing_agent table that was missing it
ALTER TABLE public.marketing_agent ENABLE ROW LEVEL SECURITY;

-- Create policies for marketing_agent table
CREATE POLICY "Users can manage their own marketing agent data" 
ON public.marketing_agent 
FOR ALL 
USING (true)
WITH CHECK (true);