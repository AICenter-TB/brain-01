import "https://deno.land/x/xhr@0.1.0/mod.ts";
import { serve } from "https://deno.land/std@0.168.0/http/server.ts";
import { PDFDocument, StandardFonts, rgb } from "https://esm.sh/pdf-lib@1.17.1";

const corsHeaders = {
  'Access-Control-Allow-Origin': 'https://brain.thebakery.com',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type, x-supabase-client-platform, x-supabase-client-platform-version, x-supabase-client-runtime, x-supabase-client-runtime-version',
};

// Sanitize text for PDF (replace unsupported characters)
function sanitizeTextForPdf(text: string): string {
  return text
    .replace(/[\u2018\u2019]/g, "'")
    .replace(/[\u201C\u201D]/g, '"')
    .replace(/\u2026/g, '...')
    .replace(/\u2013/g, '-')
    .replace(/\u2014/g, '--')
    .replace(/\u00A0/g, ' ')
    .replace(/[\u2022\u2023\u25E6\u2043\u2219]/g, '*')
    .replace(/[^\x00-\x7F]/g, (char) => {
      const code = char.charCodeAt(0);
      if (code >= 0x00C0 && code <= 0x00FF) return char;
      return '';
    });
}

// Clean inline markdown from text (remove bold/italic markers but keep the text)
function cleanInlineMarkdown(text: string): string {
  return text
    // Remove bold markers (**text** or __text__)
    .replace(/\*\*([^*]+)\*\*/g, '$1')
    .replace(/__([^_]+)__/g, '$1')
    // Remove italic markers (*text* or _text_)
    .replace(/\*([^*]+)\*/g, '$1')
    .replace(/_([^_]+)_/g, '$1')
    // Remove strikethrough (~~text~~)
    .replace(/~~([^~]+)~~/g, '$1')
    // Remove inline code (`code`)
    .replace(/`([^`]+)`/g, '$1')
    // Remove links [text](url) -> keep text
    .replace(/\[([^\]]+)\]\([^)]+\)/g, '$1')
    // Remove images ![alt](url)
    .replace(/!\[([^\]]*)\]\([^)]+\)/g, '$1')
    // Remove any remaining stray asterisks or underscores used as formatting
    .replace(/^\s*\*+\s*/gm, '')
    .replace(/\s*\*+\s*$/gm, '')
    .trim();
}

// Parse markdown-like content into structured sections
function parseContent(content: string): { type: string; text: string; isBold?: boolean }[] {
  const lines = content.split('\n');
  const sections: { type: string; text: string; isBold?: boolean }[] = [];
  
  for (const line of lines) {
    const trimmed = line.trim();
    if (!trimmed) {
      sections.push({ type: 'space', text: '' });
    } else if (trimmed.startsWith('### ')) {
      sections.push({ type: 'h3', text: cleanInlineMarkdown(trimmed.substring(4)) });
    } else if (trimmed.startsWith('## ')) {
      sections.push({ type: 'h2', text: cleanInlineMarkdown(trimmed.substring(3)) });
    } else if (trimmed.startsWith('# ')) {
      sections.push({ type: 'h1', text: cleanInlineMarkdown(trimmed.substring(2)) });
    } else if (trimmed.startsWith('- ') || trimmed.startsWith('* ')) {
      // Check if the bullet content starts with bold text (common pattern: **Label:** description)
      const bulletText = trimmed.substring(2);
      const boldMatch = bulletText.match(/^\*\*([^*]+)\*\*:?\s*(.*)/);
      if (boldMatch) {
        // Has bold prefix - we'll mark it specially
        const boldPart = boldMatch[1];
        const restPart = boldMatch[2] ? cleanInlineMarkdown(boldMatch[2]) : '';
        sections.push({ 
          type: 'bullet', 
          text: restPart ? `${boldPart}: ${restPart}` : boldPart,
          isBold: !restPart // If only bold part, make it all bold
        });
      } else {
        sections.push({ type: 'bullet', text: cleanInlineMarkdown(bulletText) });
      }
    } else if (/^\d+\.\s/.test(trimmed)) {
      // Numbered list - extract number and clean the rest
      const match = trimmed.match(/^(\d+\.)\s*(.*)$/);
      if (match) {
        sections.push({ type: 'numbered', text: `${match[1]} ${cleanInlineMarkdown(match[2])}` });
      } else {
        sections.push({ type: 'numbered', text: cleanInlineMarkdown(trimmed) });
      }
    } else if (trimmed.startsWith('**') && trimmed.endsWith('**')) {
      // Full bold line
      sections.push({ type: 'bold', text: cleanInlineMarkdown(trimmed) });
    } else if (trimmed.startsWith('---') || trimmed.startsWith('***') || trimmed.startsWith('___')) {
      // Horizontal rule - skip or add spacing
      sections.push({ type: 'space', text: '' });
    } else {
      // Regular paragraph - clean any inline markdown
      sections.push({ type: 'paragraph', text: cleanInlineMarkdown(trimmed) });
    }
  }
  
  return sections;
}

// Word wrap text to fit within a given width
function wrapText(text: string, font: any, fontSize: number, maxWidth: number): string[] {
  const words = text.split(' ');
  const lines: string[] = [];
  let currentLine = '';
  
  for (const word of words) {
    const testLine = currentLine ? `${currentLine} ${word}` : word;
    const width = font.widthOfTextAtSize(testLine, fontSize);
    
    if (width > maxWidth && currentLine) {
      lines.push(currentLine);
      currentLine = word;
    } else {
      currentLine = testLine;
    }
  }
  
  if (currentLine) {
    lines.push(currentLine);
  }
  
  return lines;
}

serve(async (req) => {
  if (req.method === 'OPTIONS') {
    return new Response('ok', { headers: corsHeaders });
  }

  try {
    const { content, title } = await req.json();
    
    if (!content) {
      throw new Error('Content is required');
    }

    console.log('Generating PDF for knowledge content');

    // Create PDF document
    const pdfDoc = await PDFDocument.create();
    const helvetica = await pdfDoc.embedFont(StandardFonts.Helvetica);
    const helveticaBold = await pdfDoc.embedFont(StandardFonts.HelveticaBold);
    
    const pageWidth = 595.28; // A4 width
    const pageHeight = 841.89; // A4 height
    const margin = 50;
    const contentWidth = pageWidth - (margin * 2);
    
    let page = pdfDoc.addPage([pageWidth, pageHeight]);
    let yPosition = pageHeight - margin;
    
    // Add header with title
    const sanitizedTitle = sanitizeTextForPdf(title || 'Knowledge Base Document');
    page.drawText(sanitizedTitle, {
      x: margin,
      y: yPosition,
      size: 18,
      font: helveticaBold,
      color: rgb(0.1, 0.1, 0.1),
    });
    yPosition -= 30;
    
    // Add date
    const dateStr = new Date().toLocaleDateString('en-US', {
      year: 'numeric',
      month: 'long',
      day: 'numeric',
    });
    page.drawText(dateStr, {
      x: margin,
      y: yPosition,
      size: 10,
      font: helvetica,
      color: rgb(0.5, 0.5, 0.5),
    });
    yPosition -= 10;
    
    // Add separator line
    page.drawLine({
      start: { x: margin, y: yPosition },
      end: { x: pageWidth - margin, y: yPosition },
      thickness: 1,
      color: rgb(0.8, 0.8, 0.8),
    });
    yPosition -= 25;
    
    // Parse and render content
    const sections = parseContent(sanitizeTextForPdf(content));
    
    for (const section of sections) {
      // Check if we need a new page
      if (yPosition < margin + 50) {
        page = pdfDoc.addPage([pageWidth, pageHeight]);
        yPosition = pageHeight - margin;
      }
      
      let fontSize = 11;
      let font = helvetica;
      let lineHeight = 16;
      let indent = 0;
      let extraSpaceBefore = 0;
      let extraSpaceAfter = 0;
      
      switch (section.type) {
        case 'h1':
          fontSize = 16;
          font = helveticaBold;
          lineHeight = 24;
          extraSpaceBefore = 15;
          extraSpaceAfter = 8;
          break;
        case 'h2':
          fontSize = 14;
          font = helveticaBold;
          lineHeight = 20;
          extraSpaceBefore = 12;
          extraSpaceAfter = 6;
          break;
        case 'h3':
          fontSize = 12;
          font = helveticaBold;
          lineHeight = 18;
          extraSpaceBefore = 10;
          extraSpaceAfter = 4;
          break;
        case 'bullet':
          indent = 15;
          break;
        case 'numbered':
          indent = 5;
          break;
        case 'bold':
          font = helveticaBold;
          break;
        case 'space':
          yPosition -= 8;
          continue;
      }
      
      yPosition -= extraSpaceBefore;
      
      // Wrap text
      const wrappedLines = wrapText(section.text, font, fontSize, contentWidth - indent);
      
      for (const line of wrappedLines) {
        if (yPosition < margin + 20) {
          page = pdfDoc.addPage([pageWidth, pageHeight]);
          yPosition = pageHeight - margin;
        }
        
        // Draw bullet point if needed
        if (section.type === 'bullet' && line === wrappedLines[0]) {
          page.drawText('•', {
            x: margin,
            y: yPosition,
            size: fontSize,
            font: helvetica,
            color: rgb(0.3, 0.3, 0.3),
          });
        }
        
        page.drawText(line, {
          x: margin + indent,
          y: yPosition,
          size: fontSize,
          font: font,
          color: rgb(0.15, 0.15, 0.15),
        });
        
        yPosition -= lineHeight;
      }
      
      yPosition -= extraSpaceAfter;
    }
    
    // Add footer to all pages
    const pages = pdfDoc.getPages();
    pages.forEach((p, index) => {
      p.drawText(`Page ${index + 1} of ${pages.length}`, {
        x: pageWidth / 2 - 30,
        y: 25,
        size: 9,
        font: helvetica,
        color: rgb(0.5, 0.5, 0.5),
      });
    });
    
    // Generate PDF bytes
    const pdfBytes = await pdfDoc.save();
    const pdfBase64 = btoa(String.fromCharCode(...pdfBytes));
    
    console.log('PDF generated successfully');

    return new Response(
      JSON.stringify({ 
        success: true, 
        pdfBase64,
        pageCount: pages.length 
      }),
      { headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
    );

  } catch (error) {
    console.error('PDF generation error:', error);
    return new Response(
      JSON.stringify({ error: error.message || 'Error generating PDF' }),
      {
        status: 500,
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      }
    );
  }
});
