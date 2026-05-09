import { useState, useEffect, useCallback, useRef } from "react";
import { useParams, useNavigate } from "react-router-dom";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Textarea } from "@/components/ui/textarea";
import { Switch } from "@/components/ui/switch";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Input } from "@/components/ui/input";
import { Tabs, TabsList, TabsTrigger, TabsContent } from "@/components/ui/tabs";
import { PageBreadcrumb } from "@/components/PageBreadcrumb";
import { secureClient } from "@/lib/secureClient";
import { supabase } from "@/integrations/supabase/client";
import { useQuery } from "@tanstack/react-query";
import { toast } from "sonner";
import {
  ArrowLeft, Sparkles, Download, Loader2, Send, Presentation,
  FileText, FileType2, Trash2, RefreshCw, CheckCircle2, XCircle, Clock,
  Image as ImageIcon, X, Wand2, Brain, Pencil, Upload, FileUp
} from "lucide-react";
import { BRAIN_DESIGN_PROMPT, BRAIN_DESIGN_TAG } from "@/lib/constants/brainDesignPrompt";
import { uploadPptxForModa, uploadFileForModa } from "@/lib/utils/modaUploads";
import { triggerDirectDownload } from "@/lib/utils/downloadHelper";
import { SlidePreviewDialog } from "@/components/slides/SlidePreviewDialog";
import { BrandKitSelector } from "@/components/slides/BrandKitSelector";
import { brandKitToModaConfig, type BrandKit } from "@/hooks/useBrandKits";

interface ModaJob {
  id: string;
  project_id: string;
  moda_job_id: string;
  moda_canvas_id: string | null;
  moda_conversation_id: string | null;
  prompt: string;
  status: string;
  number_of_slides: number | null;
  model_tier: string | null;
  error: string | null;
  exports: Record<string, { url: string; generated_at: string }> | null;
  created_at: string;
}

const TERMINAL_OK = ['completed', 'succeeded', 'success', 'done'];
const TERMINAL_FAIL = ['failed', 'error', 'cancelled', 'canceled'];

function isTerminal(status: string) {
  const s = (status || '').toLowerCase();
  return TERMINAL_OK.includes(s) || TERMINAL_FAIL.includes(s);
}

function statusVariant(status: string): { color: string; icon: React.ReactNode; label: string } {
  const s = (status || '').toLowerCase();
  if (TERMINAL_OK.includes(s)) return { color: 'text-emerald-500', icon: <CheckCircle2 className="h-3.5 w-3.5" />, label: 'Completed' };
  if (TERMINAL_FAIL.includes(s)) return { color: 'text-destructive', icon: <XCircle className="h-3.5 w-3.5" />, label: status || 'Failed' };
  return { color: 'text-amber-500', icon: <Loader2 className="h-3.5 w-3.5 animate-spin" />, label: status || 'Running' };
}

// Format presets — drives canvas dimensions on Moda. Avoids the agent
// defaulting to a square social layout when the user wants real 16:9 slides.
const FORMAT_PRESETS: Record<string, { label: string; category: string; width?: number; height?: number; description: string }> = {
  slides_16_9: { label: 'Slides 16:9 (Widescreen)', category: 'slides', width: 1920, height: 1080, description: 'Standard presentation' },
  slides_4_3:  { label: 'Slides 4:3 (Classic)',     category: 'slides', width: 1024, height: 768,  description: 'Classic presentation' },
  social_1_1:  { label: 'Square 1:1',               category: 'social', width: 1080, height: 1080, description: 'Instagram post' },
  social_9_16: { label: 'Story / Reel 9:16',        category: 'social', width: 1080, height: 1920, description: 'Stories & vertical' },
};

