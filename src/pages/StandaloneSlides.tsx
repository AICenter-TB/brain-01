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
                <div>
                  <h2 className="text-2xl font-bold text-foreground">{active.title}</h2>
                  <p className="text-xs text-muted-foreground mt-1">{active.slides?.length || 0} slides</p>
                </div>

                <div className="rounded-lg bg-muted/40 p-3">
                  <p className="text-[10px] uppercase tracking-wider text-muted-foreground mb-1">Prompt</p>
                  <p className="text-xs text-foreground whitespace-pre-wrap">{active.prompt}</p>
                </div>

                <div className="space-y-3">
                  {active.slides?.map((slide, idx) => (
                    <div
                      key={idx}
                      className="rounded-lg border border-border bg-background p-5 space-y-2 shadow-sm"
                    >
                      <div className="flex items-baseline justify-between gap-2">
                        <h3 className="text-base font-semibold text-foreground">{slide.title}</h3>
                        <Badge variant="outline" className="text-[9px]">#{idx + 1}</Badge>
                      </div>
                      {slide.subtitle && (
                        <p className="text-sm text-muted-foreground">{slide.subtitle}</p>
                      )}
                      {slide.body && (
                        <p className="text-sm text-foreground/90 whitespace-pre-wrap">{slide.body}</p>
                      )}
                      {slide.bullets && slide.bullets.length > 0 && (
                        <ul className="list-disc pl-5 space-y-1">
                          {slide.bullets.map((b, i) => (
                            <li key={i} className="text-sm text-foreground/90">{b}</li>
                          ))}
                        </ul>
                      )}
                    </div>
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
