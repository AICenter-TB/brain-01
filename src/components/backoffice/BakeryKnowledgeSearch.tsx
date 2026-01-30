import { useState, useRef, useEffect } from 'react';
import { Search, Send, Bot, User, FileText, Loader2, Sparkles, BookOpen } from 'lucide-react';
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
    setQuery('');
    setIsSearching(true);

    try {
      const { data, error } = await supabase.functions.invoke('bakery-search', {
        body: { query: query.trim(), matchCount: 10 }
      });

      if (error) throw error;

      const results = data?.results || [];
      
      // Formatar resposta
      let responseContent = '';
      
      if (results.length === 0) {
        responseContent = 'Não encontrei resultados relevantes para sua pesquisa. Tente reformular a pergunta ou usar termos diferentes.';
      } else {
        responseContent = `Encontrei **${results.length} resultado(s)** relevantes na base de conhecimento:\n\n`;
        
        results.slice(0, 5).forEach((result: SearchResult, index: number) => {
          const docName = result.document?.file_name || 'Documento';
          const docType = result.document?.tipo_documento || 'Geral';
          const content = result.text_chunk || result.clean_text || result.content || '';
          const preview = content.slice(0, 300) + (content.length > 300 ? '...' : '');
          
          responseContent += `**${index + 1}. ${docName}** _(${docType})_\n`;
          responseContent += `${preview}\n\n`;
        });
      }

      const assistantMessage: ChatMessage = {
        id: crypto.randomUUID(),
        role: 'assistant',
        content: responseContent,
        results,
        timestamp: new Date(),
      };

      setMessages(prev => [...prev, assistantMessage]);

    } catch (error) {
      console.error('Search error:', error);
      toast.error('Erro ao buscar na base de conhecimento');
      
      const errorMessage: ChatMessage = {
        id: crypto.randomUUID(),
        role: 'assistant',
        content: 'Desculpe, ocorreu um erro ao buscar na base de conhecimento. Tente novamente.',
        timestamp: new Date(),
      };
      setMessages(prev => [...prev, errorMessage]);
    } finally {
      setIsSearching(false);
    }
  };

  const handleKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault();
      handleSearch();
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
                <p className="text-lg font-medium">Base de Conhecimento The Bakery</p>
                <p className="text-sm mt-2 max-w-md">
                  Pesquise documentos, templates, metodologias e conhecimento acumulado.
                  Use linguagem natural para encontrar o que precisa.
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
                        <p className="text-xs text-muted-foreground font-medium">Documentos encontrados:</p>
                        <div className="flex flex-wrap gap-1">
                          {message.results.slice(0, 5).map((result, idx) => (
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
                    Pesquisando na base de conhecimento...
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
              placeholder="Pesquisar na base de conhecimento..."
              className="pl-10"
              disabled={isSearching}
            />
          </div>
          <Button 
            onClick={handleSearch} 
            disabled={!query.trim() || isSearching}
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
