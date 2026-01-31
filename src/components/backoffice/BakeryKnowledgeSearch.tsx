import { useState, useRef, useEffect, useCallback } from 'react';
import { Search, Send, Bot, User, FileText, Loader2, Sparkles, BookOpen, Mic, MicOff, Download, FolderOpen, FilePlus } from 'lucide-react';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Button } from '@/components/ui/button';
import { ScrollArea } from '@/components/ui/scroll-area';
import { Badge } from '@/components/ui/badge';
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from '@/components/ui/collapsible';
import { supabase } from '@/integrations/supabase/client';
import { toast } from 'sonner';
import { PDFGenerator } from '@/lib/utils/pdfGenerator';
interface DocumentInfo {
  file_name: string;
  file_ext: string;
  path_full: string;
  path_hierarchy?: string[];
  tipo_documento: string;
  escopo: string;
  cliente_guess: string;
  projeto_guess: string;
  tags: string;
  is_template?: boolean;
}

interface SearchResult {
  id: string;
  item_id: string;
  chunk_index?: number;
  text_chunk?: string;
  similarity?: number;
  document?: DocumentInfo;
}

interface GroupedDocument {
  item_id: string;
  document: DocumentInfo;
  chunks: Array<{
    index: number;
    text: string;
    similarity?: number;
  }>;
  totalRelevance: number;
}

interface ChatMessage {
  id: string;
  role: 'user' | 'assistant';
  content: string;
  results?: SearchResult[];
  documents?: GroupedDocument[];
  stats?: {
    totalChunks: number;
    uniqueDocuments: number;
  };
  timestamp: Date;
}

