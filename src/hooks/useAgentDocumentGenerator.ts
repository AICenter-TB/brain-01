import { useState } from 'react';
import { supabase } from '@/integrations/supabase/client';
import { toast } from 'sonner';
import { TokenManager } from '@/lib/secureClient';

/**
 * Phases of the document generation pipeline (UI feedback in English).
 * - generating: AI is producing the PDF on the backend
 * - uploading: PDF is being saved to Storage + SharePoint
 * - vectorizing: Content is being indexed for AI retrieval (RAG)
 * - done / error: terminal states
 */
export type GenerationPhase = 'idle' | 'generating' | 'uploading' | 'vectorizing' | 'done' | 'error';

const PHASE_MESSAGES: Record<GenerationPhase, string> = {
  idle: '',
  generating: 'Generating PDF document...',
  uploading: 'Uploading to storage & SharePoint...',
  vectorizing: 'Vectorizing content for AI retrieval...',
  done: 'Document ready!',
  error: 'Something went wrong while generating the document',
};

export function useAgentDocumentGenerator() {
  const [phase, setPhase] = useState<GenerationPhase>('idle');
  const isGenerating = phase !== 'idle' && phase !== 'done' && phase !== 'error';

  const generateDocument = async (
    content: string,
    agentName: string,
    projectId: string,
    agentId: string,
    messageId: string,
    projectName?: string,
    clientName?: string
  ) => {
    setPhase('generating');
    try {
      // Importante: não fazemos upload direto via Storage no browser,
      // pois em modo keyless a sessão nativa pode não existir/expirar e gerar RLS.
      // A Edge Function valida sessão opaca + aplica RLS com o JWT real.
      const tokens = TokenManager.getTokens();
      if (!tokens) {
        throw new Error('Not authenticated');
      }

      // Phase 1: backend generates the PDF (sync part of the call)
      const invokePromise = supabase.functions.invoke('generate-agent-pdf', {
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

      // Animate the visible phases while the backend works.
      // These timeouts approximate real backend phase durations so the user always
      // sees motion. They are clamped: as soon as the backend responds, we jump to 'done'.
      const phaseTimer1 = setTimeout(() => setPhase('uploading'), 1800);
      const phaseTimer2 = setTimeout(() => setPhase('vectorizing'), 4500);

      const { data, error } = await invokePromise;
      clearTimeout(phaseTimer1);
      clearTimeout(phaseTimer2);

      if (error) throw error;
      if (!data?.success) throw new Error(data?.error || 'Failed to generate document');

      // If backend reported vectorization, ensure we showed the vectorizing phase briefly
      if (data.vectorized) {
        setPhase('vectorizing');
        await new Promise((r) => setTimeout(r, 600));
      }

      setPhase('done');
      toast.success(
        data.approval_requested
          ? 'Document generated and sent for approval!'
          : 'PDF document generated successfully!'
      );

      // Reset after a short delay so the success state is visible
      setTimeout(() => setPhase('idle'), 1500);

      return {
        success: true,
        document_id: data.document_id,
        file_url: data.file_url,
        filename: data.filename,
      };
    } catch (error) {
      console.error('Error generating document:', error);
      setPhase('error');
      toast.error('Failed to generate PDF document');
      setTimeout(() => setPhase('idle'), 2500);
      return {
        success: false,
        error: error instanceof Error ? error.message : 'Unknown error',
      };
    }
  };

  return {
    generateDocument,
    isGenerating,
    phase,
    statusMessage: PHASE_MESSAGES[phase],
  };
}
