import { useState, useEffect, useRef } from "react";
import { supabase } from "@/integrations/supabase/client";
import { useSecureAuth } from "@/hooks/useSecureAuth";
import { useToast } from "@/hooks/use-toast";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { ScrollArea } from "@/components/ui/scroll-area";
import { Badge } from "@/components/ui/badge";
import { MessageCircle, Send, Loader2, X, Mic, MicOff, FileText } from "lucide-react";
import { FormattedText } from "@/components/FormattedText";
import { TokenManager } from "@/lib/secureClient";
import { icons, LucideIcon } from "lucide-react";

interface ChatMessage {
  id: string;
  content: string;
  role: 'user' | 'assistant';
  timestamp: Date;
}

interface Agent {
  id: string;
  name: string;
  description: string | null;
  category: string;
  color: string | null;
  icon: string | null;
  prompt: string | null;
  capabilities: string[];
}

interface MarketingAgentChatProps {
  agent: Agent;
  isOpen: boolean;
  onClose: () => void;
}

// Helper to get Lucide icon dynamically
const getIconComponent = (iconName: string | null): LucideIcon => {
  if (!iconName) return MessageCircle;
  
  const pascalCase = iconName
    .split(/[-_]/)
    .map(word => word.charAt(0).toUpperCase() + word.slice(1).toLowerCase())
    .join('');
  
  const IconComponent = icons[pascalCase as keyof typeof icons];
  return IconComponent || MessageCircle;
};

