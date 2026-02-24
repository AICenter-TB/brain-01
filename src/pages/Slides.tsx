import React, { useState, useEffect, useCallback } from "react";
import { useParams, useNavigate } from "react-router-dom";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import { ScrollArea } from "@/components/ui/scroll-area";
import { PageBreadcrumb } from "@/components/PageBreadcrumb";
import { secureClient } from "@/lib/secureClient";
import { supabase } from "@/integrations/supabase/client";
import { useQuery } from "@tanstack/react-query";
import { toast } from "sonner";
import jsPDF from "jspdf";
import {
  ArrowLeft, Sparkles, Download, Loader2, Send, Presentation,
  ChevronLeft, ChevronRight, Plus, Trash2, Save
} from "lucide-react";

interface Slide {
  title: string;
  subtitle?: string;
  bullets: string[];
  notes?: string;
}

interface SlideSet {
  id?: string;
  title: string;
  slides: Slide[];
  created_at?: string;
}

// ─── Slide Colors ───
const SLIDE_COLORS = [
  { bg: 'from-indigo-600 to-purple-700', text: 'text-white' },
  { bg: 'from-slate-700 to-slate-900', text: 'text-white' },
  { bg: 'from-emerald-600 to-teal-700', text: 'text-white' },
  { bg: 'from-orange-500 to-red-600', text: 'text-white' },
  { bg: 'from-sky-600 to-blue-700', text: 'text-white' },
];

// ─── Single Slide Render ───
function SlidePreview({ slide, index, isActive, onClick }: {
  slide: Slide; index: number; isActive: boolean; onClick: () => void;
}) {
  const colorScheme = SLIDE_COLORS[index % SLIDE_COLORS.length];
  return (
    <button
      onClick={onClick}
      className={`w-full aspect-[16/9] rounded-lg overflow-hidden border-2 transition-all ${
        isActive ? 'border-primary ring-2 ring-primary/30 scale-[1.02]' : 'border-border hover:border-primary/50'
      }`}
    >
      <div className={`w-full h-full bg-gradient-to-br ${colorScheme.bg} p-4 flex flex-col justify-center`}>
        <p className={`text-[10px] font-bold ${colorScheme.text} leading-tight truncate`}>{slide.title}</p>
        {slide.subtitle && <p className={`text-[8px] ${colorScheme.text} opacity-80 mt-1 truncate`}>{slide.subtitle}</p>}
        {slide.bullets?.slice(0, 3).map((b, i) => (
          <p key={i} className={`text-[6px] ${colorScheme.text} opacity-70 mt-0.5 truncate`}>• {b}</p>
        ))}
      </div>
    </button>
  );
}

// ─── Full Slide Display ───
function SlideDisplay({ slide, index }: { slide: Slide; index: number }) {
  const colorScheme = SLIDE_COLORS[index % SLIDE_COLORS.length];
  return (
    <div className={`w-full aspect-[16/9] rounded-2xl overflow-hidden bg-gradient-to-br ${colorScheme.bg} p-8 md:p-12 flex flex-col justify-center shadow-2xl`}>
      <div className="space-y-4">
        <div>
          <h2 className={`text-2xl md:text-4xl font-bold ${colorScheme.text} leading-tight`}>{slide.title}</h2>
          {slide.subtitle && (
            <p className={`text-base md:text-xl ${colorScheme.text} opacity-80 mt-2`}>{slide.subtitle}</p>
          )}
        </div>
        {slide.bullets && slide.bullets.length > 0 && (
          <ul className="space-y-2 mt-6">
            {slide.bullets.map((bullet, i) => (
              <li key={i} className={`flex items-start gap-3 ${colorScheme.text}`}>
                <span className="w-2 h-2 rounded-full bg-white/60 mt-2 flex-shrink-0" />
                <span className="text-sm md:text-lg opacity-90">{bullet}</span>
              </li>
            ))}
          </ul>
        )}
      </div>
      <div className={`absolute bottom-4 right-6 text-xs ${colorScheme.text} opacity-40`}>
        {index + 1}
      </div>
    </div>
  );
}

