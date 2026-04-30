import { useCallback, useRef, useState } from 'react';
import { Upload, X, File as FileIcon, Loader2 } from 'lucide-react';
import { supabase } from '@/integrations/supabase/client';
import { useSecureAuth } from '@/hooks/useSecureAuth';
import { Button } from '@/components/ui/button';
import { toast } from 'sonner';
import { cn } from '@/lib/utils';

export interface SupportAttachment {
  name: string;
  path: string;
  size: number;
  type: string;
  url?: string;
}

interface AttachmentsDropzoneProps {
  value: SupportAttachment[];
  onChange: (next: SupportAttachment[]) => void;
}

const MAX_FILES = 5;
const MAX_SIZE_MB = 10;
const ACCEPTED = '.pdf,.png,.jpg,.jpeg,.gif,.webp,.doc,.docx,.txt';

export function AttachmentsDropzone({ value, onChange }: AttachmentsDropzoneProps) {
  const inputRef = useRef<HTMLInputElement>(null);
  const { userId } = useSecureAuth();
  const [isDragging, setIsDragging] = useState(false);
  const [uploading, setUploading] = useState(false);

  const uploadFiles = useCallback(
    async (files: File[]) => {
      if (!userId) {
        toast.error('You must be signed in to upload files');
        return;
      }
      const remaining = MAX_FILES - value.length;
      if (remaining <= 0) {
        toast.error(`You can attach up to ${MAX_FILES} files`);
        return;
      }

      const slice = files.slice(0, remaining);
      setUploading(true);
      const uploaded: SupportAttachment[] = [];

      for (const file of slice) {
        if (file.size > MAX_SIZE_MB * 1024 * 1024) {
          toast.error(`${file.name} exceeds ${MAX_SIZE_MB}MB`);
          continue;
        }
        const safeName = file.name.replace(/[^a-zA-Z0-9._-]/g, '_');
        const path = `${userId}/${Date.now()}-${safeName}`;
        const { error } = await supabase.storage
          .from('support-attachments')
          .upload(path, file, { upsert: false, contentType: file.type });
        if (error) {
          toast.error(`Failed to upload ${file.name}`);
          continue;
        }
        const { data: pub } = supabase.storage
          .from('support-attachments')
          .getPublicUrl(path);
        uploaded.push({
          name: file.name,
          path,
          size: file.size,
          type: file.type,
          url: pub.publicUrl,
        });
      }

      if (uploaded.length > 0) {
        onChange([...value, ...uploaded]);
        toast.success(`${uploaded.length} file(s) attached`);
      }
      setUploading(false);
    },
    [userId, value, onChange],
  );

  const handleDrop = (e: React.DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    setIsDragging(false);
    const files = Array.from(e.dataTransfer.files);
    if (files.length) void uploadFiles(files);
  };

  const removeAt = (idx: number) => {
    const next = value.filter((_, i) => i !== idx);
    onChange(next);
  };

  return (
    <div className="space-y-3">
      <div
        onDragOver={(e) => {
          e.preventDefault();
          setIsDragging(true);
        }}
        onDragLeave={() => setIsDragging(false)}
        onDrop={handleDrop}
        className={cn(
          'rounded-lg border-2 border-dashed border-border p-6 text-center transition-colors',
          isDragging && 'border-primary bg-primary/5',
        )}
      >
        <Upload className="h-6 w-6 mx-auto mb-2 text-muted-foreground" />
        <p className="text-sm text-muted-foreground">
          Drag & drop files here, or
        </p>
        <Button
          type="button"
          variant="outline"
          size="sm"
          className="mt-2"
          disabled={uploading}
          onClick={() => inputRef.current?.click()}
        >
          {uploading ? (
            <>
              <Loader2 className="h-4 w-4 mr-2 animate-spin" /> Uploading…
            </>
          ) : (
            'Open call'
          )}
        </Button>
        <p className="text-xs text-muted-foreground mt-2">
          Up to {MAX_FILES} files · {MAX_SIZE_MB}MB each · PDF, images, docs
        </p>
        <input
          ref={inputRef}
          type="file"
          multiple
          accept={ACCEPTED}
          className="hidden"
          onChange={(e) => {
            const files = Array.from(e.target.files || []);
            if (files.length) void uploadFiles(files);
            e.target.value = '';
          }}
        />
      </div>

      {value.length > 0 && (
        <ul className="space-y-2">
          {value.map((f, i) => (
            <li
              key={f.path}
              className="flex items-center justify-between gap-2 rounded-md border border-border p-2 text-sm"
            >
              <div className="flex items-center gap-2 min-w-0">
                <FileIcon className="h-4 w-4 text-muted-foreground shrink-0" />
                <span className="truncate">{f.name}</span>
                <span className="text-xs text-muted-foreground shrink-0">
                  {(f.size / 1024).toFixed(0)} KB
                </span>
              </div>
              <Button
                type="button"
                variant="ghost"
                size="icon"
                className="h-7 w-7"
                onClick={() => removeAt(i)}
                aria-label={`Remove ${f.name}`}
              >
                <X className="h-4 w-4" />
              </Button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
