import React, { useState, useEffect, useCallback } from "react";
import { useParams, useNavigate } from "react-router-dom";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { ScrollArea } from "@/components/ui/scroll-area";
import { Textarea } from "@/components/ui/textarea";
import { PageBreadcrumb } from "@/components/PageBreadcrumb";
import { AudioRecorder } from "@/components/AudioRecorder";
import { secureClient, entityApi } from "@/lib/secureClient";
import { supabase } from "@/integrations/supabase/client";
import { useQuery } from "@tanstack/react-query";
import { toast } from "sonner";
import jsPDF from "jspdf";
import {
  ArrowLeft, Sparkles, Download, Loader2, Send, Presentation,
  ChevronLeft, ChevronRight, Save, Lightbulb, Image as ImageIcon,
  Zap, Layers, Type, Palette
} from "lucide-react";

// ─── Types ───
interface Slide {
  title: string;
  subtitle?: string;
  bullets: string[];
  notes?: string;
  image_prompt?: string;
  image_url?: string;
  image_position?: 'left' | 'right' | 'none';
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

// ─── Design Categories ───
type DesignCategory = 'neon_tech' | 'corporate_glass' | 'minimalist_mono' | 'gradient_flow' | 'aurora_borealis' | 'sunset_warm' | 'ocean_deep' | 'brutalist_bold' | 'pastel_dream' | 'dark_luxury';

interface DesignCategoryInfo {
  id: DesignCategory;
  name: string;
  description: string;
  icon: React.ReactNode;
  fontFamily: string;
  fontLabel: string;
  preview: {
    bg: string;
    accent: string;
    text: string;
    border: string;
  };
}

const DESIGN_CATEGORIES: DesignCategoryInfo[] = [
  {
    id: 'neon_tech',
    name: 'Neon Tech',
    description: 'Dark backgrounds with neon accents and circuit-like patterns.',
    icon: <Zap className="h-5 w-5" />,
    fontFamily: "'Space Grotesk', sans-serif",
    fontLabel: 'Space Grotesk',
    preview: {
      bg: 'bg-[#0a0e1a]',
      accent: 'text-cyan-400',
      text: 'text-cyan-50',
      border: 'border-cyan-500/30',
    },
  },
  {
    id: 'corporate_glass',
    name: 'Corporate Glass',
    description: 'Frosted glass panels with refined corporate elegance.',
    icon: <Layers className="h-5 w-5" />,
    fontFamily: "'DM Sans', sans-serif",
    fontLabel: 'DM Sans',
    preview: {
      bg: 'bg-gradient-to-br from-slate-800 to-slate-900',
      accent: 'text-blue-300',
      text: 'text-white',
      border: 'border-white/10',
    },
  },
  {
    id: 'minimalist_mono',
    name: 'Minimalist Mono',
    description: 'Clean black & white with bold geometric accents.',
    icon: <Type className="h-5 w-5" />,
    fontFamily: "'JetBrains Mono', monospace",
    fontLabel: 'JetBrains Mono',
    preview: {
      bg: 'bg-white',
      accent: 'text-black',
      text: 'text-gray-900',
      border: 'border-gray-200',
    },
  },
  {
    id: 'gradient_flow',
    name: 'Gradient Flow',
    description: 'Vibrant mesh gradients and modern color transitions.',
    icon: <Palette className="h-5 w-5" />,
    fontFamily: "'Sora', sans-serif",
    fontLabel: 'Sora',
    preview: {
      bg: 'bg-gradient-to-br from-violet-900 via-purple-800 to-fuchsia-900',
      accent: 'text-fuchsia-300',
      text: 'text-white',
      border: 'border-fuchsia-500/20',
    },
  },
  {
    id: 'aurora_borealis',
    name: 'Aurora Borealis',
    description: 'Northern lights inspired with ethereal green and teal glows.',
    icon: <Sparkles className="h-5 w-5" />,
    fontFamily: "'Outfit', sans-serif",
    fontLabel: 'Outfit',
    preview: {
      bg: 'bg-gradient-to-br from-[#0a1628] via-[#0d2137] to-[#0a2a2a]',
      accent: 'text-emerald-400',
      text: 'text-emerald-50',
      border: 'border-emerald-500/20',
    },
  },
  {
    id: 'sunset_warm',
    name: 'Sunset Warm',
    description: 'Rich amber and warm tones with golden highlights.',
    icon: <Palette className="h-5 w-5" />,
    fontFamily: "'Playfair Display', serif",
    fontLabel: 'Playfair Display',
    preview: {
      bg: 'bg-gradient-to-br from-amber-900 via-orange-900 to-red-950',
      accent: 'text-amber-300',
      text: 'text-amber-50',
      border: 'border-amber-500/20',
    },
  },
  {
    id: 'ocean_deep',
    name: 'Ocean Deep',
    description: 'Deep sea blues with bioluminescent accents.',
    icon: <Layers className="h-5 w-5" />,
    fontFamily: "'Poppins', sans-serif",
    fontLabel: 'Poppins',
    preview: {
      bg: 'bg-gradient-to-br from-[#020617] via-[#0c1e3a] to-[#0a1929]',
      accent: 'text-sky-400',
      text: 'text-sky-50',
      border: 'border-sky-500/20',
    },
  },
  {
    id: 'brutalist_bold',
    name: 'Brutalist Bold',
    description: 'Raw, bold typography with high contrast blocks.',
    icon: <Type className="h-5 w-5" />,
    fontFamily: "'Bebas Neue', sans-serif",
    fontLabel: 'Bebas Neue',
    preview: {
      bg: 'bg-[#f5f0e8]',
      accent: 'text-red-600',
      text: 'text-gray-900',
      border: 'border-gray-900',
    },
  },
  {
    id: 'pastel_dream',
    name: 'Pastel Dream',
    description: 'Soft pastels with gentle gradients and rounded shapes.',
    icon: <Sparkles className="h-5 w-5" />,
    fontFamily: "'Poppins', sans-serif",
    fontLabel: 'Poppins',
    preview: {
      bg: 'bg-gradient-to-br from-pink-100 via-violet-100 to-sky-100',
      accent: 'text-violet-600',
      text: 'text-violet-900',
      border: 'border-violet-200',
    },
  },
  {
    id: 'dark_luxury',
    name: 'Dark Luxury',
    description: 'Premium dark with gold accents and elegant typography.',
    icon: <Zap className="h-5 w-5" />,
    fontFamily: "'Playfair Display', serif",
    fontLabel: 'Playfair Display',
    preview: {
      bg: 'bg-gradient-to-br from-[#0a0a0a] via-[#1a1a1a] to-[#0a0a0a]',
      accent: 'text-amber-400',
      text: 'text-amber-50',
      border: 'border-amber-500/20',
    },
  },
];

// ─── Slide Style Helpers ───
function getSlideStyles(category: DesignCategory, index: number) {
  switch (category) {
    case 'neon_tech':
      return {
        container: 'bg-[#0a0e1a] relative overflow-hidden',
        title: 'text-cyan-50 font-extrabold tracking-tight',
        subtitle: 'text-cyan-300/80',
        bullet: 'text-cyan-100/90',
        bulletDot: 'bg-cyan-400 shadow-[0_0_8px_rgba(34,211,238,0.6)]',
        accent: 'from-cyan-500/20 to-blue-600/10',
        slideNumber: 'text-cyan-500/40',
        fontFamily: "'Space Grotesk', sans-serif",
        decoration: (
          <>
            <div className="absolute inset-0 opacity-[0.04]" style={{
              backgroundImage: 'linear-gradient(rgba(34,211,238,0.3) 1px, transparent 1px), linear-gradient(90deg, rgba(34,211,238,0.3) 1px, transparent 1px)',
              backgroundSize: '40px 40px'
            }} />
            <div className="absolute -top-20 -right-20 w-60 h-60 rounded-full bg-cyan-500/10 blur-[80px]" />
            <div className="absolute -bottom-16 -left-16 w-48 h-48 rounded-full bg-blue-600/8 blur-[60px]" />
            <div className="absolute top-0 left-0 right-0 h-[2px] bg-gradient-to-r from-transparent via-cyan-400/60 to-transparent" />
          </>
        ),
        imageBorder: 'border-2 border-cyan-500/20 shadow-[0_0_30px_rgba(34,211,238,0.15)] rounded-xl',
      };
    case 'corporate_glass':
      return {
        container: 'bg-gradient-to-br from-slate-800 via-slate-850 to-slate-900 relative overflow-hidden',
        title: 'text-white font-bold',
        subtitle: 'text-blue-200/70',
        bullet: 'text-slate-200/90',
        bulletDot: 'bg-blue-400/80',
        accent: 'from-white/5 to-white/0',
        slideNumber: 'text-white/20',
        fontFamily: "'DM Sans', sans-serif",
        decoration: (
          <>
            <div className="absolute top-0 right-0 w-1/2 h-full bg-gradient-to-l from-white/[0.02] to-transparent" />
            <div className="absolute -top-32 -right-32 w-80 h-80 rounded-full bg-blue-500/5 blur-[100px]" />
          </>
        ),
        imageBorder: 'border border-white/10 rounded-2xl backdrop-blur-sm bg-white/[0.03] p-2 shadow-2xl',
      };
    case 'minimalist_mono':
      return {
        container: 'bg-white relative overflow-hidden',
        title: 'text-gray-900 font-black tracking-tight',
        subtitle: 'text-gray-500',
        bullet: 'text-gray-700',
        bulletDot: 'bg-gray-900',
        accent: 'from-gray-100 to-gray-50',
        slideNumber: 'text-gray-300',
        fontFamily: "'JetBrains Mono', monospace",
        decoration: (
          <>
            <div className="absolute top-0 left-0 w-2 h-full bg-gray-900" />
            <div className="absolute bottom-8 right-8 w-16 h-16 border-4 border-gray-200 rotate-45" />
          </>
        ),
        imageBorder: 'border-2 border-gray-100 rounded-lg shadow-xl',
      };
    case 'gradient_flow':
      return {
        container: 'relative overflow-hidden',
        title: 'text-white font-extrabold',
        subtitle: 'text-fuchsia-200/70',
        bullet: 'text-white/90',
        bulletDot: 'bg-fuchsia-400',
        accent: 'from-fuchsia-500/10 to-violet-500/5',
        slideNumber: 'text-white/20',
        fontFamily: "'Sora', sans-serif",
        decoration: (
          <>
            <div className="absolute inset-0 bg-gradient-to-br from-violet-900 via-purple-800 to-fuchsia-900" />
            <div className="absolute top-0 right-1/4 w-96 h-96 rounded-full bg-pink-500/20 blur-[120px]" />
            <div className="absolute bottom-0 left-1/4 w-80 h-80 rounded-full bg-violet-400/15 blur-[100px]" />
            <div className="absolute top-1/2 -translate-y-1/2 -right-20 w-64 h-[200%] bg-gradient-to-b from-fuchsia-500/10 via-transparent to-purple-500/10 rotate-12 rounded-full blur-2xl" />
          </>
        ),
        imageBorder: 'border border-white/15 rounded-2xl shadow-[0_20px_60px_rgba(168,85,247,0.25)] bg-white/5 p-1.5',
      };
    case 'aurora_borealis':
      return {
        container: 'relative overflow-hidden',
        title: 'text-emerald-50 font-bold tracking-tight',
        subtitle: 'text-emerald-300/70',
        bullet: 'text-emerald-100/90',
        bulletDot: 'bg-emerald-400 shadow-[0_0_8px_rgba(52,211,153,0.5)]',
        accent: 'from-emerald-500/10 to-teal-500/5',
        slideNumber: 'text-emerald-500/30',
        fontFamily: "'Outfit', sans-serif",
        decoration: (
          <>
            <div className="absolute inset-0 bg-gradient-to-br from-[#0a1628] via-[#0d2137] to-[#0a2a2a]" />
            <div className="absolute top-0 left-1/3 w-[500px] h-[300px] rounded-full bg-emerald-500/15 blur-[120px]" />
            <div className="absolute top-1/4 right-1/4 w-[400px] h-[200px] rounded-full bg-teal-400/10 blur-[100px]" />
            <div className="absolute bottom-0 left-1/2 w-[600px] h-[200px] rounded-full bg-cyan-500/8 blur-[140px]" />
            <div className="absolute top-0 left-0 right-0 h-[1px] bg-gradient-to-r from-transparent via-emerald-400/40 to-transparent" />
          </>
        ),
        imageBorder: 'border border-emerald-500/20 rounded-xl shadow-[0_10px_40px_rgba(52,211,153,0.15)] bg-emerald-900/10 p-1.5',
      };
    case 'sunset_warm':
      return {
        container: 'relative overflow-hidden',
        title: 'text-amber-50 font-bold',
        subtitle: 'text-amber-200/70',
        bullet: 'text-amber-100/90',
        bulletDot: 'bg-amber-400',
        accent: 'from-amber-500/10 to-orange-500/5',
        slideNumber: 'text-amber-500/30',
        fontFamily: "'Playfair Display', serif",
        decoration: (
          <>
            <div className="absolute inset-0 bg-gradient-to-br from-amber-900 via-orange-900 to-red-950" />
            <div className="absolute top-0 right-0 w-[400px] h-[400px] rounded-full bg-amber-500/20 blur-[120px]" />
            <div className="absolute bottom-0 left-0 w-[300px] h-[300px] rounded-full bg-red-500/15 blur-[100px]" />
            <div className="absolute bottom-0 left-0 right-0 h-[2px] bg-gradient-to-r from-transparent via-amber-400/40 to-transparent" />
          </>
        ),
        imageBorder: 'border border-amber-500/20 rounded-xl shadow-[0_10px_40px_rgba(245,158,11,0.2)] bg-amber-900/10 p-1.5',
      };
    case 'ocean_deep':
      return {
        container: 'relative overflow-hidden',
        title: 'text-sky-50 font-bold tracking-tight',
        subtitle: 'text-sky-300/70',
        bullet: 'text-sky-100/90',
        bulletDot: 'bg-sky-400 shadow-[0_0_8px_rgba(56,189,248,0.4)]',
        accent: 'from-sky-500/10 to-blue-500/5',
        slideNumber: 'text-sky-500/30',
        fontFamily: "'Poppins', sans-serif",
        decoration: (
          <>
            <div className="absolute inset-0 bg-gradient-to-br from-[#020617] via-[#0c1e3a] to-[#0a1929]" />
            <div className="absolute bottom-0 left-1/4 w-[500px] h-[300px] rounded-full bg-sky-500/10 blur-[120px]" />
            <div className="absolute top-1/3 right-0 w-[300px] h-[200px] rounded-full bg-blue-400/8 blur-[100px]" />
            <div className="absolute bottom-0 left-0 right-0 h-24 bg-gradient-to-t from-sky-900/20 to-transparent" />
          </>
        ),
        imageBorder: 'border border-sky-500/20 rounded-xl shadow-[0_10px_40px_rgba(56,189,248,0.15)] bg-sky-900/10 p-1.5',
      };
    case 'brutalist_bold':
      return {
        container: 'bg-[#f5f0e8] relative overflow-hidden',
        title: 'text-gray-900 uppercase tracking-wider',
        subtitle: 'text-red-600 uppercase tracking-wide',
        bullet: 'text-gray-800',
        bulletDot: 'bg-red-600',
        accent: 'from-red-500/5 to-transparent',
        slideNumber: 'text-gray-400',
        fontFamily: "'Bebas Neue', sans-serif",
        decoration: (
          <>
            <div className="absolute top-0 left-0 w-full h-3 bg-red-600" />
            <div className="absolute bottom-0 right-0 w-32 h-32 bg-gray-900 rotate-12 translate-x-8 translate-y-8" />
            <div className="absolute top-12 right-8 w-4 h-20 bg-red-600" />
          </>
        ),
        imageBorder: 'border-4 border-gray-900 shadow-[8px_8px_0px_rgba(0,0,0,1)]',
      };
    case 'pastel_dream':
      return {
        container: 'relative overflow-hidden',
        title: 'text-violet-900 font-bold',
        subtitle: 'text-violet-600/70',
        bullet: 'text-violet-800/90',
        bulletDot: 'bg-violet-500',
        accent: 'from-pink-200/20 to-violet-200/10',
        slideNumber: 'text-violet-400/40',
        fontFamily: "'Poppins', sans-serif",
        decoration: (
          <>
            <div className="absolute inset-0 bg-gradient-to-br from-pink-100 via-violet-100 to-sky-100" />
            <div className="absolute top-0 right-1/4 w-[400px] h-[400px] rounded-full bg-pink-200/40 blur-[120px]" />
            <div className="absolute bottom-0 left-1/4 w-[300px] h-[300px] rounded-full bg-sky-200/40 blur-[100px]" />
            <div className="absolute top-1/2 left-1/2 w-[200px] h-[200px] rounded-full bg-violet-200/30 blur-[80px]" />
          </>
        ),
        imageBorder: 'border-2 border-violet-200 rounded-2xl shadow-xl bg-white/50 p-2',
      };
    case 'dark_luxury':
      return {
        container: 'relative overflow-hidden',
        title: 'text-amber-50 font-bold',
        subtitle: 'text-amber-400/60',
        bullet: 'text-amber-100/80',
        bulletDot: 'bg-amber-400',
        accent: 'from-amber-500/5 to-transparent',
        slideNumber: 'text-amber-500/20',
        fontFamily: "'Playfair Display', serif",
        decoration: (
          <>
            <div className="absolute inset-0 bg-gradient-to-br from-[#0a0a0a] via-[#1a1a1a] to-[#0a0a0a]" />
            <div className="absolute top-0 left-0 right-0 h-[1px] bg-gradient-to-r from-transparent via-amber-400/40 to-transparent" />
            <div className="absolute bottom-0 left-0 right-0 h-[1px] bg-gradient-to-r from-transparent via-amber-400/20 to-transparent" />
            <div className="absolute top-1/4 right-1/4 w-[300px] h-[300px] rounded-full bg-amber-500/5 blur-[120px]" />
            {/* Gold corner accent */}
            <div className="absolute top-0 right-0 w-24 h-24">
              <div className="absolute top-0 right-0 w-[1px] h-16 bg-gradient-to-b from-amber-400/40 to-transparent" />
              <div className="absolute top-0 right-0 w-16 h-[1px] bg-gradient-to-l from-amber-400/40 to-transparent" />
            </div>
          </>
        ),
        imageBorder: 'border border-amber-500/20 rounded-xl shadow-[0_10px_40px_rgba(245,158,11,0.1)] bg-amber-900/5 p-1.5',
      };
  }
}

// ─── Slide Thumbnail ───
function SlidePreview({ slide, index, isActive, onClick, category }: {
  slide: Slide; index: number; isActive: boolean; onClick: () => void; category: DesignCategory;
}) {
  const styles = getSlideStyles(category, index);
  return (
    <button
      onClick={onClick}
      className={`w-full aspect-[16/9] rounded-lg overflow-hidden border-2 transition-all flex-shrink-0 ${
        isActive ? 'border-primary ring-2 ring-primary/30 scale-[1.02]' : 'border-border hover:border-primary/50'
      }`}
    >
      <div className={`w-full h-full ${styles.container} p-3 flex flex-col justify-center relative`} style={{ fontFamily: styles.fontFamily }}>
        {styles.decoration}
        <div className="relative z-10 flex items-center gap-2">
          {/* Image indicator */}
          {slide.image_url && slide.image_position === 'left' && (
            <div className="w-1/3 h-full flex-shrink-0">
              <img src={slide.image_url} alt="" className="w-full h-8 object-cover rounded opacity-70" />
            </div>
          )}
          <div className="flex-1 min-w-0">
            <p className={`text-[9px] font-bold ${styles.title} leading-tight truncate`}>{slide.title}</p>
            {slide.subtitle && <p className={`text-[7px] ${styles.subtitle} mt-0.5 truncate`}>{slide.subtitle}</p>}
            {slide.bullets?.slice(0, 2).map((b, i) => (
              <p key={i} className={`text-[5px] ${styles.bullet} mt-0.5 truncate`}>• {b}</p>
            ))}
          </div>
          {slide.image_url && slide.image_position === 'right' && (
            <div className="w-1/3 h-full flex-shrink-0">
              <img src={slide.image_url} alt="" className="w-full h-8 object-cover rounded opacity-70" />
            </div>
          )}
        </div>
        <div className={`absolute bottom-1 right-2 text-[7px] ${styles.slideNumber}`}>{index + 1}</div>
      </div>
    </button>
  );
}

// ─── Full Slide Display ───
function SlideDisplay({ slide, index, isLoadingImage, category }: {
  slide: Slide; index: number; isLoadingImage?: boolean; category: DesignCategory;
}) {
  const styles = getSlideStyles(category, index);
  const hasImage = !!slide.image_url;
  const imageOnLeft = slide.image_position === 'left';
  const imageOnRight = slide.image_position === 'right';
  const showImage = hasImage && (imageOnLeft || imageOnRight);

  const imageElement = showImage ? (
    <div className={`w-[40%] flex-shrink-0 flex items-center justify-center p-6 md:p-10`}>
      <div className={`${styles.imageBorder} overflow-hidden`}>
        <img
          src={slide.image_url}
          alt={slide.title}
          className="w-full h-auto max-h-[280px] object-cover rounded-lg bg-black/40"
        />
      </div>
    </div>
  ) : null;

  const loadingImageElement = isLoadingImage && !hasImage && (slide.image_position === 'left' || slide.image_position === 'right') ? (
    <div className="w-[40%] flex-shrink-0 flex items-center justify-center p-6 md:p-10">
      <div className={`${styles.imageBorder} w-full aspect-square max-h-[280px] flex items-center justify-center`}>
        <div className="flex flex-col items-center gap-2">
          <Loader2 className="h-6 w-6 animate-spin text-white/40" />
          <span className="text-[10px] text-white/30">Generating...</span>
        </div>
      </div>
    </div>
  ) : null;

  // Limitar bullets para caber na área disponível (max 5 bullets, dependendo do layout)
  const maxBullets = showImage || loadingImageElement ? 4 : 5;
  const visibleBullets = slide.bullets?.slice(0, maxBullets) || [];

  const contentElement = (
    <div className={`flex-1 min-w-0 p-8 md:p-12 flex flex-col justify-center overflow-hidden ${showImage || loadingImageElement ? '' : 'max-w-[80%] mx-auto'}`}>
      <div className="space-y-4 overflow-hidden">
        <div className="flex-shrink-0">
          <h2 className={`text-2xl md:text-3xl lg:text-4xl ${styles.title} leading-tight line-clamp-3`}>{slide.title}</h2>
          {slide.subtitle && (
            <p className={`text-sm md:text-lg ${styles.subtitle} mt-2 line-clamp-2`}>{slide.subtitle}</p>
          )}
        </div>
        {visibleBullets.length > 0 && (
          <ul className="space-y-2.5 mt-4 overflow-hidden">
            {visibleBullets.map((bullet, i) => (
              <li key={i} className={`flex items-start gap-3 ${styles.bullet}`}>
                <span className={`w-2 h-2 rounded-full ${styles.bulletDot} mt-1.5 flex-shrink-0`} />
                <span className="text-sm md:text-base leading-relaxed line-clamp-2">{bullet}</span>
              </li>
            ))}
          </ul>
        )}
      </div>
    </div>
  );

  return (
    <div className={`w-full aspect-[16/9] rounded-2xl overflow-hidden shadow-2xl relative ${styles.container}`} style={{ fontFamily: styles.fontFamily }}>
      <div className="pointer-events-none absolute inset-0">{styles.decoration}</div>
      
      <div className="relative z-10 w-full h-full flex items-stretch pointer-events-none overflow-hidden">
        {imageOnLeft ? (
          <>{imageElement || loadingImageElement}{contentElement}</>
        ) : imageOnRight ? (
          <>{contentElement}{imageElement || loadingImageElement}</>
        ) : (
          contentElement
        )}
      </div>

      {/* Loading indicator for current slide */}
      {isLoadingImage && hasImage && (
        <div className="absolute top-4 right-4 z-20 flex items-center gap-2 bg-black/50 backdrop-blur-sm rounded-full px-3 py-1.5 pointer-events-none">
          <Loader2 className="h-3.5 w-3.5 animate-spin text-white" />
          <span className="text-[10px] text-white">Refining...</span>
        </div>
      )}

      {/* Slide number */}
      <div className={`absolute bottom-4 right-6 text-xs ${styles.slideNumber} z-10 pointer-events-none`}>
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

// ─── Design Category Selector ───
function DesignCategoryCard({ cat, isSelected, onClick }: {
  cat: DesignCategoryInfo; isSelected: boolean; onClick: () => void;
}) {
  return (
    <button
      onClick={onClick}
      className={`w-full text-left rounded-xl border-2 overflow-hidden transition-all hover:scale-[1.02] ${
        isSelected ? 'border-primary ring-2 ring-primary/20' : 'border-border hover:border-primary/40'
      }`}
    >
      {/* Mini preview */}
      <div className={`h-20 ${cat.preview.bg} ${cat.preview.border} relative flex items-center justify-center`}>
        <div className="text-center space-y-1 px-3" style={{ fontFamily: cat.fontFamily }}>
          <p className={`text-[10px] font-bold ${cat.preview.accent}`}>{cat.name}</p>
          <div className="flex items-center justify-center gap-1.5">
            <div className={`w-6 h-1 rounded ${cat.id === 'minimalist_mono' || cat.id === 'brutalist_bold' || cat.id === 'pastel_dream' ? 'bg-gray-800' : 'bg-white/30'}`} />
            <div className={`w-4 h-1 rounded ${cat.id === 'minimalist_mono' || cat.id === 'brutalist_bold' || cat.id === 'pastel_dream' ? 'bg-gray-400' : 'bg-white/15'}`} />
          </div>
        </div>
        {isSelected && (
          <div className="absolute top-1.5 right-1.5 w-4 h-4 rounded-full bg-primary flex items-center justify-center">
            <svg className="w-2.5 h-2.5 text-primary-foreground" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={3}>
              <path strokeLinecap="round" strokeLinejoin="round" d="M5 13l4 4L19 7" />
            </svg>
          </div>
        )}
      </div>
      <div className="p-2.5 bg-card">
        <div className="flex items-center gap-2">
          <span className="text-primary">{cat.icon}</span>
          <h4 className="text-xs font-semibold text-foreground">{cat.name}</h4>
        </div>
        <p className="text-[9px] text-muted-foreground mt-0.5" style={{ fontFamily: cat.fontFamily }}>{cat.fontLabel}</p>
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
  const [selectedCategory, setSelectedCategory] = useState<DesignCategory>('neon_tech');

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

    for (let idx = 0; idx < slidesWithPrompts.length; idx++) {
      const { index, prompt } = slidesWithPrompts[idx];
      await generateSlideImage(index, prompt!);
      if (idx < slidesWithPrompts.length - 1) {
        await new Promise(r => setTimeout(r, 1500));
      }
    }
  }, [generateSlideImage]);

  // Suggest 5 ideas
  const handleSuggestIdeas = useCallback(async () => {
    setIsSuggestingIdeas(true);
    try {
      const projectContext = await fetchProjectContext();
      if (!projectContext) { toast.error("Could not load project context"); return; }
      const { data, error } = await supabase.functions.invoke('generate-slides', {
        body: { action: 'suggest', projectContext },
      });
      if (error) throw error;
      if (data?.error) throw new Error(data.error);
      if (data?.ideas?.length) setIdeas(data.ideas);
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

  // Generate slides
  const handleGenerate = useCallback(async (ideaIndex?: number) => {
    setIsGenerating(true);
    try {
      const projectContext = await fetchProjectContext();
      if (!projectContext) { toast.error("Could not load project context"); return; }

      const body: Record<string, unknown> = {
        action: 'generate',
        projectContext,
        customPrompt: customPrompt || undefined,
        customDesignCategory: selectedCategory,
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
        toast.success(`${data.slides.length} slides generated!`);
        generateAllSlideImages(data.slides);
      }
    } catch (err) {
      console.error("Error generating slides:", err);
      toast.error(err instanceof Error ? err.message : "Failed to generate slides");
    } finally {
      setIsGenerating(false);
    }
  }, [fetchProjectContext, customPrompt, project, ideas, generateAllSlideImages, selectedCategory]);

  // Gera o PDF dos slides com jsPDF (mesmo formato do export)
  const generateSlidesPdfBuffer = useCallback((): string => {
    const pdf = new jsPDF({ orientation: 'landscape', unit: 'mm', format: 'a4' });
    const w = 297;
    const h = 210;

    const bgColors: Record<DesignCategory, [number, number, number]> = {
      neon_tech: [10, 14, 26], corporate_glass: [30, 41, 59], minimalist_mono: [255, 255, 255],
      gradient_flow: [76, 29, 149], aurora_borealis: [10, 22, 40], sunset_warm: [120, 53, 15],
      ocean_deep: [2, 6, 23], brutalist_bold: [245, 240, 232], pastel_dream: [252, 231, 243],
      dark_luxury: [10, 10, 10],
    };
    const textColors: Record<DesignCategory, [number, number, number]> = {
      neon_tech: [207, 250, 254], corporate_glass: [255, 255, 255], minimalist_mono: [17, 24, 39],
      gradient_flow: [255, 255, 255], aurora_borealis: [209, 250, 229], sunset_warm: [255, 251, 235],
      ocean_deep: [224, 242, 254], brutalist_bold: [17, 24, 39], pastel_dream: [76, 29, 149],
      dark_luxury: [255, 251, 235],
    };

    const [bgR, bgG, bgB] = bgColors[selectedCategory];
    const [txR, txG, txB] = textColors[selectedCategory];

    for (let i = 0; i < slides.length; i++) {
      const slide = slides[i];
      if (i > 0) pdf.addPage();
      pdf.setFillColor(bgR, bgG, bgB);
      pdf.rect(0, 0, w, h, 'F');

      const hasImg = slide.image_url?.startsWith('data:');
      const imgLeft = slide.image_position === 'left';
      let textX = 30;
      let textMaxW = w - 60;

      if (hasImg) {
        try {
          const imgX = imgLeft ? 10 : w * 0.55;
          const imgW = w * 0.38;
          pdf.addImage(slide.image_url!, 'PNG', imgX, 30, imgW, h - 60, undefined, 'FAST');
          textX = imgLeft ? w * 0.5 : 30;
          textMaxW = w * 0.42;
        } catch { /* ignore */ }
      }

      pdf.setFontSize(10);
      pdf.setTextColor(txR, txG, txB);
      pdf.text(`${i + 1} / ${slides.length}`, w - 15, h - 8);

      pdf.setFontSize(28);
      pdf.setFont('helvetica', 'bold');
      pdf.setTextColor(txR, txG, txB);
      const titleLines = pdf.splitTextToSize(slide.title, textMaxW);
      pdf.text(titleLines, textX, 50);

      let yPos = 50 + titleLines.length * 12;
      if (slide.subtitle) {
        pdf.setFontSize(16);
        pdf.setFont('helvetica', 'normal');
        const subLines = pdf.splitTextToSize(slide.subtitle, textMaxW);
        pdf.text(subLines, textX, yPos + 5);
        yPos += subLines.length * 8 + 10;
      }
      if (slide.bullets?.length) {
        pdf.setFontSize(13);
        pdf.setFont('helvetica', 'normal');
        yPos += 10;
        slide.bullets.forEach((bullet) => {
          if (yPos > h - 20) return;
          const bulletLines = pdf.splitTextToSize(`•  ${bullet}`, textMaxW);
          pdf.text(bulletLines, textX + 5, yPos);
          yPos += bulletLines.length * 7 + 4;
        });
      }
    }

    // Retorna como base64
    return pdf.output('datauristring').split(',')[1];
  }, [slides, selectedCategory]);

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
          .insert({ project_id: id, title: slideSetTitle, slides: JSON.stringify(slides) });
        if (result?.data?.[0]?.id) setSavedSlideSetId(result.data[0].id);
      }

      // Gerar PDF formatado no frontend e enviar ao SharePoint
      try {
        const pdfBase64 = generateSlidesPdfBuffer();
        await entityApi.call('generate-agent-pdf', 'sync_slides_sharepoint', {
          project_id: id,
          title: slideSetTitle,
          pdf_base64: pdfBase64,
        });
      } catch (spErr) {
        console.warn('SharePoint slides sync failed (non-critical):', spErr);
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

  // Export PDF - reutiliza o mesmo gerador
  const handleExportPDF = useCallback(async () => {
    if (!slides.length) return;
    const base64 = generateSlidesPdfBuffer();
    // Converter base64 para blob e baixar
    const byteCharacters = atob(base64);
    const byteArray = new Uint8Array(byteCharacters.length);
    for (let i = 0; i < byteCharacters.length; i++) {
      byteArray[i] = byteCharacters.charCodeAt(i);
    }
    const blob = new Blob([byteArray], { type: 'application/pdf' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${slideSetTitle.replace(/\s+/g, '_')}.pdf`;
    a.click();
    URL.revokeObjectURL(url);
    toast.success("PDF exported!");
  }, [slides, slideSetTitle, generateSlidesPdfBuffer]);

  // Keyboard nav
  const handleKeyDown = useCallback((e: KeyboardEvent) => {
    if (e.key === 'ArrowRight' && currentSlide < slides.length - 1) setCurrentSlide(c => c + 1);
    if (e.key === 'ArrowLeft' && currentSlide > 0) setCurrentSlide(c => c - 1);
  }, [currentSlide, slides.length]);

  useEffect(() => {
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [handleKeyDown]);

  const handleTranscription = useCallback((text: string) => {
    setCustomPrompt(prev => prev ? `${prev}\n${text}` : text);
  }, []);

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
            {/* Design category selector */}
            <div className="rounded-xl border border-border bg-card p-4 space-y-3">
              <h3 className="font-semibold text-sm flex items-center gap-2">
                <Palette className="h-4 w-4 text-primary" />
                Design Style
              </h3>
              <ScrollArea className="h-[280px]">
                <div className="grid grid-cols-2 gap-2 pr-3">
                  {DESIGN_CATEGORIES.map(cat => (
                    <DesignCategoryCard
                      key={cat.id}
                      cat={cat}
                      isSelected={selectedCategory === cat.id}
                      onClick={() => setSelectedCategory(cat.id)}
                    />
                  ))}
                </div>
              </ScrollArea>
            </div>

            {/* Custom prompt */}
            <div className="rounded-xl border border-border bg-card p-4 space-y-3">
              <h3 className="font-semibold text-sm flex items-center gap-2">
                <Sparkles className="h-4 w-4 text-primary" />
                Create with AI
              </h3>
              <p className="text-[11px] text-muted-foreground">
                Describe your presentation or choose from the suggestions.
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
                  <AudioRecorder onTranscription={handleTranscription} disabled={isGenerating} />
                </div>
              </div>
            </div>

            {/* Slide thumbnails - FIXED with proper scroll */}
            {slides.length > 0 && (
              <div className="rounded-xl border border-border bg-card p-3 space-y-2">
                <h4 className="text-xs font-semibold text-muted-foreground">Slides ({slides.length})</h4>
                <ScrollArea className="h-[340px]">
                  <div className="space-y-2 pr-3">
                    {slides.map((slide, i) => (
                      <SlidePreview
                        key={i} slide={slide} index={i}
                        isActive={i === currentSlide}
                        onClick={() => setCurrentSlide(i)}
                        category={selectedCategory}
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
            {/* Ideas */}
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
                    <IdeaCard key={i} idea={idea} index={i} onClick={() => handleGenerate(i)} disabled={isGenerating} />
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
                    <p className="text-sm text-muted-foreground mt-1">AI is reading the project data to suggest presentation ideas.</p>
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
                    <p className="text-sm text-muted-foreground mt-1">Click below to get AI suggestions or type custom instructions.</p>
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
                    category={selectedCategory}
                  />
                  <div className="absolute bottom-4 left-1/2 -translate-x-1/2 z-50 flex items-center gap-3 bg-background/80 backdrop-blur-sm rounded-full px-4 py-2 shadow-lg border border-border">
                    <Button variant="ghost" size="icon" className="h-7 w-7 cursor-pointer" disabled={currentSlide === 0}
                      onClick={(e) => { e.stopPropagation(); setCurrentSlide(c => c - 1); }}>
                      <ChevronLeft className="h-4 w-4" />
                    </Button>
                    <span className="text-xs font-medium min-w-[60px] text-center select-none">
                      {currentSlide + 1} / {slides.length}
                    </span>
                    <Button variant="ghost" size="icon" className="h-7 w-7 cursor-pointer" disabled={currentSlide === slides.length - 1}
                      onClick={(e) => { e.stopPropagation(); setCurrentSlide(c => c + 1); }}>
                      <ChevronRight className="h-4 w-4" />
                    </Button>
                  </div>
                </div>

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
