import React from 'react';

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
      const line = lines[i].trim();
      
      if (!line) {
        // Empty line - add spacing
        formatted.push(<br key={`br-${i}`} />);
        continue;
      }
      
      // Detect numbered lists (1., 2., 3., etc.)
      const numberedListMatch = line.match(/^(\d+\.)\s*(.+)$/);
      if (numberedListMatch) {
        formatted.push(
          <div key={i} className="mb-2 flex items-start gap-2">
            <span className="font-semibold text-primary shrink-0">
              {numberedListMatch[1]}
            </span>
            <span>{numberedListMatch[2]}</span>
          </div>
        );
        continue;
      }
      
      // Detect bullet points (-, *, •)
      const bulletMatch = line.match(/^[-\*•]\s*(.+)$/);
      if (bulletMatch) {
        formatted.push(
          <div key={i} className="mb-2 flex items-start gap-2">
            <span className="text-primary shrink-0">•</span>
            <span>{bulletMatch[1]}</span>
          </div>
        );
        continue;
      }
      
      // Detect questions (lines ending with ?)
      if (line.endsWith('?')) {
        formatted.push(
          <p key={i} className="mb-2 font-medium text-foreground">
            {line}
          </p>
        );
        continue;
      }
      
      // Detect titles/headers (lines that are all caps or start with uppercase and contain keywords)
      const titleMatch = line.match(/^[A-Z][A-Z\s:]+$/) || 
                        line.match(/^(OBJETIVO|META|ESTRATÉGIA|ANÁLISE|RECOMENDAÇÃO|PRÓXIMOS PASSOS)/i);
      if (titleMatch) {
        formatted.push(
          <h4 key={i} className="mb-3 mt-4 font-bold text-foreground text-base">
            {line}
          </h4>
        );
        continue;
      }
      
      // Regular paragraph
      formatted.push(
        <p key={i} className="mb-2 leading-relaxed">
          {line}
        </p>
      );
    }
    
    return formatted;
  };

  return (
    <div className={`text-sm leading-relaxed ${className}`}>
      {formatText(text)}
    </div>
  );
}