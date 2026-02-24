import React, { useState, useEffect, useCallback } from "react";
import { useParams, useNavigate } from "react-router-dom";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { ScrollArea } from "@/components/ui/scroll-area";
import { Textarea } from "@/components/ui/textarea";
import { PageBreadcrumb } from "@/components/PageBreadcrumb";
import { AudioRecorder } from "@/components/AudioRecorder";
import { secureClient } from "@/lib/secureClient";
import { supabase } from "@/integrations/supabase/client";
import { useQuery } from "@tanstack/react-query";
import { toast } from "sonner";
import jsPDF from "jspdf";
import {
  ArrowLeft, Sparkles, Download, Loader2, Send, Presentation,
  ChevronLeft, ChevronRight, Save, Lightbulb, Image as ImageIcon
} from "lucide-react";

// ─── Types ───
interface Slide {
  title: string;
  subtitle?: string;
  bullets: string[];
  notes?: string;
  image_prompt?: string;
  image_url?: string;
}

interface SlideIdea {
  title: string;
  description: string;
  icon: string;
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

// ─── Single Slide Thumbnail ───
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
      <div className={`w-full h-full bg-gradient-to-br ${colorScheme.bg} p-4 flex flex-col justify-center relative`}>
        {slide.image_url && (
          <div className="absolute inset-0 opacity-20">
            <img src={slide.image_url} alt="" className="w-full h-full object-cover" />
          </div>
        )}
        <div className="relative z-10">
          <p className={`text-[10px] font-bold ${colorScheme.text} leading-tight truncate`}>{slide.title}</p>
          {slide.subtitle && <p className={`text-[8px] ${colorScheme.text} opacity-80 mt-1 truncate`}>{slide.subtitle}</p>}
          {slide.bullets?.slice(0, 3).map((b, i) => (
            <p key={i} className={`text-[6px] ${colorScheme.text} opacity-70 mt-0.5 truncate`}>• {b}</p>
          ))}
        </div>
        {slide.image_prompt && (
          <div className="absolute top-1 right-1">
            <ImageIcon className="h-2.5 w-2.5 text-white/50" />
          </div>
        )}
      </div>
    </button>
  );
}

// ─── Full Slide Display ───
function SlideDisplay({ slide, index, isLoadingImage }: { slide: Slide; index: number; isLoadingImage?: boolean }) {
  const colorScheme = SLIDE_COLORS[index % SLIDE_COLORS.length];
  const hasImage = !!slide.image_url;

  return (
    <div className={`w-full aspect-[16/9] rounded-2xl overflow-hidden bg-gradient-to-br ${colorScheme.bg} shadow-2xl relative`}>
      {/* Background image overlay */}
      {hasImage && (
        <div className="absolute inset-0">
          <img src={slide.image_url} alt="" className="w-full h-full object-cover" />
          <div className="absolute inset-0 bg-gradient-to-r from-black/75 via-black/50 to-transparent" />
        </div>
      )}

      {/* Content */}
      <div className={`relative z-10 w-full h-full p-8 md:p-12 flex flex-col justify-center ${hasImage ? 'max-w-[65%]' : ''}`}>
        <div className="space-y-4">
          <div>
            <h2 className="text-2xl md:text-4xl font-bold text-white leading-tight">{slide.title}</h2>
            {slide.subtitle && (
              <p className="text-base md:text-xl text-white opacity-80 mt-2">{slide.subtitle}</p>
            )}
          </div>
          {slide.bullets && slide.bullets.length > 0 && (
            <ul className="space-y-2 mt-6">
              {slide.bullets.map((bullet, i) => (
                <li key={i} className="flex items-start gap-3 text-white">
                  <span className="w-2 h-2 rounded-full bg-white/60 mt-2 flex-shrink-0" />
                  <span className="text-sm md:text-lg opacity-90">{bullet}</span>
                </li>
              ))}
            </ul>
          )}
        </div>
      </div>

      {/* Image loading indicator */}
      {isLoadingImage && (
        <div className="absolute top-4 right-4 z-20 flex items-center gap-2 bg-black/50 backdrop-blur-sm rounded-full px-3 py-1.5">
          <Loader2 className="h-3.5 w-3.5 animate-spin text-white" />
          <span className="text-[10px] text-white">Generating image...</span>
        </div>
      )}

      {/* Slide number */}
      <div className="absolute bottom-4 right-6 text-xs text-white opacity-40 z-10">
        {index + 1}
      </div>
    </div>
  );
}

