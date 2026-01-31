import { useState, useRef, useEffect, useCallback } from 'react';
import { Search, Send, Bot, User, FileText, Loader2, Sparkles, BookOpen, Mic, MicOff, Download, FolderOpen, FilePlus, ChevronLeft, ChevronRight, Filter, X, Database, Layers, Users, TrendingUp } from 'lucide-react';
import { Card, CardContent } from '@/components/ui/card';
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
  const [isGeneratingPdf, setIsGeneratingPdf] = useState(false);
  
  const [projectCatalog, setProjectCatalog] = useState<ProjectCatalogEntry[]>([]);
  const [catalogStats, setCatalogStats] = useState<CatalogStats | null>(null);
  const [selectedProject, setSelectedProject] = useState<string | null>(null);
  const [isLoadingCatalog, setIsLoadingCatalog] = useState(false);
  const [showProjectSidebar, setShowProjectSidebar] = useState(true);
  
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
      }
    } catch (error) {
      console.error('[BakerySearch] Catalog error:', error);
      toast.error('Error loading project catalog');
    } finally {
      setIsLoadingCatalog(false);
    }
  };

  const detectProjectInQuery = (queryText: string): string | null => {
    if (!projectCatalog.length) return null;
    const lowerQuery = queryText.toLowerCase();
    for (const project of projectCatalog) {
      if (lowerQuery.includes(project.name.toLowerCase())) {
        return project.name;
      }
    }
    return null;
  };

  // Get selected project data for stats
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
      const detectedProject = detectProjectInQuery(currentQuery);
      const activeProject = selectedProject || detectedProject;
      
      if (detectedProject && !selectedProject) {
        setSelectedProject(detectedProject);
      }

      // Get project-specific stats if project is selected
      const projectData = activeProject 
        ? projectCatalog.find(p => p.name === activeProject) 
        : null;

      const { data: searchData, error: searchError } = await supabase.functions.invoke('bakery-search', {
        body: { 
          query: currentQuery.trim(), 
          matchCount: 100, 
          includeGlobalStats: true,
          projectFilter: activeProject,
          clientFilter: null
        }
      });

      if (searchError) throw searchError;

      const results = searchData?.results || [];
      const documents = searchData?.documents || [];
      const stats = searchData?.stats || { totalChunks: 0, uniqueDocuments: 0 };
      const globalStats = searchData?.globalStats || catalogStats || null;

      // Build enhanced stats with project-specific info
      const enhancedGlobalStats = {
        ...globalStats,
        totalDocuments: catalogStats?.totalDocuments || globalStats?.totalDocuments,
        uniqueProjects: projectCatalog.map(p => p.name),
        uniqueClients: catalogStats?.uniqueClients || [],
        // Add project-specific stats if project is selected
        selectedProjectStats: projectData ? {
          name: projectData.name,
          documentCount: projectData.documentCount,
          wordCount: projectData.wordCount,
          client: projectData.client,
          documentTypes: projectData.documentTypes
        } : null
      };

      console.log('[BakerySearch] Results:', { 
        results: results.length, 
        documents: documents.length,
        enhancedGlobalStats,
        activeProject,
        projectData
      });

      if (results.length > 0) {
        const conversationHistory = messages.slice(-6).map(msg => ({
          role: msg.role,
          content: msg.content.slice(0, 500)
        }));

        const documentsToSend = documents.length > 0 ? documents : groupResultsByDocument(results);

        const { data: aiData, error: aiError } = await supabase.functions.invoke('bakery-chat', {
          body: {
            query: currentQuery,
            documents: documentsToSend.slice(0, 25),
            conversationHistory,
            resultsCount: results.length,
            globalStats: enhancedGlobalStats,
            activeProject
          }
        });

        if (aiError) {
          console.error('[BakerySearch] AI Error:', aiError);
          const fallbackContent = generateFallbackResponse(documents, stats, activeProject, projectData);
          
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
          const aiResponse = aiData?.response || 'Unable to generate response.';
          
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
      console.error('[BakerySearch] Error:', error);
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
    <div className="flex w-full gap-0 h-[calc(100vh-180px)] min-h-[600px]">
      {/* Sidebar */}
      <div 
        className={`transition-all duration-300 ease-in-out flex-shrink-0 ${
          showProjectSidebar ? 'w-72' : 'w-0'
        } overflow-hidden`}
      >
        <div className="w-72 h-full flex flex-col bg-card/50 backdrop-blur-sm border border-border/50 rounded-l-xl">
          {/* Sidebar Header */}
          <div className="p-4 border-b border-border/50">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <div className="h-8 w-8 rounded-lg bg-primary/10 flex items-center justify-center">
                  <Database className="h-4 w-4 text-primary" />
                </div>
                <div>
                  <h3 className="font-semibold text-sm text-foreground">Projects</h3>
                  <p className="text-[10px] text-muted-foreground">
                    {isLoadingCatalog ? 'Loading...' : `${projectCatalog.length} available`}
                  </p>
                </div>
              </div>
            </div>
          </div>

          {/* Stats Cards */}
          {catalogStats && (
            <div className="p-3 grid grid-cols-2 gap-2 border-b border-border/50">
              <div className="bg-background/50 rounded-lg p-2.5 text-center">
                <div className="text-lg font-bold text-primary">{catalogStats.totalDocuments.toLocaleString()}</div>
                <div className="text-[10px] text-muted-foreground">Documents</div>
              </div>
              <div className="bg-background/50 rounded-lg p-2.5 text-center">
                <div className="text-lg font-bold text-primary">{catalogStats.totalProjects}</div>
                <div className="text-[10px] text-muted-foreground">Projects</div>
              </div>
            </div>
          )}

          {/* Active Filter */}
          {selectedProject && selectedProjectData && (
            <div className="px-3 pt-3">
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
                <div className="flex items-center gap-3 mt-1.5 text-[10px] text-muted-foreground">
                  <span className="flex items-center gap-1">
                    <FileText className="h-3 w-3" />
                    {selectedProjectData.documentCount} docs
                  </span>
                  <span className="flex items-center gap-1">
                    <Layers className="h-3 w-3" />
                    {Math.round(selectedProjectData.wordCount / 1000)}k words
                  </span>
                </div>
              </div>
            </div>
          )}

          {/* Project List */}
          <ScrollArea className="flex-1 px-3 py-2">
            <div className="space-y-1">
              {projectCatalog.map((project) => (
                <button
                  key={project.name}
                  onClick={() => handleProjectSelect(project.name)}
                  className={`w-full text-left p-2.5 rounded-lg text-xs transition-all duration-200 group ${
                    selectedProject === project.name
                      ? 'bg-primary text-primary-foreground shadow-sm'
                      : 'hover:bg-muted/80 text-foreground'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-medium truncate flex-1">{project.name}</span>
                    <span 
                      className={`text-[10px] px-1.5 py-0.5 rounded-full font-medium min-w-[32px] text-center ${
                        selectedProject === project.name 
                          ? 'bg-primary-foreground/20 text-primary-foreground' 
                          : 'bg-muted text-muted-foreground group-hover:bg-primary/10 group-hover:text-primary'
                      }`}
                    >
                      {project.documentCount}
                    </span>
                  </div>
                  {project.client && project.client !== project.name && (
                    <div className={`text-[10px] mt-0.5 truncate ${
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
        className="flex-shrink-0 w-5 flex items-center justify-center hover:bg-muted/50 transition-colors border-y border-border/50 bg-card/30"
      >
        {showProjectSidebar ? (
          <ChevronLeft className="h-4 w-4 text-muted-foreground" />
        ) : (
          <ChevronRight className="h-4 w-4 text-muted-foreground" />
        )}
      </button>

      {/* Main Chat Area */}
      <div className="flex-1 flex flex-col bg-card/30 backdrop-blur-sm border border-l-0 border-border/50 rounded-r-xl overflow-hidden">
        {/* Chat Header */}
        <div className="px-6 py-4 border-b border-border/50 bg-background/30">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-3">
              <div className="h-10 w-10 rounded-xl bg-gradient-to-br from-primary/20 to-primary/5 flex items-center justify-center border border-primary/20">
                <BookOpen className="h-5 w-5 text-primary" />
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
                <Filter className="h-3 w-3" />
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
        
        {/* Messages Area */}
        <ScrollArea className="flex-1 px-6" ref={scrollAreaRef}>
          <div className="py-6 space-y-4">
            {messages.length === 0 ? (
              <div className="flex flex-col items-center justify-center min-h-[400px] text-center">
                <div className="relative mb-6">
                  <div className="h-20 w-20 rounded-2xl bg-gradient-to-br from-primary/20 via-primary/10 to-transparent flex items-center justify-center border border-primary/10">
                    <Sparkles className="h-10 w-10 text-primary/60" />
                  </div>
                  <div className="absolute -bottom-1 -right-1 h-6 w-6 rounded-full bg-primary/20 flex items-center justify-center">
                    <TrendingUp className="h-3 w-3 text-primary" />
                  </div>
                </div>
                
                <h3 className="text-xl font-semibold text-foreground mb-2">The Bakery Knowledge Base</h3>
                <p className="text-sm text-muted-foreground max-w-md mb-6">
                  Search documents, templates, and methodologies using natural language.
                  {selectedProject && ` Currently focused on: ${selectedProject}`}
                </p>
                
                {catalogStats && (
                  <div className="flex items-center gap-6 mb-6 text-sm">
                    <div className="flex items-center gap-2 text-muted-foreground">
                      <FileText className="h-4 w-4 text-primary/60" />
                      <span><strong className="text-foreground">{catalogStats.totalDocuments.toLocaleString()}</strong> documents</span>
                    </div>
                    <div className="flex items-center gap-2 text-muted-foreground">
                      <FolderOpen className="h-4 w-4 text-primary/60" />
                      <span><strong className="text-foreground">{catalogStats.totalProjects}</strong> projects</span>
                    </div>
                    <div className="flex items-center gap-2 text-muted-foreground">
                      <Users className="h-4 w-4 text-primary/60" />
                      <span><strong className="text-foreground">{catalogStats.totalClients}</strong> clients</span>
                    </div>
                  </div>
                )}
                
                <div className="flex flex-wrap gap-2 justify-center">
                  {['List all projects', 'Available templates', 'Summary of methodologies'].map((suggestion) => (
                    <button
                      key={suggestion}
                      onClick={() => setQuery(suggestion)}
                      className="px-4 py-2 text-xs font-medium rounded-full border border-border/50 bg-background/50 hover:bg-muted hover:border-primary/30 transition-all text-muted-foreground hover:text-foreground"
                    >
                      {suggestion}
                    </button>
                  ))}
                </div>
              </div>
            ) : (
              messages.map((message) => (
                <div
                  key={message.id}
                  className={`flex gap-3 ${message.role === 'user' ? 'justify-end' : 'justify-start'}`}
                >
                  {message.role === 'assistant' && (
                    <div className="h-8 w-8 rounded-lg bg-primary/10 flex items-center justify-center flex-shrink-0 border border-primary/10">
                      <Bot className="h-4 w-4 text-primary" />
                    </div>
                  )}
                  
                  <div
                    className={`max-w-[80%] rounded-xl px-4 py-3 ${
                      message.role === 'user'
                        ? 'bg-primary text-primary-foreground'
                        : 'bg-muted/50 border border-border/50'
                    }`}
                  >
                    <div className="prose prose-sm dark:prose-invert max-w-none">
                      {message.role === 'assistant' ? renderMarkdown(message.content) : (
                        <p className="text-sm">{message.content}</p>
                      )}
                    </div>
                    
                    {message.documents && message.documents.length > 0 && (
                      <Collapsible className="mt-3 pt-3 border-t border-border/30">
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
                              className="flex items-center gap-2 p-1.5 rounded-md hover:bg-background/50 cursor-pointer text-xs"
                              title={doc.document?.path_full}
                            >
                              <FileText className="h-3 w-3 text-muted-foreground flex-shrink-0" />
                              <span className="truncate flex-1 text-foreground">{doc.document?.file_name || 'Unknown'}</span>
                              {doc.document?.cliente_guess && (
                                <span className="text-[10px] px-1.5 py-0.5 rounded bg-muted text-muted-foreground">
                                  {doc.document.cliente_guess}
                                </span>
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
                      <div className="mt-3 pt-2 border-t border-border/30 flex gap-2">
                        <Button
                          variant="ghost"
                          size="sm"
                          className="h-7 text-xs gap-1.5 text-muted-foreground hover:text-foreground"
                          onClick={() => downloadAsMarkdown(message.content)}
                        >
                          <Download className="h-3 w-3" />
                          Markdown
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
                            <FilePlus className="h-3 w-3" />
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
                <div className="h-8 w-8 rounded-lg bg-primary/10 flex items-center justify-center flex-shrink-0 border border-primary/10">
                  <Bot className="h-4 w-4 text-primary" />
                </div>
                <div className="bg-muted/50 border border-border/50 rounded-xl px-4 py-3">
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
        <div className="px-6 py-4 border-t border-border/50 bg-background/30">
          <div className="flex gap-3">
            <div className="relative flex-1">
              <Search className="absolute left-4 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
              <Input
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                onKeyDown={handleKeyDown}
                placeholder={selectedProject 
                  ? `Ask about ${selectedProject}...` 
                  : 'Ask about projects, documents, methodologies...'}
                className="pl-11 pr-11 h-12 rounded-xl border-border/50 bg-background/50 focus:bg-background"
                disabled={isSearching || isTranscribing}
              />
              <Button
                type="button"
                variant={isRecording ? "destructive" : "ghost"}
                size="icon"
                className="absolute right-2 top-1/2 -translate-y-1/2 h-8 w-8 rounded-lg"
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
              className="h-12 w-12 rounded-xl"
            >
              {isSearching ? (
                <Loader2 className="h-5 w-5 animate-spin" />
              ) : (
                <Send className="h-5 w-5" />
              )}
            </Button>
          </div>
        </div>
      </div>
    </div>
  );
}
