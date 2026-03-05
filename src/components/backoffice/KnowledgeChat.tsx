import { useState, useRef, useEffect, useCallback } from 'react';
import { Send, Bot, User, Loader2, Sparkles, Mic, MicOff, FileText, Copy, Check, Volume2, VolumeX, RotateCcw, Clock, Maximize2, Minimize2, RefreshCw, PanelLeftClose, PanelLeft, FolderOpen, ChevronRight, HardDrive, Folder, File, ArrowLeft } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Textarea } from '@/components/ui/textarea';
import { ScrollArea } from '@/components/ui/scroll-area';
import { FormattedText } from '@/components/FormattedText';
import { Tooltip, TooltipContent, TooltipTrigger, TooltipProvider } from '@/components/ui/tooltip';
import { toast } from 'sonner';
import { supabase } from '@/integrations/supabase/client';
import { KnowledgeChatSidebar } from './KnowledgeChatSidebar';
import { useSecureAuth } from '@/hooks/useSecureAuth';
import { cn } from '@/lib/utils';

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

interface BrowseItem {
  id: string;
  name: string;
  type: 'drive' | 'folder' | 'file';
  size?: number;
  lastModified?: string;
  webUrl?: string;
  mimeType?: string;
}

interface BreadcrumbItem {
  id: string | null;
  name: string;
  type: 'root' | 'drive' | 'folder';
  driveId?: string;
}

