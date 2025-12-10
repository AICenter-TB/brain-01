import jsPDF from 'jspdf';

interface PDFGeneratorOptions {
  title: string;
  agentName: string;
  date: string;
  content: string;
  projectName?: string;
  clientName?: string;
}

export class PDFGenerator {
  private pdf: jsPDF;
  private pageWidth: number;
  private pageHeight: number;
  private margin: number = 20;
  private rightMargin: number = 20;
  private maxLineWidth: number;
  private yPosition: number = 0;

  constructor() {
    this.pdf = new jsPDF({
      orientation: 'portrait',
      unit: 'mm',
      format: 'a4'
    });

    this.pageWidth = this.pdf.internal.pageSize.getWidth();
    this.pageHeight = this.pdf.internal.pageSize.getHeight();
    this.maxLineWidth = this.pageWidth - this.margin - this.rightMargin;
  }

  generate(options: PDFGeneratorOptions): jsPDF {
    this.renderHeader(options);
    this.renderContent(options.content);
    this.renderFooters();
    return this.pdf;
  }

  private renderHeader(options: PDFGeneratorOptions) {
    const { title, agentName, date, projectName, clientName } = options;
    
    // Project/Client name in highlight
    if (projectName || clientName) {
      this.pdf.setFontSize(12);
      this.pdf.setFont('helvetica', 'bold');
      this.pdf.setTextColor(80, 80, 80);
      
      let headerText = '';
      if (projectName && clientName) {
        headerText = `${projectName} – ${clientName}`;
      } else if (projectName) {
        headerText = projectName;
      } else if (clientName) {
        headerText = clientName;
      }
      
      this.pdf.text(headerText, this.margin, this.margin);
      this.yPosition = this.margin + 8;
    } else {
      this.yPosition = this.margin;
    }
    
    // Main title
    this.pdf.setFontSize(18);
    this.pdf.setFont('helvetica', 'bold');
    this.pdf.setTextColor(0);
    const titleLines = this.pdf.splitTextToSize(title, this.maxLineWidth);
    titleLines.forEach((line: string) => {
      this.pdf.text(line, this.margin, this.yPosition);
      this.yPosition += 8;
    });
    
    this.yPosition += 2;
    
    // Agent and date info
    this.pdf.setFontSize(10);
    this.pdf.setFont('helvetica', 'normal');
    this.pdf.setTextColor(100);
    this.pdf.text(`Agent: ${agentName}`, this.margin, this.yPosition);
    this.yPosition += 5;
    this.pdf.text(`Date: ${date}`, this.margin, this.yPosition);
    this.yPosition += 10;
    
    // Separator line
    this.pdf.setDrawColor(200);
    this.pdf.line(this.margin, this.yPosition, this.pageWidth - this.rightMargin, this.yPosition);
    this.yPosition += 10;
  }

  private checkNewPage(requiredSpace: number = 10) {
    if (this.yPosition > this.pageHeight - this.margin - requiredSpace) {
      this.pdf.addPage();
      this.yPosition = this.margin;
    }
  }

  private renderContent(content: string) {
    const lines = content.split('\n');
    
    for (const line of lines) {
      this.checkNewPage();
      
      if (line.trim() === '') {
        this.yPosition += 3;
        continue;
      }
      
      if (line.startsWith('# ')) {
        this.renderHeading1(line.substring(2));
      } else if (line.startsWith('## ')) {
        this.renderHeading2(line.substring(3));
      } else if (line.startsWith('### ')) {
        this.renderHeading3(line.substring(4));
      } else if (line.trim().startsWith('- ') || line.trim().startsWith('* ')) {
        this.renderListItem(line);
      } else {
        this.renderParagraph(line);
      }
    }
  }

  private renderHeading1(text: string) {
    this.yPosition += 5;
    this.pdf.setFontSize(16);
    this.pdf.setFont('helvetica', 'bold');
    this.pdf.setTextColor(0);
    const lines = this.pdf.splitTextToSize(text, this.maxLineWidth);
    lines.forEach((line: string) => {
      this.checkNewPage();
      this.pdf.text(line, this.margin, this.yPosition);
      this.yPosition += 8;
    });
    this.yPosition += 2;
  }

