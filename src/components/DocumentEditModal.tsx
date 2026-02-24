import { useState, useRef, useEffect } from 'react';
import { Dialog, DialogContent, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { Textarea } from '@/components/ui/textarea';
import { Input } from '@/components/ui/input';
import { ScrollArea } from '@/components/ui/scroll-area';
import { Separator } from '@/components/ui/separator';
import { Send, Save, Loader2, Bot, User, Sparkles, Check, X } from 'lucide-react';
import { supabase } from '@/integrations/supabase/client';
import { toast } from '@/hooks/use-toast';

interface DocumentEditModalProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  document: {
    id: string;
    title: string;
    content: string;
    agent_id: string;
  } | null;
  onSave: () => void;
}

interface ChatMessage {
  role: 'user' | 'assistant';
  content: string;
  suggestedContent?: string; // Conteúdo sugerido pela IA (não aplicado automaticamente)
  applied?: boolean; // Se a sugestão já foi aplicada
}

export function DocumentEditModal({ open, onOpenChange, document, onSave }: DocumentEditModalProps) {
  const [content, setContent] = useState('');
  const [chatInput, setChatInput] = useState('');
  const [chatMessages, setChatMessages] = useState<ChatMessage[]>([]);
  const [isLoading, setIsLoading] = useState(false);
  const [isSaving, setIsSaving] = useState(false);
  const chatEndRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (document) {
      setContent(document.content);
      setChatMessages([]);
    }
  }, [document]);

  useEffect(() => {
    chatEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [chatMessages]);

  const handleSave = async () => {
    if (!document) return;
    
    setIsSaving(true);
    try {
      const { error } = await supabase
        .from('agent_documents')
        .update({ 
          content: content,
          updated_at: new Date().toISOString()
        })
        .eq('id', document.id);

      if (error) throw error;

      // Sincronizar com o SharePoint (gerar PDF formatado e enviar)
      try {
        await supabase.functions.invoke('generate-agent-pdf', {
          body: {
            action: 'sync_sharepoint',
            document_id: document.id,
          },
        });
      } catch (spErr) {
        console.warn('SharePoint sync failed (non-critical):', spErr);
      }

      toast({
        title: "Document saved",
        description: "Your changes have been saved and synced to SharePoint.",
      });
      
      onSave();
      onOpenChange(false);
    } catch (error) {
      console.error('Error saving document:', error);
      toast({
        title: "Error",
        description: "Failed to save document. Please try again.",
        variant: "destructive",
      });
    } finally {
      setIsSaving(false);
    }
  };

  const handleApplySuggestion = (messageIndex: number) => {
    const message = chatMessages[messageIndex];
    if (message?.suggestedContent) {
      setContent(message.suggestedContent);
      setChatMessages(prev => prev.map((msg, idx) => 
        idx === messageIndex ? { ...msg, applied: true } : msg
      ));
      toast({
        title: "Suggestion applied",
        description: "The AI suggestion has been applied to the document.",
      });
    }
  };

  const handleRejectSuggestion = (messageIndex: number) => {
    setChatMessages(prev => prev.map((msg, idx) => 
      idx === messageIndex ? { ...msg, applied: false, suggestedContent: undefined } : msg
    ));
    toast({
      title: "Suggestion rejected",
      description: "The AI suggestion was discarded.",
    });
  };

  const handleChatSubmit = async () => {
    if (!chatInput.trim() || isLoading) return;

    const userMessage = chatInput.trim();
    setChatInput('');
    setChatMessages(prev => [...prev, { role: 'user', content: userMessage }]);
    setIsLoading(true);

    try {
      const { data, error } = await supabase.functions.invoke('edit-document-chat', {
        body: {
          documentContent: content,
          userMessage: userMessage,
          chatHistory: chatMessages.map(m => ({ role: m.role, content: m.content }))
        }
      });

      if (error) throw error;

      if (data?.content) {
        // NÃO aplicar automaticamente - apenas sugerir
        setChatMessages(prev => [...prev, { 
          role: 'assistant', 
          content: 'I have a suggestion for your document. Would you like to apply it?',
          suggestedContent: data.content,
          applied: undefined
        }]);
      } else if (data?.error) {
        throw new Error(data.error);
      }

    } catch (error) {
      console.error('Error with AI chat:', error);
      setChatMessages(prev => [...prev, { 
        role: 'assistant', 
        content: 'Sorry, there was an error processing your request. Please try again.' 
      }]);
      toast({
        title: "Error",
        description: error instanceof Error ? error.message : "Failed to process request",
        variant: "destructive",
      });
    } finally {
      setIsLoading(false);
    }
  };

  const handleKeyPress = (e: React.KeyboardEvent) => {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault();
      handleChatSubmit();
    }
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-4xl h-[85vh] flex flex-col p-0">
        <DialogHeader className="px-6 pt-6 pb-4">
          <DialogTitle className="flex items-center gap-2">
            <Sparkles className="h-5 w-5 text-primary" />
            Edit Document: {document?.title}
          </DialogTitle>
        </DialogHeader>
        
        <div className="flex-1 flex flex-col md:flex-row gap-4 px-6 pb-6 overflow-hidden">
          {/* Document Editor Section */}
          <div className="flex-1 flex flex-col min-h-0">
            <div className="flex items-center justify-between mb-2">
              <h3 className="font-medium text-sm text-muted-foreground">Document Content</h3>
              <Button 
                onClick={handleSave} 
                disabled={isSaving}
                size="sm"
              >
                {isSaving ? (
                  <Loader2 className="h-4 w-4 mr-2 animate-spin" />
                ) : (
                  <Save className="h-4 w-4 mr-2" />
                )}
                Save Changes
              </Button>
            </div>
            <Textarea
              value={content}
              onChange={(e) => setContent(e.target.value)}
              className="flex-1 resize-none font-mono text-sm min-h-[300px]"
              placeholder="Document content..."
            />
          </div>

          <Separator orientation="vertical" className="hidden md:block" />
          <Separator className="md:hidden" />

          {/* AI Chat Section */}
          <div className="w-full md:w-80 flex flex-col min-h-0">
            <h3 className="font-medium text-sm text-muted-foreground mb-2 flex items-center gap-2">
              <Bot className="h-4 w-4" />
              AI Assistant
            </h3>
            
            <ScrollArea className="flex-1 border rounded-lg p-3 mb-3 min-h-[200px] max-h-[300px]">
              {chatMessages.length === 0 ? (
                <div className="text-center text-muted-foreground text-sm py-8">
                  <Bot className="h-8 w-8 mx-auto mb-2 opacity-50" />
                  <p>Ask the AI to help improve your document.</p>
                  <p className="text-xs mt-1">E.g., "Make it more formal" or "Add more details about X"</p>
                </div>
              ) : (
                <div className="space-y-3">
                  {chatMessages.map((msg, index) => (
                    <div
                      key={index}
                      className={`flex flex-col gap-2 ${msg.role === 'user' ? 'items-end' : 'items-start'}`}
                    >
                      <div className={`flex gap-2 ${msg.role === 'user' ? 'flex-row-reverse' : ''}`}>
                        {msg.role === 'assistant' && (
                          <div className="w-6 h-6 rounded-full bg-primary/10 flex items-center justify-center shrink-0">
                            <Bot className="h-3 w-3 text-primary" />
                          </div>
                        )}
                        <div
                          className={`rounded-lg px-3 py-2 text-sm max-w-[85%] ${
                            msg.role === 'user'
                              ? 'bg-primary text-primary-foreground'
                              : 'bg-muted'
                          }`}
                        >
                          {msg.content}
                        </div>
                        {msg.role === 'user' && (
                          <div className="w-6 h-6 rounded-full bg-secondary flex items-center justify-center shrink-0">
                            <User className="h-3 w-3" />
                          </div>
                        )}
                      </div>
                      
                      {/* Botões de aprovação para sugestões */}
                      {msg.role === 'assistant' && msg.suggestedContent && msg.applied === undefined && (
                        <div className="flex gap-2 ml-8">
                          <Button
                            size="sm"
                            variant="default"
                            className="h-7 text-xs gap-1"
                            onClick={() => handleApplySuggestion(index)}
                          >
                            <Check className="h-3 w-3" />
                            Apply
                          </Button>
                          <Button
                            size="sm"
                            variant="outline"
                            className="h-7 text-xs gap-1"
                            onClick={() => handleRejectSuggestion(index)}
                          >
                            <X className="h-3 w-3" />
                            Reject
                          </Button>
                        </div>
                      )}
                      
                      {/* Status da sugestão */}
                      {msg.role === 'assistant' && msg.applied === true && (
                        <span className="text-xs text-green-600 ml-8 flex items-center gap-1">
                          <Check className="h-3 w-3" />
                          Applied
                        </span>
                      )}
                      {msg.role === 'assistant' && msg.applied === false && (
                        <span className="text-xs text-muted-foreground ml-8 flex items-center gap-1">
                          <X className="h-3 w-3" />
                          Rejected
                        </span>
                      )}
                    </div>
                  ))}
                  {isLoading && (
                    <div className="flex gap-2 justify-start">
                      <div className="w-6 h-6 rounded-full bg-primary/10 flex items-center justify-center shrink-0">
                        <Bot className="h-3 w-3 text-primary" />
                      </div>
                      <div className="bg-muted rounded-lg px-3 py-2">
                        <Loader2 className="h-4 w-4 animate-spin" />
                      </div>
                    </div>
                  )}
                  <div ref={chatEndRef} />
                </div>
              )}
            </ScrollArea>

            <div className="flex gap-2">
              <Input
                value={chatInput}
                onChange={(e) => setChatInput(e.target.value)}
                onKeyPress={handleKeyPress}
                placeholder="Ask AI to improve..."
                disabled={isLoading}
                className="flex-1"
              />
              <Button 
                onClick={handleChatSubmit} 
                disabled={isLoading || !chatInput.trim()}
                size="icon"
              >
                {isLoading ? (
                  <Loader2 className="h-4 w-4 animate-spin" />
                ) : (
                  <Send className="h-4 w-4" />
                )}
              </Button>
            </div>
          </div>
        </div>
      </DialogContent>
    </Dialog>
  );
}
