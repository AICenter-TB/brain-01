import { useState, useEffect } from 'react';
import { supabase } from '@/integrations/supabase/client';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { FileText, Download, ExternalLink } from 'lucide-react';
import { format } from 'date-fns';
import { enUS } from 'date-fns/locale';
import jsPDF from 'jspdf';

interface AgentDocument {
  id: string;
  title: string;
  content: string;
  document_type: string;
  file_url?: string;
  created_at: string;
  agent_id: string;
  agents?: {
    name: string;
    category: string;
    color?: string;
  };
}

interface GeneratedDocumentsProps {
  projectId: string;
}

export function GeneratedDocuments({ projectId }: GeneratedDocumentsProps) {
  const [documents, setDocuments] = useState<AgentDocument[]>([]);
  const [loading, setLoading] = useState(true);
  const [groupedDocuments, setGroupedDocuments] = useState<Record<string, AgentDocument[]>>({});

  useEffect(() => {
    loadDocuments();

    // Subscribe to new documents
    const channel = supabase
      .channel('agent_documents_changes')
      .on(
        'postgres_changes',
        {
          event: 'INSERT',
          schema: 'public',
          table: 'agent_documents',
          filter: `project_id=eq.${projectId}`
        },
        () => {
          console.log('New document created, reloading...');
          loadDocuments();
        }
      )
      .subscribe();

    return () => {
      supabase.removeChannel(channel);
    };
  }, [projectId]);

  const loadDocuments = async () => {
    try {
      // First get documents
      const { data: documentsData, error: docsError } = await supabase
        .from('agent_documents')
        .select('*')
        .eq('project_id', projectId)
        .order('created_at', { ascending: true });

      if (docsError) throw docsError;

      // Then get agents separately
      const agentIds = [...new Set(documentsData?.map(doc => doc.agent_id) || [])];
      const { data: agentsData, error: agentsError } = await supabase
        .from('agents')
        .select('id, name, category, color')
        .in('id', agentIds);

      if (agentsError) throw agentsError;

      // Combine the data
      const documentsWithAgents = (documentsData || []).map(doc => ({
        ...doc,
        agents: agentsData?.find(agent => agent.id === doc.agent_id) || {
          name: 'Unknown Agent',
          category: 'Unknown',
          color: '#6366f1'
        }
      }));

      setDocuments(documentsWithAgents);
      
      // Group documents by agent
      const grouped = documentsWithAgents.reduce((acc, doc) => {
        const agentId = doc.agent_id;
        if (!acc[agentId]) {
          acc[agentId] = [];
        }
        acc[agentId].push(doc);
        return acc;
      }, {} as Record<string, AgentDocument[]>);

      setGroupedDocuments(grouped);
    } catch (error) {
      console.error('Error loading documents:', error);
    } finally {
      setLoading(false);
    }
  };

  const handleViewDocument = async (document: AgentDocument) => {
    try {
      // Generate PDF and open in new tab
      const pdf = new jsPDF({
        orientation: 'portrait',
        unit: 'mm',
        format: 'a4'
      });

      // Page dimensions
      const pageWidth = pdf.internal.pageSize.getWidth();
      const pageHeight = pdf.internal.pageSize.getHeight();
      const margin = 20;
      const maxLineWidth = pageWidth - (margin * 2) - 10; // Extra margin for safety
      
      // Header
      pdf.setFontSize(18);
      pdf.setFont('helvetica', 'bold');
      pdf.text(document.title, margin, margin);
      
      let yPosition = margin + 10;
      
      // Agent info
      pdf.setFontSize(10);
      pdf.setFont('helvetica', 'normal');
      pdf.setTextColor(100);
      const agentText = `Agent: ${document.agents?.name || 'Unknown'}`;
      const dateText = `Date: ${formatDate(document.created_at)}`;
      pdf.text(agentText, margin, yPosition);
      yPosition += 5;
      pdf.text(dateText, margin, yPosition);
      yPosition += 10;
      
      // Divider line
      pdf.setDrawColor(200);
      pdf.line(margin, yPosition, pageWidth - margin, yPosition);
      yPosition += 10;
      
      // Process markdown content
      const lines = document.content.split('\n');
      
      for (let i = 0; i < lines.length; i++) {
        const line = lines[i];
        
        // Check if we need a new page
        if (yPosition > pageHeight - margin - 10) {
          pdf.addPage();
          yPosition = margin;
        }
        
        // Empty line
        if (line.trim() === '') {
          yPosition += 3;
          continue;
        }
        
        // H1 - Main title (# )
        if (line.startsWith('# ')) {
          yPosition += 5;
          pdf.setFontSize(16);
          pdf.setFont('helvetica', 'bold');
          pdf.setTextColor(0);
          const text = line.substring(2);
          const textLines = pdf.splitTextToSize(text, maxLineWidth);
          textLines.forEach((textLine: string) => {
            pdf.text(textLine, margin, yPosition);
            yPosition += 8;
          });
          yPosition += 2;
          continue;
        }
        
        // H2 - Subtitle (## )
        if (line.startsWith('## ')) {
          yPosition += 4;
          pdf.setFontSize(14);
          pdf.setFont('helvetica', 'bold');
          pdf.setTextColor(0);
          const text = line.substring(3);
          const textLines = pdf.splitTextToSize(text, maxLineWidth);
          textLines.forEach((textLine: string) => {
            pdf.text(textLine, margin, yPosition);
            yPosition += 7;
          });
          yPosition += 2;
          continue;
        }
        
        // H3 - Section (### )
        if (line.startsWith('### ')) {
          yPosition += 3;
          pdf.setFontSize(12);
          pdf.setFont('helvetica', 'bold');
          pdf.setTextColor(0);
          const text = line.substring(4);
          const textLines = pdf.splitTextToSize(text, maxLineWidth);
          textLines.forEach((textLine: string) => {
            pdf.text(textLine, margin, yPosition);
            yPosition += 6;
          });
          yPosition += 1;
          continue;
        }
        
        // List item (- or *)
        if (line.trim().startsWith('- ') || line.trim().startsWith('* ')) {
          pdf.setFontSize(11);
          pdf.setFont('helvetica', 'normal');
          pdf.setTextColor(0);
          
          const indentLevel = line.search(/\S/);
          const bulletMargin = margin + (indentLevel * 2);
          const text = line.trim().substring(2);
          
          // Draw bullet
          pdf.circle(bulletMargin + 1, yPosition - 1, 0.5, 'F');
          
          // Process bold text in list items
          const processedText = text.replace(/\*\*(.*?)\*\*/g, '$1');
          const textLines = pdf.splitTextToSize(processedText, maxLineWidth - (indentLevel * 2) - 5);
          
          textLines.forEach((textLine: string, index: number) => {
            // Check for bold parts
            const parts = text.match(/\*\*(.*?)\*\*/g);
            if (parts && index === 0) {
              pdf.setFont('helvetica', 'bold');
              const boldText = parts[0].replace(/\*\*/g, '');
              pdf.text(boldText + ':', bulletMargin + 4, yPosition);
              
              const boldWidth = pdf.getTextWidth(boldText + ': ');
              pdf.setFont('helvetica', 'normal');
              const remainingText = textLine.replace(/\*\*(.*?)\*\*:\s*/, '');
              pdf.text(remainingText, bulletMargin + 4 + boldWidth, yPosition);
            } else {
              pdf.text(textLine, bulletMargin + 4, yPosition);
            }
            yPosition += 5;
          });
          continue;
        }
        
        // Normal paragraph
        pdf.setFontSize(11);
        pdf.setFont('helvetica', 'normal');
        pdf.setTextColor(0);
        
        // Process bold text
        let currentLine = line;
        const textLines = pdf.splitTextToSize(currentLine, maxLineWidth);
        
        textLines.forEach((textLine: string) => {
          // Simple bold processing
          if (textLine.includes('**')) {
            const parts = textLine.split('**');
            let xPos = margin;
            
            parts.forEach((part, index) => {
              if (index % 2 === 0) {
                pdf.setFont('helvetica', 'normal');
              } else {
                pdf.setFont('helvetica', 'bold');
              }
              pdf.text(part, xPos, yPosition);
              xPos += pdf.getTextWidth(part);
            });
          } else {
            pdf.text(textLine, margin, yPosition);
          }
          yPosition += 6;
        });
      }
      
      // Footer on each page
      const pageCount = pdf.getNumberOfPages();
      pdf.setFontSize(8);
      pdf.setTextColor(150);
      
      for (let i = 1; i <= pageCount; i++) {
        pdf.setPage(i);
        const footerText = `Page ${i} of ${pageCount}`;
        const textWidth = pdf.getTextWidth(footerText);
        pdf.text(footerText, (pageWidth - textWidth) / 2, pageHeight - 10);
      }
      
      // Open in new tab
      const pdfBlob = pdf.output('blob');
      const pdfUrl = URL.createObjectURL(pdfBlob);
      window.open(pdfUrl, '_blank');
      
      // Clean up after a delay
      setTimeout(() => URL.revokeObjectURL(pdfUrl), 1000);
    } catch (error) {
      console.error('Error viewing PDF:', error);
    }
  };

  const handleDownload = async (document: AgentDocument) => {
    try {
      // Generate PDF from content
      const pdf = new jsPDF({
        orientation: 'portrait',
        unit: 'mm',
        format: 'a4'
      });

      // Page dimensions
      const pageWidth = pdf.internal.pageSize.getWidth();
      const pageHeight = pdf.internal.pageSize.getHeight();
      const margin = 20;
      const maxLineWidth = pageWidth - (margin * 2) - 10; // Extra margin for safety
      
      // Header
      pdf.setFontSize(18);
      pdf.setFont('helvetica', 'bold');
      pdf.text(document.title, margin, margin);
      
      let yPosition = margin + 10;
      
      // Agent info
      pdf.setFontSize(10);
      pdf.setFont('helvetica', 'normal');
      pdf.setTextColor(100);
      const agentText = `Agent: ${document.agents?.name || 'Unknown'}`;
      const dateText = `Date: ${formatDate(document.created_at)}`;
      pdf.text(agentText, margin, yPosition);
      yPosition += 5;
      pdf.text(dateText, margin, yPosition);
      yPosition += 10;
      
      // Divider line
      pdf.setDrawColor(200);
      pdf.line(margin, yPosition, pageWidth - margin, yPosition);
      yPosition += 10;
      
      // Process markdown content
      const lines = document.content.split('\n');
      
      for (let i = 0; i < lines.length; i++) {
        const line = lines[i];
        
        // Check if we need a new page
        if (yPosition > pageHeight - margin - 10) {
          pdf.addPage();
          yPosition = margin;
        }
        
        // Empty line
        if (line.trim() === '') {
          yPosition += 3;
          continue;
        }
        
        // H1 - Main title (# )
        if (line.startsWith('# ')) {
          yPosition += 5;
          pdf.setFontSize(16);
          pdf.setFont('helvetica', 'bold');
          pdf.setTextColor(0);
          const text = line.substring(2);
          const textLines = pdf.splitTextToSize(text, maxLineWidth);
          textLines.forEach((textLine: string) => {
            pdf.text(textLine, margin, yPosition);
            yPosition += 8;
          });
          yPosition += 2;
          continue;
        }
        
        // H2 - Subtitle (## )
        if (line.startsWith('## ')) {
          yPosition += 4;
          pdf.setFontSize(14);
          pdf.setFont('helvetica', 'bold');
          pdf.setTextColor(0);
          const text = line.substring(3);
          const textLines = pdf.splitTextToSize(text, maxLineWidth);
          textLines.forEach((textLine: string) => {
            pdf.text(textLine, margin, yPosition);
            yPosition += 7;
          });
          yPosition += 2;
          continue;
        }
        
        // H3 - Section (### )
        if (line.startsWith('### ')) {
          yPosition += 3;
          pdf.setFontSize(12);
          pdf.setFont('helvetica', 'bold');
          pdf.setTextColor(0);
          const text = line.substring(4);
          const textLines = pdf.splitTextToSize(text, maxLineWidth);
          textLines.forEach((textLine: string) => {
            pdf.text(textLine, margin, yPosition);
            yPosition += 6;
          });
          yPosition += 1;
          continue;
        }
        
        // List item (- or *)
        if (line.trim().startsWith('- ') || line.trim().startsWith('* ')) {
          pdf.setFontSize(11);
          pdf.setFont('helvetica', 'normal');
          pdf.setTextColor(0);
          
          const indentLevel = line.search(/\S/);
          const bulletMargin = margin + (indentLevel * 2);
          const text = line.trim().substring(2);
          
          // Draw bullet
          pdf.circle(bulletMargin + 1, yPosition - 1, 0.5, 'F');
          
          // Process bold text in list items
          const processedText = text.replace(/\*\*(.*?)\*\*/g, '$1');
          const textLines = pdf.splitTextToSize(processedText, maxLineWidth - (indentLevel * 2) - 5);
          
          textLines.forEach((textLine: string, index: number) => {
            // Check for bold parts
            const parts = text.match(/\*\*(.*?)\*\*/g);
            if (parts && index === 0) {
              pdf.setFont('helvetica', 'bold');
              const boldText = parts[0].replace(/\*\*/g, '');
              pdf.text(boldText + ':', bulletMargin + 4, yPosition);
              
              const boldWidth = pdf.getTextWidth(boldText + ': ');
              pdf.setFont('helvetica', 'normal');
              const remainingText = textLine.replace(/\*\*(.*?)\*\*:\s*/, '');
              pdf.text(remainingText, bulletMargin + 4 + boldWidth, yPosition);
            } else {
              pdf.text(textLine, bulletMargin + 4, yPosition);
            }
            yPosition += 5;
          });
          continue;
        }
        
        // Normal paragraph
        pdf.setFontSize(11);
        pdf.setFont('helvetica', 'normal');
        pdf.setTextColor(0);
        
        // Process bold text
        let currentLine = line;
        const textLines = pdf.splitTextToSize(currentLine, maxLineWidth);
        
        textLines.forEach((textLine: string) => {
          // Simple bold processing
          if (textLine.includes('**')) {
            const parts = textLine.split('**');
            let xPos = margin;
            
            parts.forEach((part, index) => {
              if (index % 2 === 0) {
                pdf.setFont('helvetica', 'normal');
              } else {
                pdf.setFont('helvetica', 'bold');
              }
              pdf.text(part, xPos, yPosition);
              xPos += pdf.getTextWidth(part);
            });
          } else {
            pdf.text(textLine, margin, yPosition);
          }
          yPosition += 6;
        });
      }
      
      // Footer on each page
      const pageCount = pdf.getNumberOfPages();
      pdf.setFontSize(8);
      pdf.setTextColor(150);
      
      for (let i = 1; i <= pageCount; i++) {
        pdf.setPage(i);
        const footerText = `Page ${i} of ${pageCount}`;
        const textWidth = pdf.getTextWidth(footerText);
        pdf.text(footerText, (pageWidth - textWidth) / 2, pageHeight - 10);
      }
      
      // Generate filename
      const sanitizedTitle = document.title.replace(/[^a-z0-9]/gi, '-').toLowerCase();
      const timestamp = format(new Date(), 'yyyy-MM-dd');
      const filename = `${sanitizedTitle}-${timestamp}.pdf`;
      
      // Download
      pdf.save(filename);
    } catch (error) {
      console.error('Error generating PDF:', error);
    }
  };

  const formatDate = (dateString: string) => {
    return format(new Date(dateString), "MMM dd, yyyy 'at' HH:mm", {
      locale: enUS
    });
  };

  if (loading) {
    return (
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <FileText className="h-5 w-5" />
            Generated Documents
          </CardTitle>
        </CardHeader>
        <CardContent>
          <p className="text-muted-foreground">Loading documents...</p>
        </CardContent>
      </Card>
    );
  }

  if (documents.length === 0) {
    return (
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <FileText className="h-5 w-5" />
            Generated Documents
          </CardTitle>
        </CardHeader>
        <CardContent>
          <p className="text-muted-foreground">
            No documents generated yet. Agents will create documents when performing analyses.
          </p>
        </CardContent>
      </Card>
    );
  }

  return (
    <Card>
      <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <FileText className="h-5 w-5" />
            Generated Documents ({documents.length})
          </CardTitle>
      </CardHeader>
      <CardContent>
        <div className="space-y-6">
            {Object.entries(groupedDocuments).map(([agentId, agentDocs]) => {
              const agent = agentDocs[0]?.agents;
              if (!agent) return null;

              return (
                <div key={agentId} className="space-y-3">
                  <div className="flex items-center gap-2">
                    <div 
                      className="w-3 h-3 rounded-full"
                      style={{ backgroundColor: agent.color || '#6366f1' }}
                    />
                    <h4 className="font-medium">{agent.name}</h4>
                    <Badge variant="secondary">{agent.category}</Badge>
                    <Badge variant="outline">{agentDocs.length} docs</Badge>
                  </div>
                  
                  <div className="space-y-2 ml-0 md:ml-5">
                    {agentDocs.map((doc) => (
                      <div
                        key={doc.id}
                        className="flex flex-col sm:flex-row sm:items-center gap-3 p-3 border rounded-lg hover:bg-muted/50 transition-colors cursor-pointer group"
                        onClick={() => handleViewDocument(doc)}
                      >
                        <div className="flex items-start gap-3 flex-1 min-w-0">
                          <div className="w-10 h-10 bg-primary/10 rounded-lg flex items-center justify-center shrink-0">
                            <FileText className="h-5 w-5 text-primary" />
                          </div>
                          <div className="flex-1 min-w-0">
                            <h5 className="font-medium break-words group-hover:text-primary transition-colors">
                              {doc.title}
                            </h5>
                            <p className="text-sm text-muted-foreground line-clamp-2">
                              {doc.content.substring(0, 100)}...
                            </p>
                            <p className="text-xs text-muted-foreground mt-1">
                              {formatDate(doc.created_at)}
                            </p>
                          </div>
                        </div>
                        
                        <div className="flex items-center gap-2 sm:flex-col sm:items-end">
                          <Badge variant="outline" className="text-xs whitespace-nowrap">
                            {doc.document_type}
                          </Badge>
                          <div className="flex items-center gap-1">
                            <Button
                              variant="ghost"
                              size="sm"
                              onClick={(e) => {
                                e.stopPropagation();
                                handleDownload(doc);
                              }}
                            >
                              <Download className="h-4 w-4" />
                            </Button>
                            <Button
                              variant="ghost"
                              size="sm"
                              onClick={(e) => {
                                e.stopPropagation();
                                handleViewDocument(doc);
                              }}
                            >
                              <ExternalLink className="h-4 w-4" />
                            </Button>
                          </div>
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              );
            })}
        </div>
      </CardContent>
    </Card>
  );
}