export function BakeryKnowledgeSearch() {
  const [query, setQuery] = useState('');
  const [isSearching, setIsSearching] = useState(false);
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [isRecording, setIsRecording] = useState(false);
  const [isTranscribing, setIsTranscribing] = useState(false);
  const [expandedDocs, setExpandedDocs] = useState<Set<string>>(new Set());
  const [isGeneratingPdf, setIsGeneratingPdf] = useState(false);
  const scrollAreaRef = useRef<HTMLDivElement>(null);
  const messagesEndRef = useRef<HTMLDivElement>(null);

  // Scroll to bottom function
  const scrollToBottom = useCallback(() => {
    if (messagesEndRef.current) {
      messagesEndRef.current.scrollIntoView({ behavior: 'smooth' });
    }
  }, []);

  // Auto scroll to bottom on new messages
  useEffect(() => {
    scrollToBottom();
  }, [messages, scrollToBottom]);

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
      // ========================================
      // PASSO 1: Busca vetorial na base de conhecimento
      // ========================================
      const { data: searchData, error: searchError } = await supabase.functions.invoke('bakery-search', {
        body: { query: currentQuery.trim(), matchCount: 100, includeGlobalStats: true }
      });

      if (searchError) throw searchError;

      const results = searchData?.results || [];
      const documents = searchData?.documents || [];
      const stats = searchData?.stats || { totalChunks: 0, uniqueDocuments: 0 };
      const globalStats = searchData?.globalStats || null;

      console.log('[BakerySearch] Resultados:', { 
        results: results.length, 
        documents: documents.length,
        globalStats 
      });

      // ========================================
      // PASSO 2: Gerar resposta com IA usando contexto estruturado
      // ========================================
      if (results.length > 0) {
        // Construir histórico conversacional
        const conversationHistory = messages.slice(-6).map(msg => ({
          role: msg.role,
          content: msg.content.slice(0, 500)
        }));

        // Chamar IA com documentos estruturados e estatísticas globais
        const { data: aiData, error: aiError } = await supabase.functions.invoke('bakery-chat', {
          body: {
            query: currentQuery,
            documents: documents.slice(0, 25), // Top 25 documentos mais relevantes
            conversationHistory,
            resultsCount: results.length,
            globalStats
          }
        });

        if (aiError) {
          console.error('[BakerySearch] Erro na IA:', aiError);
          // Fallback para resposta estruturada sem IA
          const fallbackContent = generateFallbackResponse(documents, stats);
          
          const assistantMessage: ChatMessage = {
            id: crypto.randomUUID(),
            role: 'assistant',
            content: fallbackContent,
            results,
            documents,
            stats,
            timestamp: new Date(),
          };
          setMessages(prev => [...prev, assistantMessage]);
        } else {
          const aiResponse = aiData?.response || 'Não foi possível gerar uma resposta.';
          
          const assistantMessage: ChatMessage = {
            id: crypto.randomUUID(),
            role: 'assistant',
            content: aiResponse,
            results,
            documents,
            stats,
            timestamp: new Date(),
          };
          setMessages(prev => [...prev, assistantMessage]);
        }
      } else {
        // Nenhum resultado encontrado
        const assistantMessage: ChatMessage = {
          id: crypto.randomUUID(),
          role: 'assistant',
          content: 'Não encontrei resultados relevantes para sua busca. Tente reformular a pergunta ou usar termos diferentes.',
          timestamp: new Date(),
        };
        setMessages(prev => [...prev, assistantMessage]);
      }

    } catch (error) {
      console.error('[BakerySearch] Erro:', error);
      toast.error('Erro ao buscar na base de conhecimento');
      
      const errorMessage: ChatMessage = {
        id: crypto.randomUUID(),
        role: 'assistant',
        content: 'Desculpe, ocorreu um erro ao buscar na base de conhecimento. Por favor, tente novamente.',
        timestamp: new Date(),
      };
      setMessages(prev => [...prev, errorMessage]);
    } finally {
      setIsSearching(false);
    }
  };

  // Gerar resposta estruturada quando IA não está disponível
  const generateFallbackResponse = (documents: GroupedDocument[], stats: any): string => {
    let response = `Encontrei **${stats.totalChunks} fragmentos** em **${stats.uniqueDocuments} documentos** relevantes:\n\n`;
    
    documents.slice(0, 10).forEach((doc, idx) => {
      const info = doc.document;
      response += `### ${idx + 1}. ${info.file_name}\n`;
      response += `- **Tipo:** ${info.tipo_documento || 'Geral'}\n`;
      if (info.cliente_guess) response += `- **Cliente:** ${info.cliente_guess}\n`;
      if (info.projeto_guess) response += `- **Projeto:** ${info.projeto_guess}\n`;
      response += '\n';
    });
    
    return response;
  };

  const handleKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault();
      handleSearch();
    }
  };

  const toggleDocExpand = (itemId: string) => {
    setExpandedDocs(prev => {
      const next = new Set(prev);
      if (next.has(itemId)) {
        next.delete(itemId);
      } else {
        next.add(itemId);
      }
      return next;
    });
  };

  const downloadAsMarkdown = (content: string) => {
    const blob = new Blob([content], { type: 'text/markdown' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `bakery-response-${new Date().toISOString().slice(0, 10)}.md`;
    a.click();
    URL.revokeObjectURL(url);
    toast.success('Markdown downloaded');
  };

  const generatePdf = async (content: string, title?: string) => {
    setIsGeneratingPdf(true);
    try {
      const pdfTitle = title || `Bakery Knowledge - ${new Date().toLocaleDateString('pt-BR')}`;
      const generator = new PDFGenerator();
      generator.generate({
        title: pdfTitle,
        agentName: 'The Bakery Knowledge Base',
        date: new Date().toLocaleDateString('pt-BR'),
        content: content
      });
      
      generator.save(`bakery-response-${new Date().toISOString().slice(0, 10)}.pdf`);
      toast.success('PDF generated successfully');
    } catch (error) {
      console.error('Error generating PDF:', error);
      toast.error('Failed to generate PDF');
    } finally {
      setIsGeneratingPdf(false);
    }
  };

  // ========================================
  // Gravação de Áudio
  // ========================================
  const startRecording = async () => {
    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        audio: { sampleRate: 16000, channelCount: 1, echoCancellation: true, noiseSuppression: true }
      });

      const mediaRecorder = new MediaRecorder(stream, { mimeType: 'audio/webm' });
      const chunks: Blob[] = [];

      mediaRecorder.ondataavailable = (event) => {
        if (event.data.size > 0) chunks.push(event.data);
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
            if (data.text?.trim()) {
              setQuery(prev => prev ? `${prev} ${data.text}` : data.text);
            }
            setIsTranscribing(false);
          };
          reader.readAsDataURL(audioBlob);
        } catch (error) {
          console.error('Transcription error:', error);
          toast.error('Erro ao transcrever áudio');
          setIsTranscribing(false);
        }
      };

      (window as any).__bakeryMediaRecorder = mediaRecorder;
      mediaRecorder.start(250);
      setIsRecording(true);
    } catch (error) {
      console.error('Recording error:', error);
      toast.error('Não foi possível acessar o microfone');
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
    if (isRecording) stopRecording();
    else startRecording();
  };

  // ========================================
  // Renderização de Markdown Simples
  // ========================================
  const renderMarkdown = (text: string) => {
    // Processar markdown básico
    return text
      .split('\n')
      .map((line, i) => {
        // Headers
        if (line.startsWith('### ')) {
          return <h4 key={i} className="font-semibold text-base mt-3 mb-1">{line.slice(4)}</h4>;
        }
        if (line.startsWith('## ')) {
          return <h3 key={i} className="font-semibold text-lg mt-4 mb-2">{line.slice(3)}</h3>;
        }
        if (line.startsWith('# ')) {
          return <h2 key={i} className="font-bold text-xl mt-4 mb-2">{line.slice(2)}</h2>;
        }
        // Blockquotes
        if (line.startsWith('> ')) {
          return <blockquote key={i} className="border-l-2 border-primary/50 pl-3 italic text-muted-foreground my-2">{line.slice(2)}</blockquote>;
        }
        // List items
        if (line.startsWith('- ')) {
          const content = line.slice(2);
          return <li key={i} className="ml-4 list-disc">{renderInlineMarkdown(content)}</li>;
        }
        // Horizontal rule
        if (line === '---') {
          return <hr key={i} className="my-3 border-border" />;
        }
        // Empty line
        if (!line.trim()) {
          return <div key={i} className="h-2" />;
        }
        // Regular paragraph
        return <p key={i} className="my-1">{renderInlineMarkdown(line)}</p>;
      });
  };

  const renderInlineMarkdown = (text: string) => {
    // Bold **text**
    const parts = text.split(/(\*\*[^*]+\*\*)/g);
    return parts.map((part, i) => {
      if (part.startsWith('**') && part.endsWith('**')) {
        return <strong key={i}>{part.slice(2, -2)}</strong>;
      }
      // Italic *text*
      if (part.startsWith('*') && part.endsWith('*') && part.length > 2) {
        return <em key={i}>{part.slice(1, -1)}</em>;
      }
      return part;
    });
  };

  return (
    <Card className="h-[700px] flex flex-col">
      <CardHeader className="pb-3">
        <CardTitle className="flex items-center gap-2">
          <BookOpen className="h-5 w-5 text-primary" />
          Knowledge Base Search
          <Badge variant="secondary" className="ml-2">The Bakery RAG</Badge>
        </CardTitle>
      </CardHeader>
      
      <CardContent className="flex-1 flex flex-col gap-4 overflow-hidden">
        {/* Chat Messages */}
        <ScrollArea className="flex-1 pr-4" ref={scrollAreaRef}>
          <div className="space-y-4">
            {messages.length === 0 ? (
              <div className="flex flex-col items-center justify-center h-[400px] text-center text-muted-foreground">
                <Sparkles className="h-12 w-12 mb-4 opacity-50" />
                <p className="text-lg font-medium">The Bakery Knowledge Base</p>
                <p className="text-sm mt-2 max-w-md">
                  Pesquise documentos, templates, metodologias e conhecimento acumulado.
                  Use linguagem natural para encontrar o que precisa.
                </p>
                <div className="flex flex-wrap gap-2 mt-4 justify-center">
                  <Badge variant="outline" className="cursor-pointer hover:bg-primary/10" onClick={() => setQuery('Liste todos os projetos disponíveis')}>
                    Listar projetos
                  </Badge>
                  <Badge variant="outline" className="cursor-pointer hover:bg-primary/10" onClick={() => setQuery('Quais templates temos?')}>
                    Templates
                  </Badge>
                  <Badge variant="outline" className="cursor-pointer hover:bg-primary/10" onClick={() => setQuery('Resumo das metodologias')}>
                    Metodologias
                  </Badge>
                </div>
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
                    className={`max-w-[85%] rounded-lg px-4 py-3 ${
                      message.role === 'user'
                        ? 'bg-primary text-primary-foreground'
                        : 'bg-muted'
                    }`}
                  >
                    <div className="text-sm prose prose-sm dark:prose-invert max-w-none">
                      {message.role === 'assistant' ? renderMarkdown(message.content) : message.content}
                    </div>
                    
                    {/* Documents Found Section */}
                    {message.documents && message.documents.length > 0 && (
                      <Collapsible className="mt-3 pt-3 border-t border-border/50">
                        <CollapsibleTrigger className="flex items-center gap-2 text-xs text-muted-foreground hover:text-foreground transition-colors">
                          <FolderOpen className="h-3 w-3" />
                          <span className="font-medium">
                            {message.stats?.uniqueDocuments || message.documents.length} documents found
                          </span>
                        </CollapsibleTrigger>
                        <CollapsibleContent className="mt-2 space-y-1">
                          {message.documents.slice(0, 20).map((doc, idx) => (
                            <div 
                              key={doc.item_id || idx} 
                              className="flex items-center gap-2 p-1.5 rounded hover:bg-background/50 cursor-pointer text-xs"
                              title={doc.document?.path_full}
                            >
                              <FileText className="h-3 w-3 text-muted-foreground flex-shrink-0" />
                              <span className="truncate flex-1">{doc.document?.file_name || 'Unknown'}</span>
                              {doc.document?.cliente_guess && (
                                <Badge variant="outline" className="text-[10px] py-0">
                                  {doc.document.cliente_guess}
                                </Badge>
                              )}
                            </div>
                          ))}
                          {(message.documents.length > 20) && (
                            <p className="text-xs text-muted-foreground pl-5">
                              +{message.documents.length - 20} more documents
                            </p>
                          )}
                        </CollapsibleContent>
                      </Collapsible>
                    )}

                    {/* Download Buttons */}
                    {message.role === 'assistant' && message.content.length > 100 && (
                      <div className="mt-2 pt-2 border-t border-border/30 flex gap-2">
                        <Button
                          variant="ghost"
                          size="sm"
                          className="h-6 text-xs gap-1"
                          onClick={() => downloadAsMarkdown(message.content)}
                        >
                          <Download className="h-3 w-3" />
                          .md
                        </Button>
                        <Button
                          variant="ghost"
                          size="sm"
                          className="h-6 text-xs gap-1"
                          onClick={() => generatePdf(message.content)}
                          disabled={isGeneratingPdf}
                        >
                          {isGeneratingPdf ? (
                            <Loader2 className="h-3 w-3 animate-spin" />
                          ) : (
                            <FilePlus className="h-3 w-3" />
                          )}
                          PDF
                        </Button>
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
                    Buscando e analisando documentos...
                  </div>
                </div>
              </div>
            )}
            {/* Scroll anchor */}
            <div ref={messagesEndRef} />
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
              placeholder="Pergunte sobre projetos, documentos, metodologias..."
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
              title={isRecording ? "Parar gravação" : "Entrada de voz"}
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
