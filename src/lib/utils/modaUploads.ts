// Upload helpers for the slide-creation flow.
// - moda-uploads (private): reference PPTX/PDF/DOCX attached to Moda jobs.
// - agent-documents (public): brand-kit logos that need a public URL.
import { supabase } from "@/integrations/supabase/client";

export async function uploadPptxForModa(file: File, userId: string): Promise<string> {
  return uploadFileForModa(file, userId);
}

/** Generic upload to the private moda-uploads bucket. Returns the relative path. */
export async function uploadFileForModa(file: File, userId: string, subdir = ''): Promise<string> {
  const safeName = file.name.replace(/[^a-zA-Z0-9._-]/g, '_');
  const path = `${userId}/${subdir ? subdir + '/' : ''}${Date.now()}-${safeName}`;
  const { error } = await supabase.storage
    .from('moda-uploads')
    .upload(path, file, {
      cacheControl: '3600',
      upsert: false,
      contentType: file.type || 'application/octet-stream',
    });
  if (error) throw new Error(`Upload failed: ${error.message}`);
  return path;
}

/** Upload a public-facing image (e.g. brand logo). Returns the public URL. */
export async function uploadPublicImage(file: File, userId: string, subdir = 'brand-kits'): Promise<string> {
  const safeName = file.name.replace(/[^a-zA-Z0-9._-]/g, '_');
  const path = `${subdir}/${userId}/${Date.now()}-${safeName}`;
  const { error } = await supabase.storage
    .from('agent-documents')
    .upload(path, file, {
      cacheControl: '3600',
      upsert: false,
      contentType: file.type || 'image/png',
    });
  if (error) throw new Error(`Logo upload failed: ${error.message}`);
  const { data } = supabase.storage.from('agent-documents').getPublicUrl(path);
  return data.publicUrl;
}
