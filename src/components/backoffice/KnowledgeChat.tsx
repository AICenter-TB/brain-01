import { useState, useRef, useEffect, useCallback } from 'react';
import { Send, Bot, User, Loader2, Sparkles, Mic, MicOff, FileText, Copy, Check, Volume2, VolumeX, Clock, Maximize2, Minimize2, RefreshCw, PanelLeftClose, PanelLeft } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Textarea } from '@/components/ui/textarea';
import { ScrollArea } from '@/components/ui/scroll-area';
import { FormattedText } from '@/components/FormattedText';
import { Tooltip, TooltipContent, TooltipTrigger, TooltipProvider } from '@/components/ui/tooltip';
import { toast } from 'sonner';
import { supabase } from '@/integrations/supabase/client';
import { KnowledgeChatSidebar } from './KnowledgeChatSidebar';
import { useSecureAuth } from '@/hooks/useSecureAuth';

interface ChatMessage {
  id: string;
  role: 'user' | 'assistant';
  content: string;
  timestamp: Date;
  isGeneratingPdf?: boolean;
  isCopied?: boolean;
  isSpeaking?: boolean;
  isExpanding?: boolean;
  isSummarizing?: boolean;
  isRegenerating?: boolean;
}

interface ProjectFolder {
  id: string;
  name: string;
}

const SESSION_STORAGE_KEY = 'bakery_chat_session';

function getChatSessionId(): string {
  let sessionId = localStorage.getItem(SESSION_STORAGE_KEY);
  if (!sessionId) {
    sessionId = 'session-' + crypto.randomUUID();
    localStorage.setItem(SESSION_STORAGE_KEY, sessionId);
  }
  return sessionId;
}

