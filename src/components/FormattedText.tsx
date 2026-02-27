/**
 * FormattedText - Componente para renderização segura de Markdown/HTML
 * 
 * SEGURANÇA: Utiliza DOMPurify para sanitização XSS conforme System Prompt.
 * Toda renderização de HTML dinâmico passa por sanitizeInlineHtml().
 */

import React from 'react';
import { sanitizeInlineHtml } from '@/lib/utils/sanitize';

interface FormattedTextProps {
  text: string;
  className?: string;
}

export function FormattedText({ text, className = "" }: FormattedTextProps) {
  const formatText = (text: string) => {
    // Split text into lines and process each one
    const lines = text.split('\n');
    const formatted: React.ReactNode[] = [];
    
    for (let i = 0; i < lines.length; i++) {
      const line = lines[i];
      
      if (!line.trim()) {
        // Empty line - add spacing
        formatted.push(<br key={`br-${i}`} />);
        continue;
      }
      
      // Detect markdown tables
      if (line.trim().startsWith('|') && line.trim().endsWith('|')) {
        const tableLines: string[] = [line];
        let j = i + 1;
        
        // Collect all consecutive table lines
        while (j < lines.length && lines[j].trim().startsWith('|') && lines[j].trim().endsWith('|')) {
          tableLines.push(lines[j]);
          j++;
        }
        
        if (tableLines.length >= 2) {
          // Parse table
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
          
          i = j - 1; // Skip processed table lines
          continue;
        }
      }
      
      // Detect markdown headers (###, ##, #)
      const headerMatch = line.match(/^(#{1,6})\s*(.+)$/);
      if (headerMatch) {
        const level = headerMatch[1].length;
        const text = headerMatch[2];
        const HeaderTag = `h${Math.min(level + 1, 6)}` as keyof JSX.IntrinsicElements;
        const sizeClasses = {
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
            className: sizeClasses[level as keyof typeof sizeClasses] || sizeClasses[6]
          }, formatInlineMarkdown(text))
        );
        continue;
      }
      
      // Detect numbered lists (1., 2., 3., etc.)
      const numberedListMatch = line.match(/^(\s*)?(\d+\.)\s*(.+)$/);
      if (numberedListMatch) {
        const indent = numberedListMatch[1] || '';
        const marginLeft = indent.length * 1.5; // 1.5rem per indent level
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
      
      // Detect bullet points (-, *, •)
      const bulletMatch = line.match(/^(\s*)?[-\*•]\s*(.+)$/);
      if (bulletMatch) {
        const indent = bulletMatch[1] || '';
        const marginLeft = indent.length * 1.5; // 1.5rem per indent level
        formatted.push(
          <div key={i} className="mb-2 flex items-start gap-3" style={{ marginLeft: `${marginLeft}rem` }}>
            <span className="text-primary shrink-0 min-w-[0.75rem]">•</span>
            <span className="flex-1">{formatInlineMarkdown(bulletMatch[2])}</span>
          </div>
        );
        continue;
      }
      
      // Detect code blocks (```)
      if (line.startsWith('```')) {
        // Find the end of the code block
        let codeContent = '';
        let j = i + 1;
        while (j < lines.length && !lines[j].startsWith('```')) {
          codeContent += lines[j] + '\n';
          j++;
        }
        
        formatted.push(
          <div key={i} className="mb-4 mt-2">
            <pre className="bg-muted p-3 rounded-md overflow-x-auto text-sm">
              <code className="text-foreground">{codeContent.trim()}</code>
            </pre>
          </div>
        );
        
        i = j; // Skip to after the closing ```
        continue;
      }
      
      // Detect blockquotes (>)
      const blockquoteMatch = line.match(/^>\s*(.+)$/);
      if (blockquoteMatch) {
        formatted.push(
          <blockquote key={i} className="mb-3 pl-4 border-l-4 border-primary/30 bg-muted/50 py-2 italic">
            {formatInlineMarkdown(blockquoteMatch[1])}
          </blockquote>
        );
        continue;
      }
      
      // Regular paragraph
      if (line.trim()) {
        formatted.push(
          <p key={i} className="mb-3 leading-relaxed text-foreground">
            {formatInlineMarkdown(line)}
          </p>
        );
      }
    }
    
    return formatted;
  };

  const formatInlineMarkdown = (text: string): React.ReactNode => {
    // Handle bold (**text** or __text__)
    text = text.replace(/\*\*(.*?)\*\*/g, '<strong>$1</strong>');
    text = text.replace(/__(.*?)__/g, '<strong>$1</strong>');
    
    // Handle italic (*text* or _text_)
    text = text.replace(/\*(.*?)\*/g, '<em>$1</em>');
    text = text.replace(/_(.*?)_/g, '<em>$1</em>');
    
    // Handle inline code (`code`)
    text = text.replace(/`(.*?)`/g, '<code class="bg-muted px-1 py-0.5 rounded text-sm font-mono">$1</code>');
    
    // Handle links [text](url)
    text = text.replace(/\[([^\]]+)\]\(([^)]+)\)/g, '<a href="$2" class="text-primary hover:underline" target="_blank" rel="noopener noreferrer">$1</a>');
    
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