  private renderHeading2(text: string) {
    this.yPosition += 4;
    this.pdf.setFontSize(14);
    this.pdf.setFont('helvetica', 'bold');
    this.pdf.setTextColor(0);
    const lines = this.pdf.splitTextToSize(text, this.maxLineWidth);
    lines.forEach((line: string) => {
      this.checkNewPage();
      this.pdf.text(line, this.margin, this.yPosition);
      this.yPosition += 7;
    });
    this.yPosition += 2;
  }

  private renderHeading3(text: string) {
    this.yPosition += 3;
    this.pdf.setFontSize(12);
    this.pdf.setFont('helvetica', 'bold');
    this.pdf.setTextColor(0);
    const lines = this.pdf.splitTextToSize(text, this.maxLineWidth);
    lines.forEach((line: string) => {
      this.checkNewPage();
      this.pdf.text(line, this.margin, this.yPosition);
      this.yPosition += 6;
    });
    this.yPosition += 1;
  }

  private renderListItem(line: string) {
    this.pdf.setFontSize(11);
    this.pdf.setFont('helvetica', 'normal');
    this.pdf.setTextColor(0);
    
    const indentLevel = line.search(/\S/);
    const bulletMargin = this.margin + (indentLevel * 2);
    const text = line.trim().substring(2);
    
    const availableWidth = this.maxLineWidth - (indentLevel * 2) - 5;
    const cleanText = text.replace(/\*\*(.*?)\*\*/g, '$1');
    const textLines = this.pdf.splitTextToSize(cleanText, availableWidth);
    
    textLines.forEach((textLine: string, index: number) => {
      this.checkNewPage();
      
      if (index === 0) {
        this.pdf.circle(bulletMargin + 1, this.yPosition - 1, 0.5, 'F');
      }
      
      const boldMatch = text.match(/\*\*(.*?)\*\*/);
      if (boldMatch && index === 0) {
        this.pdf.setFont('helvetica', 'bold');
        const boldText = boldMatch[1];
        this.pdf.text(boldText + ':', bulletMargin + 4, this.yPosition);
        
        const boldWidth = this.pdf.getTextWidth(boldText + ': ');
        this.pdf.setFont('helvetica', 'normal');
        const remainingText = textLine.replace(boldText, '').trim();
        
        if (remainingText) {
          const remainingLines = this.pdf.splitTextToSize(
            remainingText, 
            availableWidth - boldWidth
          );
          remainingLines.forEach((remLine: string, remIndex: number) => {
            if (remIndex > 0) {
              this.yPosition += 5;
              this.checkNewPage();
            }
            this.pdf.text(remLine, bulletMargin + 4 + (remIndex === 0 ? boldWidth : 0), this.yPosition);
          });
        }
      } else {
        this.pdf.text(textLine, bulletMargin + (index === 0 ? 4 : 4), this.yPosition);
      }
      this.yPosition += 5;
    });
  }

  private renderParagraph(line: string) {
    this.pdf.setFontSize(11);
    this.pdf.setFont('helvetica', 'normal');
    this.pdf.setTextColor(0);
    
    const cleanLine = line.replace(/\*\*(.*?)\*\*/g, '$1');
    const textLines = this.pdf.splitTextToSize(cleanLine, this.maxLineWidth);
    
    textLines.forEach((textLine: string) => {
      this.checkNewPage();
      this.pdf.text(textLine, this.margin, this.yPosition);
      this.yPosition += 6;
    });
  }

  private renderFooters() {
    const pageCount = this.pdf.getNumberOfPages();
    this.pdf.setFontSize(8);
    this.pdf.setTextColor(150);
    
    for (let i = 1; i <= pageCount; i++) {
      this.pdf.setPage(i);
      const footerText = `Page ${i} of ${pageCount}`;
      const textWidth = this.pdf.getTextWidth(footerText);
      this.pdf.text(footerText, (this.pageWidth - textWidth) / 2, this.pageHeight - 10);
    }
  }

  getBlob(): Blob {
    return this.pdf.output('blob');
  }

  save(filename: string) {
    this.pdf.save(filename);
  }
}
