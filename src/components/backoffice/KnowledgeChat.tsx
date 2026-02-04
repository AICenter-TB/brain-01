import { useState, useRef, useEffect, useCallback } from 'react';
import { Send, Bot, User, FileText, Loader2, Sparkles, Mic, MicOff, Filter, X } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Textarea } from '@/components/ui/textarea';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { ScrollArea } from '@/components/ui/scroll-area';
import { Badge } from '@/components/ui/badge';
import { Skeleton } from '@/components/ui/skeleton';
import { FormattedText } from '@/components/FormattedText';
import { KnowledgeChatProjectList } from './KnowledgeChatProjectList';
import { SelectedDocument } from './ProjectDocumentsModal';
import { toast } from 'sonner';
import { supabase } from '@/integrations/supabase/client';

interface ChatMessage {
  id: string;
  role: 'user' | 'assistant';
  content: string;
  sources?: DocumentSource[];
  timestamp: Date;
  intent?: string;
  selectedDocuments?: SelectedDocument[];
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
  const [selectedDocuments, setSelectedDocuments] = useState<SelectedDocument[]>([]);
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

    } catch (error) {
      console.error('Error starting recording:', error);
      toast.error('Could not access microphone. Please check permissions.');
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
          inputRef.current?.focus();
        }

        setIsTranscribing(false);
      };

      reader.onerror = () => {
        throw new Error('Error processing audio');
      };

      reader.readAsDataURL(audioBlob);

    } catch (error: any) {
      console.error('Error transcribing audio:', error);
      toast.error(error.message || 'Error transcribing audio');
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

  // Handle document selection from modal
  const handleSelectDocuments = useCallback((docs: SelectedDocument[]) => {
    setSelectedDocuments(docs);
    toast.success(`${docs.length} document${docs.length !== 1 ? 's' : ''} selected for chat context`);
  }, []);

  const clearSelectedDocuments = useCallback(() => {
    setSelectedDocuments([]);
  }, []);

  const handleSubmit = async (e?: React.FormEvent) => {
    e?.preventDefault();
    
    const trimmedInput = input.trim();
    if (!trimmedInput || isLoading) return;

    // Capture current selected docs for this message
    const docsForThisMessage = [...selectedDocuments];

    // Add user message with selected documents
    const userMessage: ChatMessage = {
      id: crypto.randomUUID(),
      role: 'user',
      content: trimmedInput,
      timestamp: new Date(),
      selectedDocuments: docsForThisMessage.length > 0 ? docsForThisMessage : undefined,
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

      // Build request payload
      const payload: Record<string, unknown> = {
        message: trimmedInput,
        history,
        projectFilter: selectedProject,
      };

      // If we have selected documents, include their IDs for focused search
      if (docsForThisMessage.length > 0) {
        payload.documentIds = docsForThisMessage.map(d => d.item_id);
        payload.documentNames = docsForThisMessage.map(d => d.file_name);
      }

      const response = await fetch(FUNCTION_URL, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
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

      // Clear selected documents after successful query
      if (docsForThisMessage.length > 0) {
        setSelectedDocuments([]);
      }

    } catch (error) {
      console.error('Chat error:', error);
      toast.error('Error processing message. Please try again.');
      
      // Add error message
      const errorMessage: ChatMessage = {
        id: crypto.randomUUID(),
        role: 'assistant',
        content: 'Sorry, an error occurred while processing your request. Please try again.',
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
    <div
      className={
        showProjectList
          ? "grid h-[calc(100vh-12rem)] grid-cols-[18rem_1fr] gap-0 overflow-hidden"
          : "grid h-[calc(100vh-12rem)] grid-cols-1 overflow-hidden"
      }
    >
      {/* Project Sidebar - altura fixa com scroll interno */}
      {showProjectList && (
        <aside className="min-w-0 h-full overflow-hidden border-r border-border/50 bg-muted/30">
          <KnowledgeChatProjectList
            selectedProject={selectedProject}
            onSelectProject={setSelectedProject}
            onSelectDocuments={handleSelectDocuments}
          />
        </aside>
      )}

      {/* Chat Area */}
      <Card className="min-w-0 flex flex-col border-border/50 h-full overflow-hidden">
        <CardHeader className="pb-3 border-b border-border/50 flex-shrink-0">
          <div className="flex items-center justify-between">
            <div>
              <CardTitle className="flex items-center gap-2 text-lg">
                <Sparkles className="h-5 w-5 text-primary" />
                Knowledge Base Chat
              </CardTitle>
              <p className="text-sm text-muted-foreground">
                Naturally chat with your document knowledge base
              </p>
            </div>
            <div className="flex items-center gap-2 flex-wrap">
              {selectedProject && (
                <Badge variant="secondary" className="text-xs">
                  <Filter className="h-3 w-3 mr-1" />
                  {selectedProject}
                </Badge>
              )}
              {selectedDocuments.length > 0 && (
                <Badge variant="default" className="text-xs gap-1">
                  <FileText className="h-3 w-3" />
                  {selectedDocuments.length} doc{selectedDocuments.length !== 1 ? 's' : ''} selected
                  <button
                    onClick={clearSelectedDocuments}
                    className="ml-1 hover:text-destructive"
                  >
                    <X className="h-3 w-3" />
                  </button>
                </Badge>
              )}
              <Button
                variant="ghost"
                size="sm"
                onClick={() => setShowProjectList(!showProjectList)}
                className="h-8"
              >
                {showProjectList ? 'Hide projects' : 'Show projects'}
              </Button>
            </div>
          </div>
        </CardHeader>

        <CardContent className="flex-1 flex flex-col p-0 min-h-0 overflow-hidden">
          {/* Messages Area - min-h-0 is critical for flex children to shrink */}
          <div className="flex-1 min-h-0 overflow-hidden">
            <ScrollArea ref={scrollRef} className="h-full p-4">
            {messages.length === 0 ? (
              <div className="flex flex-col items-center justify-center h-full text-center space-y-4 py-12">
                <div className="h-16 w-16 rounded-2xl bg-primary/10 flex items-center justify-center">
                  <Bot className="h-8 w-8 text-primary" />
                </div>
                <div className="space-y-2 max-w-md">
                  <h3 className="font-semibold text-foreground">
                    Hello! How can I help you?
                  </h3>
                  <p className="text-sm text-muted-foreground">
                    {selectedProject 
                      ? `Searching in: ${selectedProject}` 
                      : 'Ask about documents, projects, or search for specific information in the knowledge base.'
                    }
                  </p>
                </div>
                <div className="flex flex-wrap gap-2 justify-center mt-4">
                  {[
                    'How many documents are in the base?',
                    'List available projects',
                    'What do they say about innovation?',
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
                          <p className="text-xs text-muted-foreground mb-2">Sources:</p>
                          <div className="flex flex-wrap gap-1.5">
                            {message.sources.slice(0, 20).map((source, i) => (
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
                                +{message.sources.length - 5} more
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
                          {selectedProject ? `Searching in ${selectedProject}...` : 'Searching...'}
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
          </div>

          {/* Input Area */}
          <div className="p-4 border-t border-border/50">
            {/* Selected Documents Preview */}
            {selectedDocuments.length > 0 && (
              <div className="mb-3 p-3 rounded-lg border border-primary/30 bg-primary/5">
                <div className="flex items-center justify-between mb-2">
                  <span className="text-xs font-medium text-primary">
                    Focused on {selectedDocuments.length} document{selectedDocuments.length !== 1 ? 's' : ''}:
                  </span>
                  <Button
                    variant="ghost"
                    size="sm"
                    onClick={clearSelectedDocuments}
                    className="h-6 px-2 text-xs"
                  >
                    <X className="h-3 w-3 mr-1" />
                    Clear
                  </Button>
                </div>
                <div className="flex flex-wrap gap-1.5">
                  {selectedDocuments.slice(0, 6).map((doc, i) => (
                    <Badge key={doc.item_id || i} variant="secondary" className="text-xs max-w-[180px]">
                      <FileText className="h-3 w-3 mr-1 flex-shrink-0" />
                      <span className="truncate">{doc.file_name}</span>
                    </Badge>
                  ))}
                  {selectedDocuments.length > 6 && (
                    <Badge variant="outline" className="text-xs">
                      +{selectedDocuments.length - 6} more
                    </Badge>
                  )}
                </div>
              </div>
            )}
            
            <form onSubmit={handleSubmit} className="flex gap-2">
              <Textarea
                ref={inputRef}
                value={input}
                onChange={(e) => setInput(e.target.value)}
                onKeyDown={handleKeyDown}
                placeholder={
                  isRecording 
                    ? "Recording... Click STOP to finish" 
                    : selectedDocuments.length > 0
                      ? `Ask about these ${selectedDocuments.length} documents...`
                      : "Type your question or use the microphone..."
                }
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
                title={isRecording ? "Stop recording" : "Record audio"}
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
                ? "🔴 Recording... Click the button to stop"
                : isTranscribing 
                  ? "Transcribing audio..."
                  : selectedDocuments.length > 0
                    ? "Your question will be answered using ONLY the selected documents"
                    : "Press Enter to send, Shift+Enter for new line, or use the microphone 🎤"
              }
            </p>
          </div>
        </CardContent>
      </Card>
    </div>
  );
}
