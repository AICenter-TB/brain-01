import { useState, useRef, useEffect, useCallback } from 'react';
import { Send, Bot, User, FileText, Loader2, Sparkles, Mic, MicOff, Filter } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Textarea } from '@/components/ui/textarea';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { ScrollArea } from '@/components/ui/scroll-area';
import { Badge } from '@/components/ui/badge';
import { Skeleton } from '@/components/ui/skeleton';
import { FormattedText } from '@/components/FormattedText';
import { KnowledgeChatProjectList } from './KnowledgeChatProjectList';
import { toast } from 'sonner';
import { supabase } from '@/integrations/supabase/client';

interface ChatMessage {
  id: string;
  role: 'user' | 'assistant';
  content: string;
  sources?: DocumentSource[];
  timestamp: Date;
  intent?: string;
}

interface DocumentSource {
  fileName: string;
  project: string;
  client?: string;
  similarity?: number;
}

const FUNCTION_URL = 'https://dmlbkuaohfxhresubrgo.supabase.co/functions/v1/knowledge-chat';

export function KnowledgeChat() {
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [input, setInput] = useState('');
  const [isLoading, setIsLoading] = useState(false);
  const [isRecording, setIsRecording] = useState(false);
  const [isTranscribing, setIsTranscribing] = useState(false);
  const [selectedProject, setSelectedProject] = useState<string | null>(null);
  const [showProjectList, setShowProjectList] = useState(true);
  const scrollRef = useRef<HTMLDivElement>(null);
  const messagesEndRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLTextAreaElement>(null);
  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const chunksRef = useRef<Blob[]>([]);

  // Scroll to bottom helper
  const scrollToBottom = useCallback(() => {
    setTimeout(() => {
      messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
    }, 100);
  }, []);

  // Auto-scroll on new messages
  useEffect(() => {
    scrollToBottom();
  }, [messages, scrollToBottom]);

  // Focus input on mount
  useEffect(() => {
    inputRef.current?.focus();
  }, []);

  // Audio recording functions
  const startRecording = useCallback(async () => {
    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        audio: {
          sampleRate: 16000,
          channelCount: 1,
          echoCancellation: true,
          noiseSuppression: true,
        }
      });

      const mediaRecorder = new MediaRecorder(stream, {
        mimeType: 'audio/webm'
      });

      chunksRef.current = [];
      mediaRecorderRef.current = mediaRecorder;

      mediaRecorder.ondataavailable = (event) => {
        if (event.data.size > 0) {
          chunksRef.current.push(event.data);
        }
      };

      mediaRecorder.onstop = async () => {
        const audioBlob = new Blob(chunksRef.current, { type: 'audio/webm' });
        await transcribeAudio(audioBlob);
        stream.getTracks().forEach(track => track.stop());
      };

      mediaRecorder.start(250);
      setIsRecording(true);
      toast.info('Gravando áudio...', { duration: 2000 });

    } catch (error) {
      console.error('Error starting recording:', error);
      toast.error('Não foi possível acessar o microfone. Verifique as permissões.');
    }
  }, []);

  const stopRecording = useCallback(() => {
    if (mediaRecorderRef.current && isRecording) {
      mediaRecorderRef.current.stop();
      setIsRecording(false);
      setIsTranscribing(true);
    }
  }, [isRecording]);

  const transcribeAudio = async (audioBlob: Blob) => {
    try {
      const reader = new FileReader();
      reader.onload = async () => {
        const base64Audio = (reader.result as string).split(',')[1];

        const { data, error } = await supabase.functions.invoke('transcribe-audio', {
          body: { audio: base64Audio }
        });

        if (error) throw error;

        if (data.text && data.text.trim()) {
          setInput(prev => prev ? `${prev} ${data.text}` : data.text);
          toast.success('Áudio transcrito!');
          inputRef.current?.focus();
        } else {
          toast.warning('Não foi possível transcrever o áudio. Tente falar mais claramente.');
        }

        setIsTranscribing(false);
      };

      reader.onerror = () => {
        throw new Error('Erro ao processar áudio');
      };

      reader.readAsDataURL(audioBlob);

    } catch (error: any) {
      console.error('Error transcribing audio:', error);
      toast.error(error.message || 'Erro ao transcrever áudio');
      setIsTranscribing(false);
    }
  };

  const handleToggleRecording = useCallback(() => {
    if (isRecording) {
      stopRecording();
    } else {
      startRecording();
    }
  }, [isRecording, stopRecording, startRecording]);

  const handleSubmit = async (e?: React.FormEvent) => {
    e?.preventDefault();
    
    const trimmedInput = input.trim();
    if (!trimmedInput || isLoading) return;

    // Add user message
    const userMessage: ChatMessage = {
      id: crypto.randomUUID(),
      role: 'user',
      content: trimmedInput,
      timestamp: new Date(),
    };
    
    setMessages(prev => [...prev, userMessage]);
    setInput('');
    setIsLoading(true);
    scrollToBottom();

    try {
      // Prepare history for context
      const history = messages.slice(-6).map(m => ({
        role: m.role,
        content: m.content,
      }));

      const response = await fetch(FUNCTION_URL, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          message: trimmedInput,
          history,
          projectFilter: selectedProject,
        }),
      });

      const data = await response.json();

      if (!response.ok) {
        throw new Error(data.error || 'Failed to get response');
      }

      // Add assistant message
      const assistantMessage: ChatMessage = {
        id: crypto.randomUUID(),
        role: 'assistant',
        content: data.response,
        sources: data.sources,
        timestamp: new Date(),
        intent: data.intent,
      };

      setMessages(prev => [...prev, assistantMessage]);
      scrollToBottom();

    } catch (error) {
      console.error('Chat error:', error);
      toast.error('Erro ao processar mensagem. Tente novamente.');
      
      // Add error message
      const errorMessage: ChatMessage = {
        id: crypto.randomUUID(),
        role: 'assistant',
        content: 'Desculpe, ocorreu um erro ao processar sua solicitação. Por favor, tente novamente.',
        timestamp: new Date(),
      };
      setMessages(prev => [...prev, errorMessage]);
    } finally {
      setIsLoading(false);
      inputRef.current?.focus();
    }
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLTextAreaElement>) => {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault();
      handleSubmit();
    }
  };

  return (
    <div className="flex h-[calc(100vh-12rem)] gap-0">
      {/* Project Sidebar */}
      {showProjectList && (
        <div className="w-64 flex-shrink-0">
          <KnowledgeChatProjectList
            selectedProject={selectedProject}
            onSelectProject={setSelectedProject}
          />
        </div>
      )}

      {/* Chat Area */}
      <Card className="flex-1 flex flex-col border-border/50">
        <CardHeader className="pb-3 border-b border-border/50">
          <div className="flex items-center justify-between">
            <div>
              <CardTitle className="flex items-center gap-2 text-lg">
                <Sparkles className="h-5 w-5 text-primary" />
                Knowledge Base Chat
              </CardTitle>
              <p className="text-sm text-muted-foreground">
                Converse naturalmente com sua base de documentos
              </p>
            </div>
            <div className="flex items-center gap-2">
              {selectedProject && (
                <Badge variant="secondary" className="text-xs">
                  <Filter className="h-3 w-3 mr-1" />
                  {selectedProject}
                </Badge>
              )}
              <Button
                variant="ghost"
                size="sm"
                onClick={() => setShowProjectList(!showProjectList)}
                className="h-8"
              >
                {showProjectList ? 'Ocultar projetos' : 'Mostrar projetos'}
              </Button>
            </div>
          </div>
        </CardHeader>

        <CardContent className="flex-1 flex flex-col p-0 overflow-hidden">
          {/* Messages Area */}
          <ScrollArea ref={scrollRef} className="flex-1 p-4">
            {messages.length === 0 ? (
              <div className="flex flex-col items-center justify-center h-full text-center space-y-4 py-12">
                <div className="h-16 w-16 rounded-2xl bg-primary/10 flex items-center justify-center">
                  <Bot className="h-8 w-8 text-primary" />
                </div>
                <div className="space-y-2 max-w-md">
                  <h3 className="font-semibold text-foreground">
                    Olá! Como posso ajudar?
                  </h3>
                  <p className="text-sm text-muted-foreground">
                    {selectedProject 
                      ? `Pesquisando em: ${selectedProject}` 
                      : 'Pergunte sobre documentos, projetos, ou busque informações específicas na base.'
                    }
                  </p>
                </div>
                <div className="flex flex-wrap gap-2 justify-center mt-4">
                  {[
                    'Quantos documentos tem na base?',
                    'Liste projetos disponíveis',
                    'O que falam sobre inovação?',
                  ].map((suggestion) => (
                    <Button
                      key={suggestion}
                      variant="outline"
                      size="sm"
                      className="text-xs"
                      onClick={() => {
                        setInput(suggestion);
                        inputRef.current?.focus();
                      }}
                    >
                      {suggestion}
                    </Button>
                  ))}
                </div>
              </div>
            ) : (
              <div className="space-y-4">
                {messages.map((message) => (
                  <div
                    key={message.id}
                    className={`flex gap-3 ${
                      message.role === 'user' ? 'justify-end' : 'justify-start'
                    }`}
                  >
                    {message.role === 'assistant' && (
                      <div className="flex-shrink-0 h-8 w-8 rounded-full bg-primary/10 flex items-center justify-center">
                        <Bot className="h-4 w-4 text-primary" />
                      </div>
                    )}
                    
                    <div
                      className={`max-w-[80%] rounded-2xl px-4 py-3 ${
                        message.role === 'user'
                          ? 'bg-primary text-primary-foreground'
                          : 'bg-muted'
                      }`}
                    >
                      {message.role === 'assistant' ? (
                        <div className="prose prose-sm dark:prose-invert max-w-none">
                          <FormattedText text={message.content} />
                        </div>
                      ) : (
                        <p className="text-sm whitespace-pre-wrap">{message.content}</p>
                      )}
                      
                      {/* Sources */}
                      {message.sources && message.sources.length > 0 && (
                        <div className="mt-3 pt-3 border-t border-border/50">
                          <p className="text-xs text-muted-foreground mb-2">Fontes:</p>
                          <div className="flex flex-wrap gap-1.5">
                            {message.sources.slice(0, 5).map((source, i) => (
                              <Badge
                                key={i}
                                variant="secondary"
                                className="text-xs flex items-center gap-1 max-w-[200px]"
                              >
                                <FileText className="h-3 w-3 flex-shrink-0" />
                                <span className="truncate">{source.fileName}</span>
                                {source.similarity && (
                                  <span className="text-muted-foreground">
                                    {Math.round(source.similarity * 100)}%
                                  </span>
                                )}
                              </Badge>
                            ))}
                            {message.sources.length > 5 && (
                              <Badge variant="outline" className="text-xs">
                                +{message.sources.length - 5} mais
                              </Badge>
                            )}
                          </div>
                        </div>
                      )}
                    </div>

                    {message.role === 'user' && (
                      <div className="flex-shrink-0 h-8 w-8 rounded-full bg-primary flex items-center justify-center">
                        <User className="h-4 w-4 text-primary-foreground" />
                      </div>
                    )}
                  </div>
                ))}

                {/* Loading indicator */}
                {isLoading && (
                  <div className="flex gap-3 justify-start">
                    <div className="flex-shrink-0 h-8 w-8 rounded-full bg-primary/10 flex items-center justify-center">
                      <Bot className="h-4 w-4 text-primary" />
                    </div>
                    <div className="bg-muted rounded-2xl px-4 py-3">
                      <div className="flex items-center gap-2">
                        <Loader2 className="h-4 w-4 animate-spin text-primary" />
                        <span className="text-sm text-muted-foreground">
                          {selectedProject ? `Pesquisando em ${selectedProject}...` : 'Pesquisando...'}
                        </span>
                      </div>
                    </div>
                  </div>
                )}
                
                {/* Scroll anchor */}
                <div ref={messagesEndRef} />
              </div>
            )}
          </ScrollArea>

          {/* Input Area */}
          <div className="p-4 border-t border-border/50">
            <form onSubmit={handleSubmit} className="flex gap-2">
              <Textarea
                ref={inputRef}
                value={input}
                onChange={(e) => setInput(e.target.value)}
                onKeyDown={handleKeyDown}
                placeholder={isRecording ? "Gravando... Clique em STOP para finalizar" : "Digite sua pergunta ou use o microfone..."}
                className="min-h-[48px] max-h-[200px] resize-none"
                disabled={isLoading || isRecording}
              />
              
              {/* Microphone Button */}
              <Button
                type="button"
                variant={isRecording ? "destructive" : "outline"}
                size="icon"
                className="h-12 w-12 flex-shrink-0"
                onClick={handleToggleRecording}
                disabled={isLoading || isTranscribing}
                title={isRecording ? "Parar gravação" : "Gravar áudio"}
              >
                {isTranscribing ? (
                  <Loader2 className="h-5 w-5 animate-spin" />
                ) : isRecording ? (
                  <MicOff className="h-5 w-5" />
                ) : (
                  <Mic className="h-5 w-5" />
                )}
              </Button>
              
              {/* Send Button */}
              <Button
                type="submit"
                size="icon"
                className="h-12 w-12 flex-shrink-0"
                disabled={!input.trim() || isLoading || isRecording}
              >
                {isLoading ? (
                  <Loader2 className="h-5 w-5 animate-spin" />
                ) : (
                  <Send className="h-5 w-5" />
                )}
              </Button>
            </form>
            <p className="text-xs text-muted-foreground mt-2 text-center">
              {isRecording 
                ? "🔴 Gravando... Clique no botão para parar"
                : isTranscribing 
                  ? "Transcrevendo áudio..."
                  : "Pressione Enter para enviar, Shift+Enter para nova linha, ou use o microfone 🎤"
              }
            </p>
          </div>
        </CardContent>
      </Card>
    </div>
  );
}