const SESSION_STORAGE_KEY = 'bakery_chat_session';
const FOLDER_CONTEXT_KEY = 'bakery_chat_folder_context';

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

  // SharePoint folder browser state
  const [browseItems, setBrowseItems] = useState<BrowseItem[]>([]);
  const [isBrowsing, setIsBrowsing] = useState(false);
  const [breadcrumb, setBreadcrumb] = useState<BreadcrumbItem[]>([{ id: null, name: 'SharePoint', type: 'root' }]);
  const [selectedDriveId, setSelectedDriveId] = useState<string | null>(null);
  const [selectedFolderId, setSelectedFolderId] = useState<string | null>(null);
  const [selectedFolderName, setSelectedFolderName] = useState<string | null>(null);
  const [folderContext, setFolderContext] = useState<string>('');
  const [isLoadingContext, setIsLoadingContext] = useState(false);
  const [folderFileCount, setFolderFileCount] = useState(0);
  const [showBrowser, setShowBrowser] = useState(false);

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

  // Load SharePoint drives on mount and auto-navigate to "03 projects"
  useEffect(() => {
    const initSharePoint = async () => {
      setIsBrowsing(true);
      try {
        // Step 1: Load drives
        const { data: drivesData, error: drivesError } = await supabase.functions.invoke('knowledge-sharepoint-chat', {
          body: { action: 'browse' },
        });
        if (drivesError) throw drivesError;
        if (!drivesData?.success) throw new Error('Failed to browse SharePoint');
        
        const drives = drivesData.items || [];
        setBrowseItems(drives);

        if (drives.length === 0) return;

        // Step 2: Auto-select first drive
        const firstDrive = drives[0];
        setSelectedDriveId(firstDrive.id);
        const driveBreadcrumb: BreadcrumbItem[] = [
          { id: null, name: 'SharePoint', type: 'root' },
          { id: firstDrive.id, name: firstDrive.name, type: 'drive', driveId: firstDrive.id },
        ];

        // Step 3: List root items in drive to find "03 projects" folder
        const { data: rootData, error: rootError } = await supabase.functions.invoke('knowledge-sharepoint-chat', {
          body: { action: 'browse', driveId: firstDrive.id },
        });
        if (rootError) throw rootError;

        const rootItems = rootData?.items || [];
        const projectsFolder = rootItems.find((item: BrowseItem) =>
          item.type === 'folder' && item.name.toLowerCase().includes('03')
        );

        if (projectsFolder) {
          // Auto-navigate into "03 projects"
          setSelectedFolderId(projectsFolder.id);
          setBreadcrumb([...driveBreadcrumb, { id: projectsFolder.id, name: projectsFolder.name, type: 'folder', driveId: firstDrive.id }]);
          
          // Load contents of "03 projects"
          const { data: folderData } = await supabase.functions.invoke('knowledge-sharepoint-chat', {
            body: { action: 'browse', driveId: firstDrive.id, folderId: projectsFolder.id },
          });
          setBrowseItems(folderData?.items || []);

          // Auto-load context from "03 projects"
          setSelectedFolderName(projectsFolder.name);
          setIsLoadingContext(true);
          try {
            const { data: ctxData } = await supabase.functions.invoke('knowledge-sharepoint-chat', {
              body: { action: 'load-context', driveId: firstDrive.id, folderId: projectsFolder.id, breadcrumb: projectsFolder.name },
            });
            if (ctxData?.success) {
              setFolderContext(ctxData.context || '');
              setFolderFileCount(ctxData.fileCount || 0);
              toast.success(`Loaded index from "${projectsFolder.name}" (${ctxData.folderCount || 0} sub-folders)`);
            }
          } finally {
            setIsLoadingContext(false);
          }
        } else {
          // Fallback: show root items
          setBreadcrumb(driveBreadcrumb);
          setBrowseItems(rootItems);
        }
      } catch (err: any) {
        console.error('[KnowledgeChat] Init error:', err);
        toast.error('Failed to connect to SharePoint');
      } finally {
        setIsBrowsing(false);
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
        setMessages([]);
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
    if (!isLoadingHistory) inputRef.current?.focus();
  }, [isLoadingHistory]);

  // ── SharePoint browsing ──

  const browseSharePoint = async (driveId?: string, folderId?: string) => {
    setIsBrowsing(true);
    try {
      const { data, error } = await supabase.functions.invoke('knowledge-sharepoint-chat', {
        body: { action: 'browse', driveId, folderId },
      });
      if (error) throw error;
      if (!data?.success) throw new Error('Failed to browse SharePoint');
      setBrowseItems(data.items || []);
    } catch (err: any) {
      console.error('[KnowledgeChat] Browse error:', err);
      toast.error('Failed to browse SharePoint folders');
    } finally {
      setIsBrowsing(false);
    }
  };

  const handleBrowseItem = (item: BrowseItem) => {
    if (item.type === 'drive') {
      setSelectedDriveId(item.id);
      setBreadcrumb(prev => [...prev, { id: item.id, name: item.name, type: 'drive', driveId: item.id }]);
      browseSharePoint(item.id);
    } else if (item.type === 'folder') {
      setSelectedFolderId(item.id);
      setBreadcrumb(prev => [...prev, { id: item.id, name: item.name, type: 'folder', driveId: selectedDriveId || undefined }]);
      browseSharePoint(selectedDriveId!, item.id);
    }
  };

  const handleBreadcrumbNav = (index: number) => {
    const target = breadcrumb[index];
    const newBreadcrumb = breadcrumb.slice(0, index + 1);
    setBreadcrumb(newBreadcrumb);

    if (target.type === 'root') {
      setSelectedDriveId(null);
      setSelectedFolderId(null);
      browseSharePoint();
    } else if (target.type === 'drive') {
      setSelectedDriveId(target.driveId || target.id);
      setSelectedFolderId(null);
      browseSharePoint(target.driveId || target.id!);
    } else {
      setSelectedFolderId(target.id);
      browseSharePoint(target.driveId!, target.id!);
    }
  };

  const handleSelectFolder = async () => {
    if (!selectedDriveId) return;
    setIsLoadingContext(true);
    setShowBrowser(false);

    const currentBreadcrumb = breadcrumb;
    const folderName = currentBreadcrumb[currentBreadcrumb.length - 1]?.name || 'Root';
    setSelectedFolderName(folderName);

    try {
      const { data, error } = await supabase.functions.invoke('knowledge-sharepoint-chat', {
        body: { action: 'load-context', driveId: selectedDriveId, folderId: selectedFolderId, breadcrumb: folderName },
      });
      if (error) throw error;
      if (!data?.success) throw new Error('Failed to load folder context');

      setFolderContext(data.context || '');
      setFolderFileCount(data.fileCount || 0);
      toast.success(`Loaded ${data.fileCount} files from "${folderName}"`);
    } catch (err: any) {
      console.error('[KnowledgeChat] Context load error:', err);
      toast.error('Failed to load folder contents');
      setSelectedFolderName(null);
    } finally {
      setIsLoadingContext(false);
    }
  };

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

  // ── AI helper actions (expand, summarize, regenerate) ──

  const sendToAI = async (userPrompt: string): Promise<string> => {
    const { data, error } = await supabase.functions.invoke('knowledge-sharepoint-chat', {
      body: {
        action: 'chat',
        messages: [{ role: 'user', content: userPrompt }],
        folderContext,
      },
    });
    // Non-streaming fallback for auxiliary actions
    if (error) throw error;
    // If streaming, we need to read the response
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
      // Build conversation history for AI
      const chatHistory = updatedMessages.map(m => ({ role: m.role, content: m.content }));

      // Streaming fetch — use the same Supabase URL from the client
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
        body: JSON.stringify({ action: 'chat', messages: chatHistory, folderContext }),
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

      // Add empty assistant message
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

  const isAgentReady = true; // Always ready — no Copilot dependency

  // ── File icon helper ──
  const getFileIcon = (item: BrowseItem) => {
    if (item.type === 'drive') return <HardDrive className="h-4 w-4 text-primary" />;
    if (item.type === 'folder') return <Folder className="h-4 w-4 text-amber-500" />;
    return <File className="h-4 w-4 text-muted-foreground" />;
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
                {isLoadingContext ? 'Loading documents...' : selectedFolderName ? `📂 ${selectedFolderName} (${folderFileCount} files)` : 'Select a SharePoint folder to start'}
              </p>
            </div>
          </div>
          <Button variant="outline" size="sm" onClick={() => setShowBrowser(!showBrowser)} className="gap-1.5 flex-shrink-0">
            <FolderOpen className="h-4 w-4" />
            {showBrowser ? 'Hide Folders' : 'Browse Folders'}
          </Button>
        </div>

        {/* SharePoint Folder Browser (collapsible) */}
        {showBrowser && (
          <div className="border-b border-border/50 bg-card/30 max-h-64 flex flex-col">
            {/* Breadcrumb */}
            <div className="flex items-center gap-1 px-4 py-2 border-b border-border/30 text-xs overflow-x-auto flex-shrink-0">
              {breadcrumb.map((item, idx) => (
                <div key={idx} className="flex items-center gap-1 flex-shrink-0">
                  {idx > 0 && <ChevronRight className="h-3 w-3 text-muted-foreground" />}
                  <button
                    onClick={() => handleBreadcrumbNav(idx)}
                    className={cn(
                      "hover:underline truncate max-w-[120px]",
                      idx === breadcrumb.length - 1 ? "text-foreground font-medium" : "text-muted-foreground"
                    )}
                  >
                    {item.name}
                  </button>
                </div>
              ))}
            </div>

            {/* Items list */}
            <div className="flex-1 overflow-y-auto px-2 py-1">
              {isBrowsing ? (
                <div className="flex items-center justify-center py-6">
                  <Loader2 className="h-5 w-5 animate-spin text-muted-foreground" />
                </div>
              ) : browseItems.length === 0 ? (
                <p className="text-sm text-muted-foreground text-center py-4">No items found</p>
              ) : (
                <div className="space-y-0.5">
                  {/* Show folders and drives first, then files */}
                  {browseItems
                    .sort((a, b) => {
                      const order = { drive: 0, folder: 1, file: 2 };
                      return (order[a.type] || 2) - (order[b.type] || 2);
                    })
                    .map((item) => (
                      <button
                        key={item.id}
                        onClick={() => {
                          if (item.type !== 'file') handleBrowseItem(item);
                        }}
                        className={cn(
                          "w-full flex items-center gap-2 px-3 py-2 rounded-md text-sm text-left transition-colors",
                          item.type !== 'file'
                            ? "hover:bg-muted/60 cursor-pointer"
                            : "opacity-60 cursor-default"
                        )}
                      >
                        {getFileIcon(item)}
                        <span className="truncate flex-1">{item.name}</span>
                        {item.type !== 'file' && <ChevronRight className="h-3.5 w-3.5 text-muted-foreground flex-shrink-0" />}
                        {item.size && item.type === 'file' && (
                          <span className="text-xs text-muted-foreground flex-shrink-0">
                            {(item.size / 1024).toFixed(0)}KB
                          </span>
                        )}
                      </button>
                    ))}
                </div>
              )}
            </div>

            {/* Select folder button */}
            {selectedDriveId && (
              <div className="p-2 border-t border-border/30 flex-shrink-0">
                <Button
                  onClick={handleSelectFolder}
                  disabled={isLoadingContext}
                  className="w-full gap-2"
                  size="sm"
                >
                  {isLoadingContext ? <Loader2 className="h-4 w-4 animate-spin" /> : <Check className="h-4 w-4" />}
                  {isLoadingContext ? 'Loading documents...' : 'Use this folder as context'}
                </Button>
              </div>
            )}
          </div>
        )}

        {/* Messages Area */}
        <div className="flex-1 flex flex-col p-0 min-h-0 overflow-hidden">
          <div className="flex-1 min-h-0 overflow-hidden">
            <ScrollArea ref={scrollRef} className="h-full p-4">
              {isLoadingHistory ? (
                <div className="flex flex-col items-center justify-center h-full text-center space-y-4 py-12">
                  <div className="h-16 w-16 rounded-2xl bg-primary/10 flex items-center justify-center">
                    <Loader2 className="h-8 w-8 text-primary animate-spin" />
                  </div>
                  <div className="space-y-2 max-w-md">
                    <h3 className="font-semibold text-foreground">Loading history...</h3>
                    <p className="text-sm text-muted-foreground">Fetching your previous conversations</p>
                  </div>
                </div>
              ) : messages.length === 0 ? (
                <div className="flex flex-col items-center justify-center h-full text-center space-y-4 py-12">
                  <div className="h-16 w-16 rounded-2xl bg-primary/10 flex items-center justify-center">
                    <Bot className="h-8 w-8 text-primary" />
                  </div>
                  <div className="space-y-2 max-w-md">
                    <h3 className="font-semibold text-foreground">Hello! I'm Agente_KM</h3>
                    <p className="text-sm text-muted-foreground">
                      {selectedFolderName
                        ? `I have access to ${folderFileCount} files from "${selectedFolderName}". Ask me anything!`
                        : 'Select a SharePoint folder above to load documents, then ask me anything about them.'}
                    </p>
                  </div>
                  {!selectedFolderName && (
                    <Button variant="outline" size="sm" onClick={() => setShowBrowser(true)} className="gap-2">
                      <FolderOpen className="h-4 w-4" />
                      Browse SharePoint Folders
                    </Button>
                  )}
                  {selectedFolderName && (
                    <div className="flex flex-wrap gap-2 justify-center mt-4">
                      {['What documents are in this folder?', 'Summarize the key findings', 'What are the main topics covered?'].map((suggestion) => (
                        <Button key={suggestion} variant="outline" size="sm" className="text-xs"
                          onClick={() => { setInput(suggestion); inputRef.current?.focus(); }}>
                          {suggestion}
                        </Button>
                      ))}
                    </div>
                  )}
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
                        {message.role === 'assistant' && message.content && (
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
                  placeholder={isLoadingContext ? 'Loading documents...' : 'Type your question...'}
                  className="min-h-[52px] max-h-32 resize-none pr-12 bg-background/80"
                  disabled={isLoading || isTranscribing || isLoadingContext}
                />
                <Button
                  type="button" variant="ghost" size="icon"
                  className={`absolute right-2 top-1/2 -translate-y-1/2 h-8 w-8 ${isRecording ? 'text-destructive animate-pulse' : 'text-muted-foreground'}`}
                  onClick={handleToggleRecording}
                  disabled={isLoading || isTranscribing || isLoadingContext}
                >
                  {isTranscribing ? <Loader2 className="h-4 w-4 animate-spin" /> : isRecording ? <MicOff className="h-4 w-4" /> : <Mic className="h-4 w-4" />}
                </Button>
              </div>
              <Button type="submit" size="icon" className="h-[52px] w-[52px] shadow-sm" disabled={!input.trim() || isLoading || isLoadingContext}>
                <Send className="h-5 w-5" />
              </Button>
            </form>
          </div>
        </div>
      </div>
    </div>
  );
}
