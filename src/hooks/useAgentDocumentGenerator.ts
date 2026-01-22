import { useState } from 'react';
import { supabase } from '@/integrations/supabase/client';
import { PDFGenerator } from '@/lib/utils/pdfGenerator';
import { toast } from 'sonner';
import { TokenManager } from '@/lib/secureClient';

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
      // Importante: não fazemos upload direto via Storage no browser,
      // pois em modo keyless a sessão nativa pode não existir/expirar e gerar RLS.
      // A Edge Function valida sessão opaca + aplica RLS com o JWT real.
      const tokens = TokenManager.getTokens();
      if (!tokens) {
        throw new Error('Not authenticated');
      }

      const { data, error } = await supabase.functions.invoke('generate-agent-pdf', {
        headers: {
          'x-opaque-token': tokens.opaqueToken,
          'x-csrf-token': tokens.csrfToken,
        },
        body: {
          action: 'gerar',
          project_id: projectId,
          agent_id: agentId,
          agent_name: agentName,
          content,
          message_id: messageId,
          project_name: projectName,
          client_name: clientName,
        },
      });

      if (error) throw error;
      if (!data?.success) throw new Error(data?.error || 'Failed to generate document');

      toast.success(data.approval_requested ? 'Documento gerado e enviado para aprovação!' : 'Documento PDF gerado com sucesso!');

      return {
        success: true,
        document_id: data.document_id,
        file_url: data.file_url,
        filename: data.filename,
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
