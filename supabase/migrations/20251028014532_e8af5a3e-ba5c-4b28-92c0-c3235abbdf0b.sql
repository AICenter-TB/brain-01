-- Add cargo and bio fields to profiles table
ALTER TABLE public.profiles 
ADD COLUMN IF NOT EXISTS cargo text,
ADD COLUMN IF NOT EXISTS bio text;