// ─── Idea Card ───
function IdeaCard({ idea, index, onClick, disabled }: {
  idea: SlideIdea; index: number; onClick: () => void; disabled: boolean;
}) {
  return (
    <button
      onClick={onClick}
      disabled={disabled}
      className="w-full text-left p-4 rounded-xl border border-border bg-card hover:border-primary/50 hover:shadow-md transition-all group disabled:opacity-50"
    >
      <div className="flex items-start gap-3">
        <span className="text-2xl">{idea.icon}</span>
        <div className="flex-1 min-w-0">
          <h4 className="text-sm font-semibold text-foreground group-hover:text-primary transition-colors">
            {idea.title}
          </h4>
          <p className="text-xs text-muted-foreground mt-1 line-clamp-2">{idea.description}</p>
        </div>
      </div>
    </button>
  );
}

// ─── Main Component ───
export default function Slides() {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const [currentSlide, setCurrentSlide] = useState(0);
  const [customPrompt, setCustomPrompt] = useState("");
  const [isGenerating, setIsGenerating] = useState(false);
  const [isSuggestingIdeas, setIsSuggestingIdeas] = useState(false);
  const [isSaving, setIsSaving] = useState(false);
  const [slides, setSlides] = useState<Slide[]>([]);
  const [ideas, setIdeas] = useState<SlideIdea[]>([]);
  const [slideSetTitle, setSlideSetTitle] = useState("Project Presentation");
  const [savedSlideSetId, setSavedSlideSetId] = useState<string | null>(null);
  const [loadingImageIndices, setLoadingImageIndices] = useState<Set<number>>(new Set());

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

    const { data: objectives } = await secureClient
      .from('project_objectives').select('objetivo').eq('project_id', id).execute();
    if (objectives?.length) parts.push(`Objetivos: ${objectives.map(o => o.objetivo).join('; ')}`);

    const { data: stages } = await secureClient
      .from('project_stages').select('nome, descricao, inicio, fim_previsto').eq('project_id', id).execute();
    if (stages?.length) parts.push(`Etapas: ${stages.map(s => `${s.nome} (${s.inicio} - ${s.fim_previsto})`).join('; ')}`);

    const { data: team } = await secureClient
      .from('project_team_members').select('nome, papel').eq('project_id', id).execute();
    if (team?.length) parts.push(`Equipe: ${team.map(t => `${t.nome} (${t.papel})`).join('; ')}`);

    const { data: deliverables } = await secureClient
      .from('project_deliverables').select('name, description').eq('project_id', id).execute();
    if (deliverables?.length) parts.push(`Entregáveis: ${deliverables.map(d => d.name).join('; ')}`);

    return parts.join('\n');
  }, [id, project]);

  // Generate image for a specific slide
  const generateSlideImage = useCallback(async (slideIndex: number, imagePrompt: string) => {
    try {
      setLoadingImageIndices(prev => new Set(prev).add(slideIndex));

      const { data, error } = await supabase.functions.invoke('generate-slide-image', {
        body: { prompt: imagePrompt },
      });

      if (error) throw error;
      if (data?.error) throw new Error(data.error);

      if (data?.imageUrl) {
        setSlides(prev => prev.map((s, i) =>
          i === slideIndex ? { ...s, image_url: data.imageUrl } : s
        ));
      }
    } catch (err) {
      console.error(`Error generating image for slide ${slideIndex}:`, err);
      // Silently fail - slides work without images
    } finally {
      setLoadingImageIndices(prev => {
        const next = new Set(prev);
        next.delete(slideIndex);
        return next;
      });
    }
  }, []);

  // Generate images for all slides that have image_prompt
  const generateAllSlideImages = useCallback(async (slidesData: Slide[]) => {
    const slidesWithPrompts = slidesData
      .map((s, i) => ({ index: i, prompt: s.image_prompt }))
      .filter(s => s.prompt);

    // Generate images sequentially to avoid rate limiting
    for (const { index, prompt } of slidesWithPrompts) {
      await generateSlideImage(index, prompt!);
      // Small delay between requests to respect rate limits
      if (slidesWithPrompts.indexOf({ index, prompt }) < slidesWithPrompts.length - 1) {
        await new Promise(r => setTimeout(r, 1500));
      }
    }
  }, [generateSlideImage]);

  // Suggest 5 ideas on load
  const handleSuggestIdeas = useCallback(async () => {
    setIsSuggestingIdeas(true);
    try {
      const projectContext = await fetchProjectContext();
      if (!projectContext) {
        toast.error("Could not load project context");
        return;
      }

      const { data, error } = await supabase.functions.invoke('generate-slides', {
        body: { action: 'suggest', projectContext },
      });

      if (error) throw error;
      if (data?.error) throw new Error(data.error);

      if (data?.ideas?.length) {
        setIdeas(data.ideas);
      }
    } catch (err) {
      console.error("Error suggesting ideas:", err);
      toast.error(err instanceof Error ? err.message : "Failed to suggest ideas");
    } finally {
      setIsSuggestingIdeas(false);
    }
  }, [fetchProjectContext]);

  // Auto-suggest on mount
  useEffect(() => {
    if (project && ideas.length === 0 && slides.length === 0) {
      handleSuggestIdeas();
    }
  }, [project]);

  // Generate slides from chosen idea or custom prompt
  const handleGenerate = useCallback(async (ideaIndex?: number) => {
    setIsGenerating(true);
    try {
      const projectContext = await fetchProjectContext();
      if (!projectContext) {
        toast.error("Could not load project context");
        return;
      }

      const body: Record<string, unknown> = {
        action: 'generate',
        projectContext,
        customPrompt: customPrompt || undefined,
      };

      if (ideaIndex !== undefined && ideas.length > 0) {
        body.ideaIndex = ideaIndex;
        body.ideas = ideas;
      }

      const { data, error } = await supabase.functions.invoke('generate-slides', { body });

      if (error) throw error;
      if (data?.error) throw new Error(data.error);

      if (data?.slides?.length) {
        setSlides(data.slides);
        setCurrentSlide(0);
        setSlideSetTitle(
          ideaIndex !== undefined && ideas[ideaIndex]
            ? ideas[ideaIndex].title
            : project?.nome ? `${project.nome} - Apresentação` : "Project Presentation"
        );
        toast.success(`${data.slides.length} slides generated! Generating images...`);

        // Start generating images in background
        generateAllSlideImages(data.slides);
      }
    } catch (err) {
      console.error("Error generating slides:", err);
      toast.error(err instanceof Error ? err.message : "Failed to generate slides");
    } finally {
      setIsGenerating(false);
    }
  }, [fetchProjectContext, customPrompt, project, ideas, generateAllSlideImages]);

  // Save slides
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
  const handleExportPDF = useCallback(async () => {
    if (!slides.length) return;
    const pdf = new jsPDF({ orientation: 'landscape', unit: 'mm', format: 'a4' });
    const w = 297;
    const h = 210;

    const gradientColors: [number, number, number][] = [
      [79, 70, 229], [51, 65, 85], [5, 150, 105], [249, 115, 22], [2, 132, 199],
    ];

    for (let i = 0; i < slides.length; i++) {
      const slide = slides[i];
      if (i > 0) pdf.addPage();
      const [r, g, b] = gradientColors[i % gradientColors.length];
      pdf.setFillColor(r, g, b);
      pdf.rect(0, 0, w, h, 'F');

      // Add image to PDF if available
      if (slide.image_url && slide.image_url.startsWith('data:')) {
        try {
          pdf.addImage(slide.image_url, 'PNG', w * 0.45, 10, w * 0.52, h - 20, undefined, 'FAST');
          // Dark overlay on left side for text readability
          pdf.setFillColor(0, 0, 0);
          pdf.setGState(new (pdf as any).GState({ opacity: 0.5 }));
          pdf.rect(0, 0, w * 0.55, h, 'F');
          pdf.setGState(new (pdf as any).GState({ opacity: 1 }));
        } catch (err) {
          console.warn("Could not add image to PDF slide", i, err);
        }
      }

      pdf.setFontSize(10);
      pdf.setTextColor(255, 255, 255);
      pdf.text(`${i + 1} / ${slides.length}`, w - 15, h - 8);

      const textMaxWidth = slide.image_url ? w * 0.45 : w - 60;

      pdf.setFontSize(28);
      pdf.setFont('helvetica', 'bold');
      const titleLines = pdf.splitTextToSize(slide.title, textMaxWidth);
      pdf.text(titleLines, 30, 50);

      let yPos = 50 + titleLines.length * 12;
      if (slide.subtitle) {
        pdf.setFontSize(16);
        pdf.setFont('helvetica', 'normal');
        const subLines = pdf.splitTextToSize(slide.subtitle, textMaxWidth);
        pdf.text(subLines, 30, yPos + 5);
        yPos += subLines.length * 8 + 10;
      }

      if (slide.bullets?.length) {
        pdf.setFontSize(13);
        pdf.setFont('helvetica', 'normal');
        yPos += 10;
        slide.bullets.forEach((bullet) => {
          if (yPos > h - 20) return;
          const bulletLines = pdf.splitTextToSize(`•  ${bullet}`, textMaxWidth);
          pdf.text(bulletLines, 35, yPos);
          yPos += bulletLines.length * 7 + 4;
        });
      }
    }

    pdf.save(`${slideSetTitle.replace(/\s+/g, '_')}.pdf`);
    toast.success("PDF exported!");
  }, [slides, slideSetTitle]);

  // Keyboard nav
  const handleKeyDown = useCallback((e: KeyboardEvent) => {
    if (e.key === 'ArrowRight' && currentSlide < slides.length - 1) setCurrentSlide(c => c + 1);
    if (e.key === 'ArrowLeft' && currentSlide > 0) setCurrentSlide(c => c - 1);
  }, [currentSlide, slides.length]);

  useEffect(() => {
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [handleKeyDown]);

  // Handle audio transcription
  const handleTranscription = useCallback((text: string) => {
    setCustomPrompt(prev => prev ? `${prev}\n${text}` : text);
  }, []);

  // Handle textarea key
  const handleTextareaKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === 'Enter' && !e.shiftKey && customPrompt.trim()) {
      e.preventDefault();
      handleGenerate();
    }
  };

  const showIdeas = ideas.length > 0 && slides.length === 0;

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
              <Badge className="text-[9px] px-1.5 py-0 bg-primary text-primary-foreground animate-pulse">Beta</Badge>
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
          {/* Left sidebar */}
          <div className="w-full lg:w-72 space-y-4 flex-shrink-0">
            {/* Custom prompt input */}
            <div className="rounded-xl border border-border bg-card p-4 space-y-3">
              <h3 className="font-semibold text-sm flex items-center gap-2">
                <Sparkles className="h-4 w-4 text-primary" />
                Create with AI
              </h3>
              <p className="text-[11px] text-muted-foreground">
                Describe what kind of presentation you want, or choose from the suggestions below.
              </p>
              <div className="space-y-2">
                <Textarea
                  value={customPrompt}
                  onChange={(e) => setCustomPrompt(e.target.value)}
                  placeholder="Ex: Crie uma apresentação focada nos resultados financeiros e ROI do projeto..."
                  className="text-xs min-h-[80px] resize-none"
                  onKeyDown={handleTextareaKeyDown}
                  rows={3}
                />
                <div className="flex gap-1.5">
                  <Button
                    className="flex-1 gap-2 text-xs" size="sm"
                    onClick={() => handleGenerate()}
                    disabled={isGenerating || !customPrompt.trim()}
                  >
                    {isGenerating ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Send className="h-3.5 w-3.5" />}
                    {isGenerating ? "Generating..." : "Generate"}
                  </Button>
                  <AudioRecorder
                    onTranscription={handleTranscription}
                    disabled={isGenerating}
                  />
                </div>
              </div>
            </div>

            {/* Slide thumbnails */}
            {slides.length > 0 && (
              <div className="rounded-xl border border-border bg-card p-3 space-y-2">
                <h4 className="text-xs font-semibold text-muted-foreground">Slides ({slides.length})</h4>
                <ScrollArea className="max-h-[400px]">
                  <div className="space-y-2 pr-2">
                    {slides.map((slide, i) => (
                      <SlidePreview
                        key={i} slide={slide} index={i}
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

          {/* Main area */}
          <div className="flex-1 min-w-0">
            {/* Show ideas when no slides yet */}
            {showIdeas && (
              <div className="space-y-4">
                <div className="flex items-center gap-2">
                  <Lightbulb className="h-5 w-5 text-primary" />
                  <h3 className="text-lg font-semibold text-foreground">Choose a presentation style</h3>
                </div>
                <p className="text-sm text-muted-foreground">
                  Select one of the AI-generated ideas below, or write your own instructions on the left.
                </p>
                <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                  {ideas.map((idea, i) => (
                    <IdeaCard
                      key={i} idea={idea} index={i}
                      onClick={() => handleGenerate(i)}
                      disabled={isGenerating}
                    />
                  ))}
                </div>
                {isGenerating && (
                  <div className="flex items-center justify-center gap-2 py-8">
                    <Loader2 className="h-5 w-5 animate-spin text-primary" />
                    <span className="text-sm text-muted-foreground">Generating your slides...</span>
                  </div>
                )}
              </div>
            )}

            {/* Loading ideas */}
            {isSuggestingIdeas && ideas.length === 0 && slides.length === 0 && (
              <div className="flex-1 flex items-center justify-center min-h-[400px] rounded-xl border-2 border-dashed border-border bg-card/50">
                <div className="text-center space-y-4 px-8">
                  <Loader2 className="h-10 w-10 animate-spin text-primary mx-auto" />
                  <div>
                    <h3 className="text-lg font-semibold">Analyzing your project...</h3>
                    <p className="text-sm text-muted-foreground mt-1">
                      AI is reading the project data to suggest presentation ideas.
                    </p>
                  </div>
                </div>
              </div>
            )}

            {/* Empty state */}
            {!isSuggestingIdeas && ideas.length === 0 && slides.length === 0 && (
              <div className="flex-1 flex items-center justify-center min-h-[400px] rounded-xl border-2 border-dashed border-border bg-card/50">
                <div className="text-center space-y-4 px-8">
                  <div className="w-16 h-16 rounded-2xl bg-primary/10 flex items-center justify-center mx-auto">
                    <Presentation className="h-8 w-8 text-primary" />
                  </div>
                  <div>
                    <h3 className="text-lg font-semibold">Create your presentation</h3>
                    <p className="text-sm text-muted-foreground mt-1">
                      Click below to get AI suggestions or type custom instructions on the left.
                    </p>
                  </div>
                  <Button className="gap-2" onClick={handleSuggestIdeas} disabled={isSuggestingIdeas}>
                    {isSuggestingIdeas ? <Loader2 className="h-4 w-4 animate-spin" /> : <Lightbulb className="h-4 w-4" />}
                    Get Suggestions
                  </Button>
                </div>
              </div>
            )}

            {/* Slide viewer */}
            {slides.length > 0 && (
              <div className="space-y-4">
                <div className="relative">
                  <SlideDisplay
                    slide={slides[currentSlide]}
                    index={currentSlide}
                    isLoadingImage={loadingImageIndices.has(currentSlide)}
                  />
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

                {/* Image generation status */}
                {loadingImageIndices.size > 0 && (
                  <div className="flex items-center gap-2 text-xs text-muted-foreground bg-muted/50 rounded-lg px-3 py-2">
                    <Loader2 className="h-3.5 w-3.5 animate-spin text-primary" />
                    <span>Generating images for {loadingImageIndices.size} slide(s)...</span>
                  </div>
                )}

                {slides[currentSlide]?.notes && (
                  <div className="rounded-xl border border-border bg-card p-4">
                    <h4 className="text-xs font-semibold text-muted-foreground mb-1">Speaker Notes</h4>
                    <p className="text-sm text-foreground">{slides[currentSlide].notes}</p>
                  </div>
                )}
              </div>
            )}
          </div>
        </div>
      </main>
    </div>
  );
}
