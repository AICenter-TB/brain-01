/**
 * KnowledgeChat - ChatGPT-like experience for Knowledge Management
 * 
 * Features:
 * - Streaming AI responses with typing animation
 * - Audio transcription (voice input)
 * - File upload (PDF, TXT, DOCX)
 * - Chat history persistence
 * - Session management via sidebar
 * - Modern glassmorphism UI with smooth animations
 */

import { useState, useRef, useEffect, useCallback, useMemo } from 'react';
import { 
  Send, Bot, User, Loader2, Sparkles, Mic, MicOff, FileText, 
  Copy, Check, Volume2, VolumeX, Clock, Maximize2, Minimize2, 
  RefreshCw, PanelLeftClose, PanelLeft, Paperclip, X, File,
  StopCircle, ArrowDown
} from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Textarea } from '@/components/ui/textarea';
import { ScrollArea } from '@/components/ui/scroll-area';
import { Badge } from '@/components/ui/badge';
import { FormattedText } from '@/components/FormattedText';
import { Tooltip, TooltipContent, TooltipTrigger, TooltipProvider } from '@/components/ui/tooltip';
import { toast } from 'sonner';
import { supabase } from '@/integrations/supabase/client';
import { entityApi } from '@/lib/secureClient';
import { KnowledgeChatSidebar } from './KnowledgeChatSidebar';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { useSecureAuth } from '@/hooks/useSecureAuth';
import { cn } from '@/lib/utils';
import { renderPdfPagesToImages } from '@/lib/utils/pdfToImages';

// ─── Types ──────────────────────────────────────────────────────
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
  attachments?: FileAttachment[];
}

interface FileAttachment {
  name: string;
  type: string;
  size: number;
  content?: string;
  imageDataUrl?: string; // populated only for images, used for vision
  hiddenPreview?: boolean;
}

interface ProjectFolder {
  id: string;
  name: string;
}

// ─── Constants ──────────────────────────────────────────────────
const SESSION_STORAGE_KEY = 'bakery_chat_session';
const MAX_FILE_SIZE = 10 * 1024 * 1024; // 10MB
const MAX_IMAGES_PER_MESSAGE = 12;
const MAX_VISIBLE_ATTACHMENT_IMAGES = 4;
const CHAT_INPUT_MIN_HEIGHT = 112;
const CHAT_INPUT_MAX_HEIGHT = 320;
const ACCEPTED_FILE_TYPES =
  '.pdf,.txt,.md,.docx,.doc,.xlsx,.xls,.pptx,.json,.csv,.xml,.png,.jpg,.jpeg,.webp,.gif';

function hasFilesInDragEvent(dataTransfer: DataTransfer | null) {
  if (!dataTransfer) return false;
  return Array.from(dataTransfer.types || []).some(type => type === 'Files' || type === 'application/x-moz-file');
}

function getChatSessionId(): string {
  let sessionId = localStorage.getItem(SESSION_STORAGE_KEY);
  if (!sessionId) {
    sessionId = 'session-' + crypto.randomUUID();
    localStorage.setItem(SESSION_STORAGE_KEY, sessionId);
  }
  return sessionId;
}

// ─── Typing Indicator Component ─────────────────────────────────
function TypingIndicator() {
  return (
    <div className="flex items-center gap-1.5 px-1">
      <span className="h-2 w-2 rounded-full bg-primary/60 animate-bounce [animation-delay:-0.3s]" />
      <span className="h-2 w-2 rounded-full bg-primary/60 animate-bounce [animation-delay:-0.15s]" />
      <span className="h-2 w-2 rounded-full bg-primary/60 animate-bounce" />
    </div>
  );
}

// ─── Audio Pulse Animation ──────────────────────────────────────
function AudioPulse() {
  return (
    <div className="flex items-center gap-0.5">
      {[...Array(5)].map((_, i) => (
        <div
          key={i}
          className="w-1 bg-destructive rounded-full animate-pulse"
          style={{
            height: `${12 + Math.random() * 12}px`,
            animationDelay: `${i * 0.1}s`,
            animationDuration: `${0.5 + Math.random() * 0.5}s`,
          }}
        />
      ))}
    </div>
  );
}

// ─── Message Bubble Component ───────────────────────────────────
interface MessageBubbleProps {
  message: ChatMessage;
  isStreaming: boolean;
  speakingMessageId: string | null;
  onCopy: (id: string, content: string) => void;
  onSpeak: (id: string, content: string) => void;
  onGeneratePdf: (id: string, content: string) => void;
  onExpand: (id: string, content: string) => void;
  onSummarize: (id: string, content: string) => void;
  onRegenerate: (id: string) => void;
  formatTimestamp: (date: Date) => string;
}