export function KnowledgeChat() {
  const { userId } = useSecureAuth();
  const [sessionId, setSessionId] = useState<string>(() => getChatSessionId());
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [input, setInput] = useState('');
  const [isLoading, setIsLoading] = useState(false);
  const [isLoadingHistory, setIsLoadingHistory] = useState(true);
  const [isRecording, setIsRecording] = useState(false);
  const [isTranscribing, setIsTranscribing] = useState(false);
  const [speakingMessageId, setSpeakingMessageId] = useState<string | null>(null);
  const [sidebarOpen, setSidebarOpen] = useState(true);
  const [isFirstMessage, setIsFirstMessage] = useState(true);

  // SharePoint navigation state (hidden from UI, managed automatically)
  const [driveId, setDriveId] = useState<string | null>(null);
  const [projectsFolderId, setProjectsFolderId] = useState<string | null>(null);
  const [projectFolders, setProjectFolders] = useState<ProjectFolder[]>([]);
  const [folderContext, setFolderContext] = useState<string>('');
  const [catalogContext, setCatalogContext] = useState<string>('');
  const [selectedProjectName, setSelectedProjectName] = useState<string | null>(null);
  const [isInitializing, setIsInitializing] = useState(true);

  const scrollRef = useRef<HTMLDivElement>(null);
  const messagesEndRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLTextAreaElement>(null);
  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const chunksRef = useRef<Blob[]>([]);
  const speechSynthRef = useRef<SpeechSynthesisUtterance | null>(null);

  const scrollToBottom = useCallback(() => {
    setTimeout(() => {
      messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
    }, 100);
  }, []);

  useEffect(() => {
    scrollToBottom();
  }, [messages, scrollToBottom]);

  // ── Auto-initialize: navigate to "03 projects", load project list, greet user ──
  useEffect(() => {
    const initSharePoint = async () => {
      setIsInitializing(true);
      try {
        // Step 1: Get drives
        const { data: drivesData, error: drivesError } = await supabase.functions.invoke('knowledge-sharepoint-chat', {
          body: { action: 'browse' },
        });
        if (drivesError) throw drivesError;
        const drives = drivesData?.items || [];
        if (drives.length === 0) throw new Error('No SharePoint drives found');

        const firstDriveId = drives[0].id;
        setDriveId(firstDriveId);

        // Step 2: Find "03 projects" folder
        const { data: rootData, error: rootError } = await supabase.functions.invoke('knowledge-sharepoint-chat', {
          body: { action: 'browse', driveId: firstDriveId },
        });
        if (rootError) throw rootError;

        const rootItems = rootData?.items || [];
        const projectsFolder = rootItems.find((item: any) =>
          item.type === 'folder' && item.name.toLowerCase().includes('03')
        );

        if (!projectsFolder) throw new Error('Could not find "03 projects" folder');

        setProjectsFolderId(projectsFolder.id);

        // Step 3: Load catalogo.json + project folders in one call
        const { data: catalogData, error: catalogError } = await supabase.functions.invoke('knowledge-sharepoint-chat', {
          body: { action: 'load-catalog', driveId: firstDriveId, folderId: projectsFolder.id },
        });
        if (catalogError) throw catalogError;

        const folders: ProjectFolder[] = catalogData?.folders || [];
        setProjectFolders(folders);

        const catalog = catalogData?.catalog || '';
        setCatalogContext(catalog);
        setFolderContext(catalog); // Use catalog as the initial context for AI

        // Step 4: Build welcome message based on catalog content
        let welcomeContent = '';
        if (catalog) {
          try {
            const catalogJson = JSON.parse(catalog);
            // Build a structured welcome from the catalog
            if (Array.isArray(catalogJson)) {
              const clientMap = new Map<string, string[]>();
              for (const item of catalogJson) {
                const client = item.client || item.cliente || 'Unknown';
                const project = item.project || item.projeto || item.name || item.nome || '';
                if (!clientMap.has(client)) clientMap.set(client, []);
                if (project) clientMap.get(client)!.push(project);
              }
              const lines: string[] = [];
              for (const [client, projects] of clientMap) {
                lines.push(`**${client}**`);
                for (const p of projects) {
                  lines.push(`  - ${p}`);
                }
              }
              welcomeContent = `👋 Olá! Sou o **Agente_KM**, seu assistente de Knowledge Management.\n\nAqui estão os clientes e projetos disponíveis:\n\n${lines.join('\n')}\n\n**Sobre qual cliente ou projeto você gostaria de saber mais?**`;
            } else {
              welcomeContent = `👋 Olá! Sou o **Agente_KM**, seu assistente de Knowledge Management.\n\nTenho acesso ao catálogo de projetos. **Sobre qual cliente ou projeto você gostaria de conversar?**`;
            }
          } catch {
            welcomeContent = `👋 Olá! Sou o **Agente_KM**, seu assistente de Knowledge Management.\n\nTenho acesso ao catálogo de projetos. **Sobre qual cliente ou projeto você gostaria de conversar?**`;
          }
        } else {
          // Fallback: list folder names
          const projectList = folders.map((f) => `- ${f.name}`).join('\n');
          welcomeContent = `👋 Olá! Sou o **Agente_KM**, seu assistente de Knowledge Management.\n\nTenho acesso aos seguintes projetos no SharePoint:\n\n${projectList}\n\n**Sobre qual projeto você gostaria de conversar?**`;
        }

        const welcomeMsg: ChatMessage = {
          id: 'welcome-' + crypto.randomUUID(),
          role: 'assistant',
          content: welcomeContent,
          timestamp: new Date(),
        };
        setMessages(prev => prev.length === 0 ? [welcomeMsg] : prev);

      } catch (err: any) {
        console.error('[KnowledgeChat] Init error:', err);
        toast.error('Failed to connect to SharePoint');
        const errorMsg: ChatMessage = {
          id: 'error-' + crypto.randomUUID(),
          role: 'assistant',
          content: '⚠️ Não consegui conectar ao SharePoint. Por favor, tente novamente mais tarde.',
          timestamp: new Date(),
        };
        setMessages(prev => prev.length === 0 ? [errorMsg] : prev);
      } finally {
        setIsInitializing(false);
      }
    };
    initSharePoint();
  }, []);

  // Load chat history
  useEffect(() => {
    let cancelled = false;
    const loadHistory = async () => {
      if (!userId) { setIsLoadingHistory(false); return; }
      try {
        setIsLoadingHistory(true);
        const { data, error } = await supabase
          .from('knowledge_chat_messages')
          .select('id, role, content, created_at')
          .eq('user_id', userId)
          .eq('session_id', sessionId)
          .order('created_at', { ascending: true });
        if (cancelled) return;
        if (error) { console.error('[KnowledgeChat] Error loading history:', error); return; }
        if (data && data.length > 0) {
          setMessages(data.map((row) => ({
            id: row.id,
            role: row.role as 'user' | 'assistant',
            content: row.content,
            timestamp: new Date(row.created_at),
          })));
          setIsFirstMessage(false);
        } else {
          setIsFirstMessage(true);
        }
      } catch (err) {
        console.error('[KnowledgeChat] Failed to load history:', err);
      } finally {
        if (!cancelled) { setIsLoadingHistory(false); inputRef.current?.focus(); }
      }
    };
    loadHistory();
    return () => { cancelled = true; };
  }, [sessionId, userId]);

  useEffect(() => {
    if (!isLoadingHistory && !isInitializing) inputRef.current?.focus();
  }, [isLoadingHistory, isInitializing]);

  // ── Try to match user message to a project folder and load its context ──
  const tryNavigateToProject = useCallback(async (userMessage: string): Promise<string | null> => {
    if (!driveId || !projectsFolderId || projectFolders.length === 0) return null;

    // Simple matching: find a folder whose name is mentioned in the user message
    const lowerMsg = userMessage.toLowerCase();
    const matchedFolder = projectFolders.find(f => {
      const folderName = f.name.toLowerCase();
      // Check if any significant part of the folder name appears in the message
      const words = folderName.split(/[\s\-_]+/).filter(w => w.length > 2);
      return words.some(word => lowerMsg.includes(word));
    });

    if (!matchedFolder) {
      // No project mentioned — if we were inside a project, go back to catalog level
      if (selectedProjectName) {
        console.log(`[KnowledgeChat] No project match — returning to catalog view (was: ${selectedProjectName})`);
        setSelectedProjectName(null);
        setFolderContext('');
        return '__BACK_TO_CATALOG__';
      }
      return null;
    }

    // Already on this project
    if (selectedProjectName === matchedFolder.name) return null;

    try {
      console.log(`[KnowledgeChat] Navigating to project: ${matchedFolder.name}`);
      const { data, error } = await supabase.functions.invoke('knowledge-sharepoint-chat', {
        body: { action: 'load-project-context', driveId, folderId: matchedFolder.id },
      });
      if (error) throw error;
      if (data?.success) {
        setFolderContext(data.context || '');
        setSelectedProjectName(matchedFolder.name);
        console.log(`[KnowledgeChat] Loaded project context: ${matchedFolder.name} (${data.fileCount} files, ${data.folderCount} sub-folders)`);
        return matchedFolder.name;
      }
    } catch (err) {
      console.error('[KnowledgeChat] Error navigating to project:', err);
    }
    return null;
  }, [driveId, projectsFolderId, projectFolders, selectedProjectName]);

  // ── Audio recording ──
  const startRecording = useCallback(async () => {
    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        audio: { sampleRate: 16000, channelCount: 1, echoCancellation: true, noiseSuppression: true }
      });
      const mediaRecorder = new MediaRecorder(stream, { mimeType: 'audio/webm' });
      chunksRef.current = [];
      mediaRecorderRef.current = mediaRecorder;
      mediaRecorder.ondataavailable = (event) => { if (event.data.size > 0) chunksRef.current.push(event.data); };
      mediaRecorder.onstop = async () => {
        const audioBlob = new Blob(chunksRef.current, { type: 'audio/webm' });
        await transcribeAudio(audioBlob);
        stream.getTracks().forEach(track => track.stop());
      };
      mediaRecorder.start(250);
      setIsRecording(true);
    } catch (error) {
      console.error('Error starting recording:', error);
      toast.error('Could not access microphone.');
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
        const { data, error } = await supabase.functions.invoke('transcribe-audio', { body: { audio: base64Audio } });
        if (error) throw error;
        if (data.text?.trim()) {
          setInput(prev => prev ? `${prev} ${data.text}` : data.text);
          inputRef.current?.focus();
        }
        setIsTranscribing(false);
      };
      reader.onerror = () => { throw new Error('Error processing audio'); };
      reader.readAsDataURL(audioBlob);
    } catch (error: any) {
      console.error('Error transcribing audio:', error);
      toast.error(error.message || 'Error transcribing audio');
      setIsTranscribing(false);
    }
  };

  const handleToggleRecording = useCallback(() => {
    if (isRecording) stopRecording(); else startRecording();
  }, [isRecording, stopRecording, startRecording]);

  // ── PDF generation ──
  const handleGeneratePdf = async (messageId: string, content: string) => {
    setMessages(prev => prev.map(m => m.id === messageId ? { ...m, isGeneratingPdf: true } : m));
    try {
      const { data, error } = await supabase.functions.invoke('generate-knowledge-pdf', {
        body: { content, title: `Knowledge Base - ${new Date().toLocaleDateString('en-US')}` }
      });
      if (error) throw error;
      if (data.pdfBase64) {
        const link = document.createElement('a');
        link.href = `data:application/pdf;base64,${data.pdfBase64}`;
        link.download = `knowledge-${Date.now()}.pdf`;
        document.body.appendChild(link);
        link.click();
        document.body.removeChild(link);
        toast.success('PDF generated successfully!');
      }
    } catch (error: any) {
      console.error('PDF generation error:', error);
      toast.error('Error generating PDF.');
    } finally {
      setMessages(prev => prev.map(m => m.id === messageId ? { ...m, isGeneratingPdf: false } : m));
    }
  };

  // ── Copy ──
  const handleCopyMessage = async (messageId: string, content: string) => {
    try {
      await navigator.clipboard.writeText(content);
      setMessages(prev => prev.map(m => m.id === messageId ? { ...m, isCopied: true } : m));
      toast.success('Message copied!');
      setTimeout(() => {
        setMessages(prev => prev.map(m => m.id === messageId ? { ...m, isCopied: false } : m));
      }, 2000);
    } catch (error) {
      toast.error('Failed to copy message');
    }
  };

  const formatTimestamp = (date: Date): string => {
    return date.toLocaleTimeString('en-US', { hour: '2-digit', minute: '2-digit', hour12: true });
  };

  // ── AI helper actions ──
  const sendToAI = async (userPrompt: string): Promise<string> => {
    const { data, error } = await supabase.functions.invoke('knowledge-sharepoint-chat', {
      body: { action: 'chat', messages: [{ role: 'user', content: userPrompt }], folderContext },
    });
    if (error) throw error;
    if (typeof data === 'string') return data;
    if (data?.error) throw new Error(data.error);
    return data?.choices?.[0]?.message?.content || 'No response';
  };

  const handleExpandMessage = async (messageId: string, content: string) => {
    setMessages(prev => prev.map(m => m.id === messageId ? { ...m, isExpanding: true } : m));
    try {
      const expanded = await sendToAI(`Based on this response, expand with more details and examples:\n\n${content}`);
      setMessages(prev => prev.map(m => m.id === messageId ? { ...m, content: expanded, isExpanding: false } : m));
      toast.success('Content expanded!');
      scrollToBottom();
    } catch (error: any) {
      console.error('Expand error:', error);
      toast.error('Failed to expand content');
      setMessages(prev => prev.map(m => m.id === messageId ? { ...m, isExpanding: false } : m));
    }
  };

  const handleSummarizeMessage = async (messageId: string, content: string) => {
    setMessages(prev => prev.map(m => m.id === messageId ? { ...m, isSummarizing: true } : m));
    try {
      const summarized = await sendToAI(`Summarize concisely, keeping only key points:\n\n${content}`);
      setMessages(prev => prev.map(m => m.id === messageId ? { ...m, content: summarized, isSummarizing: false } : m));
      toast.success('Content summarized!');
      scrollToBottom();
    } catch (error: any) {
      console.error('Summarize error:', error);
      toast.error('Failed to summarize');
      setMessages(prev => prev.map(m => m.id === messageId ? { ...m, isSummarizing: false } : m));
    }
  };

  const handleRegenerateMessage = async (messageId: string) => {
    const idx = messages.findIndex(m => m.id === messageId);
    if (idx <= 0) return;
    let userMsg: ChatMessage | null = null;
    for (let i = idx - 1; i >= 0; i--) {
      if (messages[i].role === 'user') { userMsg = messages[i]; break; }
    }
    if (!userMsg) return;

    setMessages(prev => prev.map(m => m.id === messageId ? { ...m, isRegenerating: true } : m));
    try {
      const newContent = await sendToAI(`Provide a different perspective: ${userMsg.content}`);
      setMessages(prev => prev.map(m => m.id === messageId ? { ...m, content: newContent, isRegenerating: false, timestamp: new Date() } : m));
      toast.success('Response regenerated!');
      scrollToBottom();
    } catch (error: any) {
      console.error('Regenerate error:', error);
      toast.error('Failed to regenerate');
      setMessages(prev => prev.map(m => m.id === messageId ? { ...m, isRegenerating: false } : m));
    }
  };

  // ── Text-to-speech ──
  const cleanTextForSpeech = (text: string): string => {
    return text
      .replace(/[\u{1F300}-\u{1F9FF}]|[\u{2600}-\u{26FF}]|[\u{2700}-\u{27BF}]/gu, '')
      .replace(/^#{1,6}\s+/gm, '')
      .replace(/\*\*([^*]+)\*\*/g, '$1')
      .replace(/\*([^*]+)\*/g, '$1')
      .replace(/```[\s\S]*?```/g, '')
      .replace(/`([^`]+)`/g, '$1')
      .replace(/\[([^\]]+)\]\([^)]+\)/g, '$1')
      .replace(/\n{3,}/g, '\n\n')
      .trim();
  };

  const handleSpeakMessage = (messageId: string, content: string) => {
    if (speakingMessageId === messageId) {
      window.speechSynthesis.cancel();
      setSpeakingMessageId(null);
      return;
    }
    window.speechSynthesis.cancel();
    const utterance = new SpeechSynthesisUtterance(cleanTextForSpeech(content));
    utterance.lang = 'pt-BR';
    utterance.rate = 2.5;
    utterance.onstart = () => setSpeakingMessageId(messageId);
    utterance.onend = () => setSpeakingMessageId(null);
    utterance.onerror = () => { setSpeakingMessageId(null); toast.error('Error playing audio'); };
    speechSynthRef.current = utterance;
    window.speechSynthesis.speak(utterance);
  };

  useEffect(() => { return () => { window.speechSynthesis.cancel(); }; }, []);

  // ── Session management ──
  const handleSessionChange = useCallback((newSessionId: string) => {
    window.speechSynthesis.cancel();
    setSpeakingMessageId(null);
    setIsLoadingHistory(true);
    localStorage.setItem(SESSION_STORAGE_KEY, newSessionId);
    setSessionId(newSessionId);
    setMessages([]);
    setIsFirstMessage(true);
  }, []);

  const handleNewChat = useCallback(() => {
    window.speechSynthesis.cancel();
    setSpeakingMessageId(null);
    setIsLoadingHistory(true);
    localStorage.removeItem(SESSION_STORAGE_KEY);
    const newSessionId = 'session-' + crypto.randomUUID();
    localStorage.setItem(SESSION_STORAGE_KEY, newSessionId);
    setSessionId(newSessionId);
    setMessages([]);
    setInput('');
    setIsFirstMessage(true);
    setSelectedProjectName(null);
    inputRef.current?.focus();
  }, []);

  const createSessionInDatabase = useCallback(async (title: string) => {
    if (!userId) return;
    try {
      const { error } = await supabase
        .from('knowledge_chat_sessions')
        .upsert({ user_id: userId, session_id: sessionId, title: title.substring(0, 50) }, { onConflict: 'session_id' });
      if (error && !error.message?.includes('duplicate key')) console.error('Error creating session:', error);
      window.dispatchEvent(new CustomEvent('knowledge-chat-refresh-sessions'));
      window.dispatchEvent(new CustomEvent('knowledge-chat-update-title', { detail: { sessionId, title: title.substring(0, 50) } }));
    } catch (err) {
      console.error('Failed to create session:', err);
    }
  }, [userId, sessionId]);

  // ── Submit message (streaming) ──
  const handleSubmit = async (e?: React.FormEvent) => {
    e?.preventDefault();
    const trimmedInput = input.trim();
    if (!trimmedInput || isLoading || !userId) return;

    const userMessageId = crypto.randomUUID();
    const userMessage: ChatMessage = { id: userMessageId, role: 'user', content: trimmedInput, timestamp: new Date() };

    const updatedMessages = [...messages, userMessage];
    setMessages(updatedMessages);
    setInput('');
    setIsLoading(true);
    scrollToBottom();

    if (isFirstMessage) {
      await createSessionInDatabase(trimmedInput);
      setIsFirstMessage(false);
    }

    try {
      // Try to navigate to a project if the user mentions one
      const navigatedProject = await tryNavigateToProject(trimmedInput);
      
      // Determine context to send
      let currentContext = '';
      const wentBackToCatalog = navigatedProject === '__BACK_TO_CATALOG__';
      
      if (navigatedProject && !wentBackToCatalog) {
        // Just navigated to a new project — load its context fresh
        const { data: ctxData } = await supabase.functions.invoke('knowledge-sharepoint-chat', {
          body: { action: 'load-project-context', driveId, folderId: projectFolders.find(f => f.name === navigatedProject)?.id },
        });
        if (ctxData?.success) {
          currentContext = ctxData.context || '';
        }
      } else if (!wentBackToCatalog && selectedProjectName && folderContext) {
        // Still inside a project (follow-up question about same project)
        currentContext = folderContext;
      }
      // else: wentBackToCatalog or no project — currentContext stays empty, catalog will be used below
      // ── Token budget management ──
      // Model limit: 272k tokens (~1M chars). We budget:
      //   System prompt: ~2k tokens
      //   Context (catalog + project): ~40k tokens (~160k chars)
      //   History: ~20k tokens (~80k chars)
      //   Response: ~8k tokens
      const MAX_CATALOG_CHARS = 30000;
      const MAX_PROJECT_CONTEXT_CHARS = 60000;
      const MAX_TOTAL_CONTEXT_CHARS = 80000;
      const MAX_HISTORY_MESSAGES = 10;
      const MAX_MESSAGE_CHARS = 8000; // Truncate individual messages in history

      // Determine if we're in project mode or catalog mode
      const isInProjectMode = !wentBackToCatalog && currentContext && currentContext.length > 200;
      
      if (isInProjectMode) {
        // Project is selected — send only project context, skip full catalog
        if (currentContext.length > MAX_PROJECT_CONTEXT_CHARS) {
          currentContext = currentContext.substring(0, MAX_PROJECT_CONTEXT_CHARS) + '\n\n[... contexto do projeto truncado ...]';
        }
      } else {
        // No project selected — send catalog summary only
        let truncatedCatalog = catalogContext;
        if (truncatedCatalog && truncatedCatalog.length > MAX_CATALOG_CHARS) {
          truncatedCatalog = truncatedCatalog.substring(0, MAX_CATALOG_CHARS) + '\n\n[... catálogo truncado ...]';
        }
        if (truncatedCatalog) {
          currentContext = `## Catálogo de Projetos (catalogo.json):\n${truncatedCatalog}`;
        }
      }

      // Final safety cap on total context
      if (currentContext.length > MAX_TOTAL_CONTEXT_CHARS) {
        currentContext = currentContext.substring(0, MAX_TOTAL_CONTEXT_CHARS) + '\n\n[... contexto truncado ...]';
      }

      // Build conversation history — limit count AND individual message size
      const chatHistory = updatedMessages
        .filter(m => !m.id.startsWith('welcome-') && !m.id.startsWith('error-'))
        .slice(-MAX_HISTORY_MESSAGES)
        .map(m => ({
          role: m.role,
          content: m.content.length > MAX_MESSAGE_CHARS
            ? m.content.substring(0, MAX_MESSAGE_CHARS) + '\n\n[... mensagem truncada ...]'
            : m.content,
        }));

      // Streaming fetch
      const supabaseUrl = 'https://dmlbkuaohfxhresubrgo.supabase.co';
      const supabaseAnonKey = 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6ImRtbGJrdWFvaGZ4aHJlc3VicmdvIiwicm9sZSI6ImFub24iLCJpYXQiOjE3NTQ0MTk5NzEsImV4cCI6MjA2OTk5NTk3MX0.GQDgMX1pRy92dz4bOB19JY0kzaFjeHHJXlt0DtEpdiA';
      const { data: { session } } = await supabase.auth.getSession();
      const accessToken = session?.access_token || supabaseAnonKey;

      const CHAT_URL = `${supabaseUrl}/functions/v1/knowledge-sharepoint-chat`;
      const resp = await fetch(CHAT_URL, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'apikey': supabaseAnonKey,
          'Authorization': `Bearer ${accessToken}`,
        },
        body: JSON.stringify({ action: 'chat', messages: chatHistory, folderContext: currentContext }),
      });

      if (!resp.ok) {
        const errorData = await resp.json().catch(() => ({}));
        throw new Error(errorData.error || `Error ${resp.status}`);
      }

      if (!resp.body) throw new Error('No response body');

      const reader = resp.body.getReader();
      const decoder = new TextDecoder();
      let textBuffer = '';
      let assistantContent = '';
      const assistantMessageId = crypto.randomUUID();
      let streamDone = false;

      setMessages(prev => [...prev, { id: assistantMessageId, role: 'assistant', content: '', timestamp: new Date() }]);

      while (!streamDone) {
        const { done, value } = await reader.read();
        if (done) break;
        textBuffer += decoder.decode(value, { stream: true });

        let newlineIndex: number;
        while ((newlineIndex = textBuffer.indexOf('\n')) !== -1) {
          let line = textBuffer.slice(0, newlineIndex);
          textBuffer = textBuffer.slice(newlineIndex + 1);
          if (line.endsWith('\r')) line = line.slice(0, -1);
          if (line.startsWith(':') || line.trim() === '') continue;
          if (!line.startsWith('data: ')) continue;

          const jsonStr = line.slice(6).trim();
          if (jsonStr === '[DONE]') { streamDone = true; break; }

          try {
            const parsed = JSON.parse(jsonStr);
            const content = parsed.choices?.[0]?.delta?.content as string | undefined;
            if (content) {
              assistantContent += content;
              setMessages(prev => prev.map((m, i) =>
                i === prev.length - 1 && m.role === 'assistant'
                  ? { ...m, content: assistantContent }
                  : m
              ));
              scrollToBottom();
            }
          } catch {
            textBuffer = line + '\n' + textBuffer;
            break;
          }
        }
      }

      // Persist messages
      supabase.from('knowledge_chat_messages').insert([
        { user_id: userId, session_id: sessionId, role: 'user', content: trimmedInput },
        { user_id: userId, session_id: sessionId, role: 'assistant', content: assistantContent },
      ]).then(({ error: insertErr }) => {
        if (insertErr) console.error('[KnowledgeChat] Persist error:', insertErr);
      });

    } catch (error: any) {
      console.error('Chat error:', error);
      toast.error(error.message || 'Error processing message.');
      setMessages(prev => [...prev, {
        id: crypto.randomUUID(), role: 'assistant',
        content: 'Sorry, an error occurred. Please try again.', timestamp: new Date(),
      }]);
    } finally {
      setIsLoading(false);
      inputRef.current?.focus();
    }
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLTextAreaElement>) => {
    if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); handleSubmit(); }
  };

  return (
    <div className="flex h-[calc(100vh-12rem)] gap-0 overflow-hidden rounded-xl border border-border/50 bg-background shadow-sm">
      {/* Session Sidebar */}
      <div className={`transition-all duration-300 ease-in-out overflow-hidden ${sidebarOpen ? 'w-72' : 'w-0'}`}>
        <div className="w-72 h-full bg-card/40 backdrop-blur-sm">
          <KnowledgeChatSidebar
            currentSessionId={sessionId}
            onSessionChange={handleSessionChange}
            onNewChat={handleNewChat}
            userId={userId}
          />
        </div>
      </div>

      {/* Main Chat */}
      <div className="flex-1 flex flex-col min-w-0 overflow-hidden bg-muted/10">
        {/* Header */}
        <div className="flex items-center justify-between px-4 py-3 border-b border-border/50 bg-card/50 backdrop-blur-sm flex-shrink-0">
          <div className="flex items-center gap-3 min-w-0">
            <TooltipProvider delayDuration={300}>
              <Tooltip>
                <TooltipTrigger asChild>
                  <Button variant="ghost" size="icon" onClick={() => setSidebarOpen(!sidebarOpen)} className="h-9 w-9 flex-shrink-0">
                    {sidebarOpen ? <PanelLeftClose className="h-5 w-5" /> : <PanelLeft className="h-5 w-5" />}
                  </Button>
                </TooltipTrigger>
                <TooltipContent side="bottom"><p>{sidebarOpen ? 'Hide sidebar' : 'Show sidebar'}</p></TooltipContent>
              </Tooltip>
            </TooltipProvider>
            <div className="min-w-0">
              <h2 className="flex items-center gap-2 text-lg font-semibold truncate">
                <Sparkles className="h-5 w-5 text-primary flex-shrink-0" />
                <span className="truncate">Agente_KM</span>
              </h2>
              <p className="text-sm text-muted-foreground truncate">
                {isInitializing ? 'Connecting to SharePoint...' : selectedProjectName ? `📂 Project: ${selectedProjectName}` : '📂 Projects overview'}
              </p>
            </div>
          </div>
        </div>

        {/* Messages Area */}
        <div className="flex-1 flex flex-col p-0 min-h-0 overflow-hidden">
          <div className="flex-1 min-h-0 overflow-hidden">
            <ScrollArea ref={scrollRef} className="h-full p-4">
              {(isLoadingHistory || isInitializing) ? (
                <div className="flex flex-col items-center justify-center h-full text-center space-y-4 py-12">
                  <div className="h-16 w-16 rounded-2xl bg-primary/10 flex items-center justify-center">
                    <Loader2 className="h-8 w-8 text-primary animate-spin" />
                  </div>
                  <div className="space-y-2 max-w-md">
                    <h3 className="font-semibold text-foreground">{isInitializing ? 'Connecting to SharePoint...' : 'Loading history...'}</h3>
                    <p className="text-sm text-muted-foreground">{isInitializing ? 'Reading project folders' : 'Fetching your previous conversations'}</p>
                  </div>
                </div>
              ) : messages.length === 0 ? (
                <div className="flex flex-col items-center justify-center h-full text-center space-y-4 py-12">
                  <div className="h-16 w-16 rounded-2xl bg-primary/10 flex items-center justify-center">
                    <Bot className="h-8 w-8 text-primary" />
                  </div>
                  <div className="space-y-2 max-w-md">
                    <h3 className="font-semibold text-foreground">Hello! I'm Agente_KM</h3>
                    <p className="text-sm text-muted-foreground">Ask me anything about your projects.</p>
                  </div>
                </div>
              ) : (
                <div className="mx-auto w-full max-w-3xl space-y-6 pb-6">
                  {messages.map((message) => (
                    <div key={message.id} className={`flex items-start gap-3 ${message.role === 'user' ? 'justify-end' : 'justify-start'}`}>
                      {message.role === 'assistant' && (
                        <div className="flex-shrink-0 h-8 w-8 rounded-full bg-primary/10 ring-1 ring-border/50 flex items-center justify-center">
                          <Bot className="h-4 w-4 text-primary" />
                        </div>
                      )}
                      <div className="flex flex-col gap-2 max-w-[85%]">
                        <div className={message.role === 'user'
                          ? 'rounded-2xl px-4 py-3 bg-primary text-primary-foreground shadow-sm overflow-hidden break-words'
                          : 'rounded-2xl px-4 py-3 bg-card/80 border border-border/60 shadow-sm overflow-hidden break-words'}>
                          {message.role === 'assistant' ? (
                            <div className="prose prose-sm dark:prose-invert max-w-none space-y-3">
                              <FormattedText text={message.content} />
                            </div>
                          ) : (
                            <p className="text-sm whitespace-pre-wrap">{message.content}</p>
                          )}
                        </div>

                        {/* Action buttons for assistant messages */}
                        {message.role === 'assistant' && message.content && !message.id.startsWith('welcome-') && (
                          <div className="flex items-center gap-0.5 -mt-1">
                            <TooltipProvider delayDuration={300}>
                              <Tooltip>
                                <TooltipTrigger asChild>
                                  <Button variant="ghost" size="icon" className="h-6 w-6 text-muted-foreground/70 cursor-default">
                                    <Clock className="h-3 w-3" />
                                  </Button>
                                </TooltipTrigger>
                                <TooltipContent side="bottom"><p>{formatTimestamp(message.timestamp)}</p></TooltipContent>
                              </Tooltip>

                              <Tooltip>
                                <TooltipTrigger asChild>
                                  <Button variant="ghost" size="icon" className="h-6 w-6 text-muted-foreground/70 hover:text-foreground"
                                    onClick={() => handleCopyMessage(message.id, message.content)}>
                                    {message.isCopied ? <Check className="h-3 w-3 text-primary" /> : <Copy className="h-3 w-3" />}
                                  </Button>
                                </TooltipTrigger>
                                <TooltipContent side="bottom"><p>{message.isCopied ? 'Copied!' : 'Copy'}</p></TooltipContent>
                              </Tooltip>

                              <Tooltip>
                                <TooltipTrigger asChild>
                                  <Button variant="ghost" size="icon"
                                    className={`h-6 w-6 ${speakingMessageId === message.id ? 'text-primary animate-pulse' : 'text-muted-foreground/70 hover:text-foreground'}`}
                                    onClick={() => handleSpeakMessage(message.id, message.content)}>
                                    {speakingMessageId === message.id ? <VolumeX className="h-3 w-3" /> : <Volume2 className="h-3 w-3" />}
                                  </Button>
                                </TooltipTrigger>
                                <TooltipContent side="bottom"><p>{speakingMessageId === message.id ? 'Stop audio' : 'Listen'}</p></TooltipContent>
                              </Tooltip>

                              <Tooltip>
                                <TooltipTrigger asChild>
                                  <Button variant="ghost" size="icon" className="h-6 w-6 text-muted-foreground/70 hover:text-foreground"
                                    onClick={() => handleGeneratePdf(message.id, message.content)} disabled={message.isGeneratingPdf}>
                                    {message.isGeneratingPdf ? <Loader2 className="h-3 w-3 animate-spin" /> : <FileText className="h-3 w-3" />}
                                  </Button>
                                </TooltipTrigger>
                                <TooltipContent side="bottom"><p>{message.isGeneratingPdf ? 'Generating...' : 'Save as PDF'}</p></TooltipContent>
                              </Tooltip>

                              <Tooltip>
                                <TooltipTrigger asChild>
                                  <Button variant="ghost" size="icon" className="h-6 w-6 text-muted-foreground/70 hover:text-foreground"
                                    onClick={() => handleExpandMessage(message.id, message.content)}
                                    disabled={message.isExpanding || message.isSummarizing || message.isRegenerating}>
                                    {message.isExpanding ? <Loader2 className="h-3 w-3 animate-spin" /> : <Maximize2 className="h-3 w-3" />}
                                  </Button>
                                </TooltipTrigger>
                                <TooltipContent side="bottom"><p>{message.isExpanding ? 'Expanding...' : 'Expand'}</p></TooltipContent>
                              </Tooltip>

                              <Tooltip>
                                <TooltipTrigger asChild>
                                  <Button variant="ghost" size="icon" className="h-6 w-6 text-muted-foreground/70 hover:text-foreground"
                                    onClick={() => handleSummarizeMessage(message.id, message.content)}
                                    disabled={message.isExpanding || message.isSummarizing || message.isRegenerating}>
                                    {message.isSummarizing ? <Loader2 className="h-3 w-3 animate-spin" /> : <Minimize2 className="h-3 w-3" />}
                                  </Button>
                                </TooltipTrigger>
                                <TooltipContent side="bottom"><p>{message.isSummarizing ? 'Summarizing...' : 'Summarize'}</p></TooltipContent>
                              </Tooltip>

                              <Tooltip>
                                <TooltipTrigger asChild>
                                  <Button variant="ghost" size="icon" className="h-6 w-6 text-muted-foreground/70 hover:text-foreground"
                                    onClick={() => handleRegenerateMessage(message.id)}
                                    disabled={message.isExpanding || message.isSummarizing || message.isRegenerating}>
                                    {message.isRegenerating ? <Loader2 className="h-3 w-3 animate-spin" /> : <RefreshCw className="h-3 w-3" />}
                                  </Button>
                                </TooltipTrigger>
                                <TooltipContent side="bottom"><p>{message.isRegenerating ? 'Regenerating...' : 'Regenerate'}</p></TooltipContent>
                              </Tooltip>
                            </TooltipProvider>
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

                  {isLoading && (
                    <div className="flex gap-3 justify-start">
                      <div className="flex-shrink-0 h-8 w-8 rounded-full bg-primary/10 flex items-center justify-center">
                        <Bot className="h-4 w-4 text-primary" />
                      </div>
                      <div className="bg-muted rounded-2xl px-4 py-3">
                        <div className="flex items-center gap-2">
                          <Loader2 className="h-4 w-4 animate-spin text-primary" />
                          <span className="text-sm text-muted-foreground">Processing...</span>
                        </div>
                      </div>
                    </div>
                  )}
                  <div ref={messagesEndRef} />
                </div>
              )}
            </ScrollArea>
          </div>

          {/* Input Area */}
          <div className="p-4 border-t border-border/50 bg-background/70 backdrop-blur supports-[backdrop-filter]:bg-background/50">
            <form onSubmit={handleSubmit} className="mx-auto w-full max-w-3xl flex gap-2">
              <div className="flex-1 relative">
                <Textarea
                  ref={inputRef}
                  value={input}
                  onChange={(e) => setInput(e.target.value)}
                  onKeyDown={handleKeyDown}
                  placeholder={isInitializing ? 'Connecting to SharePoint...' : 'Type your question...'}
                  className="min-h-[52px] max-h-32 resize-none pr-12 bg-background/80"
                  disabled={isLoading || isTranscribing || isInitializing}
                />
                <Button
                  type="button" variant="ghost" size="icon"
                  className={`absolute right-2 top-1/2 -translate-y-1/2 h-8 w-8 ${isRecording ? 'text-destructive animate-pulse' : 'text-muted-foreground'}`}
                  onClick={handleToggleRecording}
                  disabled={isLoading || isTranscribing || isInitializing}
                >
                  {isTranscribing ? <Loader2 className="h-4 w-4 animate-spin" /> : isRecording ? <MicOff className="h-4 w-4" /> : <Mic className="h-4 w-4" />}
                </Button>
              </div>
              <Button type="submit" size="icon" className="h-[52px] w-[52px] shadow-sm" disabled={!input.trim() || isLoading || isInitializing}>
                <Send className="h-5 w-5" />
              </Button>
            </form>
          </div>
        </div>
      </div>
    </div>
  );
}
