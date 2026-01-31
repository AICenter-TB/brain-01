import { useState, useRef, useEffect, useCallback } from 'react';
import { Search, Send, Bot, User, FileText, Loader2, Sparkles, BookOpen, Mic, MicOff, Download, FolderOpen, FilePlus, ChevronRight, Filter, X } from 'lucide-react';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Button } from '@/components/ui/button';
import { ScrollArea } from '@/components/ui/scroll-area';
import { Badge } from '@/components/ui/badge';
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from '@/components/ui/collapsible';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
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

interface ProjectCatalogEntry {
  name: string;
  client: string;
  documentCount: number;
  wordCount: number;
  documentTypes: string[];
}

interface CatalogStats {
  totalProjects: number;
  totalClients: number;
  totalDocuments: number;
  totalChunks: number;
  uniqueClients: string[];
}

export function BakeryKnowledgeSearch() {
  const [query, setQuery] = useState('');
  const [isSearching, setIsSearching] = useState(false);
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [isRecording, setIsRecording] = useState(false);
  const [isTranscribing, setIsTranscribing] = useState(false);
  const [expandedDocs, setExpandedDocs] = useState<Set<string>>(new Set());
  const [isGeneratingPdf, setIsGeneratingPdf] = useState(false);
  
  // ========================================
  // Novos estados para catálogo de projetos
  // ========================================
  const [projectCatalog, setProjectCatalog] = useState<ProjectCatalogEntry[]>([]);
  const [catalogStats, setCatalogStats] = useState<CatalogStats | null>(null);
  const [selectedProject, setSelectedProject] = useState<string | null>(null);
  const [isLoadingCatalog, setIsLoadingCatalog] = useState(false);
  const [showProjectSidebar, setShowProjectSidebar] = useState(true);
  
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

  // ========================================
  // Carregar catálogo de projetos ao iniciar
  // ========================================
  useEffect(() => {
    loadProjectCatalog();
  }, []);

  const loadProjectCatalog = async () => {
    setIsLoadingCatalog(true);
    try {
      const { data, error } = await supabase.functions.invoke('bakery-catalog', {
        body: {}
      });

      if (error) throw error;

      if (data?.success) {
        // Normalizar payload (algumas respostas podem vir em snake_case)
        const normalizedProjects: ProjectCatalogEntry[] = (data.projects || []).map((p: any) => ({
          name: p.name ?? p.project_name ?? 'Unknown',
          client: p.client ?? p.client_name ?? 'Unknown',
          documentCount: p.documentCount ?? p.document_count ?? 0,
          wordCount: p.wordCount ?? p.total_words ?? 0,
          documentTypes: p.documentTypes ?? p.document_types ?? [],
        }));

        setProjectCatalog(normalizedProjects);

        const s = data.stats || null;
        setCatalogStats(
          s
            ? {
                totalProjects: s.totalProjects ?? s.total_projects ?? 0,
                totalClients: s.totalClients ?? s.total_clients ?? 0,
                totalDocuments: s.totalDocuments ?? s.total_documents ?? 0,
                totalChunks: s.totalChunks ?? s.total_chunks ?? 0,
                uniqueClients: s.uniqueClients ?? s.unique_clients ?? [],
              }
            : null
        );
        console.log('[BakerySearch] Catálogo carregado:', {
          projects: normalizedProjects.length,
          stats: data.stats,
        });
      }
    } catch (error) {
      console.error('[BakerySearch] Erro ao carregar catálogo:', error);
      toast.error('Error loading project catalog');
    } finally {
      setIsLoadingCatalog(false);
    }
  };

  // ========================================
  // Detectar projeto mencionado na query
  // ========================================
  const detectProjectInQuery = (queryText: string): string | null => {
    if (!projectCatalog.length) return null;
    
    const lowerQuery = queryText.toLowerCase();
    
    for (const project of projectCatalog) {
      const projectName = project.name.toLowerCase();
      if (lowerQuery.includes(projectName)) {
        return project.name;
      }
    }
    return null;
  };

  // Agrupar resultados por documento quando a API não retorna agrupado
  const groupResultsByDocument = (results: SearchResult[]): GroupedDocument[] => {
    const groupedMap: Record<string, GroupedDocument> = {};
    
    for (const result of results) {
      const itemId = result.item_id;
      if (!groupedMap[itemId]) {
        groupedMap[itemId] = {
          item_id: itemId,
          document: result.document || {
            file_name: 'Unknown',
            file_ext: '',
            path_full: '',
            tipo_documento: 'general',
            escopo: '',
            cliente_guess: '',
            projeto_guess: '',
            tags: ''
          },
          chunks: [],
          totalRelevance: 0
        };
      }
      
      groupedMap[itemId].chunks.push({
        index: result.chunk_index || 0,
        text: result.text_chunk || '',
        similarity: result.similarity
      });
      groupedMap[itemId].totalRelevance += result.similarity || 0;
    }
    
    return Object.values(groupedMap).sort((a, b) => b.totalRelevance - a.totalRelevance);
  };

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
      // Detectar projeto automaticamente ou usar selecionado
      // ========================================
      const detectedProject = detectProjectInQuery(currentQuery);
      const activeProject = selectedProject || detectedProject;
      
      if (detectedProject && !selectedProject) {
        // Auto-selecionar projeto detectado
        setSelectedProject(detectedProject);
        console.log('[BakerySearch] Projeto detectado automaticamente:', detectedProject);
      }

      // ========================================
      // PASSO 1: Busca vetorial na base de conhecimento
      // ========================================
      const { data: searchData, error: searchError } = await supabase.functions.invoke('bakery-search', {
        body: { 
          query: currentQuery.trim(), 
          matchCount: 100, 
          includeGlobalStats: true,
          projectFilter: activeProject,  // NOVO: filtro de projeto
          clientFilter: null
        }
      });

      if (searchError) throw searchError;

      const results = searchData?.results || [];
      const documents = searchData?.documents || [];
      const stats = searchData?.stats || { totalChunks: 0, uniqueDocuments: 0 };
      const globalStats = searchData?.globalStats || catalogStats || null;

      console.log('[BakerySearch] Resultados:', { 
        results: results.length, 
        documents: documents.length,
        globalStats,
        activeProject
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

        // Agrupar resultados por documento se documents estiver vazio
        const documentsToSend = documents.length > 0 ? documents : groupResultsByDocument(results);

        // Chamar IA com documentos estruturados e estatísticas globais
        const { data: aiData, error: aiError } = await supabase.functions.invoke('bakery-chat', {
          body: {
            query: currentQuery,
            documents: documentsToSend.slice(0, 25),
            conversationHistory,
            resultsCount: results.length,
            globalStats,
            activeProject
          }
        });

        if (aiError) {
          console.error('[BakerySearch] Erro na IA:', aiError);
          // Fallback para resposta estruturada sem IA
          const fallbackContent = generateFallbackResponse(documents, stats, activeProject);
          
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
        const noResultsMessage = activeProject
          ? `No relevant results found for project "${activeProject}". Try a different search or select another project.`
          : 'No relevant results found. Try rephrasing your question or using different terms.';
        
        const assistantMessage: ChatMessage = {
          id: crypto.randomUUID(),
          role: 'assistant',
          content: noResultsMessage,
          timestamp: new Date(),
        };
        setMessages(prev => [...prev, assistantMessage]);
      }

    } catch (error) {
      console.error('[BakerySearch] Erro:', error);
      toast.error('Error searching knowledge base');
      
      const errorMessage: ChatMessage = {
        id: crypto.randomUUID(),
        role: 'assistant',
        content: 'Sorry, an error occurred while searching. Please try again.',
        timestamp: new Date(),
      };
      setMessages(prev => [...prev, errorMessage]);
    } finally {
      setIsSearching(false);
    }
  };

  // Gerar resposta estruturada quando IA não está disponível
  const generateFallbackResponse = (documents: GroupedDocument[], stats: any, activeProject?: string | null): string => {
    let response = activeProject
      ? `Found **${stats.totalChunks} fragments** in **${stats.uniqueDocuments} documents** for project "${activeProject}":\n\n`
      : `Found **${stats.totalChunks} fragments** in **${stats.uniqueDocuments} relevant documents**:\n\n`;
    
    documents.slice(0, 10).forEach((doc, idx) => {
      const info = doc.document;
      response += `### ${idx + 1}. ${info.file_name}\n`;
      response += `- **Type:** ${info.tipo_documento || 'General'}\n`;
      if (info.cliente_guess) response += `- **Client:** ${info.cliente_guess}\n`;
      if (info.projeto_guess) response += `- **Project:** ${info.projeto_guess}\n`;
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

  const handleProjectSelect = (projectName: string | null) => {
    setSelectedProject(projectName);
    // Não adicionar mensagem automática - o usuário pode começar a perguntar diretamente
  };

  const clearProjectFilter = () => {
    setSelectedProject(null);
    // Não adicionar mensagem automática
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
          toast.error('Error transcribing audio');
          setIsTranscribing(false);
        }
      };

      (window as any).__bakeryMediaRecorder = mediaRecorder;
      mediaRecorder.start(250);
      setIsRecording(true);
    } catch (error) {
      console.error('Recording error:', error);
      toast.error('Could not access microphone');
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
    <div className="flex w-full gap-4 h-[calc(100vh-200px)] min-h-[600px]">
      {/* ========================================
          Sidebar de Projetos
          ======================================== */}
      {showProjectSidebar && (
        <Card className="w-64 flex flex-col flex-shrink-0">
          <CardHeader className="pb-2">
            <CardTitle className="flex items-center justify-between text-sm">
              <span className="flex items-center gap-2">
                <FolderOpen className="h-4 w-4" />
                Projects
              </span>
              {isLoadingCatalog && <Loader2 className="h-3 w-3 animate-spin" />}
            </CardTitle>
          </CardHeader>
          
          <CardContent className="flex-1 flex flex-col gap-3 overflow-hidden p-3">
            {/* Filtro de projeto */}
            <div className="space-y-2">
              <Select
                value={selectedProject || 'all'}
                onValueChange={(value) => handleProjectSelect(value === 'all' ? null : value)}
              >
                <SelectTrigger className="h-8 text-xs">
                  <SelectValue placeholder="All projects" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">All Projects</SelectItem>
                  {projectCatalog.map((project) => (
                    <SelectItem key={project.name} value={project.name}>
                      {project.name} ({project.documentCount})
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
              
              {selectedProject && (
                <Button
                  variant="ghost"
                  size="sm"
                  className="w-full h-7 text-xs justify-start gap-2"
                  onClick={clearProjectFilter}
                >
                  <X className="h-3 w-3" />
                  Clear filter
                </Button>
              )}
            </div>

            {/* Lista de projetos */}
            <ScrollArea className="flex-1">
              <div className="space-y-1">
                {projectCatalog.map((project) => (
                  <button
                    key={project.name}
                    onClick={() => handleProjectSelect(project.name)}
                    className={`w-full text-left p-2 rounded-md text-xs transition-colors ${
                      selectedProject === project.name
                        ? 'bg-primary/10 text-primary font-medium'
                        : 'hover:bg-muted text-muted-foreground'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2 min-w-0">
                      <span className="truncate flex-1 min-w-0">{project.name}</span>
                      <Badge variant="secondary" className="text-[10px] px-1.5 py-0 flex-shrink-0 min-w-[28px] text-center">
                        {project.documentCount}
                      </Badge>
                    </div>
                    {project.client && project.client !== project.name && (
                      <div className="text-[10px] text-muted-foreground/70 truncate mt-0.5">
                        {project.client}
                      </div>
                    )}
                  </button>
                ))}
              </div>
            </ScrollArea>

            {/* Estatísticas */}
            {catalogStats && (
              <div className="pt-2 border-t border-border space-y-1 text-[10px] text-muted-foreground">
                <div className="flex justify-between">
                  <span>Documents:</span>
                  <span className="font-medium">{catalogStats.totalDocuments.toLocaleString()}</span>
                </div>
                <div className="flex justify-between">
                  <span>Projects:</span>
                  <span className="font-medium">{catalogStats.totalProjects}</span>
                </div>
                <div className="flex justify-between">
                  <span>Clients:</span>
                  <span className="font-medium">{catalogStats.totalClients}</span>
                </div>
              </div>
            )}
          </CardContent>
        </Card>
      )}

      {/* ========================================
          Área Principal do Chat
          ======================================== */}
      <Card className="flex-1 flex flex-col">
        <CardHeader className="pb-3">
          <div className="flex items-center justify-between">
            <CardTitle className="flex items-center gap-2">
              <BookOpen className="h-5 w-5 text-primary" />
              Knowledge Base Search
              <Badge variant="secondary" className="ml-2">The Bakery RAG</Badge>
            </CardTitle>
            
            <div className="flex items-center gap-2">
              {selectedProject && (
                <Badge variant="default" className="gap-1">
                  <Filter className="h-3 w-3" />
                  {selectedProject}
                  <button 
                    onClick={clearProjectFilter}
                    className="ml-1 hover:bg-primary-foreground/20 rounded-full"
                  >
                    <X className="h-3 w-3" />
                  </button>
                </Badge>
              )}
              
              <Button
                variant="ghost"
                size="icon"
                className="h-8 w-8"
                onClick={() => setShowProjectSidebar(!showProjectSidebar)}
              >
                <ChevronRight className={`h-4 w-4 transition-transform ${showProjectSidebar ? 'rotate-180' : ''}`} />
              </Button>
            </div>
          </div>
        </CardHeader>
        
        <CardContent className="flex-1 flex flex-col gap-4 overflow-hidden">
          {/* Chat Messages */}
           <ScrollArea className="flex-1 pr-4" ref={scrollAreaRef}>
            <div className="space-y-4">
              {messages.length === 0 ? (
                 <div className="flex flex-col items-center justify-center h-full min-h-[520px] text-center text-muted-foreground">
                  <Sparkles className="h-12 w-12 mb-4 opacity-50" />
                  <p className="text-lg font-medium">The Bakery Knowledge Base</p>
                  <p className="text-sm mt-2 max-w-md">
                    Search documents, templates, methodologies and accumulated knowledge.
                    Use natural language to find what you need.
                  </p>
                  
                  {catalogStats && (
                    <div className="mt-4 p-3 bg-muted/50 rounded-lg text-xs">
                      <div className="flex gap-4">
                        <span><strong>{catalogStats.totalDocuments.toLocaleString()}</strong> documents</span>
                        <span><strong>{catalogStats.totalProjects}</strong> projects</span>
                        <span><strong>{catalogStats.totalClients}</strong> clients</span>
                      </div>
                    </div>
                  )}
                  
                  <div className="flex flex-wrap gap-2 mt-4 justify-center">
                    <Badge variant="outline" className="cursor-pointer hover:bg-primary/10" onClick={() => setQuery('List all available projects')}>
                      List projects
                    </Badge>
                    <Badge variant="outline" className="cursor-pointer hover:bg-primary/10" onClick={() => setQuery('What templates do we have?')}>
                      Templates
                    </Badge>
                    <Badge variant="outline" className="cursor-pointer hover:bg-primary/10" onClick={() => setQuery('Summary of methodologies')}>
                      Methodologies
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
                      {selectedProject 
                        ? `Searching in ${selectedProject}...` 
                        : 'Searching and analyzing documents...'}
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
                placeholder={selectedProject 
                  ? `Ask about ${selectedProject}...` 
                  : 'Ask about projects, documents, methodologies...'}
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
                title={isRecording ? "Stop recording" : "Voice input"}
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
    </div>
  );
}
