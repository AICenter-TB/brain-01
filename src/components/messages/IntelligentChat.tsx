import { useState } from 'react';
import { Card } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Button } from '@/components/ui/button';
import { ScrollArea } from '@/components/ui/scroll-area';
import { Brain, Send } from 'lucide-react';
import { supabase } from '@/integrations/supabase/client';
import { useToast } from '@/hooks/use-toast';

interface IntelligentChatProps {
  projectId: string;
  blocks: any[];
  messages: any[];
  selectedBlockId: string | null;
  onSendMessage: (blockId: string, content: string) => Promise<void>;
}

export const IntelligentChat = ({
  projectId,
  blocks,
  messages,
  selectedBlockId,
  onSendMessage
}: IntelligentChatProps) => {
  const [query, setQuery] = useState('');
  const [responses, setResponses] = useState<Array<{ query: string; response: string }>>([]);
  const [isLoading, setIsLoading] = useState(false);
  const { toast } = useToast();

  const handleAskQuestion = async () => {
    if (!query.trim() || !selectedBlockId) return;

    setIsLoading(true);
    try {
      const { data, error } = await supabase.functions.invoke('intelligent-chat', {
        body: {
          projectId,
          query,
          blocks,
          messages
        }
      });

      if (error) throw error;

      // Adicionar a resposta ao histórico local
      setResponses(prev => [...prev, {
        query,
        response: data.response
      }]);

      // Enviar a resposta da IA como mensagem no bloco selecionado
      await onSendMessage(selectedBlockId, data.response);
      
      setQuery('');
    } catch (error: any) {
      toast({
        title: 'Erro ao processar pergunta',
        description: error.message,
        variant: 'destructive'
      });
    } finally {
      setIsLoading(false);
    }
  };

  return (
    <div className="h-64 flex flex-col">
      <div className="flex items-center gap-2 p-3 border-b bg-muted/30">
        <div className="w-8 h-8 rounded-full bg-primary/10 flex items-center justify-center">
          <Brain className="w-4 h-4 text-primary" />
        </div>
        <div className="flex-1">
          <h3 className="font-semibold text-sm">Chat IA</h3>
          <p className="text-[10px] text-muted-foreground">
            {selectedBlockId 
              ? `Respondendo em: ${blocks.find(b => b.id === selectedBlockId)?.name || 'Bloco'}`
              : 'Selecione um bloco para usar o Chat IA'
            }
          </p>
        </div>
      </div>

      <ScrollArea className="flex-1 p-3">
        <div className="space-y-3">
          {responses.map((item, idx) => (
            <div key={idx} className="space-y-2">
              <div className="bg-primary/10 rounded-lg p-2">
                <p className="text-xs font-medium">Você:</p>
                <p className="text-xs">{item.query}</p>
              </div>
              <div className="bg-muted/50 rounded-lg p-2">
                <p className="text-xs font-medium">IA:</p>
                <p className="text-xs whitespace-pre-wrap">{item.response}</p>
              </div>
            </div>
          ))}
        </div>
      </ScrollArea>

      <div className="flex gap-2 p-3 border-t">
        <Input
          placeholder={selectedBlockId ? "Pergunte algo..." : "Selecione um bloco primeiro"}
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          onKeyPress={(e) => e.key === 'Enter' && !isLoading && selectedBlockId && handleAskQuestion()}
          disabled={isLoading || !selectedBlockId}
          className="h-9 text-xs"
        />
        <Button 
          onClick={handleAskQuestion} 
          disabled={isLoading || !selectedBlockId} 
          size="sm" 
          className="h-9"
        >
          <Send className="w-3 h-3" />
        </Button>
      </div>
    </div>
  );
};
