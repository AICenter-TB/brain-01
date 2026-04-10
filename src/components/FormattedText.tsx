/**
 * FormattedText - Componente para renderização segura de Markdown/HTML
 * 
 * SEGURANÇA: Utiliza DOMPurify para sanitização XSS conforme System Prompt.
 * Toda renderização de HTML dinâmico passa por sanitizeInlineHtml().
 * 
 * Features:
 * - Markdown formatting (headers, lists, code, blockquotes, tables)
 * - Inline chart rendering (```chart blocks)
 * - Image rendering (markdown images + raw URLs)
 * - Link preview cards
 */

import React, { useState, useCallback } from 'react';
import { sanitizeInlineHtml } from '@/lib/utils/sanitize';
import { BarChart, Bar, LineChart, Line, PieChart, Pie, Cell, XAxis, YAxis, CartesianGrid, Tooltip as RechartsTooltip, ResponsiveContainer, Legend } from 'recharts';
import { ExternalLink, Image as ImageIcon, X } from 'lucide-react';

interface FormattedTextProps {
  text: string;
  className?: string;
}

// ──────────────────────────────────────
// Chart Block Parser & Renderer
// ──────────────────────────────────────
const CHART_COLORS = [
  'hsl(var(--primary))',
  'hsl(var(--chart-2, 220 70% 50%))',
  'hsl(var(--chart-3, 150 60% 45%))',
  'hsl(var(--chart-4, 40 90% 55%))',
  'hsl(var(--chart-5, 350 70% 55%))',
  '#8884d8', '#82ca9d', '#ffc658', '#ff7f7f', '#8dd1e1',
];

interface ChartData {
  type: 'bar' | 'line' | 'pie';
  title?: string;
  data: Record<string, any>[];
  xKey?: string;
  yKeys?: string[];
}

function parseChartBlock(content: string): ChartData | null {
  try {
    const parsed = JSON.parse(content);
    if (!parsed.type || !parsed.data || !Array.isArray(parsed.data)) return null;
    return parsed as ChartData;
  } catch {
    return null;
  }
}

function InlineChart({ chart }: { chart: ChartData }) {
  const xKey = chart.xKey || (chart.data.length > 0 ? Object.keys(chart.data[0])[0] : 'name');
  const yKeys = chart.yKeys || (chart.data.length > 0
    ? Object.keys(chart.data[0]).filter(k => k !== xKey && typeof chart.data[0][k] === 'number')
    : []);

  return (
    <div className="my-4 p-4 rounded-xl border border-border bg-card shadow-sm">
      {chart.title && (
        <h4 className="text-sm font-semibold text-foreground mb-3">{chart.title}</h4>
      )}
      <ResponsiveContainer width="100%" height={260}>
        {chart.type === 'pie' ? (
          <PieChart>
            <Pie
              data={chart.data}
              dataKey={yKeys[0] || 'value'}
              nameKey={xKey}
              cx="50%"
              cy="50%"
              outerRadius={90}
              label={({ name, percent }) => `${name} ${(percent * 100).toFixed(0)}%`}
              labelLine={false}
            >
              {chart.data.map((_, idx) => (
                <Cell key={idx} fill={CHART_COLORS[idx % CHART_COLORS.length]} />
              ))}
            </Pie>
            <RechartsTooltip />
            <Legend />
          </PieChart>
        ) : chart.type === 'line' ? (
          <LineChart data={chart.data}>
            <CartesianGrid strokeDasharray="3 3" className="opacity-30" />
            <XAxis dataKey={xKey} tick={{ fontSize: 11 }} />
            <YAxis tick={{ fontSize: 11 }} />
            <RechartsTooltip />
            <Legend />
            {yKeys.map((key, idx) => (
              <Line
                key={key}
                type="monotone"
                dataKey={key}
                stroke={CHART_COLORS[idx % CHART_COLORS.length]}
                strokeWidth={2}
                dot={{ r: 3 }}
              />
            ))}
          </LineChart>
        ) : (
          <BarChart data={chart.data}>
            <CartesianGrid strokeDasharray="3 3" className="opacity-30" />
            <XAxis dataKey={xKey} tick={{ fontSize: 11 }} />
            <YAxis tick={{ fontSize: 11 }} />
            <RechartsTooltip />
            <Legend />
            {yKeys.map((key, idx) => (
              <Bar
                key={key}
                dataKey={key}
                fill={CHART_COLORS[idx % CHART_COLORS.length]}
                radius={[4, 4, 0, 0]}
              />
            ))}
          </BarChart>
        )}
      </ResponsiveContainer>
    </div>
  );
}