function MessageBubble({
  message, isStreaming, speakingMessageId, onCopy, onSpeak,
  onGeneratePdf, onExpand, onSummarize, onRegenerate, formatTimestamp
}: MessageBubbleProps) {
  const isUser = message.role === 'user';
  const isWelcome = message.id.startsWith('welcome-');
  const showActions = !isUser && message.content && !isWelcome && !isStreaming;

  return (
    <div
      className={cn(
        "group w-full animate-fade-in",
        isUser ? "flex justify-end" : "flex justify-start"
      )}
    >
      <div className={cn(
        "flex gap-3 max-w-[85%] md:max-w-[75%]",
        isUser ? "flex-row-reverse" : "flex-row"
      )}>
        {/* Avatar */}
        <div className={cn(
          "flex-shrink-0 h-8 w-8 rounded-full flex items-center justify-center mt-1 transition-all duration-200",
          isUser
            ? "bg-primary shadow-lg shadow-primary/20"
            : "bg-primary/10 ring-1 ring-primary/20"
        )}>
          {isUser
            ? <User className="h-4 w-4 text-primary-foreground" />
            : <Bot className="h-4 w-4 text-primary" />
          }
        </div>

        {/* Content */}
        <div className="flex flex-col gap-1.5 min-w-0">
          {/* Attachments */}
          {message.attachments && message.attachments.length > 0 && (
            <div className="flex flex-wrap gap-2 mb-1">
              {message.attachments.filter(file => !file.hiddenPreview).map((file, idx) =>
                file.imageDataUrl ? (
                  <img
                    key={idx}
                    src={file.imageDataUrl}
                    alt={file.name}
                    className="h-24 w-24 object-cover rounded-lg border border-border/60"
                  />
                ) : (
                  <div key={idx} className="flex items-center gap-1.5 px-2.5 py-1.5 bg-muted/80 rounded-lg border border-border/60">
                    <FileText className="h-3.5 w-3.5 text-primary" />
                    <span className="text-xs font-medium truncate max-w-[150px]">{file.name}</span>
                    <Badge variant="secondary" className="text-[9px] px-1 py-0 h-4">
                      {file.type.split('/').pop()?.toUpperCase() || 'FILE'}
                    </Badge>
                  </div>
                )
              )}
              {message.attachments.filter(file => file.hiddenPreview).length > 0 && (
                <div className="flex items-center gap-1.5 px-2.5 py-1.5 bg-muted/80 rounded-lg border border-border/60">
                  <FileText className="h-3.5 w-3.5 text-primary" />
                  <span className="text-xs font-medium">+{message.attachments.filter(file => file.hiddenPreview).length} visual samples sent</span>
                </div>
              )}
            </div>
          )}

          {/* Message bubble */}
          <div className={cn(
            "rounded-2xl px-4 py-3 shadow-sm transition-all duration-200",
            isUser
              ? "bg-primary text-primary-foreground"
              : "bg-card border border-border/60 hover:border-border/80"
          )}>
            {!isUser ? (
              <div className="prose prose-sm dark:prose-invert max-w-none">
                {message.content ? (
                  <FormattedText text={message.content} />
                ) : (
                  <TypingIndicator />
                )}
              </div>
            ) : (
              <p className="text-sm whitespace-pre-wrap break-words leading-relaxed">{message.content}</p>
            )}
          </div>

          {/* Action bar for assistant messages */}
          {showActions && (
            <div className="flex items-center gap-0.5 opacity-0 group-hover:opacity-100 transition-opacity duration-200">
              <TooltipProvider delayDuration={300}>
                <Tooltip>
                  <TooltipTrigger asChild>
                    <Button variant="ghost" size="icon" className="h-7 w-7 text-muted-foreground hover:text-foreground">
                      <Clock className="h-3.5 w-3.5" />
                    </Button>
                  </TooltipTrigger>
                  <TooltipContent side="bottom"><p>{formatTimestamp(message.timestamp)}</p></TooltipContent>
                </Tooltip>

                <Tooltip>
                  <TooltipTrigger asChild>
                    <Button variant="ghost" size="icon" className="h-7 w-7 text-muted-foreground hover:text-foreground"
                      onClick={() => onCopy(message.id, message.content)}>
                      {message.isCopied ? <Check className="h-3.5 w-3.5 text-primary" /> : <Copy className="h-3.5 w-3.5" />}
                    </Button>
                  </TooltipTrigger>
                  <TooltipContent side="bottom"><p>{message.isCopied ? 'Copied!' : 'Copy'}</p></TooltipContent>
                </Tooltip>

                <Tooltip>
                  <TooltipTrigger asChild>
                    <Button variant="ghost" size="icon"
                      className={cn("h-7 w-7", speakingMessageId === message.id ? "text-primary animate-pulse" : "text-muted-foreground hover:text-foreground")}
                      onClick={() => onSpeak(message.id, message.content)}>
                      {speakingMessageId === message.id ? <VolumeX className="h-3.5 w-3.5" /> : <Volume2 className="h-3.5 w-3.5" />}
                    </Button>
                  </TooltipTrigger>
                  <TooltipContent side="bottom"><p>{speakingMessageId === message.id ? 'Stop audio' : 'Listen'}</p></TooltipContent>
                </Tooltip>

                <Tooltip>
                  <TooltipTrigger asChild>
                    <Button variant="ghost" size="icon" className="h-7 w-7 text-muted-foreground hover:text-foreground"
                      onClick={() => onGeneratePdf(message.id, message.content)} disabled={message.isGeneratingPdf}>
                      {message.isGeneratingPdf ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <FileText className="h-3.5 w-3.5" />}
                    </Button>
                  </TooltipTrigger>
                  <TooltipContent side="bottom"><p>{message.isGeneratingPdf ? 'Generating...' : 'Save as PDF'}</p></TooltipContent>
                </Tooltip>

                <Tooltip>
                  <TooltipTrigger asChild>
                    <Button variant="ghost" size="icon" className="h-7 w-7 text-muted-foreground hover:text-foreground"
                      onClick={() => onExpand(message.id, message.content)}
                      disabled={message.isExpanding || message.isSummarizing || message.isRegenerating}>
                      {message.isExpanding ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Maximize2 className="h-3.5 w-3.5" />}
                    </Button>
                  </TooltipTrigger>
                  <TooltipContent side="bottom"><p>{message.isExpanding ? 'Expanding...' : 'Expand'}</p></TooltipContent>
                </Tooltip>

                <Tooltip>
                  <TooltipTrigger asChild>
                    <Button variant="ghost" size="icon" className="h-7 w-7 text-muted-foreground hover:text-foreground"
                      onClick={() => onSummarize(message.id, message.content)}
                      disabled={message.isExpanding || message.isSummarizing || message.isRegenerating}>
                      {message.isSummarizing ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Minimize2 className="h-3.5 w-3.5" />}
                    </Button>
                  </TooltipTrigger>
                  <TooltipContent side="bottom"><p>{message.isSummarizing ? 'Summarizing...' : 'Summarize'}</p></TooltipContent>
                </Tooltip>

                <Tooltip>
                  <TooltipTrigger asChild>
                    <Button variant="ghost" size="icon" className="h-7 w-7 text-muted-foreground hover:text-foreground"
                      onClick={() => onRegenerate(message.id)}
                      disabled={message.isExpanding || message.isSummarizing || message.isRegenerating}>
                      {message.isRegenerating ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <RefreshCw className="h-3.5 w-3.5" />}
                    </Button>
                  </TooltipTrigger>
                  <TooltipContent side="bottom"><p>{message.isRegenerating ? 'Regenerating...' : 'Regenerate'}</p></TooltipContent>
                </Tooltip>
              </TooltipProvider>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

// ─── Welcome Screen Component ───────────────────────────────────
interface WelcomeScreenProps {
  onSuggestionClick: (text: string) => void;
}

function WelcomeScreen({ onSuggestionClick }: WelcomeScreenProps) {
  const suggestions = [
    { icon: '📊', text: 'Summarize the latest project status' },
    { icon: '📋', text: 'List all active projects and their clients' },
    { icon: '🔍', text: 'Search for documents about strategy' },
    { icon: '📈', text: 'Generate a progress report' },
  ];

  return (
    <div className="flex flex-col items-center justify-center h-full text-center px-4 animate-fade-in">
      {/* Logo/Avatar */}
      <div className="relative mb-6">
        <div className="h-20 w-20 rounded-3xl bg-gradient-to-br from-primary/20 to-primary/5 border border-primary/20 flex items-center justify-center shadow-xl shadow-primary/10">
          <Sparkles className="h-10 w-10 text-primary" />
        </div>
        <div className="absolute -bottom-1 -right-1 h-6 w-6 rounded-full bg-green-500 border-2 border-background flex items-center justify-center">
          <div className="h-2 w-2 rounded-full bg-white" />
        </div>
      </div>

      <h2 className="text-2xl font-bold text-foreground mb-2">Agente_KM</h2>
      <p className="text-muted-foreground text-sm max-w-md mb-8">
        Your Knowledge Management assistant. Ask about projects, documents, or upload files for analysis.
      </p>

      {/* Suggestion chips */}
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 max-w-lg w-full">
        {suggestions.map((suggestion, idx) => (
          <button
            key={idx}
            onClick={() => onSuggestionClick(suggestion.text)}
            className={cn(
              "flex items-start gap-3 p-3.5 rounded-xl text-left",
              "bg-card border border-border/60 hover:border-primary/40 hover:bg-primary/5",
              "transition-all duration-200 hover:shadow-md hover:-translate-y-0.5",
              "group cursor-pointer"
            )}
          >
            <span className="text-lg flex-shrink-0 mt-0.5">{suggestion.icon}</span>
            <span className="text-sm text-muted-foreground group-hover:text-foreground transition-colors leading-snug">
              {suggestion.text}
            </span>
          </button>
        ))}
      </div>
    </div>
  );
}

// ─── Main Component ─────────────────────────────────────────────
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
  const [isStreamingActive, setIsStreamingActive] = useState(false);
  const [showScrollButton, setShowScrollButton] = useState(false);

  // File upload state
  const [attachedFiles, setAttachedFiles] = useState<FileAttachment[]>([]);
  const [isProcessingFile, setIsProcessingFile] = useState(false);
  const [isDraggingFile, setIsDraggingFile] = useState(false);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const dragCounterRef = useRef(0);

  // SharePoint navigation state
  const [driveId, setDriveId] = useState<string | null>(null);
  const [projectsFolderId, setProjectsFolderId] = useState<string | null>(null);
  const [projectFolders, setProjectFolders] = useState<ProjectFolder[]>([]);
  const [folderContext, setFolderContext] = useState<string>('');
  const [catalogContext, setCatalogContext] = useState<string>('');
  const [selectedProjectName, setSelectedProjectName] = useState<string | null>(null);
  const [isInitializing, setIsInitializing] = useState(true);
  // Model is selected automatically by the backend (multimodal-capable model).

  const scrollContainerRef = useRef<HTMLDivElement>(null);
  const messagesEndRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLTextAreaElement>(null);
  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const chunksRef = useRef<Blob[]>([]);
  const speechSynthRef = useRef<SpeechSynthesisUtterance | null>(null);
  const abortControllerRef = useRef<AbortController | null>(null);

  // ─── Auto-resize textarea ──────────────────────────────────────
  useEffect(() => {
    if (inputRef.current) {
      inputRef.current.style.height = 'auto';
      inputRef.current.style.height = `${Math.min(
        Math.max(inputRef.current.scrollHeight, CHAT_INPUT_MIN_HEIGHT),
        CHAT_INPUT_MAX_HEIGHT,
      )}px`;
    }
  }, [input]);

  // ─── Scroll management ─────────────────────────────────────────
  const scrollToBottom = useCallback((behavior: ScrollBehavior = 'smooth') => {
    setTimeout(() => {
      messagesEndRef.current?.scrollIntoView({ behavior });
    }, 50);
  }, []);

  const handleScroll = useCallback(() => {
    const container = scrollContainerRef.current;
    if (!container) return;
    const scrollParent = container.querySelector('[data-radix-scroll-area-viewport]');
    if (!scrollParent) return;
    const { scrollHeight, scrollTop, clientHeight } = scrollParent;
    setShowScrollButton(scrollHeight - scrollTop - clientHeight > 100);
  }, []);

  useEffect(() => {
    scrollToBottom('instant');
  }, [messages.length, scrollToBottom]);

  // ─── SharePoint initialization ─────────────────────────────────
  useEffect(() => {
    const initSharePoint = async () => {
      setIsInitializing(true);
      try {
        const { data: drivesData, error: drivesError } = await supabase.functions.invoke('knowledge-sharepoint-chat', {
          body: { action: 'browse' },
        });
        if (drivesError) throw drivesError;
        const drives = drivesData?.items || [];
        if (drives.length === 0) throw new Error('No SharePoint drives found');

        const firstDriveId = drives[0].id;
        setDriveId(firstDriveId);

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

        const { data: catalogData, error: catalogError } = await supabase.functions.invoke('knowledge-sharepoint-chat', {
          body: { action: 'load-catalog', driveId: firstDriveId, folderId: projectsFolder.id },
        });
        if (catalogError) throw catalogError;

        const folders: ProjectFolder[] = catalogData?.folders || [];
        setProjectFolders(folders);
        const catalog = catalogData?.catalog || '';
        setCatalogContext(catalog);
        setFolderContext(catalog);
      } catch (err: any) {
        console.error('[KnowledgeChat] Init error:', err);
        toast.error('Failed to connect to SharePoint');
      } finally {
        setIsInitializing(false);
      }
    };
    initSharePoint();
  }, []);

  // ─── Load chat history ─────────────────────────────────────────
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
          setMessages([]);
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

  // ─── Project navigation ────────────────────────────────────────
  const tryNavigateToProject = useCallback(async (userMessage: string): Promise<string | null> => {
    if (!driveId || !projectsFolderId || projectFolders.length === 0) return null;
    const lowerMsg = userMessage.toLowerCase();
    const matchedFolder = projectFolders.find(f => {
      const words = f.name.toLowerCase().split(/[\s\-_]+/).filter(w => w.length > 2);
      return words.some(word => lowerMsg.includes(word));
    });
    if (!matchedFolder) {
      if (selectedProjectName) {
        setSelectedProjectName(null);
        setFolderContext('');
        return '__BACK_TO_CATALOG__';
      }
      return null;
    }
    if (selectedProjectName === matchedFolder.name) return null;
    try {
      const { data, error } = await supabase.functions.invoke('knowledge-sharepoint-chat', {
        body: { action: 'load-project-context', driveId, folderId: matchedFolder.id },
      });
      if (error) throw error;
      if (data?.success) {
        setFolderContext(data.context || '');
        setSelectedProjectName(matchedFolder.name);
        return matchedFolder.name;
      }
    } catch (err) {
      console.error('[KnowledgeChat] Error navigating to project:', err);
    }
    return null;
  }, [driveId, projectsFolderId, projectFolders, selectedProjectName]);

  // ─── File upload handling ──────────────────────────────────────
  const processFiles = useCallback(async (files: FileList | File[]) => {
    const fileArray = Array.from(files);
    if (fileArray.length === 0) return;

    setIsProcessingFile(true);
    const newAttachments: FileAttachment[] = [];

    for (const file of fileArray) {
      if (file.size > MAX_FILE_SIZE) {
        toast.error(`File "${file.name}" exceeds 10MB limit.`);
        continue;
      }

      const lower = file.name.toLowerCase();
      const isImage =
        file.type.startsWith('image/') ||
        /\.(png|jpe?g|webp|gif)$/i.test(lower);
      const isPdf = file.type === 'application/pdf' || lower.endsWith('.pdf');
      const isPlainText =
        file.type.includes('text') ||
        lower.endsWith('.txt') ||
        lower.endsWith('.md') ||
        lower.endsWith('.csv') ||
        lower.endsWith('.json') ||
        lower.endsWith('.xml');
      const isOfficeDoc =
        lower.endsWith('.docx') ||
        lower.endsWith('.doc') ||
        lower.endsWith('.pptx') ||
        lower.endsWith('.xlsx') ||
        lower.endsWith('.xls');

      try {
        if (isImage) {
          // Read as data URL — sent directly as multimodal input to the model.
          const dataUrl: string = await new Promise((resolve, reject) => {
            const reader = new FileReader();
            reader.onload = () => resolve(reader.result as string);
            reader.onerror = () => reject(new Error('image read failed'));
            reader.readAsDataURL(file);
          });
          newAttachments.push({
            name: file.name,
            type: file.type || 'image/*',
            size: file.size,
            imageDataUrl: dataUrl,
          });
          continue;
        }

        let content = '';

        if (isPlainText) {
          content = await file.text();
        } else if (isPdf || isOfficeDoc) {
          const extractToast = toast.loading(`Vectorizing "${file.name}", please wait...`);

          const buffer = await file.arrayBuffer();
          const bytes = new Uint8Array(buffer);
          let binary = '';
          const chunkSize = 0x8000;
          for (let i = 0; i < bytes.length; i += chunkSize) {
            binary += String.fromCharCode(...bytes.subarray(i, i + chunkSize));
          }
          const base64 = btoa(binary);

          const { data: extracted, error: extractError } = await entityApi.call(
            'vectorize-uploaded-document',
            'extrair_texto',
            {
              file_name: file.name,
              file_type: file.type || (isPdf ? 'application/pdf' : 'application/octet-stream'),
              file_base64: base64,
              max_chars: 80000,
            },
          );

          toast.dismiss(extractToast);

          if (extractError || !extracted?.text) {
            console.error('Failed to extract document text:', extractError);
            toast.error(`Could not read "${file.name}". The agent will not have access to its content.`);
            content = `[Could not extract content from ${file.name}]`;
          } else {
            content = extracted.text;
            const truncatedNote = extracted.truncated ? ' (truncated)' : '';
            toast.success(`"${file.name}" indexed (${extracted.char_count.toLocaleString()} chars${truncatedNote})`);
          }
        } else {
          content = `[Unsupported binary file: ${file.name}, ${file.size} bytes]`;
          toast.warning(`File type not supported for content extraction: ${file.name}`);
        }

        newAttachments.push({
          name: file.name,
          type: file.type || 'application/octet-stream',
          size: file.size,
          content: content.substring(0, 80000),
        });

        // Attach only a compact visual sample. Large PDFs stay usable in the UI
        // while the model still receives representative rendered pages.
        if (isPdf) {
          try {
            const pages = await renderPdfPagesToImages(file, { maxPages: 4 });
            if (pages.length > 0 && pages[0].totalPages > pages.length) {
              toast.info(`"${file.name}" has ${pages[0].totalPages} pages. Using ${pages.length} visual samples plus extracted text.`);
            }
            for (const page of pages) {
              newAttachments.push({
                name: page.name,
                type: 'image/jpeg',
                size: 0,
                imageDataUrl: page.dataUrl,
                // PDF-derived samples are sent to the model but never shown in the UI.
                hiddenPreview: true,
              });
            }
          } catch (err) {
            console.warn('PDF page rendering failed:', err);
          }
        }
      } catch (err) {
        console.error('Error reading file:', err);
        toast.error(`Failed to read "${file.name}"`);
      }
    }

    setAttachedFiles(prev => {
      // Cap total images to MAX_IMAGES_PER_MESSAGE
      const merged = [...prev, ...newAttachments];
      const images = merged.filter(a => a.imageDataUrl);
      if (images.length > MAX_IMAGES_PER_MESSAGE) {
        toast.warning(`Only ${MAX_IMAGES_PER_MESSAGE} images allowed per message. Extra images discarded.`);
        const nonImages = merged.filter(a => !a.imageDataUrl);
        return [
          ...nonImages,
          ...images.slice(0, MAX_IMAGES_PER_MESSAGE).map((image, index) => ({
            ...image,
            hiddenPreview: image.hiddenPreview || index >= MAX_VISIBLE_ATTACHMENT_IMAGES,
          })),
        ];
      }
      let visibleImageIndex = 0;
      return merged.map(attachment => {
        if (!attachment.imageDataUrl) return attachment;
        // Preserve PDF-derived samples as hidden; they're sent to the model but never shown.
        if (attachment.hiddenPreview) return attachment;
        const hiddenPreview = visibleImageIndex >= MAX_VISIBLE_ATTACHMENT_IMAGES;
        visibleImageIndex += 1;
        return { ...attachment, hiddenPreview };
      });
    });
    setIsProcessingFile(false);
    inputRef.current?.focus();
  }, []);

  const handleFileSelect = useCallback(async (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = e.target.files;
    if (files) await processFiles(files);
    e.target.value = '';
  }, [processFiles]);

  const attachImagesFromClipboard = useCallback((clipboard: DataTransfer | null) => {
    if (!clipboard || isLoading || isProcessingFile) return false;
    const imageFiles: File[] = [];

    for (const file of Array.from(clipboard.files || [])) {
      if (file.type.startsWith('image/')) imageFiles.push(file);
    }

    for (const item of Array.from(clipboard.items || [])) {
      if (item.kind === 'file' && item.type.startsWith('image/')) {
        const file = item.getAsFile();
        if (file) imageFiles.push(file);
      }
    }

    if (imageFiles.length === 0) return false;
    const uniqueFiles = imageFiles.filter((file, index, list) =>
      list.findIndex(other => other.name === file.name && other.size === file.size && other.type === file.type) === index
    );
    processFiles(uniqueFiles);
    return true;
  }, [isLoading, isProcessingFile, processFiles]);

  // Paste handler — capture images pasted from clipboard
  const handlePaste = useCallback((e: React.ClipboardEvent<HTMLTextAreaElement>) => {
    if (attachImagesFromClipboard(e.clipboardData)) e.preventDefault();
  }, [attachImagesFromClipboard]);

  useEffect(() => {
    const handleWindowPaste = (e: ClipboardEvent) => {
      if (document.activeElement === inputRef.current) return;
      if (attachImagesFromClipboard(e.clipboardData)) e.preventDefault();
    };
    window.addEventListener('paste', handleWindowPaste);
    return () => window.removeEventListener('paste', handleWindowPaste);
  }, [attachImagesFromClipboard]);

  // Drag and drop handlers
  const handleDragEnter = useCallback((e: React.DragEvent) => {
    if (!hasFilesInDragEvent(e.dataTransfer)) return;
    e.preventDefault();
    e.stopPropagation();
    e.dataTransfer.dropEffect = isLoading || isProcessingFile ? 'none' : 'copy';
    dragCounterRef.current += 1;
    setIsDraggingFile(true);
  }, [isLoading, isProcessingFile]);

  const handleDragLeave = useCallback((e: React.DragEvent) => {
    if (!hasFilesInDragEvent(e.dataTransfer)) return;
    e.preventDefault();
    e.stopPropagation();
    dragCounterRef.current = Math.max(0, dragCounterRef.current - 1);
    if (dragCounterRef.current === 0) setIsDraggingFile(false);
  }, []);

  const handleDragOver = useCallback((e: React.DragEvent) => {
    if (!hasFilesInDragEvent(e.dataTransfer)) return;
    e.preventDefault();
    e.stopPropagation();
    e.dataTransfer.dropEffect = isLoading || isProcessingFile ? 'none' : 'copy';
    setIsDraggingFile(true);
  }, [isLoading, isProcessingFile]);

  const handleDrop = useCallback((e: React.DragEvent) => {
    if (!hasFilesInDragEvent(e.dataTransfer)) return;
    e.preventDefault();
    e.stopPropagation();
    dragCounterRef.current = 0;
    setIsDraggingFile(false);
    if (isLoading || isProcessingFile) return;
    const files = e.dataTransfer?.files;
    if (files && files.length > 0) processFiles(files);
  }, [isLoading, isProcessingFile, processFiles]);

  const preventWindowFileDrop = useCallback((e: DragEvent) => {
    if (!hasFilesInDragEvent(e.dataTransfer)) return;
    e.preventDefault();
  }, []);

  useEffect(() => {
    window.addEventListener('dragover', preventWindowFileDrop);
    window.addEventListener('drop', preventWindowFileDrop);
    return () => {
      window.removeEventListener('dragover', preventWindowFileDrop);
      window.removeEventListener('drop', preventWindowFileDrop);
    };
  }, [preventWindowFileDrop]);

  const removeAttachment = useCallback((index: number) => {
    setAttachedFiles(prev => prev.filter((_, i) => i !== index));
  }, []);

  // ─── Audio recording ──────────────────────────────────────────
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

  // ─── Message actions ───────────────────────────────────────────
  const handleGeneratePdf = async (messageId: string, content: string) => {
    setMessages(prev => prev.map(m => m.id === messageId ? { ...m, isGeneratingPdf: true } : m));
    try {
      const docTitle = `Knowledge Base - ${new Date().toLocaleDateString('en-US')}`;
      const { data, error } = await supabase.functions.invoke('generate-knowledge-pdf', {
        body: { content, title: docTitle }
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

        // Persist document in agent_documents for project context
        // Try to resolve projectId from the selected project name
        if (selectedProjectName && userId) {
          try {
            const { data: projectMatch } = await supabase
              .from('projects')
              .select('id')
              .ilike('nome', `%${selectedProjectName}%`)
              .limit(1)
              .single();

            if (projectMatch?.id) {
              const CHAT_BRAIN_AGENT_ID = '00000000-0000-0000-0000-000000000001';
              await supabase.from('agent_documents').insert({
                project_id: projectMatch.id,
                agent_id: CHAT_BRAIN_AGENT_ID,
                title: docTitle,
                content: content,
                document_type: 'chat_brain',
                status: 'generated',
                metadata: { origin: 'chat_brain', session_id: sessionId, file_type: 'pdf' } as any,
              });
            }
          } catch (persistErr) {
            console.error('Failed to persist Chat Brain document:', persistErr);
          }
        }
      }
    } catch (error: any) {
      console.error('PDF generation error:', error);
      toast.error('Error generating PDF.');
    } finally {
      setMessages(prev => prev.map(m => m.id === messageId ? { ...m, isGeneratingPdf: false } : m));
    }
  };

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
    } catch (error: any) {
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
    } catch (error: any) {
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
    } catch (error: any) {
      toast.error('Failed to regenerate');
      setMessages(prev => prev.map(m => m.id === messageId ? { ...m, isRegenerating: false } : m));
    }
  };

  // ─── Text-to-speech ────────────────────────────────────────────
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

  // ─── Session management ────────────────────────────────────────
  const handleSessionChange = useCallback((newSessionId: string) => {
    window.speechSynthesis.cancel();
    setSpeakingMessageId(null);
    setIsLoadingHistory(true);
    localStorage.setItem(SESSION_STORAGE_KEY, newSessionId);
    setSessionId(newSessionId);
    setMessages([]);
    setAttachedFiles([]);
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
    setAttachedFiles([]);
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

  // ─── Stop generation ───────────────────────────────────────────
  const handleStopGeneration = useCallback(() => {
    if (abortControllerRef.current) {
      abortControllerRef.current.abort();
      abortControllerRef.current = null;
    }
    setIsLoading(false);
    setIsStreamingActive(false);
  }, []);

  // ─── Submit message (streaming) ────────────────────────────────
  const handleSubmit = async (e?: React.FormEvent) => {
    e?.preventDefault();
    const trimmedInput = input.trim();
    if ((!trimmedInput && attachedFiles.length === 0) || isLoading || !userId) return;

    // Separate images (sent as multimodal) from text-bearing attachments.
    const imageAttachments = attachedFiles.filter(f => f.imageDataUrl);
    const textAttachments = attachedFiles.filter(f => !f.imageDataUrl);
    const imageDataUrls = imageAttachments.map(f => f.imageDataUrl!).slice(0, MAX_IMAGES_PER_MESSAGE);

    // Build message content with text-file context only (images go separately)
    let messageContent = trimmedInput;
    if (textAttachments.length > 0) {
      const fileContextParts = textAttachments.map(f => {
        if (f.content && f.content.length > 0 && !f.content.startsWith('[Binary')) {
          return `[File: "${f.name}" (${f.type})]\n${f.content}`;
        }
        return `[Attached file: "${f.name}" (${f.type}, ${f.size} bytes)]`;
      });
      messageContent = fileContextParts.join('\n\n') + (trimmedInput ? `\n\n${trimmedInput}` : '\n\nAnalyze the attached document(s).');
    }
    if (!messageContent && imageAttachments.length > 0) {
      messageContent = 'Analyze the attached image(s).';
    }

    const displayContent = trimmedInput || 'Analyze the attached document(s)';
    const userMessageId = crypto.randomUUID();
    const userMessage: ChatMessage = {
      id: userMessageId,
      role: 'user',
      content: displayContent,
      timestamp: new Date(),
      attachments: attachedFiles.length > 0 ? [...attachedFiles] : undefined,
    };

    const updatedMessages = [...messages, userMessage];
    setMessages(updatedMessages);
    setInput('');
    setAttachedFiles([]);
    setIsLoading(true);
    setIsStreamingActive(true);
    scrollToBottom();

    if (isFirstMessage) {
      await createSessionInDatabase(displayContent);
      setIsFirstMessage(false);
    }

    const controller = new AbortController();
    abortControllerRef.current = controller;

    try {
      const navigatedProject = await tryNavigateToProject(messageContent);
      let currentContext = '';
      const wentBackToCatalog = navigatedProject === '__BACK_TO_CATALOG__';

      if (navigatedProject && !wentBackToCatalog) {
        const { data: ctxData } = await supabase.functions.invoke('knowledge-sharepoint-chat', {
          body: { action: 'load-project-context', driveId, folderId: projectFolders.find(f => f.name === navigatedProject)?.id },
        });
        if (ctxData?.success) currentContext = ctxData.context || '';
      } else if (!wentBackToCatalog && selectedProjectName && folderContext) {
        currentContext = folderContext;
      }

      const MAX_CATALOG_CHARS = 30000;
      const MAX_PROJECT_CONTEXT_CHARS = 60000;
      const MAX_TOTAL_CONTEXT_CHARS = 80000;
      const MAX_HISTORY_MESSAGES = 10;
      const MAX_MESSAGE_CHARS = 8000;

      const isInProjectMode = !wentBackToCatalog && currentContext && currentContext.length > 200;
      if (isInProjectMode) {
        if (currentContext.length > MAX_PROJECT_CONTEXT_CHARS) {
          currentContext = currentContext.substring(0, MAX_PROJECT_CONTEXT_CHARS) + '\n\n[... project context truncated ...]';
        }
      } else {
        let truncatedCatalog = catalogContext;
        if (truncatedCatalog && truncatedCatalog.length > MAX_CATALOG_CHARS) {
          truncatedCatalog = truncatedCatalog.substring(0, MAX_CATALOG_CHARS) + '\n\n[... catalog truncated ...]';
        }
        if (truncatedCatalog) {
          currentContext = `## Catálogo de Projetos (catalogo.json):\n${truncatedCatalog}`;
        }
      }

      if (currentContext.length > MAX_TOTAL_CONTEXT_CHARS) {
        currentContext = currentContext.substring(0, MAX_TOTAL_CONTEXT_CHARS) + '\n\n[... context truncated ...]';
      }

      const chatHistory = updatedMessages
        .filter(m => !m.id.startsWith('welcome-') && !m.id.startsWith('error-'))
        .slice(-MAX_HISTORY_MESSAGES)
        .map(m => ({
          role: m.role,
          content: m.content.length > MAX_MESSAGE_CHARS
            ? m.content.substring(0, MAX_MESSAGE_CHARS) + '\n\n[... message truncated ...]'
            : m.content,
        }));

      // Replace the last user message with the full content (including file context)
      if (chatHistory.length > 0 && chatHistory[chatHistory.length - 1].role === 'user') {
        chatHistory[chatHistory.length - 1].content = messageContent.length > MAX_MESSAGE_CHARS
          ? messageContent.substring(0, MAX_MESSAGE_CHARS) + '\n\n[... message truncated ...]'
          : messageContent;
      }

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
        body: JSON.stringify({ action: 'chat', messages: chatHistory, folderContext: currentContext, images: imageDataUrls }),
        signal: controller.signal,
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
            }
          } catch {
            textBuffer = line + '\n' + textBuffer;
            break;
          }
        }
      }

      // Persist messages
      supabase.from('knowledge_chat_messages').insert([
        { user_id: userId, session_id: sessionId, role: 'user', content: displayContent },
        { user_id: userId, session_id: sessionId, role: 'assistant', content: assistantContent },
      ]).then(({ error: insertErr }) => {
        if (insertErr) console.error('[KnowledgeChat] Persist error:', insertErr);
      });

    } catch (error: any) {
      if (error.name === 'AbortError') {
        toast.info('Generation stopped.');
      } else {
        console.error('Chat error:', error);
        toast.error(error.message || 'Error processing message.');
        setMessages(prev => [...prev, {
          id: crypto.randomUUID(), role: 'assistant',
          content: 'Sorry, an error occurred. Please try again.', timestamp: new Date(),
        }]);
      }
    } finally {
      setIsLoading(false);
      setIsStreamingActive(false);
      abortControllerRef.current = null;
      inputRef.current?.focus();
    }
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLTextAreaElement>) => {
    if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); handleSubmit(); }
  };

  const handleSuggestionClick = useCallback((text: string) => {
    setInput(text);
    setTimeout(() => handleSubmit(), 50);
  }, []);

  // Compute whether to show welcome screen
  const showWelcome = !isLoadingHistory && !isInitializing && messages.length === 0;

  return (
    <div
      className="flex h-[calc(100vh-12rem)] gap-0 overflow-hidden rounded-xl border border-border/40 bg-background shadow-lg"
      onDragEnter={handleDragEnter}
      onDragOver={handleDragOver}
      onDragLeave={handleDragLeave}
      onDrop={handleDrop}
    >
      {/* Hidden file input */}
      <input
        ref={fileInputRef}
        type="file"
        accept={ACCEPTED_FILE_TYPES}
        multiple
        className="hidden"
        onChange={handleFileSelect}
      />

      {/* Session Sidebar */}
      <div className={cn(
        "transition-all duration-300 ease-in-out overflow-hidden border-r border-border/40",
        sidebarOpen ? 'w-56' : 'w-0'
      )}>
        <div className="w-56 h-full bg-card/30 backdrop-blur-sm">
          <KnowledgeChatSidebar
            currentSessionId={sessionId}
            onSessionChange={handleSessionChange}
            onNewChat={handleNewChat}
            userId={userId}
          />
        </div>
      </div>

      {/* Main Chat */}
      <div className="flex-1 flex flex-col min-w-0 overflow-hidden">
        {/* Header */}
        <div className="flex items-center justify-between px-4 py-3 border-b border-border/40 bg-card/30 backdrop-blur-md flex-shrink-0">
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
                <div className="relative">
                  <Sparkles className="h-5 w-5 text-primary flex-shrink-0" />
                </div>
                <span className="truncate">Agente_KM</span>
              </h2>
              <p className="text-xs text-muted-foreground truncate">
                {isInitializing ? 'Connecting to SharePoint...' : selectedProjectName ? `📂 ${selectedProjectName}` : 'Knowledge Management Assistant'}
              </p>
            </div>
          </div>
          <div className="flex items-center gap-2">
            {selectedProjectName && (
              <Badge variant="secondary" className="text-xs shrink-0">
                {selectedProjectName}
              </Badge>
            )}
          </div>
        </div>

        {/* Messages Area */}
        <div className="flex-1 min-h-0 overflow-hidden relative">
          <ScrollArea ref={scrollContainerRef} className="h-full" onScrollCapture={handleScroll}>
            {(isLoadingHistory || isInitializing) ? (
              <div className="flex flex-col items-center justify-center h-full text-center space-y-4 py-20">
                <div className="h-16 w-16 rounded-2xl bg-primary/10 flex items-center justify-center animate-pulse">
                  <Loader2 className="h-8 w-8 text-primary animate-spin" />
                </div>
                <div className="space-y-2 max-w-md">
                  <h3 className="font-semibold text-foreground">
                    {isInitializing ? 'Connecting to SharePoint...' : 'Loading history...'}
                  </h3>
                  <p className="text-sm text-muted-foreground">
                    {isInitializing ? 'Reading project folders' : 'Fetching your previous conversations'}
                  </p>
                </div>
              </div>
            ) : showWelcome ? (
              <WelcomeScreen onSuggestionClick={(text) => { setInput(text); }} />
            ) : (
              <div className="mx-auto w-full max-w-3xl space-y-5 p-4 pb-6">
                {messages.map((message, idx) => (
                  <MessageBubble
                    key={message.id}
                    message={message}
                    isStreaming={isStreamingActive && idx === messages.length - 1 && message.role === 'assistant'}
                    speakingMessageId={speakingMessageId}
                    onCopy={handleCopyMessage}
                    onSpeak={handleSpeakMessage}
                    onGeneratePdf={handleGeneratePdf}
                    onExpand={handleExpandMessage}
                    onSummarize={handleSummarizeMessage}
                    onRegenerate={handleRegenerateMessage}
                    formatTimestamp={formatTimestamp}
                  />
                ))}

                {/* Loading indicator when waiting for first token */}
                {isLoading && !isStreamingActive && (
                  <div className="flex gap-3 justify-start animate-fade-in">
                    <div className="flex-shrink-0 h-8 w-8 rounded-full bg-primary/10 ring-1 ring-primary/20 flex items-center justify-center">
                      <Bot className="h-4 w-4 text-primary" />
                    </div>
                    <div className="bg-card border border-border/60 rounded-2xl px-4 py-3">
                      <TypingIndicator />
                    </div>
                  </div>
                )}

                <div ref={messagesEndRef} />
              </div>
            )}
          </ScrollArea>

          {/* Scroll to bottom FAB */}
          {showScrollButton && (
            <Button
              variant="secondary"
              size="icon"
              className="absolute bottom-4 right-4 h-9 w-9 rounded-full shadow-lg border border-border/60 z-10 animate-fade-in"
              onClick={() => scrollToBottom()}
            >
              <ArrowDown className="h-4 w-4" />
            </Button>
          )}
        </div>

        {/* Input Area */}
        <div
          className="relative p-3 md:p-4 border-t border-border/40 bg-background/80 backdrop-blur-md"
          onDragEnter={handleDragEnter}
          onDragOver={handleDragOver}
          onDragLeave={handleDragLeave}
          onDrop={handleDrop}
        >
          {isDraggingFile && (
            <div className="absolute inset-0 z-20 flex items-center justify-center rounded-lg border-2 border-dashed border-primary bg-primary/10 backdrop-blur-sm pointer-events-none animate-fade-in">
              <div className="flex flex-col items-center gap-2 text-primary">
                <Paperclip className="h-8 w-8" />
                <p className="text-sm font-semibold">Drop files to attach</p>
                <p className="text-xs text-muted-foreground">Images, PDFs, Office docs and text files</p>
              </div>
            </div>
          )}
          {/* Attached files preview */}
          {attachedFiles.length > 0 && (
            <div className="mx-auto max-w-3xl mb-3 flex flex-wrap gap-2 animate-fade-in">
              {attachedFiles.map((file, originalIndex) => ({ file, originalIndex })).filter(({ file }) => !file.hiddenPreview).map(({ file, originalIndex }) => (
                <div
                  key={originalIndex}
                  className="relative flex items-center gap-2 px-3 py-2 bg-muted/80 rounded-xl border border-border/60 group"
                >
                  {file.imageDataUrl ? (
                    <img src={file.imageDataUrl} alt={file.name} className="h-10 w-10 object-cover rounded-md" />
                  ) : (
                    <File className="h-4 w-4 text-primary flex-shrink-0" />
                  )}
                  <span className="text-xs font-medium truncate max-w-[150px]">{file.name}</span>
                  <Badge variant="secondary" className="text-[9px] px-1.5 py-0 h-4">
                    {(file.size / 1024).toFixed(0)}KB
                  </Badge>
                  <Button
                    variant="ghost"
                    size="icon"
                    className="h-5 w-5 opacity-60 hover:opacity-100 text-muted-foreground"
                    onClick={() => removeAttachment(originalIndex)}
                  >
                    <X className="h-3 w-3" />
                  </Button>
                </div>
              ))}
              {attachedFiles.filter(file => file.hiddenPreview).length > 0 && (
                <div className="flex items-center gap-2 px-3 py-2 bg-muted/80 rounded-xl border border-border/60">
                  <File className="h-4 w-4 text-primary flex-shrink-0" />
                  <span className="text-xs font-medium">+{attachedFiles.filter(file => file.hiddenPreview).length} visual samples</span>
                </div>
              )}
            </div>
          )}

          {/* Recording indicator */}
          {isRecording && (
            <div className="mx-auto max-w-3xl mb-3 flex items-center gap-3 px-4 py-2.5 bg-destructive/10 border border-destructive/20 rounded-xl animate-fade-in">
              <AudioPulse />
              <span className="text-sm font-medium text-destructive">Recording...</span>
              <span className="text-xs text-muted-foreground">Click the mic button to stop</span>
            </div>
          )}

          {/* Transcribing indicator */}
          {isTranscribing && (
            <div className="mx-auto max-w-3xl mb-3 flex items-center gap-3 px-4 py-2.5 bg-primary/10 border border-primary/20 rounded-xl animate-fade-in">
              <Loader2 className="h-4 w-4 animate-spin text-primary" />
              <span className="text-sm font-medium text-primary">Transcribing audio...</span>
            </div>
          )}

          {/* Vectorizing / extracting document indicator */}
          {isProcessingFile && (
            <div className="mx-auto max-w-3xl mb-3 flex items-center gap-3 px-4 py-2.5 bg-primary/10 border border-primary/20 rounded-xl animate-fade-in">
              <Loader2 className="h-4 w-4 animate-spin text-primary" />
              <span className="text-sm font-medium text-primary">
                Vectorizing document, please wait a moment...
              </span>
            </div>
          )}

          <form onSubmit={handleSubmit} className="mx-auto w-full max-w-3xl">
            <div className="relative flex items-end gap-2 bg-card border border-border/60 rounded-2xl p-2 shadow-sm hover:shadow-md transition-shadow duration-200 focus-within:ring-1 focus-within:ring-primary/30 focus-within:border-primary/40">
              {/* Attach button */}
              <TooltipProvider delayDuration={300}>
                <Tooltip>
                  <TooltipTrigger asChild>
                    <Button
                      type="button"
                      variant="ghost"
                      size="icon"
                      className="h-9 w-9 flex-shrink-0 text-muted-foreground hover:text-foreground"
                      onClick={() => fileInputRef.current?.click()}
                      disabled={isLoading || isProcessingFile}
                    >
                      {isProcessingFile ? <Loader2 className="h-4 w-4 animate-spin" /> : <Paperclip className="h-4 w-4" />}
                    </Button>
                  </TooltipTrigger>
                  <TooltipContent side="top"><p>Attach file (PDF, Office, images, txt, csv...)</p></TooltipContent>
                </Tooltip>
              </TooltipProvider>

              {/* Text input */}
              <Textarea
                ref={inputRef}
                value={input}
                onChange={(e) => setInput(e.target.value)}
                onKeyDown={handleKeyDown}
                onPaste={handlePaste}
                placeholder={isInitializing ? 'Connecting...' : 'Ask anything, paste an image, or drop files here...'}
                className="flex-1 min-h-[112px] max-h-[320px] resize-none border-0 bg-transparent focus-visible:ring-0 focus-visible:ring-offset-0 px-1 py-2.5 text-sm placeholder:text-muted-foreground/60"
                disabled={isTranscribing || isInitializing}
                rows={4}
              />

              {/* Mic button */}
              <TooltipProvider delayDuration={300}>
                <Tooltip>
                  <TooltipTrigger asChild>
                    <Button
                      type="button"
                      variant="ghost"
                      size="icon"
                      className={cn(
                        "h-9 w-9 flex-shrink-0 transition-all duration-200",
                        isRecording
                          ? "text-destructive bg-destructive/10 hover:bg-destructive/20 animate-pulse"
                          : "text-muted-foreground hover:text-foreground"
                      )}
                      onClick={handleToggleRecording}
                      disabled={isLoading || isTranscribing || isInitializing}
                    >
                      {isTranscribing ? (
                        <Loader2 className="h-4 w-4 animate-spin" />
                      ) : isRecording ? (
                        <MicOff className="h-4 w-4" />
                      ) : (
                        <Mic className="h-4 w-4" />
                      )}
                    </Button>
                  </TooltipTrigger>
                  <TooltipContent side="top">
                    <p>{isTranscribing ? 'Transcribing...' : isRecording ? 'Stop recording' : 'Voice input'}</p>
                  </TooltipContent>
                </Tooltip>
              </TooltipProvider>

              {/* Send / Stop button */}
              {isLoading ? (
                <Button
                  type="button"
                  size="icon"
                  variant="destructive"
                  className="h-9 w-9 flex-shrink-0 rounded-xl"
                  onClick={handleStopGeneration}
                >
                  <StopCircle className="h-4 w-4" />
                </Button>
              ) : (
                <Button
                  type="submit"
                  size="icon"
                  className="h-9 w-9 flex-shrink-0 rounded-xl shadow-sm"
                  disabled={(!input.trim() && attachedFiles.length === 0) || isInitializing}
                >
                  <Send className="h-4 w-4" />
                </Button>
              )}
            </div>

            <p className="text-[10px] text-muted-foreground/50 text-center mt-2">
              Agente_KM can make mistakes. Verify important information.
            </p>
          </form>
        </div>
      </div>
    </div>
  );
}
