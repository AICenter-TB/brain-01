import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Badge } from "@/components/ui/badge";
import { toast } from "sonner";
import {
  AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent,
  AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import {
  Sparkles, Loader2, Send, Presentation, Trash2, Plus, FileText,
  Pencil, Check, X,
} from "lucide-react";
import { PageBreadcrumb } from "@/components/PageBreadcrumb";

interface SlideItem {
  title: string;
  subtitle?: string;
  bullets?: string[];
  body?: string;
  layout?: string;
}

interface StandaloneSlide {
  id: string;
  title: string;
  prompt: string;
  custom_prompt: string | null;
  slides: SlideItem[];
  created_at: string;
  updated_at: string;
}

// Visual slide canvas with 16:9 aspect ratio and layout variations
function SlideCanvas({ slide, index, total }: { slide: SlideItem; index: number; total: number }) {
  const layout = slide.layout || 'content';
  const isCover = layout === 'cover' || index === 0;
  const isClosing = layout === 'closing' || index === total - 1;
  const isQuote = layout === 'quote';
  const isTwoCol = layout === 'two-column';

  const gradient = isCover
    ? 'bg-gradient-to-br from-primary via-primary to-primary/70 text-primary-foreground'
    : isClosing
    ? 'bg-gradient-to-br from-foreground via-foreground to-foreground/80 text-background'
    : isQuote
    ? 'bg-gradient-to-br from-accent/40 via-muted to-background text-foreground'
    : 'bg-background text-foreground';

  return (
    <div className="relative rounded-xl border border-border shadow-md overflow-hidden group">
      {/* 16:9 canvas */}
      <div className={`relative w-full ${gradient}`} style={{ aspectRatio: '16 / 9' }}>
        {/* Slide number */}
        <div className="absolute top-4 right-4 text-[10px] font-mono opacity-60 z-10">
          {String(index + 1).padStart(2, '0')} / {String(total).padStart(2, '0')}
        </div>

        {/* Decorative elements */}
        {isCover && (
          <>
            <div className="absolute -top-20 -right-20 w-64 h-64 rounded-full bg-white/10 blur-3xl" />
            <div className="absolute -bottom-20 -left-20 w-72 h-72 rounded-full bg-white/10 blur-3xl" />
          </>
        )}

        <div className="relative h-full w-full p-[5%] flex flex-col">
          {isCover ? (
            <div className="flex-1 flex flex-col justify-center">
              <p className="text-[1.2vw] uppercase tracking-[0.3em] opacity-80 mb-4">Presentation</p>
              <h2 className="text-[3.2vw] font-bold leading-tight">{slide.title}</h2>
              {slide.subtitle && (
                <p className="text-[1.4vw] opacity-90 mt-4 max-w-[75%]">{slide.subtitle}</p>
              )}
            </div>
          ) : isQuote ? (
            <div className="flex-1 flex flex-col justify-center items-center text-center">
              <div className="text-[6vw] leading-none font-serif opacity-20 mb-2">"</div>
              <h2 className="text-[2vw] font-medium italic max-w-[80%] leading-snug">{slide.title}</h2>
              {slide.subtitle && (
                <p className="text-[1.1vw] mt-6 opacity-70">— {slide.subtitle}</p>
              )}
            </div>
          ) : isTwoCol ? (
            <>
              <h2 className="text-[1.8vw] font-bold mb-[2%]">{slide.title}</h2>
              {slide.subtitle && <p className="text-[1.1vw] opacity-70 mb-[2%]">{slide.subtitle}</p>}
              <div className="flex-1 grid grid-cols-2 gap-[3%]">
                <div className="text-[1vw] leading-relaxed">
                  {slide.body && <p className="whitespace-pre-wrap">{slide.body}</p>}
                </div>
                <div>
                  {slide.bullets && (
                    <ul className="space-y-[1.5%] text-[1vw]">
                      {slide.bullets.map((b, i) => (
                        <li key={i} className="flex gap-2">
                          <span className="text-primary font-bold">•</span>
                          <span>{b}</span>
                        </li>
                      ))}
                    </ul>
                  )}
                </div>
              </div>
            </>
          ) : isClosing ? (
            <div className="flex-1 flex flex-col justify-center items-center text-center">
              <p className="text-[1vw] uppercase tracking-[0.3em] opacity-60 mb-3">The End</p>
              <h2 className="text-[3vw] font-bold leading-tight">{slide.title}</h2>
              {slide.subtitle && <p className="text-[1.3vw] opacity-80 mt-4">{slide.subtitle}</p>}
            </div>
          ) : (
            // content
            <>
              <h2 className="text-[2vw] font-bold leading-tight mb-[2%]">{slide.title}</h2>
              {slide.subtitle && <p className="text-[1.2vw] opacity-70 mb-[3%]">{slide.subtitle}</p>}
              <div className="flex-1 flex flex-col gap-[2%]">
                {slide.body && (
                  <p className="text-[1.1vw] leading-relaxed whitespace-pre-wrap">{slide.body}</p>
                )}
                {slide.bullets && slide.bullets.length > 0 && (
                  <ul className="space-y-[1.5%] text-[1.1vw]">
                    {slide.bullets.map((b, i) => (
                      <li key={i} className="flex gap-3">
                        <span className="text-primary font-bold shrink-0">›</span>
                        <span>{b}</span>
                      </li>
                    ))}
                  </ul>
                )}
              </div>
              <div className="h-1 w-16 bg-primary rounded-full mt-auto" />
            </>
          )}
        </div>
      </div>
    </div>
  );
}

export default function StandaloneSlides() {
  const [prompt, setPrompt] = useState("");
  const [customPrompt, setCustomPrompt] = useState("");
  const [generating, setGenerating] = useState(false);
  const [activeId, setActiveId] = useState<string | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<StandaloneSlide | null>(null);
  const [renamingId, setRenamingId] = useState<string | null>(null);
  const [renameValue, setRenameValue] = useState("");

  const { data: slidesList, refetch } = useQuery({
    queryKey: ['standalone-slides-list'],
    queryFn: async () => {
      const { data, error } = await supabase.functions.invoke('generate-standalone-slides', {
        body: { action: 'list' },
      });
      if (error) throw error;
      return (data?.slides || []) as StandaloneSlide[];
    },
  });

  const active = slidesList?.find(s => s.id === activeId) || null;

  const handleGenerate = async () => {
    if (!prompt.trim()) {
      toast.error("Write a prompt first");
      return;
    }
    setGenerating(true);
    try {
      const { data, error } = await supabase.functions.invoke('generate-standalone-slides', {
        body: { action: 'generate', prompt: prompt.trim(), custom_prompt: customPrompt.trim() || undefined },
      });
      if (error) throw error;
      if (data?.error) throw new Error(data.error);
      toast.success("Presentation generated");
      setActiveId(data.slide.id);
      setPrompt("");
      refetch();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Generation failed");
    } finally {
      setGenerating(false);
    }
  };

  const confirmDelete = async () => {
    if (!deleteTarget) return;
    try {
      await supabase.functions.invoke('generate-standalone-slides', {
        body: { action: 'delete', slide_id: deleteTarget.id },
      });
      if (activeId === deleteTarget.id) setActiveId(null);
      setDeleteTarget(null);
      refetch();
      toast.success("Deleted");
    } catch {
      toast.error("Failed to delete");
    }
  };

  const handleRename = async (slide: StandaloneSlide) => {
    if (!renameValue.trim() || renameValue === slide.title) {
      setRenamingId(null);
      return;
    }
    try {
      await supabase.functions.invoke('generate-standalone-slides', {
        body: { action: 'rename', slide_id: slide.id, title: renameValue.trim() },
      });
      setRenamingId(null);
      refetch();
      toast.success("Renamed");
    } catch {
      toast.error("Rename failed");
    }
  };

  return (
    <div className="min-h-full bg-muted/30 w-full">
      <main className="w-full max-w-7xl mx-auto px-4 py-6 space-y-4">
        <PageBreadcrumb items={[{ label: "Slides" }]} />

        <div className="flex items-center gap-3">
          <h1 className="text-xl font-bold text-foreground flex items-center gap-2">
            <Presentation className="h-5 w-5" />
            Slides
            <Badge className="text-[9px] px-1.5 py-0 bg-primary text-primary-foreground">
              Free Mode
            </Badge>
          </h1>
        </div>

        <div className="grid gap-4 lg:grid-cols-[420px_1fr]">
          {/* Left: composer + history */}
          <div className="space-y-4">
            <div className="rounded-xl border border-border bg-card p-4 space-y-4">
              <div>
                <h3 className="font-semibold text-sm flex items-center gap-2">
                  <Sparkles className="h-4 w-4 text-primary" />
                  Generate from a prompt
                </h3>
                <p className="text-[11px] text-muted-foreground mt-1">
                  Describe what you want — no project needed.
                </p>
              </div>

              <div className="space-y-2">
                <Label htmlFor="prompt" className="text-xs">Prompt</Label>
                <Textarea
                  id="prompt"
                  value={prompt}
                  onChange={(e) => setPrompt(e.target.value)}
                  placeholder="E.g.: Create an 8-slide overview of Generative AI for marketing teams, with examples and a closing call-to-action."
                  className="text-xs min-h-[120px] resize-none"
                  rows={6}
                />
              </div>

              <div className="space-y-2">
                <Label htmlFor="custom" className="text-xs">Custom instructions (optional)</Label>
                <Textarea
                  id="custom"
                  value={customPrompt}
                  onChange={(e) => setCustomPrompt(e.target.value)}
                  placeholder="Style, tone, audience, length..."
                  className="text-xs min-h-[60px] resize-none"
                  rows={3}
                />
              </div>

              <Button className="w-full gap-2" onClick={handleGenerate} disabled={generating || !prompt.trim()}>
                {generating ? <Loader2 className="h-4 w-4 animate-spin" /> : <Send className="h-4 w-4" />}
                {generating ? "Generating..." : "Generate Slides"}
              </Button>
            </div>

            {/* History */}
            <div className="rounded-xl border border-border bg-card p-4 space-y-3">
              <div className="flex items-center justify-between">
                <h4 className="text-xs font-semibold text-muted-foreground flex items-center gap-2">
                  <FileText className="h-3.5 w-3.5" /> My presentations ({slidesList?.length || 0})
                </h4>
                <Button variant="ghost" size="sm" className="h-7 text-xs gap-1" onClick={() => { setActiveId(null); setPrompt(""); }}>
                  <Plus className="h-3 w-3" /> New
                </Button>
              </div>
              {!slidesList?.length && (
                <p className="text-[11px] text-muted-foreground italic">No presentations yet.</p>
              )}
              <div className="space-y-2 max-h-[400px] overflow-y-auto">
                {slidesList?.map((s) => (
                  <div
                    key={s.id}
                    className={`group p-2.5 rounded-lg border transition-colors ${
                      activeId === s.id ? 'border-primary bg-primary/5' : 'border-border hover:bg-muted'
                    }`}
                  >
                    {renamingId === s.id ? (
                      <div className="flex items-center gap-1">
                        <Input
                          value={renameValue}
                          onChange={(e) => setRenameValue(e.target.value)}
                          onKeyDown={(e) => {
                            if (e.key === 'Enter') handleRename(s);
                            if (e.key === 'Escape') setRenamingId(null);
                          }}
                          className="h-7 text-xs"
                          autoFocus
                        />
                        <Button size="icon" variant="ghost" className="h-7 w-7" onClick={() => handleRename(s)}>
                          <Check className="h-3 w-3" />
                        </Button>
                        <Button size="icon" variant="ghost" className="h-7 w-7" onClick={() => setRenamingId(null)}>
                          <X className="h-3 w-3" />
                        </Button>
                      </div>
                    ) : (
                      <button
                        onClick={() => setActiveId(s.id)}
                        className="w-full text-left"
                      >
                        <div className="flex items-start justify-between gap-2">
                          <p className="text-xs font-medium text-foreground line-clamp-1 flex-1">{s.title}</p>
                          <div className="flex gap-0.5 opacity-0 group-hover:opacity-100 transition-opacity">
                            <button
                              onClick={(e) => {
                                e.stopPropagation();
                                setRenamingId(s.id);
                                setRenameValue(s.title);
                              }}
                              className="p-1 hover:bg-accent rounded"
                            >
                              <Pencil className="h-3 w-3 text-muted-foreground" />
                            </button>
                            <button
                              onClick={(e) => { e.stopPropagation(); setDeleteTarget(s); }}
                              className="p-1 hover:bg-destructive/10 rounded"
                            >
                              <Trash2 className="h-3 w-3 text-destructive" />
                            </button>
                          </div>
                        </div>
                        <p className="text-[10px] text-muted-foreground line-clamp-1 mt-1">{s.prompt}</p>
                        <p className="text-[9px] text-muted-foreground mt-1">
                          {new Date(s.updated_at).toLocaleDateString()} · {s.slides?.length || 0} slides
                        </p>
                      </button>
                    )}
                  </div>
                ))}
              </div>
            </div>
          </div>

          {/* Right: preview */}
          <div className="rounded-xl border border-border bg-card p-6">
            {!active && (
              <div className="flex flex-col items-center justify-center min-h-[400px] text-center space-y-3">
                <div className="w-16 h-16 rounded-2xl bg-primary/10 flex items-center justify-center">
                  <Presentation className="h-8 w-8 text-primary" />
                </div>
                <div>
                  <h3 className="text-lg font-semibold">Create a free presentation</h3>
                  <p className="text-sm text-muted-foreground mt-1 max-w-md">
                    Write a prompt on the left to generate a deck. Your slides are saved automatically to your account.
                  </p>
                </div>
              </div>
            )}

            {active && (
              <div className="space-y-4">
                <div className="flex items-start justify-between gap-4">
                  <div>
                    <h2 className="text-2xl font-bold text-foreground">{active.title}</h2>
                    <p className="text-xs text-muted-foreground mt-1">{active.slides?.length || 0} slides</p>
                  </div>
                </div>

                <div className="rounded-lg bg-muted/40 p-3">
                  <p className="text-[10px] uppercase tracking-wider text-muted-foreground mb-1">Prompt</p>
                  <p className="text-xs text-foreground whitespace-pre-wrap line-clamp-2">{active.prompt}</p>
                </div>

                <div className="space-y-6">
                  {active.slides?.map((slide, idx) => (
                    <SlideCanvas key={idx} slide={slide} index={idx} total={active.slides.length} />
                  ))}
                </div>
              </div>
            )}
          </div>
        </div>

        <AlertDialog open={!!deleteTarget} onOpenChange={(o) => !o && setDeleteTarget(null)}>
          <AlertDialogContent>
            <AlertDialogHeader>
              <AlertDialogTitle>Delete this presentation?</AlertDialogTitle>
              <AlertDialogDescription>
                "{deleteTarget?.title}" will be permanently removed. This cannot be undone.
              </AlertDialogDescription>
            </AlertDialogHeader>
            <AlertDialogFooter>
              <AlertDialogCancel>Cancel</AlertDialogCancel>
              <AlertDialogAction
                onClick={confirmDelete}
                className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
              >
                Delete
              </AlertDialogAction>
            </AlertDialogFooter>
          </AlertDialogContent>
        </AlertDialog>
      </main>
    </div>
  );
}
