// Helper to upload a PPTX file to the private 'moda-uploads' bucket.
// Returns the relative path that the moda-slides edge function can sign
// and forward to Moda as an attachment in EDIT mode.
import { supabase } from "@/integrations/supabase/client";

export async function uploadPptxForModa(file: File, userId: string): Promise<string> {
  const safeName = file.name.replace(/[^a-zA-Z0-9._-]/g, '_');
  const path = `${userId}/${Date.now()}-${safeName}`;
  const { error } = await supabase.storage
    .from('moda-uploads')
    .upload(path, file, {
      cacheControl: '3600',
      upsert: false,
      contentType:
        file.type ||
        'application/vnd.openxmlformats-officedocument.presentationml.presentation',
    });
  if (error) throw new Error(`Upload failed: ${error.message}`);
  return path;
}
