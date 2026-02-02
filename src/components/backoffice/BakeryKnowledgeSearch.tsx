import { useState, useRef, useEffect, useCallback } from 'react';
import { 
  Search, 
  Send, 
  FileText, 
  Loader2, 
  Mic, 
  MicOff, 
  Download, 
  FolderKanban, 
  ChevronLeft, 
  ChevronRight, 
  X, 
  LayoutDashboard,
  Briefcase,
  User,
  Settings,
  FolderOpen,
  Users
} from 'lucide-react';
import { Textarea } from '@/components/ui/textarea';
import { Button } from '@/components/ui/button';
import { ScrollArea } from '@/components/ui/scroll-area';
import { Badge } from '@/components/ui/badge';
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from '@/components/ui/collapsible';
import { supabase } from '@/integrations/supabase/client';
import { toast } from 'sonner';
import { PDFGenerator } from '@/lib/utils/pdfGenerator';
import { detectProjectMention } from './bakery/intent';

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

// Removed - using intelligent router instead of manual intent parsing

function toCsvRows(items: Array<{ file_name: string; tipo_documento?: string; created_at?: string }>): string {
  const header = ['file_name', 'tipo_documento', 'created_at'];
  const escape = (v: unknown) => {
    const s = String(v ?? '');
    const needsQuotes = /[\n\r,\"]/g.test(s);
    const safe = s.replace(/\"/g, '""');
    return needsQuotes ? `"${safe}"` : safe;
  };

  const lines = [header.join(',')];
  for (const it of items) {
    lines.push([
      escape(it.file_name),
      escape(it.tipo_documento ?? ''),
      escape(it.created_at ?? ''),
    ].join(','));
  }
  return lines.join('\n');
}

export function BakeryKnowledgeSearch() {
  const [query, setQuery] = useState('');
  const [isSearching, setIsSearching] = useState(false);
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [isRecording, setIsRecording] = useState(false);
  const [isTranscribing, setIsTranscribing] = useState(false);
  const [isGeneratingPdf, setIsGeneratingPdf] = useState(false);

  // Context for follow-up requests ("format it", "summarize it", "summarize them")
  const [lastOpenedDocument, setLastOpenedDocument] = useState<GroupedDocument | null>(null);
  // Context for list follow-ups ("summarize the first two", "summarize them all")
  const [lastListedDocuments, setLastListedDocuments] = useState<Array<{ file_name: string; tipo_documento?: string }>>([]);
  
  const [projectCatalog, setProjectCatalog] = useState<ProjectCatalogEntry[]>([]);
  const [catalogStats, setCatalogStats] = useState<CatalogStats | null>(null);
  const [selectedProject, setSelectedProject] = useState<string | null>(null);
  const [isLoadingCatalog, setIsLoadingCatalog] = useState(false);
  const [showProjectSidebar, setShowProjectSidebar] = useState(true);
  const [guidedFlowState, setGuidedFlowState] = useState<string | null>(null);
  
  const scrollAreaRef = useRef<HTMLDivElement>(null);
  const messagesEndRef = useRef<HTMLDivElement>(null);

  const scrollToBottom = useCallback(() => {
    if (messagesEndRef.current) {
      messagesEndRef.current.scrollIntoView({ behavior: 'smooth' });
    }
  }, []);

  useEffect(() => {
    scrollToBottom();
  }, [messages, scrollToBottom]);

  useEffect(() => {
    loadProjectCatalog();
  }, []);

  const loadProjectCatalog = async () => {
    setIsLoadingCatalog(true);
    try {
      // 1) Tentar usar cache local (preload feito pelo Backoffice)
      const cached = sessionStorage.getItem('bakery_catalog_cache_v1');
      if (cached) {
        try {
          const parsed = JSON.parse(cached);
          const data = parsed?.data;
          if (data?.success) {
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
                    totalProjects: s.totalProjects ?? s.total_projects ?? normalizedProjects.length ?? 0,
                    totalClients: s.totalClients ?? s.total_clients ?? 0,
                    totalDocuments: s.totalDocuments ?? s.total_documents ?? 0,
                    totalChunks: s.totalChunks ?? s.total_chunks ?? 0,
                    uniqueClients: s.uniqueClients ?? s.unique_clients ?? [],
                  }
                : null
            );
          }
        } catch {
          // ignore cache parse
        }
      }

      // 2) Buscar versão mais atual (e atualizar cache)
      const { data, error } = await supabase.functions.invoke('bakery-catalog', {
        body: {}
      });

      if (error) throw error;

      if (data?.success) {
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
                totalProjects: s.totalProjects ?? s.total_projects ?? normalizedProjects.length ?? 0,
                totalClients: s.totalClients ?? s.total_clients ?? 0,
                totalDocuments: s.totalDocuments ?? s.total_documents ?? 0,
                totalChunks: s.totalChunks ?? s.total_chunks ?? 0,
                uniqueClients: s.uniqueClients ?? s.unique_clients ?? [],
              }
            : null
        );
        console.log('[BakerySearch] Catalog loaded:', {
          projects: normalizedProjects.length,
          stats: data.stats,
        });

        sessionStorage.setItem('bakery_catalog_cache_v1', JSON.stringify({
          data,
          cachedAt: new Date().toISOString(),
        }));
      }
    } catch (error) {
      console.error('[BakerySearch] Catalog error:', error);
      toast.error('Error loading project catalog');
    } finally {
      setIsLoadingCatalog(false);
    }
  };

  const detectProjectInQuery = useCallback((queryText: string): string | null => {
    if (!projectCatalog.length) return null;
    return detectProjectMention(queryText, projectCatalog.map(p => p.name));
  }, [projectCatalog]);

  const getSelectedProjectData = (): ProjectCatalogEntry | null => {
    if (!selectedProject) return null;
    return projectCatalog.find(p => p.name === selectedProject) || null;
  };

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
      // Build conversation history for context
      const conversationHistory = messages.slice(-6).map(msg => ({
        role: msg.role,
        content: msg.content.slice(0, 800)
      }));

      // Detect project in query
      const detectedProject = detectProjectInQuery(currentQuery);
      const activeProject = selectedProject || detectedProject;
      
      // Update selected project if detected
      if (detectedProject && !selectedProject) {
        setSelectedProject(detectedProject);
      }

      // Build enhanced stats for context
      const projectData = activeProject 
        ? projectCatalog.find(p => p.name === activeProject) 
        : null;

      const enhancedGlobalStats = {
        totalDocuments: catalogStats?.totalDocuments || 0,
        totalProjects: projectCatalog.length,
        uniqueClients: catalogStats?.uniqueClients || [],
        selectedProjectStats: projectData ? {
          name: projectData.name,
          documentCount: projectData.documentCount,
          wordCount: projectData.wordCount,
          client: projectData.client,
          documentTypes: projectData.documentTypes
        } : null
      };

      console.log('[BakerySearch] Sending to intelligent router:', { 
        query: currentQuery.slice(0, 100),
        activeProject,
        historyLength: conversationHistory.length
      });

      // Use the new intelligent router - it handles everything!
      const { data, error } = await supabase.functions.invoke('bakery-intelligent-router', {
        body: {
          query: currentQuery,
          conversationHistory,
          activeProject,
          globalStats: enhancedGlobalStats
        }
      });

      if (error) throw error;

      console.log('[BakerySearch] Router response:', {
        success: data?.success,
        intent: data?.intent,
        confidence: data?.confidence,
        actionExecuted: data?.actionExecuted
      });

      // Handle document listing for follow-up context
      if (data?.actionExecuted === 'list_documents' && data?.actionSuccess) {
        // If listing was successful, we could parse document names from response
        // But the router already returns a natural language response
      }

      // Create assistant message with the AI response
      const assistantMessage: ChatMessage = {
        id: crypto.randomUUID(),
        role: 'assistant',
        content: data?.response || 'Desculpe, não consegui processar sua solicitação.',
        stats: {
          totalChunks: 0,
          uniqueDocuments: 0
        },
        timestamp: new Date(),
      };

      setMessages(prev => [...prev, assistantMessage]);

    } catch (error) {
      console.error('[BakerySearch] Error:', error);
      
      // Fallback to old bakery-chat if intelligent router fails
      try {
        const { data: fallbackData, error: fallbackError } = await supabase.functions.invoke('bakery-chat', {
          body: {
            query: currentQuery,
            documents: [],
            conversationHistory: messages.slice(-6).map(msg => ({
              role: msg.role,
              content: msg.content.slice(0, 500)
            })),
            resultsCount: 0,
            globalStats: catalogStats,
            activeProject: selectedProject
          }
        });

        if (!fallbackError && fallbackData?.response) {
          const assistantMessage: ChatMessage = {
            id: crypto.randomUUID(),
            role: 'assistant',
            content: fallbackData.response,
            timestamp: new Date(),
          };
          setMessages(prev => [...prev, assistantMessage]);
          return;
        }
      } catch (fallbackErr) {
        console.error('[BakerySearch] Fallback also failed:', fallbackErr);
      }
      
      toast.error('Erro ao buscar na base de conhecimento');
      
      const errorMessage: ChatMessage = {
        id: crypto.randomUUID(),
        role: 'assistant',
        content: 'Desculpe, ocorreu um erro ao processar sua solicitação. Por favor, tente novamente.',
        timestamp: new Date(),
      };
      setMessages(prev => [...prev, errorMessage]);
    } finally {
      setIsSearching(false);
    }
  };

  const generateFallbackResponse = (
    documents: GroupedDocument[], 
    stats: any, 
    activeProject?: string | null,
    projectData?: ProjectCatalogEntry | null
  ): string => {
    let response = '';
    
    if (activeProject && projectData) {
      response = `**Project "${activeProject}"** has **${projectData.documentCount} documents** in total.\n\n`;
      response += `Found **${stats.totalChunks} relevant fragments** in **${stats.uniqueDocuments} documents**:\n\n`;
    } else {
      response = `Found **${stats.totalChunks} fragments** in **${stats.uniqueDocuments} relevant documents**:\n\n`;
    }
    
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

  const handleProjectSelect = (projectName: string | null) => {
    setSelectedProject(projectName);
  };

  const clearProjectFilter = () => {
    setSelectedProject(null);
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

  const renderMarkdown = (text: string) => {
    return text.split('\n').map((line, i) => {
      if (line.startsWith('### ')) {
        return <h4 key={i} className="font-semibold text-sm mt-3 mb-1 text-foreground">{line.slice(4)}</h4>;
      }
      if (line.startsWith('## ')) {
        return <h3 key={i} className="font-semibold text-base mt-4 mb-2 text-foreground">{line.slice(3)}</h3>;
      }
      if (line.startsWith('# ')) {
        return <h2 key={i} className="font-bold text-lg mt-4 mb-2 text-foreground">{line.slice(2)}</h2>;
      }
      if (line.startsWith('> ')) {
        return <blockquote key={i} className="border-l-2 border-primary/50 pl-3 italic text-muted-foreground my-2 text-sm">{line.slice(2)}</blockquote>;
      }
      if (line.startsWith('- ')) {
        const content = line.slice(2);
        return <li key={i} className="ml-4 list-disc text-sm">{renderInlineMarkdown(content)}</li>;
      }
      if (line === '---') {
        return <hr key={i} className="my-3 border-border/50" />;
      }
      if (!line.trim()) {
        return <div key={i} className="h-1.5" />;
      }
      return <p key={i} className="my-1 text-sm">{renderInlineMarkdown(line)}</p>;
    });
  };

  const renderInlineMarkdown = (text: string) => {
    const parts = text.split(/(\*\*[^*]+\*\*)/g);
    return parts.map((part, i) => {
      if (part.startsWith('**') && part.endsWith('**')) {
        return <strong key={i} className="font-semibold text-foreground">{part.slice(2, -2)}</strong>;
      }
      if (part.startsWith('*') && part.endsWith('*') && part.length > 2) {
        return <em key={i}>{part.slice(1, -1)}</em>;
      }
      return part;
    });
  };

  const selectedProjectData = getSelectedProjectData();

  return (
    <div className="flex w-full h-[calc(100vh-160px)] min-h-[500px]">
      {/* Sidebar - Projects List */}
      <div 
        className={`transition-all duration-300 ease-in-out flex-shrink-0 ${
          showProjectSidebar ? 'w-80' : 'w-0'
        } overflow-hidden`}
      >
        <div className="w-80 h-full flex flex-col bg-card border-r border-border">
          {/* Sidebar Header */}
          <div className="p-4 border-b border-border">
            <div className="flex items-center gap-3">
              <div className="h-9 w-9 rounded-lg bg-primary/10 flex items-center justify-center">
                <FolderKanban className="h-5 w-5 text-primary" />
              </div>
              <div>
                <h3 className="font-semibold text-sm text-foreground">Projects</h3>
                <p className="text-xs text-muted-foreground">
                  {isLoadingCatalog ? 'Loading...' : `${projectCatalog.length} available`}
                </p>
              </div>
            </div>
          </div>

          {/* Stats */}
          {catalogStats && (
            <div className="p-4 grid grid-cols-2 gap-3 border-b border-border">
              <div className="bg-muted/50 rounded-lg p-3 text-center">
                <div className="text-xl font-bold text-primary">{catalogStats.totalDocuments.toLocaleString()}</div>
                <div className="text-xs text-muted-foreground">Documents</div>
              </div>
              <div className="bg-muted/50 rounded-lg p-3 text-center">
                <div className="text-xl font-bold text-primary">{catalogStats.totalProjects}</div>
                <div className="text-xs text-muted-foreground">Projects</div>
              </div>
            </div>
          )}

          {/* Active Filter */}
          {selectedProject && selectedProjectData && (
            <div className="p-4 border-b border-border">
              <div className="bg-primary/10 border border-primary/20 rounded-lg p-3">
                <div className="flex items-center justify-between mb-2">
                  <span className="text-xs font-medium text-primary">Active Filter</span>
                  <Button
                    variant="ghost"
                    size="icon"
                    className="h-5 w-5 hover:bg-primary/20"
                    onClick={clearProjectFilter}
                  >
                    <X className="h-3 w-3" />
                  </Button>
                </div>
                <div className="font-semibold text-sm text-foreground truncate">{selectedProject}</div>
                <div className="flex items-center gap-4 mt-2 text-xs text-muted-foreground">
                  <span className="flex items-center gap-1">
                    <FileText className="h-3 w-3" />
                    {selectedProjectData.documentCount} docs
                  </span>
                  <span className="flex items-center gap-1">
                    <Settings className="h-3 w-3" />
                    {Math.round(selectedProjectData.wordCount / 1000)}k words
                  </span>
                </div>
              </div>
            </div>
          )}

          {/* Project List */}
          <ScrollArea className="flex-1">
            <div className="p-2 space-y-1">
              {projectCatalog.map((project) => (
                <button
                  key={project.name}
                  onClick={() => handleProjectSelect(project.name)}
                  className={`w-full text-left px-3 py-2.5 rounded-lg text-sm transition-all duration-200 group ${
                    selectedProject === project.name
                      ? 'bg-primary text-primary-foreground'
                      : 'hover:bg-muted text-foreground'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-medium truncate flex-1">{project.name}</span>
                    <Badge 
                      variant="secondary"
                      className={`text-xs px-2 py-0.5 ${
                        selectedProject === project.name 
                          ? 'bg-primary-foreground/20 text-primary-foreground' 
                          : 'bg-muted text-muted-foreground'
                      }`}
                    >
                      {project.documentCount}
                    </Badge>
                  </div>
                  {project.client && project.client !== project.name && (
                    <div className={`text-xs mt-0.5 truncate ${
                      selectedProject === project.name ? 'text-primary-foreground/70' : 'text-muted-foreground'
                    }`}>
                      {project.client}
                    </div>
                  )}
                </button>
              ))}
            </div>
          </ScrollArea>
        </div>
      </div>

      {/* Toggle Sidebar Button */}
      <button
        onClick={() => setShowProjectSidebar(!showProjectSidebar)}
        className="flex-shrink-0 w-6 flex items-center justify-center hover:bg-muted transition-colors border-r border-border bg-card"
      >
        {showProjectSidebar ? (
          <ChevronLeft className="h-4 w-4 text-muted-foreground" />
        ) : (
          <ChevronRight className="h-4 w-4 text-muted-foreground" />
        )}
      </button>

      {/* Main Chat Area - Full Width */}
      <div className="flex-1 flex flex-col bg-background overflow-hidden">
        {/* Chat Header */}
        <div className="px-6 py-4 border-b border-border bg-card">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-3">
              <div className="h-10 w-10 rounded-lg bg-primary/10 flex items-center justify-center">
                <Briefcase className="h-5 w-5 text-primary" />
              </div>
              <div>
                <h2 className="font-semibold text-foreground">Knowledge Base</h2>
                <p className="text-xs text-muted-foreground">The Bakery RAG System</p>
              </div>
            </div>
            
            {selectedProject && (
              <Badge 
                variant="outline" 
                className="gap-1.5 px-3 py-1.5 bg-primary/5 border-primary/20 text-primary"
              >
                <FolderKanban className="h-3 w-3" />
                {selectedProject}
                <button 
                  onClick={clearProjectFilter}
                  className="ml-1 hover:bg-primary/20 rounded-full p-0.5"
                >
                  <X className="h-3 w-3" />
                </button>
              </Badge>
            )}
          </div>
        </div>
        
        {/* Messages Area - Expanded */}
        <ScrollArea className="flex-1 px-6" ref={scrollAreaRef}>
          <div className="py-6 space-y-4 w-full">
            {messages.length === 0 ? (
              <div className="flex flex-col items-center justify-center h-full min-h-[400px] text-center py-12">
                <div className="mb-6">
                  <div className="h-20 w-20 rounded-2xl bg-primary/10 flex items-center justify-center border border-primary/20 mx-auto">
                    <LayoutDashboard className="h-10 w-10 text-primary" />
                  </div>
                </div>
                
                <h3 className="text-xl font-semibold text-foreground mb-2">The Bakery Knowledge Base</h3>
                <p className="text-sm text-muted-foreground max-w-md mb-8">
                  Search documents, templates, and methodologies using natural language.
                  {selectedProject && ` Currently focused on: ${selectedProject}`}
                </p>
                
                {catalogStats && (
                  <div className="flex items-center gap-8 mb-8 text-sm">
                    <div className="flex items-center gap-2 text-muted-foreground">
                      <FileText className="h-4 w-4 text-primary" />
                      <span><strong className="text-foreground">{catalogStats.totalDocuments.toLocaleString()}</strong> documents</span>
                    </div>
                    <div className="flex items-center gap-2 text-muted-foreground">
                      <FolderOpen className="h-4 w-4 text-primary" />
                      <span><strong className="text-foreground">{catalogStats.totalProjects}</strong> projects</span>
                    </div>
                    <div className="flex items-center gap-2 text-muted-foreground">
                      <Users className="h-4 w-4 text-primary" />
                      <span><strong className="text-foreground">{catalogStats.totalClients}</strong> clients</span>
                    </div>
                  </div>
                )}
                
              </div>
            ) : (
              messages.map((message) => (
                <div
                  key={message.id}
                  className={`flex gap-3 ${message.role === 'user' ? 'justify-end' : 'justify-start'}`}
                >
                  {message.role === 'assistant' && (
                    <div className="h-8 w-8 rounded-lg bg-primary/10 flex items-center justify-center flex-shrink-0">
                      <Briefcase className="h-4 w-4 text-primary" />
                    </div>
                  )}
                  
                  <div
                    className={`max-w-[75%] rounded-xl px-4 py-3 ${
                      message.role === 'user'
                        ? 'bg-primary text-primary-foreground'
                        : 'bg-card border border-border'
                    }`}
                  >
                    <div className="prose prose-sm dark:prose-invert max-w-none">
                      {message.role === 'assistant' ? renderMarkdown(message.content) : (
                        <p className="text-sm">{message.content}</p>
                      )}
                    </div>
                    
                    {message.documents && message.documents.length > 0 && (
                      <Collapsible className="mt-3 pt-3 border-t border-border">
                        <CollapsibleTrigger className="flex items-center gap-2 text-xs text-muted-foreground hover:text-foreground transition-colors">
                          <FolderOpen className="h-3 w-3" />
                          <span className="font-medium">
                            {message.stats?.uniqueDocuments || message.documents.length} documents found
                          </span>
                        </CollapsibleTrigger>
                        <CollapsibleContent className="mt-2 space-y-1">
                          {message.documents.slice(0, 15).map((doc, idx) => (
                            <div 
                              key={doc.item_id || idx} 
                              className="flex items-center gap-2 p-1.5 rounded-md hover:bg-muted cursor-pointer text-xs"
                              title={doc.document?.path_full}
                            >
                              <FileText className="h-3 w-3 text-muted-foreground flex-shrink-0" />
                              <span className="truncate flex-1 text-foreground">{doc.document?.file_name || 'Unknown'}</span>
                              {doc.document?.cliente_guess && (
                                <Badge variant="secondary" className="text-[10px] px-1.5 py-0">
                                  {doc.document.cliente_guess}
                                </Badge>
                              )}
                            </div>
                          ))}
                          {(message.documents.length > 15) && (
                            <p className="text-xs text-muted-foreground pl-5 pt-1">
                              +{message.documents.length - 15} more documents
                            </p>
                          )}
                        </CollapsibleContent>
                      </Collapsible>
                    )}

                    {message.role === 'assistant' && message.content.length > 100 && (
                      <div className="mt-3 pt-2 border-t border-border flex gap-2">
                        <Button
                          variant="ghost"
                          size="sm"
                          className="h-7 text-xs gap-1.5 text-muted-foreground hover:text-foreground"
                          onClick={() => downloadAsMarkdown(message.content)}
                        >
                          <Download className="h-3 w-3" />
                          .md
                        </Button>
                        <Button
                          variant="ghost"
                          size="sm"
                          className="h-7 text-xs gap-1.5 text-muted-foreground hover:text-foreground"
                          onClick={() => generatePdf(message.content)}
                          disabled={isGeneratingPdf}
                        >
                          {isGeneratingPdf ? (
                            <Loader2 className="h-3 w-3 animate-spin" />
                          ) : (
                            <FileText className="h-3 w-3" />
                          )}
                          PDF
                        </Button>
                      </div>
                    )}
                  </div>
                  
                  {message.role === 'user' && (
                    <div className="h-8 w-8 rounded-lg bg-primary flex items-center justify-center flex-shrink-0">
                      <User className="h-4 w-4 text-primary-foreground" />
                    </div>
                  )}
                </div>
              ))
            )}
            
            {isSearching && (
              <div className="flex gap-3 justify-start">
                <div className="h-8 w-8 rounded-lg bg-primary/10 flex items-center justify-center flex-shrink-0">
                  <Briefcase className="h-4 w-4 text-primary" />
                </div>
                <div className="bg-card border border-border rounded-xl px-4 py-3">
                  <div className="flex items-center gap-2 text-sm text-muted-foreground">
                    <Loader2 className="h-4 w-4 animate-spin text-primary" />
                    {selectedProject 
                      ? `Searching in ${selectedProject}...` 
                      : 'Searching and analyzing documents...'}
                  </div>
                </div>
              </div>
            )}
            <div ref={messagesEndRef} />
          </div>
        </ScrollArea>

        {/* Input Area */}
        <div className="px-6 py-4 border-t border-border bg-card">
          <div className="flex gap-3 w-full items-end">
            <div className="relative flex-1">
              <Search className="absolute left-4 top-3 h-4 w-4 text-muted-foreground" />
              <Textarea
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                onKeyDown={handleKeyDown}
                placeholder={selectedProject 
                  ? `Ask about ${selectedProject}... (Shift+Enter for new line)` 
                  : 'Ask about projects, documents... (Shift+Enter for new line)'}
                className="pl-11 pr-11 min-h-[48px] max-h-[200px] py-3 rounded-xl resize-none overflow-y-auto"
                disabled={isSearching || isTranscribing}
                rows={1}
              />
              <Button
                type="button"
                variant={isRecording ? "destructive" : "ghost"}
                size="icon"
                className="absolute right-2 top-2 h-8 w-8 rounded-lg"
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
              className="h-12 w-12 rounded-xl flex-shrink-0"
            >
              {isSearching ? (
                <Loader2 className="h-5 w-5 animate-spin" />
              ) : (
                <Send className="h-5 w-5" />
              )}
            </Button>
          </div>
          <p className="text-xs text-muted-foreground mt-2 text-center">
            Press <kbd className="px-1.5 py-0.5 rounded bg-muted border text-[10px]">Enter</kbd> to send, <kbd className="px-1.5 py-0.5 rounded bg-muted border text-[10px]">Shift+Enter</kbd> for new line
          </p>
        </div>
      </div>
    </div>
  );
}