export default function Slides() {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const [prompt, setPrompt] = useState("");
  const [designPrompt, setDesignPrompt] = useState("");
  const [useProjectContext, setUseProjectContext] = useState(true);
  // When ON, hides the design textarea and silently sends the full Brain (The Bakery)
  // brand spec to Moda. The History/Active Job view shows only a short tag so the UI
  // does not get polluted with the long brand prompt.
  const [useBrainDesign, setUseBrainDesign] = useState(false);
  const [numberOfSlides, setNumberOfSlides] = useState<number>(8);
  const [formatKey, setFormatKey] = useState<string>("slides_16_9");
  const [isStarting, setIsStarting] = useState(false);
  const [activeJob, setActiveJob] = useState<ModaJob | null>(null);
  const [exporting, setExporting] = useState<string | null>(null);
  const [previewOpen, setPreviewOpen] = useState(false);
  // Up to 3 reference images analyzed by vision AI to auto-fill the design brief.
  const [designImages, setDesignImages] = useState<{ file: File; preview: string }[]>([]);
  const [isAnalyzing, setIsAnalyzing] = useState(false);
  // EDIT mode: upload an existing PPTX and ask Moda to modify it.
  const [mode, setMode] = useState<'create' | 'edit'>('create');
  const [editPptx, setEditPptx] = useState<File | null>(null);
  const [editPrompt, setEditPrompt] = useState("");
  const [isEditing, setIsEditing] = useState(false);
  // Brand Kit applied on top of the user's design prompt + attachments.
  const [brandKit, setBrandKit] = useState<BrandKit | null>(null);
  // Importing a PDF/DOC turns into a brief that pre-fills the content prompt.
  const [importingDoc, setImportingDoc] = useState(false);
  const pollRef = useRef<number | null>(null);

  const { data: project } = useQuery({
    queryKey: ['project-for-slides', id],
    queryFn: async () => {
      const { data } = await secureClient.from('projects')
        .select('nome, descricao, cliente, tipo_projeto')
        .eq('id', id!).maybeSingle().execute();
      return data;
    },
    enabled: !!id,
  });

  const { data: jobs, refetch: refetchJobs } = useQuery({
    queryKey: ['moda-jobs', id],
    queryFn: async () => {
      const { data, error } = await supabase.functions.invoke('moda-slides', {
        body: { action: 'list_jobs', project_id: id },
      });
      if (error) throw error;
      return (data?.jobs || []) as ModaJob[];
    },
    enabled: !!id,
    refetchInterval: 5000,
  });

  // Build a compact project context (small to avoid hitting Moda token limits)
  const buildCompactContext = useCallback(async (): Promise<string> => {
    if (!id || !project) return "";
    const parts: string[] = [];
    parts.push(`Project: ${project.nome}`);
    if (project.cliente) parts.push(`Client: ${project.cliente}`);
    if (project.tipo_projeto) parts.push(`Type: ${project.tipo_projeto}`);
    if (project.descricao) {
      const desc = project.descricao.replace(/\s+/g, ' ').slice(0, 400);
      parts.push(`About: ${desc}`);
    }
    const { data: objectives } = await secureClient
      .from('project_objectives').select('objetivo').eq('project_id', id).execute();
    if (objectives?.length) {
      parts.push(`Objectives: ${objectives.slice(0, 5).map((o: { objetivo: string }) => o.objetivo).join('; ')}`);
    }
    return parts.join('\n');
  }, [id, project]);

  // Poll active job
  useEffect(() => {
    if (!activeJob) return;
    if (isTerminal(activeJob.status)) return;

    const tick = async () => {
      const { data, error } = await supabase.functions.invoke('moda-slides', {
        body: { action: 'get_job', moda_job_id: activeJob.moda_job_id, job_row_id: activeJob.id },
      });
      if (error) return;
      const moda = data?.moda;
      if (moda) {
        setActiveJob(prev => prev ? {
          ...prev,
          status: moda.status || prev.status,
          moda_canvas_id: moda.canvas_id || prev.moda_canvas_id,
          moda_conversation_id: moda.conversation_id || prev.moda_conversation_id,
          error: moda.error || null,
        } : prev);
        refetchJobs();
        if (isTerminal(moda.status)) {
          if (TERMINAL_OK.includes((moda.status || '').toLowerCase())) {
            toast.success('Presentation ready!');
          } else {
            toast.error(`Job ${moda.status}: ${moda.error || 'Failed'}`);
          }
        }
      }
    };

    pollRef.current = window.setInterval(tick, 6000);
    return () => { if (pollRef.current) window.clearInterval(pollRef.current); };
  }, [activeJob, refetchJobs]);

  const handleStart = async () => {
    if (!prompt.trim()) {
      toast.error('Write a prompt first');
      return;
    }
    setIsStarting(true);
    try {
      const { data: { user } } = await supabase.auth.getUser();
      if (!user) throw new Error("User not authenticated");

      let finalPrompt = prompt.trim();
      if (useProjectContext) {
        const ctx = await buildCompactContext();
        if (ctx) finalPrompt = `${ctx}\n\n---\n\n${finalPrompt}`;
      }

      const preset = FORMAT_PRESETS[formatKey];
      // When Brain Design is ON, the user-provided design textarea is ignored and
      // we silently inject the full Bakery brand spec. We also tag the prompt so
      // the History/Active Job preview shows a small marker instead of the spec.
      const effectiveDesignPrompt = useBrainDesign
        ? BRAIN_DESIGN_PROMPT
        : (designPrompt.trim() || undefined);
      const promptForDisplay = useBrainDesign
        ? `${BRAIN_DESIGN_TAG} ${finalPrompt}`
        : finalPrompt;

      // Merge Brand Kit (if selected) into the final design prompt + attachments.
      const kitCfg = brandKit ? brandKitToModaConfig(brandKit) : null;
      const mergedDesignPrompt = [effectiveDesignPrompt, kitCfg?.design_prompt]
        .filter(Boolean).join('\n\n') || undefined;
      const mergedAttachments = kitCfg?.attachment_paths?.length ? kitCfg.attachment_paths : undefined;

      const { data, error } = await supabase.functions.invoke('moda-slides', {
        body: {
          action: 'start_job',
          project_id: id,
          prompt: promptForDisplay,
          design_prompt: mergedDesignPrompt,
          attachment_paths: mergedAttachments,
          attachment_role: mergedAttachments ? 'reference' : undefined,
          conversation_id: activeJob?.moda_conversation_id || undefined,
          canvas_id: activeJob?.moda_canvas_id || undefined,
          number_of_slides: numberOfSlides,
          format_category: preset?.category,
          format_width: preset?.width,
          format_height: preset?.height,
        },
      });
      if (error) {
        // Try to surface the real Moda error message from the function response body
        let detail = error.message;
        try {
          const ctx = (error as { context?: Response }).context;
          if (ctx && typeof ctx.json === 'function') {
            const body = await ctx.json();
            if (body?.error) detail = body.error;
          }
        } catch { /* ignore */ }
        throw new Error(detail);
      }
      if (data?.error) throw new Error(data.error);
      setActiveJob(data.job as ModaJob);
      toast.success('Job submitted to Moda');
      refetchJobs();
    } catch (err) {
      console.error(err);
      toast.error(err instanceof Error ? err.message : 'Failed to start job');
    } finally {
      setIsStarting(false);
    }
  };

  // EDIT mode: upload PPTX → tell Moda to modify it → return edited deck.
  const handleEdit = async () => {
    if (!editPptx) {
      toast.error('Upload a PPTX file first');
      return;
    }
    if (!editPrompt.trim()) {
      toast.error('Describe the edits you want');
      return;
    }
    setIsEditing(true);
    try {
      const { data: { user } } = await supabase.auth.getUser();
      if (!user) throw new Error('User not authenticated');

      const path = await uploadPptxForModa(editPptx, user.id);

      const { data, error } = await supabase.functions.invoke('moda-slides', {
        body: {
          action: 'start_job',
          mode: 'edit',
          project_id: id,
          prompt: editPrompt.trim(),
          attachment_paths: [path],
        },
      });
      if (error) {
        let detail = error.message;
        try {
          const ctx = (error as { context?: Response }).context;
          if (ctx && typeof ctx.json === 'function') {
            const body = await ctx.json();
            if (body?.error) detail = body.error;
          }
        } catch { /* ignore */ }
        throw new Error(detail);
      }
      if (data?.error) throw new Error(data.error);
      setActiveJob(data.job as ModaJob);
      setEditPptx(null);
      setEditPrompt('');
      toast.success('Edit job submitted to Moda');
      refetchJobs();
    } catch (err) {
      console.error(err);
      toast.error(err instanceof Error ? err.message : 'Failed to start edit');
    } finally {
      setIsEditing(false);
    }
  };

  // Import a PDF/DOC and turn it into a content brief that pre-fills the prompt.
  const handleImportDoc = async (file: File) => {
    setImportingDoc(true);
    try {
      const { data: { user } } = await supabase.auth.getUser();
      if (!user) throw new Error('User not authenticated');
      const path = await uploadFileForModa(file, user.id, 'briefs');
      const { data, error } = await supabase.functions.invoke('moda-slides', {
        body: { action: 'extract_brief_from_doc', storage_path: path, file_name: file.name, file_type: file.type },
      });
      if (error) throw new Error(error.message);
      if (data?.error) throw new Error(data.error);
      setPrompt(p => (p ? `${p}\n\n${data.brief}` : data.brief));
      toast.success(`Brief extracted (${data.char_count} chars)`);
    } catch (e) {
      toast.error(e instanceof Error ? e.message : 'Import failed');
    } finally {
      setImportingDoc(false);
    }
  };

  // Read a File as a data URL (base64) for the vision model.
  const fileToDataUrl = (file: File): Promise<string> =>
    new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = () => resolve(reader.result as string);
      reader.onerror = reject;
      reader.readAsDataURL(file);
    });

  const addImageFiles = (files: File[]) => {
    const imgs = files.filter(f => f.type.startsWith('image/'));
    if (imgs.length === 0) {
      toast.error('Please add image files (PNG, JPG, WEBP).');
      return;
    }
    const remaining = 3 - designImages.length;
    if (remaining <= 0) {
      toast.info('Maximum of 3 reference images reached.');
      return;
    }
    const toAdd = imgs.slice(0, remaining).map(file => ({
      file,
      preview: URL.createObjectURL(file),
    }));
    setDesignImages(prev => [...prev, ...toAdd]);
  };

  const handlePickDesignImages = (files: FileList | null) => {
    if (!files) return;
    addImageFiles(Array.from(files));
  };

  // Accept images pasted from the clipboard (Ctrl/Cmd+V) — works for screenshots
  // copied from the OS clipboard or images copied from another browser tab.
  const handlePasteDesignImages = (e: React.ClipboardEvent) => {
    const items = e.clipboardData?.items;
    if (!items || items.length === 0) return;
    const files: File[] = [];
    for (const it of Array.from(items)) {
      if (it.kind === 'file') {
        const f = it.getAsFile();
        if (f && f.type.startsWith('image/')) files.push(f);
      }
    }
    if (files.length === 0) return;
    e.preventDefault();
    addImageFiles(files);
    toast.success(`Pasted ${files.length} image${files.length > 1 ? 's' : ''}`);
  };

  const handleAnalyzeDesign = async () => {
    if (designImages.length === 0) {
      toast.error('Add at least one reference image first.');
      return;
    }
    setIsAnalyzing(true);
    try {
      const dataUrls = await Promise.all(designImages.map(d => fileToDataUrl(d.file)));
      const { data, error } = await supabase.functions.invoke('analyze-design-images', {
        body: { images: dataUrls },
      });
      if (error) throw error;
      if (data?.error) throw new Error(data.error);
      const brief: string = data?.design_brief || '';
      if (!brief) throw new Error('No design brief returned.');
      // If user already has design instructions, append; otherwise replace.
      setDesignPrompt(prev => prev.trim() ? `${prev.trim()}\n\n${brief}` : brief);
      toast.success('Design brief generated from images');
    } catch (err) {
      console.error(err);
      toast.error(err instanceof Error ? err.message : 'Failed to analyze images');
    } finally {
      setIsAnalyzing(false);
    }
  };

  const handleExport = async (job: ModaJob, format: 'pptx' | 'pdf') => {
    if (!job.moda_canvas_id) {
      toast.error('Canvas not ready yet');
      return;
    }
    // BUGFIX (2-click download): if we already generated this format previously,
    // trigger the download SYNCHRONOUSLY inside the click handler. Browsers block
    // window.open / download links that fire AFTER an `await`, which forced users
    // to click twice. Reusing the cached URL avoids the await entirely.
    const cached = job.exports?.[format]?.url;
    if (cached) {
      triggerDirectDownload(cached, `${project?.nome || 'presentation'}.${format}`);
      toast.success(`${format.toUpperCase()} downloaded`);
      return;
    }
    setExporting(`${job.id}-${format}`);
    try {
      const { data, error } = await supabase.functions.invoke('moda-slides', {
        body: { action: 'export_design', canvas_id: job.moda_canvas_id, format, job_row_id: job.id },
      });
      if (error) throw error;
      if (data?.error) throw new Error(data.error);
      if (data?.url) {
        // Use a programmatic <a download> instead of window.open. Most modern
        // browsers (Chrome, Safari, Firefox) DO permit a single anchor click
        // after an await as long as it's wrapped in a user-initiated handler,
        // whereas window.open is more aggressively blocked.
        triggerDirectDownload(data.url, `${project?.nome || 'presentation'}.${format}`);
        toast.success(`${format.toUpperCase()} downloaded`);
        refetchJobs();
      }
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Export failed');
    } finally {
      setExporting(null);
    }
  };

  const handleDelete = async (job: ModaJob) => {
    if (!confirm('Delete this job?')) return;
    try {
      await supabase.functions.invoke('moda-slides', {
        body: { action: 'delete_job', job_row_id: job.id },
      });
      if (activeJob?.id === job.id) setActiveJob(null);
      refetchJobs();
      toast.success('Deleted');
    } catch {
      toast.error('Failed to delete');
    }
  };

  const handleRefresh = async (job: ModaJob) => {
    const { data } = await supabase.functions.invoke('moda-slides', {
      body: { action: 'get_job', moda_job_id: job.moda_job_id, job_row_id: job.id },
    });
    if (data?.moda) {
      toast.success(`Status: ${data.moda.status}`);
      refetchJobs();
    }
  };

  return (
    <div className="min-h-full bg-muted/30 w-full">
      <main className="w-full max-w-7xl mx-auto px-4 py-6 space-y-4">
        <PageBreadcrumb items={[
          { label: "Projects", href: "/projects" },
          { label: project?.nome || "Project", href: `/projects/${id}` },
          { label: "Slides" },
        ]} />

        <div className="flex items-center gap-3">
          <Button variant="ghost" size="icon" onClick={() => navigate(`/projects/${id}`)}>
            <ArrowLeft className="h-4 w-4" />
          </Button>
          <h1 className="text-xl font-bold text-foreground flex items-center gap-2">
            <Presentation className="h-5 w-5" />
            Slides
            <Badge className="text-[9px] px-1.5 py-0 bg-primary text-primary-foreground">Powered by Moda</Badge>
          </h1>
        </div>

        <div className="grid gap-4 lg:grid-cols-[420px_1fr]">
          {/* Left: composer */}
          <div className="space-y-4">
            <div className="rounded-xl border border-border bg-card p-4 space-y-4">
              <Tabs value={mode} onValueChange={(v) => setMode(v as 'create' | 'edit')} className="w-full">
                <TabsList className="grid w-full grid-cols-2 h-9">
                  <TabsTrigger value="create" className="text-xs gap-1.5">
                    <Sparkles className="h-3.5 w-3.5" /> Create
                  </TabsTrigger>
                  <TabsTrigger value="edit" className="text-xs gap-1.5">
                    <Pencil className="h-3.5 w-3.5" /> Edit
                  </TabsTrigger>
                </TabsList>

                {/* ─── CREATE TAB ─── */}
                <TabsContent value="create" className="space-y-4 mt-4">
                  <div>
                    <h3 className="font-semibold text-sm flex items-center gap-2">
                      <Sparkles className="h-4 w-4 text-primary" />
                      Generate with Moda
                    </h3>
                    <p className="text-[11px] text-muted-foreground mt-1">
                      Describe the deck you want. Moda's AI will design it for you.
                    </p>
                  </div>

                  <div className="space-y-2">
                    <Label htmlFor="prompt" className="text-xs">Content prompt</Label>
                    <Textarea
                      id="prompt"
                      value={prompt}
                      onChange={(e) => setPrompt(e.target.value)}
                      placeholder="E.g.: Investor pitch covering hero, problem, solution, market, traction, and ask."
                      className="text-xs min-h-[110px] resize-none"
                      rows={5}
                    />
                  </div>

                  <div className="flex items-center justify-between gap-3 rounded-lg border border-primary/30 bg-primary/5 p-3">
                    <div className="space-y-0.5">
                      <Label htmlFor="brain-design" className="text-xs font-medium flex items-center gap-1.5">
                        <Brain className="h-3.5 w-3.5 text-primary" />
                        Brain Design
                      </Label>
                      <p className="text-[10px] text-muted-foreground leading-tight">
                        Apply The Bakery brand identity (colors, typography, layout). Hides custom design inputs.
                      </p>
                    </div>
                    <Switch id="brain-design" checked={useBrainDesign} onCheckedChange={setUseBrainDesign} />
                  </div>

                  {!useBrainDesign && (
                    <>
                      <div className="space-y-2">
                        <Label htmlFor="design-prompt" className="text-xs">
                          Design instructions <span className="text-muted-foreground font-normal">(optional)</span>
                        </Label>
                        <Textarea
                          id="design-prompt"
                          value={designPrompt}
                          onChange={(e) => setDesignPrompt(e.target.value)}
                          placeholder="E.g.: Bold dark theme, neon accents, large editorial typography (serif headlines + sans body), generous whitespace, abstract geometric shapes."
                          className="text-xs min-h-[110px] resize-none"
                          rows={5}
                        />
                        <p className="text-[10px] text-muted-foreground leading-tight">
                          Describe the visual style: color palette, typography, mood, layout density, references.
                        </p>
                      </div>

                      <div
                        className="space-y-2 rounded-lg border border-dashed border-border/70 bg-muted/20 p-3 focus-within:border-primary/60 focus-within:ring-1 focus-within:ring-primary/30 outline-none"
                        tabIndex={0}
                        onPaste={handlePasteDesignImages}
                        aria-label="Reference images. You can paste images here with Ctrl or Cmd + V"
                      >
                        <div className="flex items-center justify-between gap-2">
                          <Label className="text-xs font-medium flex items-center gap-1.5">
                            <Wand2 className="h-3.5 w-3.5 text-primary" />
                            Analyze design from images
                          </Label>
                          <span className="text-[10px] text-muted-foreground">{designImages.length}/3</span>
                        </div>
                        <p className="text-[10px] text-muted-foreground leading-tight">
                          Add up to 3 screenshots (slides, posters, references) — upload from your gallery
                          or just <kbd className="px-1 py-0.5 rounded border border-border/60 bg-background text-[9px] font-mono">Ctrl/Cmd&nbsp;+&nbsp;V</kbd> to paste
                          copied images. AI will inspect them and write a detailed design brief into the field above.
                        </p>

                        <div className="flex items-center gap-2">
                          <Button
                            type="button"
                            variant="outline"
                            size="sm"
                            className="h-8 text-[11px] gap-2 flex-1"
                            onClick={() => document.getElementById('design-image-upload')?.click()}
                            disabled={isAnalyzing || designImages.length >= 3}
                          >
                            <ImageIcon className="h-3.5 w-3.5" />
                            Add image
                          </Button>
                          <input
                            id="design-image-upload"
                            type="file"
                            accept="image/*"
                            multiple
                            className="hidden"
                            onChange={(e) => {
                              handlePickDesignImages(e.target.files);
                              e.target.value = '';
                            }}
                          />
                          <Button
                            type="button"
                            size="sm"
                            className="h-8 text-[11px] gap-2 flex-1"
                            onClick={handleAnalyzeDesign}
                            disabled={isAnalyzing || designImages.length === 0}
                          >
                            {isAnalyzing ? (
                              <Loader2 className="h-3.5 w-3.5 animate-spin" />
                            ) : (
                              <Sparkles className="h-3.5 w-3.5" />
                            )}
                            {isAnalyzing ? 'Analyzing...' : 'Analyze'}
                          </Button>
                        </div>

                        {designImages.length > 0 && (
                          <div className="grid grid-cols-3 gap-2 pt-1">
                            {designImages.map((img, idx) => (
                              <div key={idx} className="relative group rounded-md overflow-hidden border border-border/60 bg-background aspect-video">
                                <img src={img.preview} alt={`reference ${idx + 1}`} className="w-full h-full object-cover" />
                                <button
                                  type="button"
                                  onClick={() => setDesignImages(prev => prev.filter((_, i) => i !== idx))}
                                  className="absolute top-1 right-1 p-0.5 rounded-full bg-background/80 hover:bg-destructive hover:text-destructive-foreground transition-colors"
                                  aria-label="Remove image"
                                >
                                  <X className="h-3 w-3" />
                                </button>
                              </div>
                            ))}
                          </div>
                        )}
                      </div>
                    </>
                  )}

                  <div className="flex items-center justify-between gap-3 rounded-lg border border-border/60 bg-muted/30 p-3">
                    <div className="space-y-0.5">
                      <Label htmlFor="ctx" className="text-xs font-medium">Use project context</Label>
                      <p className="text-[10px] text-muted-foreground leading-tight">
                        Adds a compact summary (name, client, type, short description, top 5 objectives).
                      </p>
                    </div>
                    <Switch id="ctx" checked={useProjectContext} onCheckedChange={setUseProjectContext} />
                  </div>

                  <div className="grid grid-cols-2 gap-3">
                    <div className="space-y-1.5">
                      <Label htmlFor="slides" className="text-xs">Slides</Label>
                      <Input
                        id="slides" type="number" min={1} max={20}
                        value={numberOfSlides}
                        onChange={(e) => setNumberOfSlides(Math.max(1, Math.min(20, parseInt(e.target.value) || 8)))}
                        className="h-9 text-xs"
                      />
                    </div>
                    <div className="space-y-1.5">
                      <Label htmlFor="format" className="text-xs">Format</Label>
                      <Select value={formatKey} onValueChange={setFormatKey}>
                        <SelectTrigger id="format" className="h-9 text-xs"><SelectValue /></SelectTrigger>
                        <SelectContent>
                          {Object.entries(FORMAT_PRESETS).map(([key, p]) => (
                            <SelectItem key={key} value={key} className="text-xs">{p.label}</SelectItem>
                          ))}
                        </SelectContent>
                      </Select>
                    </div>
                  </div>

                  <BrandKitSelector value={brandKit?.id || null} onChange={setBrandKit} />

                  <div className="flex items-center gap-2 rounded-lg border border-dashed border-border/70 bg-muted/20 p-3">
                    <FileUp className="h-3.5 w-3.5 text-primary shrink-0" />
                    <div className="flex-1 min-w-0">
                      <p className="text-xs font-medium">Import from PDF / DOC</p>
                      <p className="text-[10px] text-muted-foreground leading-tight">
                        Extracts the document text into the content prompt above. Up to 50 pages.
                      </p>
                    </div>
                    <Button
                      type="button" variant="outline" size="sm" disabled={importingDoc}
                      onClick={() => document.getElementById('slide-doc-import')?.click()}
                      className="h-8 text-[11px] gap-1.5"
                    >
                      {importingDoc ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Upload className="h-3.5 w-3.5" />}
                      {importingDoc ? 'Importing…' : 'Import'}
                    </Button>
                    <input
                      id="slide-doc-import" type="file" accept=".pdf,.doc,.docx" hidden
                      onChange={e => { const f = e.target.files?.[0]; if (f) handleImportDoc(f); e.target.value = ''; }}
                    />
                  </div>

                  <Button className="w-full gap-2" onClick={handleStart} disabled={isStarting || !prompt.trim()}>
                    {isStarting ? <Loader2 className="h-4 w-4 animate-spin" /> : <Send className="h-4 w-4" />}
                    {isStarting ? "Submitting..." : "Generate Slides"}
                  </Button>
                </TabsContent>

                {/* ─── EDIT TAB ─── */}
                <TabsContent value="edit" className="space-y-4 mt-4">
                  <div>
                    <h3 className="font-semibold text-sm flex items-center gap-2">
                      <Pencil className="h-4 w-4 text-primary" />
                      Edit existing PPTX
                    </h3>
                    <p className="text-[11px] text-muted-foreground mt-1">
                      Upload a .pptx file and tell Moda how to modify it. The edited deck comes back as a new job.
                    </p>
                  </div>

                  <div className="space-y-2">
                    <Label className="text-xs">Source presentation (.pptx)</Label>
                    {!editPptx ? (
                      <button
                        type="button"
                        onClick={() => document.getElementById('edit-pptx-upload')?.click()}
                        className="w-full rounded-lg border border-dashed border-border bg-muted/20 p-6 flex flex-col items-center gap-2 hover:border-primary hover:bg-primary/5 transition-colors"
                      >
                        <FileUp className="h-6 w-6 text-muted-foreground" />
                        <span className="text-xs font-medium">Click to upload PPTX</span>
                        <span className="text-[10px] text-muted-foreground">PowerPoint files only</span>
                      </button>
                    ) : (
                      <div className="flex items-center gap-2 rounded-lg border border-border bg-muted/30 p-3">
                        <FileType2 className="h-5 w-5 text-primary shrink-0" />
                        <div className="flex-1 min-w-0">
                          <p className="text-xs font-medium truncate">{editPptx.name}</p>
                          <p className="text-[10px] text-muted-foreground">
                            {(editPptx.size / 1024).toFixed(0)} KB
                          </p>
                        </div>
                        <Button
                          type="button"
                          variant="ghost"
                          size="icon"
                          className="h-7 w-7 shrink-0"
                          onClick={() => setEditPptx(null)}
                          aria-label="Remove file"
                        >
                          <X className="h-3.5 w-3.5" />
                        </Button>
                      </div>
                    )}
                    <input
                      id="edit-pptx-upload"
                      type="file"
                      accept=".pptx,application/vnd.openxmlformats-officedocument.presentationml.presentation"
                      className="hidden"
                      onChange={(e) => {
                        const f = e.target.files?.[0];
                        if (f) {
                          if (f.size > 25 * 1024 * 1024) {
                            toast.error('File too large (max 25 MB)');
                          } else {
                            setEditPptx(f);
                          }
                        }
                        e.target.value = '';
                      }}
                    />
                  </div>

                  <div className="space-y-2">
                    <Label htmlFor="edit-prompt" className="text-xs">Edit instructions</Label>
                    <Textarea
                      id="edit-prompt"
                      value={editPrompt}
                      onChange={(e) => setEditPrompt(e.target.value)}
                      placeholder="E.g.: Update the cover with a darker theme, rewrite slide 3 with bullet points, add a closing slide with our contact info."
                      className="text-xs min-h-[140px] resize-none"
                      rows={6}
                    />
                    <p className="text-[10px] text-muted-foreground leading-tight">
                      Describe the changes Moda should apply to the uploaded deck.
                    </p>
                  </div>

                  <Button
                    className="w-full gap-2"
                    onClick={handleEdit}
                    disabled={isEditing || !editPptx || !editPrompt.trim()}
                  >
                    {isEditing ? <Loader2 className="h-4 w-4 animate-spin" /> : <Upload className="h-4 w-4" />}
                    {isEditing ? "Submitting..." : "Send to Moda for Editing"}
                  </Button>
                </TabsContent>
              </Tabs>
            </div>

            {/* History */}
            <div className="rounded-xl border border-border bg-card p-4 space-y-3">
              <h4 className="text-xs font-semibold text-muted-foreground flex items-center gap-2">
                <Clock className="h-3.5 w-3.5" /> History ({jobs?.length || 0})
              </h4>
              {!jobs?.length && (
                <p className="text-[11px] text-muted-foreground italic">No presentations yet.</p>
              )}
              <div className="space-y-2 max-h-[400px] overflow-y-auto">
                {jobs?.map((j) => {
                  const v = statusVariant(j.status);
                  return (
                    <button
                      key={j.id}
                      onClick={() => setActiveJob(j)}
                      className={`w-full text-left p-2.5 rounded-lg border transition-colors ${
                        activeJob?.id === j.id ? 'border-primary bg-primary/5' : 'border-border hover:bg-muted'
                      }`}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className={`flex items-center gap-1.5 text-[10px] font-medium ${v.color}`}>
                          {v.icon} {v.label}
                        </span>
                        <span className="text-[9px] text-muted-foreground">
                          {new Date(j.created_at).toLocaleDateString()}
                        </span>
                      </div>
                      {j.prompt?.startsWith(BRAIN_DESIGN_TAG) && (
                        <span className="inline-flex items-center gap-1 text-[9px] font-medium text-primary mt-1">
                          <Brain className="h-2.5 w-2.5" /> Brain Design
                        </span>
                      )}
                      <p className="text-[11px] text-foreground line-clamp-2 mt-1">
                        {(j.prompt || '').replace(BRAIN_DESIGN_TAG, '').trim()}
                      </p>
                    </button>
                  );
                })}
              </div>
            </div>
          </div>

          {/* Right: active job */}
          <div className="rounded-xl border border-border bg-card p-6">
            {!activeJob && (
              <div className="flex flex-col items-center justify-center min-h-[400px] text-center space-y-3">
                <div className="w-16 h-16 rounded-2xl bg-primary/10 flex items-center justify-center">
                  <Presentation className="h-8 w-8 text-primary" />
                </div>
                <div>
                  <h3 className="text-lg font-semibold">Create your first deck</h3>
                  <p className="text-sm text-muted-foreground mt-1">
                    Write a prompt on the left to generate slides with Moda.
                  </p>
                </div>
              </div>
            )}

            {activeJob && (() => {
              const v = statusVariant(activeJob.status);
              const ready = TERMINAL_OK.includes((activeJob.status || '').toLowerCase()) && activeJob.moda_canvas_id;
              const failed = TERMINAL_FAIL.includes((activeJob.status || '').toLowerCase());
              return (
                <div className="space-y-5">
                  <div className="flex items-start justify-between gap-3">
                    <div className="space-y-1">
                      <span className={`inline-flex items-center gap-1.5 text-xs font-medium ${v.color}`}>
                        {v.icon} {v.label}
                      </span>
                      <h3 className="text-lg font-semibold text-foreground">
                        Moda Job
                      </h3>
                      <p className="text-[11px] text-muted-foreground font-mono">{activeJob.moda_job_id}</p>
                    </div>
                    <div className="flex gap-1">
                      <Button variant="ghost" size="icon" className="h-8 w-8" onClick={() => handleRefresh(activeJob)}>
                        <RefreshCw className="h-3.5 w-3.5" />
                      </Button>
                      <Button variant="ghost" size="icon" className="h-8 w-8 text-destructive" onClick={() => handleDelete(activeJob)}>
                        <Trash2 className="h-3.5 w-3.5" />
                      </Button>
                    </div>
                  </div>

                  <div className="rounded-lg bg-muted/40 p-3 space-y-1.5">
                    <div className="flex items-center justify-between gap-2">
                      <p className="text-[10px] uppercase tracking-wider text-muted-foreground">Prompt</p>
                      {activeJob.prompt?.startsWith(BRAIN_DESIGN_TAG) && (
                        <span className="inline-flex items-center gap-1 text-[10px] font-medium text-primary px-1.5 py-0.5 rounded bg-primary/10">
                          <Brain className="h-3 w-3" /> Brain Design
                        </span>
                      )}
                    </div>
                    <p className="text-xs text-foreground whitespace-pre-wrap">
                      {(activeJob.prompt || '').replace(BRAIN_DESIGN_TAG, '').trim()}
                    </p>
                  </div>

                  {failed && activeJob.error && (
                    <div className="rounded-lg border border-destructive/30 bg-destructive/5 p-3">
                      <p className="text-xs text-destructive">{activeJob.error}</p>
                    </div>
                  )}

                  {!ready && !failed && (
                    <div className="rounded-lg border border-primary/30 bg-primary/5 p-4 flex items-center gap-3">
                      <Loader2 className="h-5 w-5 animate-spin text-primary" />
                      <div>
                      <p className="text-sm font-medium">Moda is designing your deck...</p>
                        <p className="text-[11px] text-muted-foreground">Please keep this page open while we generate your slides.</p>
                      </div>
                    </div>
                  )}

                  {ready && (
                    <div className="space-y-3">
                      <h4 className="text-sm font-semibold">Preview & Download</h4>
                      <Button variant="default" className="w-full gap-2"
                        onClick={() => setPreviewOpen(true)}>
                        <Presentation className="h-4 w-4" />
                        Preview slides & edit via chat
                      </Button>
                      <div className="grid grid-cols-2 gap-2">
                        <Button
                          variant="outline" className="h-auto py-3 flex-col gap-1.5"
                          onClick={() => handleExport(activeJob, 'pptx')}
                          disabled={exporting === `${activeJob.id}-pptx`}
                        >
                          {exporting === `${activeJob.id}-pptx` ? (
                            <Loader2 className="h-5 w-5 animate-spin" />
                          ) : (
                            <FileType2 className="h-5 w-5 text-primary" />
                          )}
                          <span className="text-xs font-medium">PPTX</span>
                          <span className="text-[9px] text-muted-foreground">
                            {activeJob.exports?.pptx?.url ? 'Cached' : 'PowerPoint'}
                          </span>
                        </Button>
                        <Button
                          variant="outline" className="h-auto py-3 flex-col gap-1.5"
                          onClick={() => handleExport(activeJob, 'pdf')}
                          disabled={exporting === `${activeJob.id}-pdf`}
                        >
                          {exporting === `${activeJob.id}-pdf` ? (
                            <Loader2 className="h-5 w-5 animate-spin" />
                          ) : (
                            <FileText className="h-5 w-5 text-primary" />
                          )}
                          <span className="text-xs font-medium">PDF</span>
                          <span className="text-[9px] text-muted-foreground">
                            {activeJob.exports?.pdf?.url ? 'Cached' : 'Document'}
                          </span>
                        </Button>
                      </div>
                    </div>
                  )}
                </div>
              );
            })()}
          </div>
        </div>

        <SlidePreviewDialog
          open={previewOpen}
          onOpenChange={setPreviewOpen}
          job={activeJob}
          filenameHint={project?.nome}
          onJobUpdated={refetchJobs}
        />
      </main>
    </div>
  );
}