// ──────────────────────────────────────
// Image Lightbox
// ──────────────────────────────────────
function InlineImage({ src, alt }: { src: string; alt: string }) {
  const [expanded, setExpanded] = useState(false);
  const [error, setError] = useState(false);

  if (error) {
    return (
      <div className="my-2 flex items-center gap-2 text-xs text-muted-foreground bg-muted rounded-lg px-3 py-2">
        <ImageIcon className="h-4 w-4" />
        <a href={src} target="_blank" rel="noopener noreferrer" className="text-primary hover:underline truncate">
          {alt || src}
        </a>
      </div>
    );
  }

  return (
    <>
      <div className="my-3 cursor-pointer group" onClick={() => setExpanded(true)}>
        <img
          src={src}
          alt={alt || 'Image'}
          className="max-w-full max-h-[300px] rounded-lg border border-border shadow-sm object-contain transition-transform group-hover:scale-[1.01]"
          loading="lazy"
          onError={() => setError(true)}
        />
        {alt && alt !== src && (
          <p className="text-[10px] text-muted-foreground mt-1 italic">{alt}</p>
        )}
      </div>

      {expanded && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 backdrop-blur-sm p-4"
          onClick={() => setExpanded(false)}
        >
          <button
            className="absolute top-4 right-4 p-2 rounded-full bg-background/80 text-foreground hover:bg-background transition-colors"
            onClick={() => setExpanded(false)}
          >
            <X className="h-5 w-5" />
          </button>
          <img
            src={src}
            alt={alt || 'Image'}
            className="max-w-[90vw] max-h-[90vh] rounded-lg object-contain"
          />
        </div>
      )}
    </>
  );
}

// ──────────────────────────────────────
// Link Preview Card
// ──────────────────────────────────────
function LinkPreviewCard({ url }: { url: string }) {
  let hostname = '';
  let favicon = '';
  try {
    const parsed = new URL(url);
    hostname = parsed.hostname.replace('www.', '');
    favicon = `https://www.google.com/s2/favicons?domain=${hostname}&sz=32`;
  } catch {
    return null;
  }

  return (
    <a
      href={url}
      target="_blank"
      rel="noopener noreferrer"
      className="my-2 flex items-center gap-3 p-3 rounded-lg border border-border bg-card hover:bg-muted/50 transition-colors group max-w-sm no-underline"
    >
      <img src={favicon} alt="" className="h-5 w-5 rounded-sm shrink-0" loading="lazy" />
      <div className="min-w-0 flex-1">
        <p className="text-xs font-medium text-foreground truncate group-hover:text-primary transition-colors">
          {hostname}
        </p>
        <p className="text-[10px] text-muted-foreground truncate">{url}</p>
      </div>
      <ExternalLink className="h-3.5 w-3.5 text-muted-foreground group-hover:text-primary shrink-0 transition-colors" />
    </a>
  );
}

