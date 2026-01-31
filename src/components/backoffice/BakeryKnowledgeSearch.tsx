import { useState, useRef, useEffect } from 'react';
import { Search, Send, Bot, User, FileText, Loader2, Sparkles, BookOpen, Mic, MicOff } from 'lucide-react';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Button } from '@/components/ui/button';
import { ScrollArea } from '@/components/ui/scroll-area';
import { Badge } from '@/components/ui/badge';
import { supabase } from '@/integrations/supabase/client';
import { toast } from 'sonner';

interface SearchResult {
  id: string;
  item_id: string;
  chunk_index?: number;
  text_chunk?: string;
  clean_text?: string;
  content?: string;
  word_count?: number;
  metadata?: Record<string, any>;
  document?: {
    file_name: string;
    file_ext: string;
    path_full: string;
    tipo_documento: string;
    escopo: string;
    cliente_guess: string;
    projeto_guess: string;
    tags: string;
  };
}

interface ChatMessage {
  id: string;
  role: 'user' | 'assistant';
  content: string;
  results?: SearchResult[];
  timestamp: Date;
}

export function BakeryKnowledgeSearch() {
  const [query, setQuery] = useState('');
  const [isSearching, setIsSearching] = useState(false);
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [isRecording, setIsRecording] = useState(false);
  const [isTranscribing, setIsTranscribing] = useState(false);
  const scrollRef = useRef<HTMLDivElement>(null);

  // Auto scroll to bottom on new messages
  useEffect(() => {
    if (scrollRef.current) {
      scrollRef.current.scrollTop = scrollRef.current.scrollHeight;
    }
  }, [messages]);

  const handleSearch = async () => {
    if (!query.trim() || isSearching) return;

    const userMessage: ChatMessage = {
      id: crypto.randomUUID(),
      role: 'user',
      content: query,
      timestamp: new Date(),
    };

    setMessages(prev => [...prev, userMessage]);
    const currentQuery = query;
    setQuery('');
    setIsSearching(true);

    try {
      // Step 1: Search the knowledge base
      const { data: searchData, error: searchError } = await supabase.functions.invoke('bakery-search', {
        body: { query: currentQuery.trim(), matchCount: 100 }
      });

      if (searchError) throw searchError;

      const results = searchData?.results || [];
      
      // Step 2: If we have results, use AI to generate a contextual response
      if (results.length > 0) {
        // Build context from search results (limit to avoid token overflow)
        const contextChunks = results.slice(0, 20).map((result: SearchResult, index: number) => {
          const docName = result.document?.file_name || 'Document';
          const docType = result.document?.tipo_documento || 'General';
          const cliente = result.document?.cliente_guess || '';
          const projeto = result.document?.projeto_guess || '';
          const content = result.text_chunk || result.clean_text || result.content || '';
          
          return `[Document ${index + 1}: ${docName}]
Type: ${docType}${cliente ? `, Client: ${cliente}` : ''}${projeto ? `, Project: ${projeto}` : ''}
Content: ${content.slice(0, 1500)}`;
        }).join('\n\n---\n\n');

        // Build conversation history for context
        const conversationHistory = messages.slice(-6).map(msg => ({
          role: msg.role,
          content: msg.content.slice(0, 500) // Limit previous messages
        }));

        // Step 3: Call AI to generate response
        const { data: aiData, error: aiError } = await supabase.functions.invoke('bakery-chat', {
          body: {
            query: currentQuery,
            context: contextChunks,
            conversationHistory,
            resultsCount: results.length
          }
        });

        if (aiError) {
          console.error('AI response error:', aiError);
          // Fallback to showing raw results if AI fails
          const fallbackContent = generateFallbackResponse(results);
          
          const assistantMessage: ChatMessage = {
            id: crypto.randomUUID(),
            role: 'assistant',
            content: fallbackContent,
            results,
            timestamp: new Date(),
          };
          setMessages(prev => [...prev, assistantMessage]);
        } else {
          const aiResponse = aiData?.response || 'Could not generate a response.';
          
          const assistantMessage: ChatMessage = {
            id: crypto.randomUUID(),
            role: 'assistant',
            content: aiResponse,
            results,
            timestamp: new Date(),
          };
          setMessages(prev => [...prev, assistantMessage]);
        }
      } else {
        // No results found
        const assistantMessage: ChatMessage = {
          id: crypto.randomUUID(),
          role: 'assistant',
          content: 'No relevant results found for your search. Try rephrasing your question or using different terms.',
          timestamp: new Date(),
        };
        setMessages(prev => [...prev, assistantMessage]);
      }

    } catch (error) {
      console.error('Search error:', error);
      toast.error('Error searching knowledge base');
      
      const errorMessage: ChatMessage = {
        id: crypto.randomUUID(),
        role: 'assistant',
        content: 'Sorry, an error occurred while searching the knowledge base. Please try again.',
        timestamp: new Date(),
      };
      setMessages(prev => [...prev, errorMessage]);
    } finally {
      setIsSearching(false);
    }
  };

  // Fallback response generator when AI is unavailable
  const generateFallbackResponse = (results: SearchResult[]): string => {
    let responseContent = `Found **${results.length} relevant result(s)** in the knowledge base:\n\n`;
    
    results.forEach((result: SearchResult, index: number) => {
      const docName = result.document?.file_name || 'Document';
      const docType = result.document?.tipo_documento || 'General';
      const content = result.text_chunk || result.clean_text || result.content || '';
      const preview = content.slice(0, 300) + (content.length > 300 ? '...' : '');
      
      responseContent += `**${index + 1}. ${docName}** _(${docType})_\n`;
      responseContent += `${preview}\n\n`;
    });
    
    return responseContent;
  };

  const handleKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault();
      handleSearch();
    }
  };

  const startRecording = async () => {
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

      const chunks: Blob[] = [];

      mediaRecorder.ondataavailable = (event) => {
        if (event.data.size > 0) {
          chunks.push(event.data);
        }
      };

      mediaRecorder.onstop = async () => {
        setIsTranscribing(true);
        const audioBlob = new Blob(chunks, { type: 'audio/webm' });
        
        stream.getTracks().forEach(track => track.stop());

        try {
          const reader = new FileReader();
          reader.onload = async () => {
            const base64Audio = (reader.result as string).split(',')[1];

            const { data, error } = await supabase.functions.invoke('transcribe-audio', {
              body: { audio: base64Audio }
            });

            if (error) throw error;

            if (data.text && data.text.trim()) {
              setQuery(prev => prev ? `${prev} ${data.text}` : data.text);
            }

            setIsTranscribing(false);
          };

          reader.onerror = () => {
            throw new Error('Error processing audio');
          };

          reader.readAsDataURL(audioBlob);

        } catch (error: any) {
          console.error('Error transcribing audio:', error);
          toast.error('Error transcribing audio');
          setIsTranscribing(false);
        }
      };

      (window as any).__bakeryMediaRecorder = mediaRecorder;
      (window as any).__bakeryMediaStream = stream;

      mediaRecorder.start(250);
      setIsRecording(true);

    } catch (error) {
      console.error('Error starting recording:', error);
      toast.error('Could not access microphone. Check permissions.');
    }
  };

  const stopRecording = () => {
    const mediaRecorder = (window as any).__bakeryMediaRecorder as MediaRecorder;
    if (mediaRecorder && isRecording) {
      mediaRecorder.stop();
      setIsRecording(false);
    }
  };

  const toggleRecording = () => {
    if (isRecording) {
      stopRecording();
    } else {
      startRecording();
    }
  };

  return (
    <Card className="h-[600px] flex flex-col">
      <CardHeader className="pb-3">
        <CardTitle className="flex items-center gap-2">
          <BookOpen className="h-5 w-5 text-primary" />
          Search Knowledge Base
          <Badge variant="secondary" className="ml-2">The Bakery</Badge>
        </CardTitle>
      </CardHeader>
      
      <CardContent className="flex-1 flex flex-col gap-4 overflow-hidden">
        {/* Chat Messages */}
        <ScrollArea className="flex-1 pr-4" ref={scrollRef}>
          <div className="space-y-4">
            {messages.length === 0 ? (
              <div className="flex flex-col items-center justify-center h-[300px] text-center text-muted-foreground">
                <Sparkles className="h-12 w-12 mb-4 opacity-50" />
                <p className="text-lg font-medium">The Bakery Knowledge Base</p>
                <p className="text-sm mt-2 max-w-md">
                  Search documents, templates, methodologies and accumulated knowledge.
                  Use natural language to find what you need.
                </p>
              </div>
            ) : (
              messages.map((message) => (
                <div
                  key={message.id}
                  className={`flex gap-3 ${message.role === 'user' ? 'justify-end' : 'justify-start'}`}
                >
                  {message.role === 'assistant' && (
                    <div className="h-8 w-8 rounded-full bg-primary/10 flex items-center justify-center flex-shrink-0">
                      <Bot className="h-4 w-4 text-primary" />
                    </div>
                  )}
                  
                  <div
                    className={`max-w-[80%] rounded-lg px-4 py-3 ${
                      message.role === 'user'
                        ? 'bg-primary text-primary-foreground'
                        : 'bg-muted'
                    }`}
                  >
                    <div className="whitespace-pre-wrap text-sm">
                      {message.content.split('**').map((part, i) => 
                        i % 2 === 1 ? <strong key={i}>{part}</strong> : part
                      )}
                    </div>
                    
                    {/* Result Documents */}
                    {message.results && message.results.length > 0 && (
                      <div className="mt-3 pt-3 border-t border-border/50 space-y-2">
                        <p className="text-xs text-muted-foreground font-medium">Documents found ({message.results.length}):</p>
                        <div className="flex flex-wrap gap-1">
                          {message.results.slice(0, 15).map((result, idx) => (
                            <Badge 
                              key={idx} 
                              variant="outline" 
                              className="text-xs cursor-pointer hover:bg-primary/10"
                              title={result.document?.path_full || result.item_id}
                            >
                              <FileText className="h-3 w-3 mr-1" />
                              {result.document?.file_name || `Doc ${idx + 1}`}
                            </Badge>
                          ))}
                          {message.results.length > 15 && (
                            <Badge variant="secondary" className="text-xs">
                              +{message.results.length - 15} more
                            </Badge>
                          )}
                        </div>
                      </div>
                    )}
                  </div>
                  
                  {message.role === 'user' && (
                    <div className="h-8 w-8 rounded-full bg-primary flex items-center justify-center flex-shrink-0">
                      <User className="h-4 w-4 text-primary-foreground" />
                    </div>
                  )}
                </div>
              ))
            )}
            
            {/* Loading indicator */}
            {isSearching && (
              <div className="flex gap-3 justify-start">
                <div className="h-8 w-8 rounded-full bg-primary/10 flex items-center justify-center flex-shrink-0">
                  <Bot className="h-4 w-4 text-primary" />
                </div>
                <div className="bg-muted rounded-lg px-4 py-3">
                  <div className="flex items-center gap-2 text-sm text-muted-foreground">
                    <Loader2 className="h-4 w-4 animate-spin" />
                    Searching and analyzing...
                  </div>
                </div>
              </div>
            )}
          </div>
        </ScrollArea>

        {/* Search Input */}
        <div className="flex gap-2">
          <div className="relative flex-1">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
            <Input
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              onKeyDown={handleKeyDown}
              placeholder="Ask anything about the knowledge base..."
              className="pl-10 pr-10"
              disabled={isSearching || isTranscribing}
            />
            <Button
              type="button"
              variant={isRecording ? "destructive" : "ghost"}
              size="icon"
              className="absolute right-1 top-1/2 -translate-y-1/2 h-7 w-7"
              onClick={toggleRecording}
              disabled={isSearching || isTranscribing}
              title={isRecording ? "Stop recording" : "Start voice input"}
            >
              {isTranscribing ? (
                <Loader2 className="h-4 w-4 animate-spin" />
              ) : isRecording ? (
                <MicOff className="h-4 w-4" />
              ) : (
                <Mic className="h-4 w-4" />
              )}
            </Button>
          </div>
          <Button 
            onClick={handleSearch} 
            disabled={!query.trim() || isSearching || isTranscribing}
            size="icon"
          >
            {isSearching ? (
              <Loader2 className="h-4 w-4 animate-spin" />
            ) : (
              <Send className="h-4 w-4" />
            )}
          </Button>
        </div>
      </CardContent>
    </Card>
  );
}