export function MarketingAgentChat({ agent, isOpen, onClose }: MarketingAgentChatProps) {
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [newMessage, setNewMessage] = useState("");
  const [isLoading, setIsLoading] = useState(false);
  const [isRecording, setIsRecording] = useState(false);
  const { userId } = useSecureAuth();
  const { toast } = useToast();
  const messagesEndRef = useRef<HTMLDivElement>(null);

  const scrollToBottom = () => {
    messagesEndRef.current?.scrollIntoView({ behavior: "smooth" });
  };

  useEffect(() => {
    scrollToBottom();
  }, [messages]);

  useEffect(() => {
    if (!isOpen) {
      setMessages([]);
      setNewMessage("");
    }
  }, [isOpen]);

  const handleSendMessage = async (messageOverride?: string) => {
    const messageToSend = messageOverride || newMessage;
    if (!messageToSend.trim() || !userId) return;

    const userMessage: ChatMessage = {
      id: `user-${Date.now()}`,
      content: messageToSend,
      role: 'user',
      timestamp: new Date()
    };

    setMessages(prev => [...prev, userMessage]);
    setNewMessage("");
    setIsLoading(true);

    try {
      const tokens = TokenManager.getTokens();
      if (!tokens) {
        throw new Error('Not authenticated');
      }

      const chatHistory = messages.map(msg => ({
        role: msg.role,
        content: msg.content
      }));

      const { data, error } = await supabase.functions.invoke('generate-agent-chat-response', {
        headers: {
          'x-opaque-token': tokens.opaqueToken,
          'x-csrf-token': tokens.csrfToken,
        },
        body: {
          agent_id: agent.id,
          project_id: '00000000-0000-0000-0000-000000000000', // Dummy project for standalone mode
          user_message: messageToSend,
          chat_history: chatHistory,
          use_agent_prompt: true,
          use_chat_context: true,
          include_project_vectorization: false,
          save_as_document: false
        }
      });

      if (error) {
        if (error.message?.includes('429') || error.status === 429) {
          toast({
            title: "Rate limited",
            description: "Too many requests. Please wait a moment and try again.",
            variant: "destructive",
          });
          return;
        }
        if (error.message?.includes('402') || error.status === 402) {
          toast({
            title: "Credits exhausted",
            description: "Please add credits to your workspace to continue.",
            variant: "destructive",
          });
          return;
        }
        throw error;
      }

      const responseContent = data?.response_content || data?.content;

      if (responseContent) {
        const assistantMessage: ChatMessage = {
          id: `assistant-${Date.now()}`,
          content: responseContent,
          role: 'assistant',
          timestamp: new Date()
        };
        setMessages(prev => [...prev, assistantMessage]);
      }
    } catch (error: any) {
      console.error('Error sending message:', error);
      toast({
        title: "Error",
        description: "Failed to send message. Please try again.",
        variant: "destructive",
      });
    } finally {
      setIsLoading(false);
    }
  };

  const handleKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault();
      handleSendMessage();
    }
  };

  const IconComponent = getIconComponent(agent.icon);

  return (
    <Dialog open={isOpen} onOpenChange={onClose}>
      <DialogContent className="max-w-2xl h-[80vh] flex flex-col overflow-hidden p-0">
        <DialogHeader className="px-6 pt-6 pb-4 border-b shrink-0">
          <div className="flex items-center justify-between gap-3">
            <div className="flex items-center gap-3 min-w-0">
              <div 
                className="p-2.5 rounded-xl shrink-0"
                style={{ backgroundColor: 'hsl(var(--primary) / 0.1)' }}
              >
                <IconComponent 
                  className="w-5 h-5 text-primary" 
                />
              </div>
              <div className="min-w-0">
                <DialogTitle className="truncate">{agent.name}</DialogTitle>
                <p className="text-sm text-muted-foreground truncate">
                  {agent.description?.slice(0, 60)}...
                </p>
              </div>
            </div>
            <Badge variant="secondary" className="shrink-0">{agent.category}</Badge>
          </div>
        </DialogHeader>
        
        <div className="flex-1 flex flex-col min-h-0 overflow-hidden px-6 pb-6">
          {/* Chat Area */}
          <ScrollArea className="flex-1 pr-4 mt-4">
            <div className="space-y-4">
              {messages.length === 0 ? (
                <div className="text-center text-muted-foreground py-12">
                  <div className="p-4 rounded-full bg-primary/10 w-fit mx-auto mb-4">
                    <MessageCircle className="h-8 w-8 text-primary" />
                  </div>
                  <p className="font-medium mb-2">Start a conversation with {agent.name}</p>
                  <p className="text-sm max-w-sm mx-auto">
                    This AI agent is ready to assist you with marketing tasks.
                  </p>
                  {agent.capabilities && agent.capabilities.length > 0 && (
                    <div className="flex flex-wrap justify-center gap-2 mt-4">
                      {agent.capabilities.slice(0, 4).map((cap, idx) => (
                        <Badge key={idx} variant="outline" className="text-xs">
                          {cap}
                        </Badge>
                      ))}
                    </div>
                  )}
                </div>
              ) : (
                messages.map((message) => {
                  const needsConfirmation = message.role === 'assistant' && 
                    messages[messages.length - 1]?.id === message.id &&
                    /posso prosseguir|pode prosseguir|deseja continuar|quer que eu continue|devo continuar|confirma|\?$/i.test(message.content);

                  return (
                    <div key={message.id}>
                      <div className={`flex ${message.role === 'user' ? 'justify-end' : 'justify-start'}`}>
                        <div className="flex flex-col gap-2 max-w-[85%] min-w-0">
                          <div className={`rounded-lg px-4 py-3 ${
                            message.role === 'user'
                              ? 'bg-primary text-primary-foreground'
                              : 'bg-muted'
                          }`}>
                            {message.role === 'assistant' ? (
                              <div className="prose prose-sm max-w-none dark:prose-invert overflow-hidden break-words">
                                <FormattedText text={message.content} />
                              </div>
                            ) : (
                              <p className="text-sm whitespace-pre-wrap break-words">{message.content}</p>
                            )}
                            <p className="text-xs opacity-70 mt-2">
                              {message.timestamp.toLocaleTimeString()}
                            </p>
                          </div>
                          {needsConfirmation && (
                            <Button
                              variant="outline"
                              size="sm"
                              className="self-start gap-2 text-xs h-7 border-primary/50 text-primary hover:bg-primary hover:text-primary-foreground"
                              disabled={isLoading}
                              onClick={() => handleSendMessage("Sim, pode prosseguir.")}
                            >
                              Prossiga
                            </Button>
                          )}
                        </div>
                      </div>
                    </div>
                  );
                })
              )}
              {isLoading && (
                <div className="flex justify-start">
                  <div className="bg-muted rounded-lg p-3">
                    <Loader2 className="h-4 w-4 animate-spin text-primary" />
                  </div>
                </div>
              )}
              <div ref={messagesEndRef} />
            </div>
          </ScrollArea>

          {/* Input Area */}
          <div className="mt-4 pt-4 border-t shrink-0">
            <div className="flex items-end gap-2">
              <Textarea 
                placeholder="Type your message..." 
                className="min-h-[44px] max-h-32 resize-none"
                value={newMessage}
                onChange={(e) => setNewMessage(e.target.value)}
                onKeyDown={handleKeyDown}
                disabled={isLoading}
              />
              <Button 
                size="icon" 
                variant="outline"
                className="shrink-0 h-11 w-11"
                onClick={() => setIsRecording(!isRecording)}
                disabled={isLoading}
              >
                {isRecording ? <MicOff className="h-4 w-4 text-destructive" /> : <Mic className="h-4 w-4" />}
              </Button>
              <Button 
                size="icon"
                className="shrink-0 h-11 w-11"
                onClick={() => handleSendMessage()}
                disabled={isLoading || !newMessage.trim()}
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