export default function Slides() {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const [currentSlide, setCurrentSlide] = useState(0);
  const [customPrompt, setCustomPrompt] = useState("");
  const [isGenerating, setIsGenerating] = useState(false);
  const [isSaving, setIsSaving] = useState(false);
  const [slides, setSlides] = useState<Slide[]>([]);
  const [slideSetTitle, setSlideSetTitle] = useState("Project Presentation");
  const [savedSlideSetId, setSavedSlideSetId] = useState<string | null>(null);

  // Fetch project data
  const { data: project } = useQuery({
    queryKey: ['project-for-slides', id],
    queryFn: async () => {
      const { data } = await secureClient
        .from('projects')
        .select('nome, descricao, cliente, tipo_projeto, status')
        .eq('id', id!)
        .maybeSingle()
        .execute();
      return data;
    },
    enabled: !!id,
  });

  // Fetch existing slides
  const { data: existingSlides, refetch: refetchSlides } = useQuery({
    queryKey: ['project-slides', id],
    queryFn: async () => {
      const { data } = await secureClient
        .from('project_slides')
        .select('id, title, slides, created_at')
        .eq('project_id', id!)
        .order('created_at', { ascending: false })
        .execute();
      return data as SlideSet[] | null;
    },
    enabled: !!id,
  });

  // Fetch project context for AI
  const fetchProjectContext = useCallback(async () => {
    if (!id) return "";
    const parts: string[] = [];

    if (project) {
      parts.push(`Nome: ${project.nome}`);
      if (project.descricao) parts.push(`Descrição: ${project.descricao}`);
      if (project.cliente) parts.push(`Cliente: ${project.cliente}`);
      if (project.tipo_projeto) parts.push(`Tipo: ${project.tipo_projeto}`);
    }

    // Fetch objectives
    const { data: objectives } = await secureClient
      .from('project_objectives').select('objetivo').eq('project_id', id).execute();
    if (objectives?.length) parts.push(`Objetivos: ${objectives.map(o => o.objetivo).join('; ')}`);

    // Fetch stages  
    const { data: stages } = await secureClient
      .from('project_stages').select('nome, descricao, inicio, fim_previsto').eq('project_id', id).execute();
    if (stages?.length) parts.push(`Etapas: ${stages.map(s => `${s.nome} (${s.inicio} - ${s.fim_previsto})`).join('; ')}`);

    // Fetch team
    const { data: team } = await secureClient
      .from('project_team_members').select('nome, papel').eq('project_id', id).execute();
    if (team?.length) parts.push(`Equipe: ${team.map(t => `${t.nome} (${t.papel})`).join('; ')}`);

    // Fetch deliverables
    const { data: deliverables } = await secureClient
      .from('project_deliverables').select('name, description').eq('project_id', id).execute();
    if (deliverables?.length) parts.push(`Entregáveis: ${deliverables.map(d => d.name).join('; ')}`);

    return parts.join('\n');
  }, [id, project]);

  // Generate slides with AI
  const handleGenerate = useCallback(async (prompt?: string) => {
    setIsGenerating(true);
    try {
      const projectContext = await fetchProjectContext();
      if (!projectContext) {
        toast.error("Could not load project context");
        return;
      }

      const { data, error } = await supabase.functions.invoke('generate-slides', {
        body: { projectContext, customPrompt: prompt || customPrompt },
      });

      if (error) throw error;
      if (data?.error) throw new Error(data.error);

      if (data?.slides?.length) {
        setSlides(data.slides);
        setCurrentSlide(0);
        setSlideSetTitle(project?.nome ? `${project.nome} - Apresentação` : "Project Presentation");
        toast.success(`${data.slides.length} slides generated!`);
      }
    } catch (err) {
      console.error("Error generating slides:", err);
      toast.error(err instanceof Error ? err.message : "Failed to generate slides");
    } finally {
      setIsGenerating(false);
    }
  }, [fetchProjectContext, customPrompt, project]);

  // Save slides to database
  const handleSave = useCallback(async () => {
    if (!slides.length || !id) return;
    setIsSaving(true);
    try {
      if (savedSlideSetId) {
        await secureClient
          .from('project_slides')
          .eq('id', savedSlideSetId)
          .update({ title: slideSetTitle, slides: JSON.stringify(slides) });
      } else {
        const result = await secureClient
          .from('project_slides')
          .insert({
            project_id: id,
            title: slideSetTitle,
            slides: JSON.stringify(slides),
          });
        if (result?.data?.[0]?.id) setSavedSlideSetId(result.data[0].id);
      }
      toast.success("Slides saved!");
      refetchSlides();
    } catch (err) {
      console.error("Error saving slides:", err);
      toast.error("Failed to save slides");
    } finally {
      setIsSaving(false);
    }
  }, [slides, id, savedSlideSetId, slideSetTitle, refetchSlides]);

  // Load existing slide set
  const handleLoadSlideSet = useCallback((slideSet: SlideSet) => {
    const parsedSlides = typeof slideSet.slides === 'string' ? JSON.parse(slideSet.slides) : slideSet.slides;
    setSlides(parsedSlides);
    setSlideSetTitle(slideSet.title);
    setSavedSlideSetId(slideSet.id || null);
    setCurrentSlide(0);
  }, []);

  // Export to PDF
  const handleExportPDF = useCallback(() => {
    if (!slides.length) return;
    const pdf = new jsPDF({ orientation: 'landscape', unit: 'mm', format: 'a4' });
    const w = 297;
    const h = 210;

    const gradientColors: [number, number, number][] = [
      [79, 70, 229],   // indigo
      [51, 65, 85],    // slate
      [5, 150, 105],   // emerald
      [249, 115, 22],  // orange
      [2, 132, 199],   // sky
    ];

    slides.forEach((slide, i) => {
      if (i > 0) pdf.addPage();
      const [r, g, b] = gradientColors[i % gradientColors.length];
      pdf.setFillColor(r, g, b);
      pdf.rect(0, 0, w, h, 'F');

      // Slide number
      pdf.setFontSize(10);
      pdf.setTextColor(255, 255, 255);
      pdf.text(`${i + 1} / ${slides.length}`, w - 15, h - 8);

      // Title
      pdf.setFontSize(28);
      pdf.setFont('helvetica', 'bold');
      pdf.setTextColor(255, 255, 255);
      const titleLines = pdf.splitTextToSize(slide.title, w - 60);
      pdf.text(titleLines, 30, 50);

      // Subtitle
      let yPos = 50 + titleLines.length * 12;
      if (slide.subtitle) {
        pdf.setFontSize(16);
        pdf.setFont('helvetica', 'normal');
        pdf.setTextColor(255, 255, 255);
        const subLines = pdf.splitTextToSize(slide.subtitle, w - 60);
        pdf.text(subLines, 30, yPos + 5);
        yPos += subLines.length * 8 + 10;
      }

      // Bullets
      if (slide.bullets?.length) {
        pdf.setFontSize(13);
        pdf.setFont('helvetica', 'normal');
        yPos += 10;
        slide.bullets.forEach((bullet) => {
          if (yPos > h - 20) return;
          const bulletLines = pdf.splitTextToSize(`•  ${bullet}`, w - 70);
          pdf.text(bulletLines, 35, yPos);
          yPos += bulletLines.length * 7 + 4;
        });
      }
    });

    pdf.save(`${slideSetTitle.replace(/\s+/g, '_')}.pdf`);
    toast.success("PDF exported!");
  }, [slides, slideSetTitle]);

  const handleKeyDown = useCallback((e: KeyboardEvent) => {
    if (e.key === 'ArrowRight' && currentSlide < slides.length - 1) setCurrentSlide(c => c + 1);
    if (e.key === 'ArrowLeft' && currentSlide > 0) setCurrentSlide(c => c - 1);
  }, [currentSlide, slides.length]);

  useEffect(() => {
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [handleKeyDown]);

  return (
    <div className="min-h-full bg-muted/30 w-full">
      <main className="w-full max-w-7xl mx-auto px-4 py-6 space-y-4">
        <PageBreadcrumb items={[
          { label: "Projects", href: "/projects" },
          { label: project?.nome || "Project", href: `/projects/${id}` },
          { label: "Slides" },
        ]} />

        <div className="flex items-center justify-between gap-3 flex-wrap">
          <div className="flex items-center gap-3">
            <Button variant="ghost" size="icon" onClick={() => navigate(`/projects/${id}`)}>
              <ArrowLeft className="h-4 w-4" />
            </Button>
            <h1 className="text-xl font-bold text-foreground flex items-center gap-2">
              <Presentation className="h-5 w-5" />
              Slides
              <Badge variant="secondary" className="text-[9px] px-1.5 py-0">Beta</Badge>
            </h1>
          </div>
          <div className="flex items-center gap-2">
            {slides.length > 0 && (
              <>
                <Button variant="outline" size="sm" className="gap-1.5 text-xs" onClick={handleSave} disabled={isSaving}>
                  {isSaving ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Save className="h-3.5 w-3.5" />}
                  Save
                </Button>
                <Button variant="outline" size="sm" className="gap-1.5 text-xs" onClick={handleExportPDF}>
                  <Download className="h-3.5 w-3.5" /> Export PDF
                </Button>
              </>
            )}
          </div>
        </div>

        <div className="flex flex-col lg:flex-row gap-4">
          {/* Left sidebar - Thumbnails & controls */}
          <div className="w-full lg:w-64 space-y-4 flex-shrink-0">
            {/* Generate controls */}
            <div className="rounded-xl border border-border bg-card p-4 space-y-3">
              <h3 className="font-semibold text-sm flex items-center gap-2">
                <Sparkles className="h-4 w-4 text-primary" />
                Generate with AI
              </h3>
              <p className="text-[11px] text-muted-foreground">
                AI will read the project and create 5 slides automatically.
              </p>
              <Button 
                className="w-full gap-2 text-sm" size="sm"
                onClick={() => handleGenerate()}
                disabled={isGenerating}
              >
                {isGenerating ? <Loader2 className="h-4 w-4 animate-spin" /> : <Sparkles className="h-4 w-4" />}
                {isGenerating ? "Generating..." : "Auto Generate"}
              </Button>

              <div className="flex gap-1.5">
                <Input
                  value={customPrompt}
                  onChange={(e) => setCustomPrompt(e.target.value)}
                  placeholder="Custom instructions..."
                  className="text-xs h-8"
                  onKeyDown={(e) => { if (e.key === 'Enter') handleGenerate(); }}
                />
                <Button size="icon" className="h-8 w-8 flex-shrink-0" onClick={() => handleGenerate()} disabled={isGenerating || !customPrompt.trim()}>
                  <Send className="h-3.5 w-3.5" />
                </Button>
              </div>
            </div>

            {/* Thumbnails */}
            {slides.length > 0 && (
              <div className="rounded-xl border border-border bg-card p-3 space-y-2">
                <h4 className="text-xs font-semibold text-muted-foreground">Slides ({slides.length})</h4>
                <ScrollArea className="max-h-[400px]">
                  <div className="space-y-2 pr-2">
                    {slides.map((slide, i) => (
                      <SlidePreview
                        key={i}
                        slide={slide}
                        index={i}
                        isActive={i === currentSlide}
                        onClick={() => setCurrentSlide(i)}
                      />
                    ))}
                  </div>
                </ScrollArea>
              </div>
            )}

            {/* Saved presentations */}
            {existingSlides && existingSlides.length > 0 && (
              <div className="rounded-xl border border-border bg-card p-3 space-y-2">
                <h4 className="text-xs font-semibold text-muted-foreground">Saved Presentations</h4>
                <div className="space-y-1.5">
                  {existingSlides.map((ss) => (
                    <button key={ss.id} onClick={() => handleLoadSlideSet(ss)}
                      className="w-full text-left p-2 rounded-lg hover:bg-muted transition-colors border border-transparent hover:border-border">
                      <p className="text-xs font-medium truncate">{ss.title}</p>
                      <p className="text-[10px] text-muted-foreground">
                        {ss.created_at ? new Date(ss.created_at).toLocaleDateString() : ''}
                      </p>
                    </button>
                  ))}
                </div>
              </div>
            )}
          </div>

          {/* Main slide area */}
          <div className="flex-1 min-w-0">
            {slides.length > 0 ? (
              <div className="space-y-4">
                {/* Slide display */}
                <div className="relative">
                  <SlideDisplay slide={slides[currentSlide]} index={currentSlide} />

                  {/* Navigation overlay */}
                  <div className="absolute bottom-4 left-1/2 -translate-x-1/2 flex items-center gap-3 bg-background/80 backdrop-blur-sm rounded-full px-4 py-2 shadow-lg border border-border">
                    <Button variant="ghost" size="icon" className="h-7 w-7" disabled={currentSlide === 0}
                      onClick={() => setCurrentSlide(c => c - 1)}>
                      <ChevronLeft className="h-4 w-4" />
                    </Button>
                    <span className="text-xs font-medium min-w-[60px] text-center">
                      {currentSlide + 1} / {slides.length}
                    </span>
                    <Button variant="ghost" size="icon" className="h-7 w-7" disabled={currentSlide === slides.length - 1}
                      onClick={() => setCurrentSlide(c => c + 1)}>
                      <ChevronRight className="h-4 w-4" />
                    </Button>
                  </div>
                </div>

                {/* Notes section */}
                {slides[currentSlide]?.notes && (
                  <div className="rounded-xl border border-border bg-card p-4">
                    <h4 className="text-xs font-semibold text-muted-foreground mb-1">Speaker Notes</h4>
                    <p className="text-sm text-foreground">{slides[currentSlide].notes}</p>
                  </div>
                )}
              </div>
            ) : (
              <div className="flex-1 flex items-center justify-center min-h-[400px] rounded-xl border-2 border-dashed border-border bg-card/50">
                <div className="text-center space-y-4 px-8">
                  <div className="w-16 h-16 rounded-2xl bg-primary/10 flex items-center justify-center mx-auto">
                    <Presentation className="h-8 w-8 text-primary" />
                  </div>
                  <div>
                    <h3 className="text-lg font-semibold">Create your presentation</h3>
                    <p className="text-sm text-muted-foreground mt-1">
                      Click "Auto Generate" to let AI create slides from your project data, or type custom instructions.
                    </p>
                  </div>
                  <Button className="gap-2" onClick={() => handleGenerate()} disabled={isGenerating}>
                    {isGenerating ? <Loader2 className="h-4 w-4 animate-spin" /> : <Sparkles className="h-4 w-4" />}
                    {isGenerating ? "Generating..." : "Generate Slides"}
                  </Button>
                </div>
              </div>
            )}
          </div>
        </div>
      </main>
    </div>
  );
}