// ──────────────────────────────────────
// URL Detection Utilities
// ──────────────────────────────────────
const IMAGE_EXTENSIONS = /\.(jpg|jpeg|png|gif|webp|svg|bmp|ico)(\?.*)?$/i;
const URL_REGEX = /https?:\/\/[^\s<>"')\]]+/g;

function isImageUrl(url: string): boolean {
  return IMAGE_EXTENSIONS.test(url);
}

function isStandaloneUrl(line: string): boolean {
  const trimmed = line.trim();
  return /^https?:\/\/[^\s]+$/.test(trimmed);
}

// ──────────────────────────────────────
// Main Component
// ──────────────────────────────────────
export function FormattedText({ text, className = "" }: FormattedTextProps) {
  const formatText = useCallback((text: string) => {
    const lines = text.split('\n');
    const formatted: React.ReactNode[] = [];
    
    for (let i = 0; i < lines.length; i++) {
      const line = lines[i];
      
      if (!line.trim()) {
        formatted.push(<br key={`br-${i}`} />);
        continue;
      }
      
      // ── Detect markdown images: ![alt](url) ──
      const imgMatch = line.trim().match(/^!\[([^\]]*)\]\(([^)]+)\)$/);
      if (imgMatch) {
        formatted.push(<InlineImage key={i} alt={imgMatch[1]} src={imgMatch[2]} />);
        continue;
      }

      // ── Detect standalone image URLs ──
      if (isStandaloneUrl(line) && isImageUrl(line.trim())) {
        formatted.push(<InlineImage key={i} alt="" src={line.trim()} />);
        continue;
      }

      // ── Detect standalone URLs (non-image) → link preview ──
      if (isStandaloneUrl(line) && !isImageUrl(line.trim())) {
        formatted.push(<LinkPreviewCard key={i} url={line.trim()} />);
        continue;
      }
      
      // ── Detect markdown tables ──
      if (line.trim().startsWith('|') && line.trim().endsWith('|')) {
        const tableLines: string[] = [line];
        let j = i + 1;
        
        while (j < lines.length && lines[j].trim().startsWith('|') && lines[j].trim().endsWith('|')) {
          tableLines.push(lines[j]);
          j++;
        }
        
        if (tableLines.length >= 2) {
          const headers = tableLines[0]
            .split('|')
            .filter(cell => cell.trim())
            .map(cell => cell.trim());
          
          const dataRows = tableLines.slice(2).map(row =>
            row.split('|')
              .filter(cell => cell.trim())
              .map(cell => cell.trim())
          );
          
          formatted.push(
            <div key={i} className="my-4 -mx-4 px-4 overflow-x-auto">
              <table className="border-collapse border border-border rounded-lg min-w-full">
                <thead className="bg-muted">
                  <tr>
                    {headers.map((header, idx) => (
                      <th key={idx} className="border border-border px-3 py-2 text-left font-semibold text-foreground text-xs md:text-sm whitespace-nowrap">
                        {formatInlineMarkdown(header)}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {dataRows.map((row, rowIdx) => (
                    <tr key={rowIdx} className="hover:bg-muted/50">
                      {row.map((cell, cellIdx) => (
                        <td key={cellIdx} className="border border-border px-3 py-2 text-foreground text-xs md:text-sm whitespace-normal break-words">
                          {formatInlineMarkdown(cell)}
                        </td>
                      ))}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          );
          
          i = j - 1;
          continue;
        }
      }
      
      // ── Detect markdown headers ──
      const headerMatch = line.match(/^(#{1,6})\s*(.+)$/);
      if (headerMatch) {
        const level = headerMatch[1].length;
        const headerText = headerMatch[2];
        const HeaderTag = `h${Math.min(level + 1, 6)}` as keyof JSX.IntrinsicElements;
        const sizeClasses: Record<number, string> = {
          1: "text-2xl font-bold mb-4 mt-6 text-foreground",
          2: "text-xl font-bold mb-3 mt-5 text-foreground", 
          3: "text-lg font-bold mb-3 mt-4 text-foreground",
          4: "text-base font-bold mb-2 mt-3 text-foreground",
          5: "text-sm font-bold mb-2 mt-3 text-foreground",
          6: "text-sm font-semibold mb-2 mt-2 text-foreground"
        };
        
        formatted.push(
          React.createElement(HeaderTag, {
            key: i,
            className: sizeClasses[level] || sizeClasses[6]
          }, formatInlineMarkdown(headerText))
        );
        continue;
      }
      
      // ── Detect numbered lists ──
      const numberedListMatch = line.match(/^(\s*)?(\d+\.)\s*(.+)$/);
      if (numberedListMatch) {
        const indent = numberedListMatch[1] || '';
        const marginLeft = indent.length * 1.5;
        formatted.push(
          <div key={i} className="mb-2 flex items-start gap-3" style={{ marginLeft: `${marginLeft}rem` }}>
            <span className="font-semibold text-primary shrink-0 min-w-[1.5rem]">
              {numberedListMatch[2]}
            </span>
            <span className="flex-1">{formatInlineMarkdown(numberedListMatch[3])}</span>
          </div>
        );
        continue;
      }
      
      // ── Detect bullet points ──
      const bulletMatch = line.match(/^(\s*)?[-\*•]\s*(.+)$/);
      if (bulletMatch) {
        const indent = bulletMatch[1] || '';
        const marginLeft = indent.length * 1.5;
        formatted.push(
          <div key={i} className="mb-2 flex items-start gap-3" style={{ marginLeft: `${marginLeft}rem` }}>
            <span className="text-primary shrink-0 min-w-[0.75rem]">•</span>
            <span className="flex-1">{formatInlineMarkdown(bulletMatch[2])}</span>
          </div>
        );
        continue;
      }
      
      // ── Detect code/chart blocks (```) ──
      if (line.startsWith('```')) {
        const lang = line.slice(3).trim().toLowerCase();
        let codeContent = '';
        let j = i + 1;
        while (j < lines.length && !lines[j].startsWith('```')) {
          codeContent += lines[j] + '\n';
          j++;
        }
        
        // Check if it's a chart block
        if (lang === 'chart') {
          const chartData = parseChartBlock(codeContent.trim());
          if (chartData) {
            formatted.push(<InlineChart key={i} chart={chartData} />);
            i = j;
            continue;
          }
        }
        
        formatted.push(
          <div key={i} className="mb-4 mt-2">
            <pre className="bg-muted p-3 rounded-md overflow-x-auto text-sm">
              <code className="text-foreground">{codeContent.trim()}</code>
            </pre>
          </div>
        );
        
        i = j;
        continue;
      }
      
      // ── Detect blockquotes ──
      const blockquoteMatch = line.match(/^>\s*(.+)$/);
      if (blockquoteMatch) {
        formatted.push(
          <blockquote key={i} className="mb-3 pl-4 border-l-4 border-primary/30 bg-muted/50 py-2 italic">
            {formatInlineMarkdown(blockquoteMatch[1])}
          </blockquote>
        );
        continue;
      }
      
      // ── Regular paragraph ──
      if (line.trim()) {
        formatted.push(
          <p key={i} className="mb-3 leading-relaxed text-foreground">
            {formatInlineMarkdown(line)}
          </p>
        );
      }
    }
    
    return formatted;
  }, []);

  const formatInlineMarkdown = (text: string): React.ReactNode => {
    // Handle bold (**text** or __text__)
    text = text.replace(/\*\*(.*?)\*\*/g, '<strong>$1</strong>');
    text = text.replace(/__(.*?)__/g, '<strong>$1</strong>');
    
    // Handle italic (*text* or _text_)
    text = text.replace(/\*(.*?)\*/g, '<em>$1</em>');
    text = text.replace(/_(.*?)_/g, '<em>$1</em>');
    
    // Handle inline code (`code`)
    text = text.replace(/`(.*?)`/g, '<code class="bg-muted px-1 py-0.5 rounded text-sm font-mono">$1</code>');
    
    // Handle markdown images inline: ![alt](url)
    text = text.replace(/!\[([^\]]*)\]\(([^)]+)\)/g, '<img src="$2" alt="$1" class="inline max-h-40 rounded my-1" loading="lazy" />');
    
    // Handle links [text](url)
    text = text.replace(/\[([^\]]+)\]\(([^)]+)\)/g, '<a href="$2" class="text-primary hover:underline" target="_blank" rel="noopener noreferrer">$1</a>');

    // Handle bare URLs not already in href (but not image URLs)
    text = text.replace(/(?<!["=])(https?:\/\/[^\s<>"']+)/g, (match) => {
      if (text.includes(`href="${match}"`)) return match;
      return `<a href="${match}" class="text-primary hover:underline" target="_blank" rel="noopener noreferrer">${match}</a>`;
    });
    
    // SEGURANÇA: Sanitiza o HTML gerado antes de renderizar para prevenir XSS
    const sanitizedHtml = sanitizeInlineHtml(text);
    
    return <span dangerouslySetInnerHTML={{ __html: sanitizedHtml }} />;
  };

  return (
    <div className={`text-sm leading-relaxed space-y-1 overflow-hidden break-words [word-break:break-word] ${className}`}>
      {formatText(text)}
    </div>
  );
}
