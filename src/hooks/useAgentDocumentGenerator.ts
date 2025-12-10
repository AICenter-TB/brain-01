import { useState } from 'react';
import { supabase } from '@/integrations/supabase/client';
import { PDFGenerator } from '@/lib/utils/pdfGenerator';
import { toast } from 'sonner';

export function useAgentDocumentGenerator() {
  const [isGenerating, setIsGenerating] = useState(false);

  const generateDocument = async (
    content: string,
    agentName: string,
    projectId: string,
    agentId: string,
    messageId: string,
    projectName?: string,
    clientName?: string
  ) => {
    setIsGenerating(true);
    try {
      // Generate PDF using jsPDF
      const pdfGenerator = new PDFGenerator();
      const pdf = pdfGenerator.generate({
        title: `${agentName} Analysis Report`,
        agentName: agentName,
        date: new Date().toLocaleDateString('pt-BR'),
        content: content,
        projectName: projectName,
        clientName: clientName
      });

      // Convert PDF to blob
      const pdfBlob = pdf.output('blob');
      
      // Generate filename
      const timestamp = new Date().toISOString().split('T')[0];
      const filename = `${agentName.toLowerCase().replace(/\s+/g, '-')}-analysis-${timestamp}-${Date.now()}.pdf`;
      
      // Upload to storage
      const { data: uploadData, error: uploadError } = await supabase.storage
        .from('agent-documents')
        .upload(filename, pdfBlob, {
          contentType: 'application/pdf',
          upsert: false
        });

      if (uploadError) throw uploadError;

      // Get public URL
      const { data: { publicUrl } } = supabase.storage
        .from('agent-documents')
        .getPublicUrl(filename);

      // Save document record
      const { data: docData, error: docError } = await supabase
        .from('agent_documents')
        .insert({
          project_id: projectId,
          agent_id: agentId,
          title: `${agentName} - ${new Date().toLocaleDateString('pt-BR')}`,
          content: content,
          document_type: 'pdf',
          status: 'generated',
          metadata: {
            agent_name: agentName,
            generated_at: new Date().toISOString(),
            message_id: messageId,
            file_url: publicUrl,
            file_path: filename,
            content_preview: content.substring(0, 500)
          }
        })
        .select()
        .single();

      if (docError) throw docError;

      // Get project PM/PO for approval notification
      const { data: projectData } = await supabase
        .from('projects')
        .select('pm_po_id, user_id')
        .eq('id', projectId)
        .single();

      // Create approval notification for PM/PO if exists
      if (projectData?.pm_po_id) {
        await supabase
          .from('document_notifications')
          .insert({
            project_id: projectId,
            document_id: docData.id,
            sender_id: projectData.user_id,
            recipient_id: projectData.pm_po_id,
            notification_type: 'approval_request',
            status: 'pending'
          });
        
        toast.success('Documento gerado e enviado para aprovação!');
      } else {
        toast.success('Documento PDF gerado com sucesso!');
      }
      
      return {
        success: true,
        document_id: docData.id,
        file_url: publicUrl,
        filename
      };
    } catch (error) {
      console.error('Error generating document:', error);
      toast.error('Erro ao gerar documento PDF');
      return {
        success: false,
        error: error instanceof Error ? error.message : 'Unknown error'
      };
    } finally {
      setIsGenerating(false);
    }
  };

  return {
    generateDocument,
    isGenerating
  };
}
