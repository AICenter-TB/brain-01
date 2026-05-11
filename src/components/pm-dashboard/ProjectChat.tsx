/**
 * ProjectChat - Chat com assistente IA sobre o projeto
 * 
 * SEGURANÇA: Migrado para arquitetura Keyless usando entityApi.
 * 
 * Features: text chat, file upload (with browser PDF extraction + vectorization),
 * audio transcription, per-message actions (PDF, copy, TTS), streaming, auto-scroll,
 * saved sessions sidebar, history context (max 10 messages), agent selection,
 * web search toggle, user document selector, document context panel
 */

import { useState, useRef, useEffect, useMemo, useCallback } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { ScrollArea } from "@/components/ui/scroll-area";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";
import { Badge } from "@/components/ui/badge";
import {
  Send, Loader2, Bot, User, Layers, Users, Target, ListChecks,
  Paperclip, Mic, MicOff, X, FileText, File as FileIcon,
  Copy, Check, FileDown, Volume2, Square, Save, Plus,
  MessageSquare, Trash2, PanelLeftClose, PanelLeftOpen, FileSearch,
  Sparkles, FolderSearch
} from "lucide-react";
import { toast } from "sonner";
import { DocumentContextPanel } from "./DocumentContextPanel";
import { FormattedText } from "@/components/FormattedText";
import { entityApi } from "@/lib/secureClient";
import { supabase } from "@/integrations/supabase/client";
import { useSecureAuth } from "@/hooks/useSecureAuth";
import jsPDF from "jspdf";
import {
  AlertDialog, AlertDialogAction, AlertDialogCancel,
  AlertDialogContent, AlertDialogDescription, AlertDialogFooter,
  AlertDialogHeader, AlertDialogTitle
} from "@/components/ui/alert-dialog";
import {
  Select, SelectContent, SelectItem, SelectTrigger, SelectValue
} from "@/components/ui/select";
import { UserDocumentSelectorModal } from "@/components/chat/UserDocumentSelectorModal";
import * as pdfjsLib from "pdfjs-dist";
import pdfjsWorker from "pdfjs-dist/build/pdf.worker.mjs?url";
import { renderPdfPagesToImages } from "@/lib/utils/pdfToImages";

pdfjsLib.GlobalWorkerOptions.workerSrc = pdfjsWorker;

interface Message {
  role: "user" | "assistant";
  content: string;
  attachments?: { name: string; type: string; imageDataUrl?: string; hiddenPreview?: boolean }[];
}

interface ChatSession {
  id: string;
  title: string;
  created_at: string;
  updated_at: string;
}

interface Agent {
  id: string;
  name: string;
  icon: string | null;
  color: string | null;
  description: string | null;
}

interface ProjectChatProps {
  projectData: any;
}

const SUGGESTIONS = [
  { label: "Ask about stages", icon: Layers, query: "What are the current stages of this project and their status?" },
  { label: "Ask about team", icon: Users, query: "Who are the team members and what are their roles?" },
  { label: "Ask about objectives", icon: Target, query: "What are the main objectives and priorities of this project?" },
  { label: "Ask about tasks", icon: ListChecks, query: "What is the status of all tasks across deliverables?" },
];

const ACCEPTED_FILE_TYPES = ".pdf,.txt,.html,.htm,.md,.doc,.docx,.csv,.json,.xml,.xls,.xlsx,.ppt,.pptx,.png,.jpg,.jpeg,.webp,.gif,image/*";
const MAX_FILE_SIZE = 10 * 1024 * 1024;
const MAX_IMAGES_PER_MESSAGE = 12;
const MAX_VISIBLE_ATTACHMENT_IMAGES = 4;

function isImageFile(file: File): boolean {
  if (file.type.startsWith('image/')) return true;
  const n = file.name.toLowerCase();
  return n.endsWith('.png') || n.endsWith('.jpg') || n.endsWith('.jpeg') || n.endsWith('.webp') || n.endsWith('.gif');
}

async function fileToDataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(reader.result as string);
    reader.onerror = reject;
    reader.readAsDataURL(file);
  });
}

// ──────────────────────────────────────
// File processing utilities
// ──────────────────────────────────────
async function extractPdfTextInBrowser(file: File, onProgress?: (currentPage: number, totalPages: number) => void): Promise<string> {
  const buffer = await file.arrayBuffer();
  const pdf = await pdfjsLib.getDocument({ data: new Uint8Array(buffer) }).promise;
  const pageTexts: string[] = [];

  for (let pageNumber = 1; pageNumber <= pdf.numPages; pageNumber += 1) {
    const page = await pdf.getPage(pageNumber);
    const textContent = await page.getTextContent();
    const text = textContent.items
      .map((item) => ('str' in item ? item.str : ''))
      .join(' ')
      .replace(/\s+/g, ' ')
      .trim();

    if (text) pageTexts.push(`--- Page ${pageNumber} ---\n${text}`);
    onProgress?.(pageNumber, pdf.numPages);
  }

  return pageTexts.join('\n\n').trim();
}

async function fileToBase64(file: File): Promise<string> {
  const buffer = await file.arrayBuffer();
  const bytes = new Uint8Array(buffer);
  let binary = '';
  const chunkSize = 0x8000;
  for (let i = 0; i < bytes.length; i += chunkSize) {
    binary += String.fromCharCode(...bytes.subarray(i, i + chunkSize));
  }
  return btoa(binary);
}

function isPlainTextFile(file: File): boolean {
  const name = file.name.toLowerCase();
  return file.type.startsWith('text/') || name.endsWith('.txt') || name.endsWith('.html') || name.endsWith('.htm') || name.endsWith('.md') || name.endsWith('.csv') || name.endsWith('.json') || name.endsWith('.xml');
}

function isPdfFile(file: File): boolean {
  const name = file.name.toLowerCase();
  return file.type === 'application/pdf' || name.endsWith('.pdf');
}

function shouldExtractServerSide(file: File): boolean {
  const name = file.name.toLowerCase();
  return (
    isPdfFile(file) ||
    name.endsWith('.docx') || name.endsWith('.doc') ||
    name.endsWith('.xlsx') || name.endsWith('.xls') ||
    name.endsWith('.pptx') || name.endsWith('.ppt')
  );
}

function isAcceptedFileType(file: File): boolean {
  if (isImageFile(file)) return true;
  const name = file.name.toLowerCase();
  return (
    name.endsWith('.pdf') || name.endsWith('.txt') || name.endsWith('.html') || name.endsWith('.htm') ||
    name.endsWith('.md') || name.endsWith('.doc') || name.endsWith('.docx') ||
    name.endsWith('.csv') || name.endsWith('.json') || name.endsWith('.xml') ||
    name.endsWith('.xls') || name.endsWith('.xlsx') ||
    name.endsWith('.ppt') || name.endsWith('.pptx')
  );
}

// ──────────────────────────────────────
// PDF Generation utility
// ──────────────────────────────────────
function generateMessagePdf(content: string, projectName: string) {
  const pdf = new jsPDF({ orientation: 'portrait', unit: 'mm', format: 'a4' });
  const pageWidth = pdf.internal.pageSize.getWidth();
  const pageHeight = pdf.internal.pageSize.getHeight();
  const margin = 20;
  const maxWidth = pageWidth - margin * 2;
  let y = margin;

  const dateStr = new Date().toLocaleDateString('pt-BR', { day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit' });

  // Blue branded header bar
  const barHeight = 14;
  pdf.setFillColor(99, 91, 255);
  pdf.rect(0, 0, pageWidth, barHeight, 'F');
  pdf.setFontSize(14);
  pdf.setFont('helvetica', 'bold');
  pdf.setTextColor(255, 255, 255);
  pdf.text('Brain', margin, barHeight - 4);
  const brandWidth = pdf.getTextWidth('Brain');
  pdf.setFontSize(8);
  pdf.setFont('helvetica', 'normal');
  pdf.setTextColor(220, 220, 255);
  pdf.text('AI Assistant', margin + brandWidth + 2, barHeight - 4);
  y = barHeight + 8;

  // Project name
  pdf.setFontSize(11);
  pdf.setFont('helvetica', 'bold');
  pdf.setTextColor(60);
  const projLines = pdf.splitTextToSize(projectName || 'Project', maxWidth);
  projLines.forEach((line: string) => {
    pdf.text(line, margin, y);
    y += 5;
  });
  y += 2;

  // Date
  pdf.setFontSize(9);
  pdf.setFont('helvetica', 'normal');
  pdf.setTextColor(130);
  pdf.text(dateStr, margin, y);
  y += 6;

  // Separator
  pdf.setDrawColor(200);
  pdf.line(margin, y, pageWidth - margin, y);
  y += 8;

  // Blue header bar for each page
  const addHeaderBar = (pageNum: number) => {
    pdf.setPage(pageNum);
    pdf.setFillColor(99, 91, 255);
    pdf.rect(0, 0, pageWidth, barHeight, 'F');
    pdf.setFontSize(14);
    pdf.setFont('helvetica', 'bold');
    pdf.setTextColor(255, 255, 255);
    pdf.text('Brain', margin, barHeight - 4);
  };

  // Content rendering
  const lines = content.split('\n');
  pdf.setTextColor(30, 30, 30);

  for (const line of lines) {
    const trimmed = line.trim();
    if (!trimmed) { y += 3; continue; }

    let fontSize = 11;
    let fontStyle: 'normal' | 'bold' = 'normal';
    let text = trimmed;

    if (trimmed.startsWith('# ')) { fontSize = 16; fontStyle = 'bold'; text = trimmed.slice(2); y += 4; }
    else if (trimmed.startsWith('## ')) { fontSize = 14; fontStyle = 'bold'; text = trimmed.slice(3); y += 3; }
    else if (trimmed.startsWith('### ')) { fontSize = 12; fontStyle = 'bold'; text = trimmed.slice(4); y += 2; }
    else if (trimmed.startsWith('- ') || trimmed.startsWith('* ')) { text = '•  ' + trimmed.slice(2); }

    // Clean markdown markers
    text = text.replace(/\*\*(.*?)\*\*/g, '$1').replace(/\*(.*?)\*/g, '$1').replace(/`(.*?)`/g, '$1');

    pdf.setFontSize(fontSize);
    pdf.setFont('helvetica', fontStyle);
    const wrapped = pdf.splitTextToSize(text, maxWidth);

    for (const wl of wrapped) {
      if (y > pageHeight - margin - 10) {
        pdf.addPage();
        y = barHeight + 8;
      }
      pdf.setTextColor(30, 30, 30);
      pdf.text(wl, margin, y);
      y += fontSize * 0.45 + 2;
    }
  }

  // Add header bar and footer to all pages
  const pageCount = pdf.getNumberOfPages();
  for (let i = 1; i <= pageCount; i++) {
    addHeaderBar(i);
    pdf.setPage(i);
    pdf.setFontSize(8);
    pdf.setFont('helvetica', 'normal');
    pdf.setTextColor(150);
    pdf.text(`Page ${i} of ${pageCount}`, pageWidth / 2, pageHeight - 10, { align: 'center' });
  }

  pdf.save(`brain-response-${Date.now()}.pdf`);
}

// ──────────────────────────────────────
// Message Actions Component
// ──────────────────────────────────────
function MessageActions({ content, projectName, projectId }: { content: string; projectName: string; projectId?: string }) {
  const [copied, setCopied] = useState(false);
  const [isPlaying, setIsPlaying] = useState(false);
  const [showSaveDialog, setShowSaveDialog] = useState(false);
  const [isSaving, setIsSaving] = useState(false);
  const utteranceRef = useRef<SpeechSynthesisUtterance | null>(null);
  const queryClient = useQueryClient();

  const handleCopy = useCallback(() => {
    navigator.clipboard.writeText(content);
    setCopied(true);
    toast.success("Copied to clipboard");
    setTimeout(() => setCopied(false), 2000);
  }, [content]);

  const handlePdf = useCallback(() => {
    generateMessagePdf(content, projectName);
    toast.success("PDF downloaded");
  }, [content, projectName]);

  const handleSaveDocument = useCallback(async () => {
    if (!projectId) {
      toast.error("Project ID not available");
      return;
    }
    setIsSaving(true);
    try {
      const { data: { user } } = await supabase.auth.getUser();
      if (!user) throw new Error("Not authenticated");

      const firstLine = content.split('\n').find(l => l.trim())?.replace(/^#+\s*/, '').replace(/\*\*/g, '').trim() || 'AI Response';
      const docTitle = firstLine.length > 80 ? firstLine.slice(0, 80) + '...' : firstLine;

      const { data: existingAgent } = await supabase
        .from('agents')
        .select('id')
        .eq('name', 'Chat Brain')
        .maybeSingle();

      let agentId = existingAgent?.id;

      if (!agentId) {
        const { data: anyAgent } = await supabase
          .from('agents')
          .select('id')
          .limit(1)
          .single();
        agentId = anyAgent?.id;
      }

      if (!agentId) {
        toast.error("No agent available to save document");
        setIsSaving(false);
        return;
      }

      const { error } = await supabase.from('agent_documents').insert({
        project_id: projectId,
        agent_id: agentId,
        title: docTitle,
        content: content,
        document_type: 'chat_brain',
        status: 'generated',
        metadata: { origin: 'chat_brain', file_type: 'pdf', saved_at: new Date().toISOString() }
      });

      if (error) throw error;
      queryClient.invalidateQueries({ queryKey: ['chat-brain-documents', projectId] });
      toast.success("Document saved successfully!");
      setShowSaveDialog(false);
    } catch (err: any) {
      console.error('Error saving document:', err);
      toast.error(err?.message || "Failed to save document");
    } finally {
      setIsSaving(false);
    }
  }, [content, projectId]);

  const handleTts = useCallback(() => {
    if (isPlaying) {
      speechSynthesis.cancel();
      setIsPlaying(false);
      return;
    }
    const cleanText = content
      .replace(/#{1,6}\s?/g, '')
      .replace(/\*\*(.*?)\*\*/g, '$1')
      .replace(/\*(.*?)\*/g, '$1')
      .replace(/`(.*?)`/g, '$1')
      .replace(/\[([^\]]+)\]\([^)]+\)/g, '$1')
      .replace(/[-*]\s/g, '');

    const utterance = new SpeechSynthesisUtterance(cleanText);
    utterance.rate = 1.4;
    utterance.lang = 'pt-BR';
    utterance.onend = () => setIsPlaying(false);
    utterance.onerror = () => setIsPlaying(false);
    utteranceRef.current = utterance;
    setIsPlaying(true);
    speechSynthesis.speak(utterance);
  }, [content, isPlaying]);

  useEffect(() => {
    return () => { speechSynthesis.cancel(); };
  }, []);

  return (
    <>
      <div className="flex items-center gap-0.5 mt-1.5 opacity-0 group-hover:opacity-100 transition-opacity">
        <Tooltip>
          <TooltipTrigger asChild>
            <button onClick={handleCopy} className="p-1.5 rounded-md hover:bg-muted transition-colors text-muted-foreground hover:text-foreground">
              {copied ? <Check className="h-3.5 w-3.5 text-green-500" /> : <Copy className="h-3.5 w-3.5" />}
            </button>
          </TooltipTrigger>
          <TooltipContent side="bottom">Copy</TooltipContent>
        </Tooltip>
        <Tooltip>
          <TooltipTrigger asChild>
            <button onClick={handlePdf} className="p-1.5 rounded-md hover:bg-muted transition-colors text-muted-foreground hover:text-foreground">
              <FileDown className="h-3.5 w-3.5" />
            </button>
          </TooltipTrigger>
          <TooltipContent side="bottom">Download PDF</TooltipContent>
        </Tooltip>
        <Tooltip>
          <TooltipTrigger asChild>
            <button onClick={() => setShowSaveDialog(true)} className="p-1.5 rounded-md hover:bg-muted transition-colors text-muted-foreground hover:text-foreground">
              <Save className="h-3.5 w-3.5" />
            </button>
          </TooltipTrigger>
          <TooltipContent side="bottom">Save as document</TooltipContent>
        </Tooltip>
        <Tooltip>
          <TooltipTrigger asChild>
            <button onClick={handleTts} className="p-1.5 rounded-md hover:bg-muted transition-colors text-muted-foreground hover:text-foreground">
              {isPlaying ? <Square className="h-3.5 w-3.5 text-destructive" /> : <Volume2 className="h-3.5 w-3.5" />}
            </button>
          </TooltipTrigger>
          <TooltipContent side="bottom">{isPlaying ? "Stop audio" : "Listen (1.4x)"}</TooltipContent>
        </Tooltip>
      </div>

      <AlertDialog open={showSaveDialog} onOpenChange={setShowSaveDialog}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Save as Document</AlertDialogTitle>
            <AlertDialogDescription>
              This response will be saved as a PDF document in the Chat Brain documents area of this project. You can access it later from the Generated Documents section.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel disabled={isSaving}>Cancel</AlertDialogCancel>
            <AlertDialogAction onClick={handleSaveDocument} disabled={isSaving}>
              {isSaving ? <Loader2 className="h-4 w-4 animate-spin mr-2" /> : <Save className="h-4 w-4 mr-2" />}
              Save Document
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </>
  );
}

// ──────────────────────────────────────
// Sessions Sidebar Component
// ──────────────────────────────────────
function SessionsSidebar({
  sessions,
  activeSessionId,
  onSelectSession,
  onNewSession,
  onDeleteSession,
  isLoading,
  selectedUserDocIds,
  onOpenDocSelector,
}: {
  sessions: ChatSession[];
  activeSessionId: string | null;
  onSelectSession: (id: string) => void;
  onNewSession: () => void;
  onDeleteSession: (id: string) => void;
  isLoading: boolean;
  selectedUserDocIds: string[];
  onOpenDocSelector: () => void;
}) {
  const [deleteTarget, setDeleteTarget] = useState<string | null>(null);

  return (
    <>
      <div className="flex flex-col h-full border-r border-border/30 bg-muted/20">
        <div className="p-3 border-b border-border/30">
          <Button onClick={onNewSession} size="sm" className="w-full gap-2 h-8 text-xs">
            <Plus className="h-3.5 w-3.5" /> New Chat
          </Button>
        </div>
        <ScrollArea className="flex-1">
          <div className="p-2 space-y-1">
            {isLoading ? (
              Array.from({ length: 3 }).map((_, i) => (
                <div key={i} className="h-10 rounded-lg bg-muted animate-pulse" />
              ))
            ) : sessions.length === 0 ? (
              <p className="text-xs text-muted-foreground text-center py-4 px-2">
                No saved chats yet. Start a conversation!
              </p>
            ) : (
              sessions.map((s) => (
                <div
                  key={s.id}
                  className={`group flex items-center gap-2 px-2.5 py-2 rounded-lg cursor-pointer text-xs transition-colors min-w-0 overflow-hidden ${
                    activeSessionId === s.id
                      ? 'bg-primary/10 text-primary font-semibold'
                      : 'hover:bg-muted text-muted-foreground hover:text-foreground'
                  }`}
                  onClick={() => onSelectSession(s.id)}
                >
                  <MessageSquare className="h-3.5 w-3.5 shrink-0" />
                  <span className="truncate flex-1 min-w-0">
                    {s.title?.replace(/\*\*(.*?)\*\*/g, '$1').replace(/[#*_`>]/g, '').trim()}
                  </span>
                  <button
                    onClick={(e) => { e.stopPropagation(); setDeleteTarget(s.id); }}
                    className="opacity-0 group-hover:opacity-100 p-1 rounded hover:bg-destructive/10 hover:text-destructive transition-all"
                  >
                    <Trash2 className="h-3 w-3" />
                  </button>
                </div>
              ))
            )}
          </div>
        </ScrollArea>
        <div className="p-3 border-t border-border/30">
          <Button
            variant={selectedUserDocIds.length > 0 ? "default" : "outline"}
            size="sm"
            className="w-full justify-start gap-2 relative"
            onClick={onOpenDocSelector}
          >
            <FolderSearch className="h-4 w-4" />
            My Documents
            {selectedUserDocIds.length > 0 && (
              <Badge variant="secondary" className="ml-auto text-[10px] h-5 px-1.5">
                {selectedUserDocIds.length}
              </Badge>
            )}
          </Button>
        </div>
      </div>

      <AlertDialog open={!!deleteTarget} onOpenChange={() => setDeleteTarget(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Delete Chat</AlertDialogTitle>
            <AlertDialogDescription>
              This will permanently delete this chat and all its messages. This action cannot be undone.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancel</AlertDialogCancel>
            <AlertDialogAction
              className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
              onClick={() => { if (deleteTarget) { onDeleteSession(deleteTarget); setDeleteTarget(null); } }}
            >
              Delete
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </>
  );
}

// ──────────────────────────────────────
// Main Chat Component
// ──────────────────────────────────────
export function ProjectChat({ projectData }: ProjectChatProps) {
  const { user } = useSecureAuth();
  const queryClient = useQueryClient();
  const [messages, setMessages] = useState<Message[]>([]);
  const [input, setInput] = useState("");
  const [isLoading, setIsLoading] = useState(false);
  const [streamingContent, setStreamingContent] = useState("");
  const [attachedFiles, setAttachedFiles] = useState<File[]>([]);
  const [imageAttachments, setImageAttachments] = useState<{ name: string; dataUrl: string }[]>([]);
  const [uploadedFileContents, setUploadedFileContents] = useState<Record<string, string>>({});
  const [isProcessingUpload, setIsProcessingUpload] = useState(false);
  const [isRecording, setIsRecording] = useState(false);
  const [isTranscribing, setIsTranscribing] = useState(false);
  const [sessions, setSessions] = useState<ChatSession[]>([]);
  const [activeSessionId, setActiveSessionId] = useState<string | null>(null);
  const [sessionsLoading, setSessionsLoading] = useState(true);
  const [sidebarOpen, setSidebarOpen] = useState(true);
  const [deleteConfirmId, setDeleteConfirmId] = useState<string | null>(null);
  const [docPanelOpen, setDocPanelOpen] = useState(false);
  const [selectedDocumentIds, setSelectedDocumentIds] = useState<string[]>([]);
  const [agents, setAgents] = useState<Agent[]>([]);
  const [selectedAgentId, setSelectedAgentId] = useState<string | null>(null);
  // Web search is now auto-detected by the backend
  const [chatPhase, setChatPhase] = useState<'idle' | 'vectorizing' | 'thinking'>('idle');
  const [vectorizingFileName, setVectorizingFileName] = useState<string | null>(null);
  const [docSelectorOpen, setDocSelectorOpen] = useState(false);
  const [selectedUserDocIds, setSelectedUserDocIds] = useState<string[]>([]);

  const scrollContainerRef = useRef<HTMLDivElement>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const chunksRef = useRef<Blob[]>([]);
  const textareaRef = useRef<HTMLTextAreaElement>(null);
  const bottomRef = useRef<HTMLDivElement>(null);
  const messagesRef = useRef<Message[]>([]);
  const skipNextLoadRef = useRef(false);

  const projectId = projectData?.id;
  const projectName = projectData?.nome || 'Project';

  const getFileKey = useCallback((file: File) => `${file.name}:${file.size}:${file.lastModified}`, []);

  // Keep messagesRef in sync
  useEffect(() => { messagesRef.current = messages; }, [messages]);

  // Load agents
  useEffect(() => {
    supabase
      .from('agents')
      .select('id, name, icon, color, description')
      .eq('status', 'available')
      .order('name')
      .then(({ data }) => {
        if (data) setAgents(data);
      });
  }, []);

  // ── Load sessions ──
  const loadSessions = useCallback(async () => {
    if (!projectId) return;
    setSessionsLoading(true);
    try {
      const { data: { user: authUser } } = await supabase.auth.getUser();
      if (!authUser) return;

      const { data, error } = await supabase
        .from('project_chat_sessions')
        .select('*')
        .eq('project_id', projectId)
        .eq('user_id', authUser.id)
        .order('updated_at', { ascending: false });

      if (error) throw error;
      setSessions((data || []) as ChatSession[]);
    } catch (err) {
      console.error('Error loading sessions:', err);
    } finally {
      setSessionsLoading(false);
    }
  }, [projectId]);

  useEffect(() => { loadSessions(); }, [loadSessions]);

  // ── Load messages for a session ──
  const loadSessionMessages = useCallback(async (sessionId: string) => {
    try {
      const { data, error } = await supabase
        .from('project_chat_messages')
        .select('*')
        .eq('session_id', sessionId)
        .order('created_at', { ascending: true });

      if (error) throw error;
      const msgs: Message[] = (data || []).map((m: any) => ({
        role: m.role as 'user' | 'assistant',
        content: m.content,
        attachments: m.attachments && Array.isArray(m.attachments) && m.attachments.length > 0 ? m.attachments : undefined,
      }));
      setMessages(msgs);
    } catch (err) {
      console.error('Error loading messages:', err);
    }
  }, []);

  // ── Select session ──
  const handleSelectSession = useCallback((id: string) => {
    if (skipNextLoadRef.current) {
      skipNextLoadRef.current = false;
      return;
    }
    setActiveSessionId(id);
    loadSessionMessages(id);
  }, [loadSessionMessages]);

  // ── Create new session ──
  const handleNewSession = useCallback(async () => {
    setActiveSessionId(null);
    setMessages([]);
    setInput("");
    setStreamingContent("");
  }, []);

  // ── Delete session ──
  const handleDeleteSession = useCallback(async (id: string) => {
    try {
      const { error } = await supabase.from('project_chat_sessions').delete().eq('id', id);
      if (error) throw error;
      if (activeSessionId === id) {
        setActiveSessionId(null);
        setMessages([]);
      }
      setSessions(prev => prev.filter(s => s.id !== id));
      toast.success("Chat deleted");
    } catch (err) {
      console.error('Error deleting session:', err);
      toast.error("Failed to delete chat");
    }
  }, [activeSessionId]);

  // ── Save message to DB ──
  const persistMessage = useCallback(async (sessionId: string, role: string, content: string, attachments?: any[]) => {
    try {
      await supabase.from('project_chat_messages').insert({
        session_id: sessionId,
        role,
        content,
        attachments: attachments || [],
      });
    } catch (err) {
      console.error('Error persisting message:', err);
    }
  }, []);

  // ── Ensure a session exists (create if needed) ──
  const ensureSession = useCallback(async (firstMessageContent: string): Promise<string | null> => {
    if (activeSessionId) return activeSessionId;

    try {
      const { data: { user: authUser } } = await supabase.auth.getUser();
      if (!authUser || !projectId) return null;

      let title = firstMessageContent.length > 30
        ? firstMessageContent.slice(0, 30) + '...'
        : firstMessageContent;

      const generateSmartTitle = async (sessionId: string, content: string) => {
        try {
          const res = await entityApi.call('project-chat', 'enviar', {
            messages: [{ role: 'user', content: `Generate a very short title (max 5 words, no quotes) summarizing this message: "${content.slice(0, 200)}"` }],
            projectData: { nome: projectName, _system_request: true },
          });
          const smartTitle = res.data?.content?.replace(/["']/g, '').trim();
          if (smartTitle && smartTitle.length <= 40) {
            await supabase.from('project_chat_sessions').update({ title: smartTitle }).eq('id', sessionId);
            setSessions(prev => prev.map(s => s.id === sessionId ? { ...s, title: smartTitle } : s));
          }
        } catch { /* non-critical */ }
      };

      const { data, error } = await supabase
        .from('project_chat_sessions')
        .insert({ project_id: projectId, user_id: authUser.id, title })
        .select()
        .single();

      if (error) throw error;
      const newSession = data as ChatSession;
      skipNextLoadRef.current = true;
      setActiveSessionId(newSession.id);
      setSessions(prev => [newSession, ...prev]);
      generateSmartTitle(newSession.id, firstMessageContent);
      return newSession.id;
    } catch (err) {
      console.error('Error creating session:', err);
      return null;
    }
  }, [activeSessionId, projectId, projectName]);

  // Auto-scroll
  const scrollToBottom = useCallback(() => {
    bottomRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, []);

  useEffect(() => { scrollToBottom(); }, [messages, streamingContent, scrollToBottom]);

  const enrichedProjectData = useMemo(() => {
    if (!projectData) return projectData;
    return {
      ...projectData,
      _enriched_summary: {
        total_deliverables: projectData.project_deliverables?.length || 0,
        total_tasks: projectData.project_deliverables?.reduce(
          (acc: number, d: any) => acc + (d.project_tasks?.length || 0), 0
        ) || 0,
        completed_tasks: projectData.project_deliverables?.reduce(
          (acc: number, d: any) => acc + (d.project_tasks?.filter((t: any) => t.status === 'completed')?.length || 0), 0
        ) || 0,
        team_count: projectData.project_team_members?.length || projectData.team_members?.length || 0,
      },
    };
  }, [projectData]);

  // ──────────────────────────────────────
  // File processing (with browser PDF extraction + vectorization)
  // ──────────────────────────────────────
  const processSelectedFiles = useCallback(async (files: File[]): Promise<Record<string, string>> => {
    const processedContents: Record<string, string> = {};
    if (files.length === 0) return processedContents;
    setIsProcessingUpload(true);
    setChatPhase('vectorizing');

    for (const file of files) {
      const fileKey = getFileKey(file);
      setVectorizingFileName(file.name);

      if (file.size > MAX_FILE_SIZE) {
        toast.error(`File "${file.name}" exceeds 10MB limit.`);
        continue;
      }

      try {
        let content = '';
        let shouldVectorizeContent = false;

        if (isPlainTextFile(file)) {
          content = await file.text();
          shouldVectorizeContent = content.trim().length > 20;
        } else if (shouldExtractServerSide(file)) {
          toast.loading(`Reading "${file.name}"...`, { id: `vectorize-${fileKey}` });

          // Backend first: native PDF text + vision pass on embedded
          // images/charts, plus DOCX/XLSX/PPTX support via OpenAI Files.
          try {
            const { data: extracted, error: extractError } = await entityApi.call(
              'vectorize-uploaded-document',
              'extrair_texto',
              {
                file_name: file.name,
                file_type: file.type || 'application/octet-stream',
                file_base64: await fileToBase64(file),
                max_chars: 80000,
              },
            );
            content = !extractError && extracted?.text ? extracted.text : '';
          } catch {
            content = '';
          }

          // Fallback: only PDFs can be parsed in-browser (text layer only)
          if ((!content || content.length < 50) && isPdfFile(file)) {
            try {
              content = await extractPdfTextInBrowser(file, (currentPage, totalPages) => {
                if (currentPage === 1 || currentPage === totalPages || currentPage % 5 === 0) {
                  toast.loading(`Reading "${file.name}" — page ${currentPage}/${totalPages}`, { id: `vectorize-${fileKey}` });
                }
              });
            } catch {
              // keep content as-is
            }
          }

          toast.dismiss(`vectorize-${fileKey}`);

          if (!content || content.length < 20) {
            toast.error(`Could not read "${file.name}". The answer may not include its content.`);
            content = `Could not extract readable text from this document.`;
          } else {
            shouldVectorizeContent = true;
            toast.success(`"${file.name}" indexed (${content.length.toLocaleString()} chars)`);
          }
        } else {
          content = `[Binary file: ${file.name}, ${(file.size / 1024).toFixed(1)}KB]`;
        }

        processedContents[fileKey] = content;
        setUploadedFileContents(prev => ({ ...prev, [fileKey]: content }));

        // Auto-vectorize to My Documents (background)
        if (user?.id && shouldVectorizeContent) {
          entityApi.call("vectorize-uploaded-document", "vectorizar_usuario", {
            file_name: file.name,
            file_type: file.type || "application/octet-stream",
            file_size: file.size,
            extracted_text: content,
          }).then(res => {
            if (!res.error && res.data?.document_id) {
              setSelectedUserDocIds(prev => [...prev, res.data.document_id]);
              queryClient.invalidateQueries({ queryKey: ["user-vectorized-documents", user.id] });
            }
          }).catch(() => {});
        }
      } catch (err: any) {
        toast.dismiss(`vectorize-${fileKey}`);
        toast.error(err?.message || `Could not process "${file.name}"`);
        processedContents[fileKey] = `Could not process this file.`;
        setUploadedFileContents(prev => ({ ...prev, [fileKey]: `Could not process this file.` }));
      }
    }

    setIsProcessingUpload(false);
    setChatPhase('idle');
    setVectorizingFileName(null);
    return processedContents;
  }, [getFileKey, user?.id, queryClient]);

  // ── Fetch user document context via semantic search ──
  const fetchUserDocContext = useCallback(async (query: string): Promise<string | null> => {
    if (selectedUserDocIds.length === 0 || !user?.id) return null;
    try {
      const { data: embData, error: embError } = await supabase.functions.invoke('create-embedding', {
        body: { text: query },
      });
      if (embError || !embData?.embedding) return null;

      const { data: chunks, error: chunkError } = await supabase.rpc('match_user_document_chunks' as any, {
        query_embedding: embData.embedding,
        p_user_id: user.id,
        document_ids_filter: selectedUserDocIds,
        match_count: 8,
      });

      if (chunkError || !chunks?.length) return null;

      return (chunks as any[])
        .map((c: any) => `[${c.metadata?.title || 'Document'}] ${c.content}`)
        .join('\n\n');
    } catch (err) {
      console.error('fetchUserDocContext error:', err);
      return null;
    }
  }, [selectedUserDocIds, user?.id]);

  // ── Fetch project document context via semantic search ──
  const fetchDocumentContext = useCallback(async (query: string): Promise<string> => {
    if (selectedDocumentIds.length === 0) return "";
    try {
      const { data: embData, error: embError } = await supabase.functions.invoke("create-embedding", {
        body: { text: query },
      });
      if (embError || !embData?.embedding) return "";

      const { data: chunks, error: chunkError } = await supabase.rpc("match_document_chunks", {
        query_embedding: embData.embedding,
        match_count: 8,
        project_id_filter: projectId,
        document_ids_filter: selectedDocumentIds,
      });

      if (chunkError || !chunks?.length) return "";

      return chunks
        .map((c: any) => {
          const title = c.metadata?.title || "Document";
          return `[${title}] (chunk ${c.chunk_index}, similarity: ${(c.similarity * 100).toFixed(0)}%)\n${c.content}`;
        })
        .join("\n\n---\n\n");
    } catch (err) {
      console.error("Document context fetch error:", err);
      return "";
    }
  }, [selectedDocumentIds, projectId]);

  // --- File handling ---
  const handleAttachFiles = useCallback(async (files: File[]) => {
    const accepted = files.filter(f => isAcceptedFileType(f) && f.size <= MAX_FILE_SIZE);
    const rejected = files.length - accepted.length;
    if (rejected > 0) {
      toast.warning(`${rejected} file(s) excluded (unsupported type or >10MB).`);
    }
    const images: File[] = [];
    const docs: File[] = [];
    for (const f of accepted) (isImageFile(f) ? images : docs).push(f);

    if (images.length > 0) {
      const remaining = Math.max(0, MAX_IMAGES_PER_MESSAGE - imageAttachments.length);
      const toAdd = images.slice(0, remaining);
      if (images.length > remaining) toast.warning(`Maximum ${MAX_IMAGES_PER_MESSAGE} images per message.`);
      const newImages = await Promise.all(toAdd.map(async f => ({ name: f.name, dataUrl: await fileToDataUrl(f) })));
      setImageAttachments(prev => [...prev, ...newImages]);
    }
    if (docs.length > 0) {
      setAttachedFiles(prev => [...prev, ...docs]);

      // Attach only a compact visual sample. Large PDFs stay usable in the UI
      // while the model still receives representative rendered pages.
      const pdfs = docs.filter(isPdfFile);
      if (pdfs.length > 0) {
        (async () => {
          for (const pdf of pdfs) {
            const pages = await renderPdfPagesToImages(pdf, { maxPages: 4 });
            if (pages.length === 0) continue;
            const totalPages = pages[0]?.totalPages || pages.length;
            if (totalPages > pages.length) {
              toast.info(`"${pdf.name}" has ${totalPages} pages. Using ${pages.length} visual samples plus extracted text.`);
            }
            setImageAttachments(prev => {
              const remaining = Math.max(0, MAX_IMAGES_PER_MESSAGE - prev.length);
              return [...prev, ...pages.slice(0, remaining)];
            });
          }
        })();
      }
    }
  }, [imageAttachments.length]);

  const handleFileSelect = useCallback((e: React.ChangeEvent<HTMLInputElement>) => {
    const allFiles = Array.from(e.target.files || []);
    handleAttachFiles(allFiles);
    if (fileInputRef.current) fileInputRef.current.value = "";
  }, [handleAttachFiles]);

  const handlePaste = useCallback((e: React.ClipboardEvent<HTMLTextAreaElement>) => {
    const items = e.clipboardData?.items;
    if (!items) return;
    const imgs: File[] = [];
    for (let i = 0; i < items.length; i++) {
      const it = items[i];
      if (it.kind === 'file' && it.type.startsWith('image/')) {
        const f = it.getAsFile();
        if (f) {
          const ext = f.type.split('/')[1] || 'png';
          imgs.push(new File([f], f.name && f.name !== 'image.png' ? f.name : `pasted-${Date.now()}.${ext}`, { type: f.type }));
        }
      }
    }
    if (imgs.length > 0) {
      e.preventDefault();
      handleAttachFiles(imgs);
    }
  }, [handleAttachFiles]);

  const removeFile = useCallback((idx: number) => {
    setAttachedFiles(prev => {
      const file = prev[idx];
      if (file) {
        const fileKey = getFileKey(file);
        setImageAttachments(prevImages => prevImages.filter(img => !img.name.startsWith(`${file.name} — visual sample`)));
        setUploadedFileContents(prevContents => {
          const next = { ...prevContents };
          delete next[fileKey];
          return next;
        });
      }
      return prev.filter((_, i) => i !== idx);
    });
  }, [getFileKey]);

  // --- Audio recording ---
  const startRecording = useCallback(async () => {
    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        audio: { sampleRate: 16000, channelCount: 1, echoCancellation: true, noiseSuppression: true }
      });
      const mediaRecorder = new MediaRecorder(stream, { mimeType: 'audio/webm' });
      chunksRef.current = [];
      mediaRecorderRef.current = mediaRecorder;

      mediaRecorder.ondataavailable = (event) => {
        if (event.data.size > 0) chunksRef.current.push(event.data);
      };

      mediaRecorder.onstop = async () => {
        stream.getTracks().forEach(track => track.stop());
        const audioBlob = new Blob(chunksRef.current, { type: 'audio/webm' });
        setIsTranscribing(true);
        try {
          const base64 = await blobToBase64(audioBlob);
          const { data, error } = await supabase.functions.invoke('transcribe-audio', {
            body: { audio: base64 }
          });
          if (error) throw error;
          if (data?.text?.trim()) {
            setInput(prev => prev ? `${prev} ${data.text}` : data.text);
            textareaRef.current?.focus();
          }
        } catch (err) {
          console.error('Transcription error:', err);
          toast.error("Failed to transcribe audio");
        } finally {
          setIsTranscribing(false);
        }
      };

      mediaRecorder.start(250);
      setIsRecording(true);
    } catch {
      toast.error("Could not access microphone. Check permissions.");
    }
  }, []);

  const stopRecording = useCallback(() => {
    if (mediaRecorderRef.current && isRecording) {
      mediaRecorderRef.current.stop();
      setIsRecording(false);
    }
  }, [isRecording]);

  const blobToBase64 = (blob: Blob): Promise<string> => {
    return new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = () => resolve((reader.result as string).split(',')[1]);
      reader.onerror = reject;
      reader.readAsDataURL(blob);
    });
  };

  // --- Send message ---
  const handleSend = useCallback(async (text?: string) => {
    const messageText = text || input.trim();
    if ((!messageText && attachedFiles.length === 0 && imageAttachments.length === 0) || isLoading) return;
    if (!user?.id) return;

    const filesToProcess = [...attachedFiles];
    const imagesToSend = [...imageAttachments];
    const attachmentsMeta = [
      ...filesToProcess.map(f => ({ name: f.name, type: f.type || 'unknown' })),
      ...imagesToSend.map((img, index) => ({
        name: img.name,
        type: 'image',
        imageDataUrl: img.dataUrl,
        // Hide all PDF-derived visual samples; only manually attached images stay visible.
        hiddenPreview: /visual sample page/i.test(img.name) || index >= MAX_VISIBLE_ATTACHMENT_IMAGES,
      })),
    ];

    const userMessage: Message = {
      role: "user",
      content: messageText,
      attachments: attachmentsMeta.length > 0 ? attachmentsMeta : undefined,
    };

    setMessages(prev => [...prev, userMessage]);
    setInput("");
    setAttachedFiles([]);
    setImageAttachments([]);
    setIsLoading(true);
    setStreamingContent("");

    // Ensure session exists and persist user message
    const sessionId = await ensureSession(messageText);

    try {
      // Process files (extract text with vectorization phase)
      let effectiveFileContents = uploadedFileContents;
      if (filesToProcess.some(file => uploadedFileContents[getFileKey(file)] === undefined)) {
        const processedContents = await processSelectedFiles(filesToProcess.filter(file => uploadedFileContents[getFileKey(file)] === undefined));
        effectiveFileContents = { ...uploadedFileContents, ...processedContents };
      }

      // Build file context
      let userContent = messageText;
      const fileContexts = filesToProcess
        .map(file => ({ file, content: effectiveFileContents[getFileKey(file)] }))
        .filter(item => item.content)
        .map(({ file, content }) => `[File: ${file.name}]\n${content!.slice(0, 80000)}`);

      if (fileContexts.length) userContent += '\n\n' + fileContexts.join('\n\n');
      setChatPhase('thinking');

      // Fetch RAG document contexts
      const [documentContext, userDocContext] = await Promise.all([
        fetchDocumentContext(messageText),
        fetchUserDocContext(messageText),
      ]);

      const combinedDocContext = [documentContext, userDocContext].filter(Boolean).join('\n\n---\n\n');

      if (sessionId) {
        persistMessage(sessionId, 'user', messageText, attachmentsMeta);
      }

      // Send last 10 messages for context
      const currentMessages = messagesRef.current;
      const contextMessages = [...currentMessages.slice(-10), { role: 'user' as const, content: userContent }]
        .map(m => ({ role: m.role, content: m.content }));

      const response = await entityApi.call('project-chat', 'enviar', {
        messages: contextMessages,
        projectData: enrichedProjectData,
        documentContext: combinedDocContext || undefined,
        agentId: selectedAgentId,
        images: imagesToSend.length > 0 ? imagesToSend.map(i => i.dataUrl) : undefined,
      });

      if (response.error) {
        if (response.error.includes('429') || response.error.includes('rate limit')) {
          toast.error("Rate limit exceeded. Please try again later.");
          setMessages(prev => prev.slice(0, -1));
          return;
        }
        if (response.error.includes('402') || response.error.includes('credits')) {
          toast.error("AI credits depleted. Please contact support.");
          setMessages(prev => prev.slice(0, -1));
          return;
        }
        throw new Error(response.error);
      }

      const assistantContent = response.data?.content || response.data?.response || 'Unable to get response. Please try again.';

      // Simulate streaming
      setStreamingContent("");
      const words = assistantContent.split(' ');
      let accumulated = "";
      for (let i = 0; i < words.length; i++) {
        accumulated += (i > 0 ? ' ' : '') + words[i];
        setStreamingContent(accumulated);
        await new Promise(r => setTimeout(r, 15));
      }

      setStreamingContent("");
      setMessages(prev => [...prev, { role: "assistant", content: assistantContent }]);

      // Persist assistant message
      if (sessionId) {
        persistMessage(sessionId, 'assistant', assistantContent);
        await supabase.from('project_chat_sessions').update({ updated_at: new Date().toISOString() }).eq('id', sessionId);
      }
    } catch (error) {
      console.error("Chat error:", error);
      toast.error("Failed to send message");
      setMessages(prev => prev.slice(0, -1));
    } finally {
      setIsLoading(false);
      setStreamingContent("");
      setChatPhase('idle');
      setVectorizingFileName(null);
    }
  }, [input, attachedFiles, imageAttachments, isLoading, user?.id, activeSessionId, ensureSession, uploadedFileContents, getFileKey, processSelectedFiles, fetchDocumentContext, fetchUserDocContext, enrichedProjectData, selectedAgentId, persistMessage]);

  const handleKeyDown = (e: React.KeyboardEvent<HTMLTextAreaElement>) => {
    if (e.key === "Enter" && !e.shiftKey) {
      e.preventDefault();
      handleSend();
    }
  };

  const displayContent = (msg: Message) => {
    if (msg.role === "user" && msg.content.includes("[Attached files context]:")) {
      return msg.content.split("[Attached files context]:")[0].trim();
    }
    return msg.content;
  };

  const selectedAgent = agents.find(a => a.id === selectedAgentId);

  return (
    <div className="flex h-full min-h-0">
      {/* Sessions sidebar */}
      {sidebarOpen && (
        <div className="w-[180px] shrink-0 h-full">
          <SessionsSidebar
            sessions={sessions}
            activeSessionId={activeSessionId}
            onSelectSession={handleSelectSession}
            onNewSession={handleNewSession}
            onDeleteSession={handleDeleteSession}
            isLoading={sessionsLoading}
            selectedUserDocIds={selectedUserDocIds}
            onOpenDocSelector={() => setDocSelectorOpen(true)}
          />
        </div>
      )}

      {/* Chat area */}
      <div className="flex flex-col flex-1 min-w-0 min-h-0">
        {/* Header bar */}
        <div className="flex items-center px-2 py-1.5 border-b border-border/50 gap-1">
          <Tooltip>
            <TooltipTrigger asChild>
              <button
                onClick={() => setSidebarOpen(!sidebarOpen)}
                className="p-1.5 rounded-md hover:bg-muted transition-colors text-muted-foreground hover:text-foreground"
              >
                {sidebarOpen ? <PanelLeftClose className="h-4 w-4" /> : <PanelLeftOpen className="h-4 w-4" />}
              </button>
            </TooltipTrigger>
            <TooltipContent side="right">{sidebarOpen ? "Hide chats" : "Show chats"}</TooltipContent>
          </Tooltip>

          {activeSessionId && (
            <span className="text-xs text-muted-foreground ml-1 truncate flex-1 min-w-0">
              {sessions.find(s => s.id === activeSessionId)?.title?.replace(/\*\*(.*?)\*\*/g, '$1').replace(/[#*_`>]/g, '').trim() || 'Chat'}
            </span>
          )}
          {!activeSessionId && <div className="flex-1" />}

          {/* Agent selector */}
          <Select
            value={selectedAgentId || "general"}
            onValueChange={(v) => setSelectedAgentId(v === "general" ? null : v)}
          >
            <SelectTrigger className="w-36 h-7 text-[11px] shrink-0">
              <SelectValue placeholder="General" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="general">
                <div className="flex items-center gap-2">
                  <Sparkles className="h-3 w-3" />
                  <span>General</span>
                </div>
              </SelectItem>
              {agents.map(agent => (
                <SelectItem key={agent.id} value={agent.id}>
                  <div className="flex items-center gap-2">
                    <div className="h-3 w-3 rounded-full shrink-0" style={{ backgroundColor: agent.color || '#6366f1' }} />
                    <span className="truncate">{agent.name}</span>
                  </div>
                </SelectItem>
              ))}
            </SelectContent>
          </Select>


          {/* Document context toggle */}
          <Tooltip>
            <TooltipTrigger asChild>
              <button
                onClick={() => setDocPanelOpen(!docPanelOpen)}
                className={`p-1.5 rounded-md transition-colors shrink-0 ${
                  docPanelOpen ? "bg-primary/10 text-primary" : "hover:bg-muted text-muted-foreground hover:text-foreground"
                } ${selectedDocumentIds.length > 0 ? "text-primary" : ""}`}
              >
                <FileSearch className="h-3.5 w-3.5" />
              </button>
            </TooltipTrigger>
            <TooltipContent side="bottom">
              {docPanelOpen ? "Hide documents" : "Select documents for context"}
              {selectedDocumentIds.length > 0 && ` (${selectedDocumentIds.length} selected)`}
            </TooltipContent>
          </Tooltip>

          {activeSessionId && (
            <Tooltip>
              <TooltipTrigger asChild>
                <button
                  onClick={() => setDeleteConfirmId(activeSessionId)}
                  className="p-1.5 rounded-md hover:bg-destructive/10 hover:text-destructive transition-colors text-muted-foreground shrink-0"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                </button>
              </TooltipTrigger>
              <TooltipContent side="bottom">Delete this chat</TooltipContent>
            </Tooltip>
          )}
        </div>

        <input
          ref={fileInputRef}
          type="file"
          accept={ACCEPTED_FILE_TYPES}
          multiple
          className="hidden"
          onChange={handleFileSelect}
        />

        <div className="flex-1 overflow-y-auto pr-2 py-3 min-h-0 px-3" ref={scrollContainerRef}>
          <div className="space-y-4">
            {messages.length === 0 && !streamingContent && (
              <div className="space-y-4 py-6">
                <div className="text-center text-muted-foreground">
                  <div className="h-12 w-12 rounded-2xl bg-primary/10 flex items-center justify-center mx-auto mb-3">
                    <Bot className="h-6 w-6 text-primary" />
                  </div>
                  <p className="text-sm font-semibold text-foreground mb-1">Project Assistant</p>
                  <p className="text-xs">
                    {selectedAgent
                      ? `Talking with ${selectedAgent.name}. ${selectedAgent.description || ''}`
                      : 'Ask questions, upload files, or use voice input'}
                  </p>
                </div>
                <div className="grid grid-cols-2 gap-2 max-w-md mx-auto">
                  {SUGGESTIONS.map((s) => (
                    <Button
                      key={s.label}
                      variant="outline"
                      size="sm"
                      className="h-auto py-2.5 px-3 text-xs justify-start gap-2 text-muted-foreground hover:text-foreground hover:border-primary/40 transition-all"
                      onClick={() => handleSend(s.query)}
                      disabled={isLoading}
                    >
                      <s.icon className="h-3.5 w-3.5 shrink-0 text-primary/70" />
                      <span className="truncate">{s.label}</span>
                    </Button>
                  ))}
                </div>
              </div>
            )}

            {messages.map((message, index) => (
              <div
                key={index}
                className={`flex gap-3 group ${message.role === "user" ? "justify-end" : "justify-start"}`}
              >
                {message.role === "assistant" && (
                  <div className="flex-shrink-0 mt-1">
                    <div className="h-7 w-7 rounded-lg bg-primary/10 flex items-center justify-center">
                      <Bot className="h-3.5 w-3.5 text-primary" />
                    </div>
                  </div>
                )}
                <div className="max-w-[85%]">
                  <div className={`rounded-xl px-4 py-2.5 ${
                    message.role === "user"
                      ? "bg-primary text-primary-foreground"
                      : "bg-muted/80 border border-border/50"
                  }`}>
                    {message.attachments && message.attachments.length > 0 && (
                      <div className="flex flex-wrap gap-1 mb-1.5">
                        {message.attachments.filter(a => !a.hiddenPreview).map((a, i) => (
                          a.imageDataUrl ? (
                            <img key={i} src={a.imageDataUrl} alt={a.name} className="h-16 w-16 rounded object-cover border border-border/50" />
                          ) : (
                            <span key={i} className="inline-flex items-center gap-1 text-[10px] px-1.5 py-0.5 rounded bg-background/20 text-inherit opacity-80">
                              <FileText className="h-2.5 w-2.5" />
                              {a.name}
                            </span>
                          )
                        ))}
                        {message.attachments.filter(a => a.hiddenPreview).length > 0 && (
                          <span className="inline-flex items-center gap-1 text-[10px] px-1.5 py-0.5 rounded bg-background/20 text-inherit opacity-80">
                            +{message.attachments.filter(a => a.hiddenPreview).length} visual samples sent
                          </span>
                        )}
                      </div>
                    )}
                    {message.role === "user" ? (
                      <p className="text-sm whitespace-pre-wrap">{displayContent(message)}</p>
                    ) : (
                      <div className="prose prose-sm dark:prose-invert max-w-none">
                        <FormattedText text={message.content} className="text-sm" />
                      </div>
                    )}
                  </div>
                  {message.role === "assistant" && (
                    <MessageActions content={message.content} projectName={projectName} projectId={projectId} />
                  )}
                </div>
                {message.role === "user" && (
                  <div className="flex-shrink-0 mt-1">
                    <div className="h-7 w-7 rounded-lg bg-muted flex items-center justify-center">
                      <User className="h-3.5 w-3.5" />
                    </div>
                  </div>
                )}
              </div>
            ))}

            {/* Streaming content */}
            {streamingContent && (
              <div className="flex gap-3 justify-start">
                <div className="flex-shrink-0 mt-1">
                  <div className="h-7 w-7 rounded-lg bg-primary/10 flex items-center justify-center">
                    <Bot className="h-3.5 w-3.5 text-primary" />
                  </div>
                </div>
                <div className="rounded-xl px-4 py-2.5 bg-muted/80 border border-border/50 max-w-[85%]">
                  <div className="prose prose-sm dark:prose-invert max-w-none">
                    <FormattedText text={streamingContent} className="text-sm" />
                  </div>
                  <span className="inline-block w-1.5 h-4 bg-primary/60 animate-pulse ml-0.5 rounded-sm" />
                </div>
              </div>
            )}

            {/* Loading indicator with phase */}
            {isLoading && !streamingContent && messages[messages.length - 1]?.role === "user" && (
              <div className="flex gap-3 justify-start">
                <div className="flex-shrink-0 mt-1">
                  <div className="h-7 w-7 rounded-lg bg-primary/10 flex items-center justify-center">
                    <Bot className="h-3.5 w-3.5 text-primary" />
                  </div>
                </div>
                <div className="rounded-xl px-4 py-3 bg-muted/80 border border-border/50">
                  <div className="flex items-center gap-2 text-sm text-muted-foreground">
                    <Loader2 className="h-4 w-4 animate-spin" />
                    <span>
                      {chatPhase === 'vectorizing'
                        ? `Vectorizing ${vectorizingFileName || 'document'}, please wait a moment...`
                        : 'Analyzing context and generating response...'}
                    </span>
                  </div>
                </div>
              </div>
            )}

            <div ref={bottomRef} />
          </div>
        </div>

        {/* Vectorization progress bar */}
        {isProcessingUpload && (
          <div className="flex items-center gap-2 mx-3 mb-2 rounded-xl border border-primary/20 bg-primary/10 px-3 py-2 text-sm font-medium text-primary">
            <Loader2 className="h-4 w-4 animate-spin" />
            <span>Vectorizing {vectorizingFileName || 'document'}, please wait a moment...</span>
          </div>
        )}

        {/* Attached files & images preview */}
        {(attachedFiles.length > 0 || imageAttachments.some(img => !/visual sample page/i.test(img.name))) && (
          <div className="flex flex-wrap gap-1.5 px-3 py-2 border-t border-border/50">
            {imageAttachments
              .map((img, originalIdx) => ({ img, originalIdx }))
              .filter(({ img }) => !/visual sample page/i.test(img.name))
              .slice(0, MAX_VISIBLE_ATTACHMENT_IMAGES)
              .map(({ img, originalIdx }) => (
              <div key={`img-${originalIdx}`} className="relative group">
                <img src={img.dataUrl} alt={img.name} className="h-14 w-14 rounded-lg object-cover border border-border" />
                <button
                  onClick={() => setImageAttachments(prev => prev.filter((_, j) => j !== originalIdx))}
                  className="absolute -top-1 -right-1 bg-destructive text-destructive-foreground rounded-full p-0.5 opacity-0 group-hover:opacity-100 transition-opacity"
                >
                  <X className="h-3 w-3" />
                </button>
              </div>
            ))}
            {attachedFiles.map((file, idx) => (
              <div key={idx} className="flex items-center gap-1.5 bg-muted rounded-lg px-2.5 py-1.5 text-xs group">
                <FileIcon className="h-3 w-3 text-primary shrink-0" />
                <span className="truncate max-w-[120px]">{file.name}</span>
                <button onClick={() => removeFile(idx)} className="text-muted-foreground hover:text-destructive transition-colors">
                  <X className="h-3 w-3" />
                </button>
              </div>
            ))}
          </div>
        )}

        {/* Input area */}
        <div className="flex flex-col px-3 pt-2 pb-2 border-t border-border flex-shrink-0">
          {/* Transcribing indicator */}
          {isTranscribing && (
            <div className="flex items-center gap-3 px-3 py-2 mb-2 bg-primary/10 border border-primary/20 rounded-xl animate-fade-in">
              <Loader2 className="h-4 w-4 animate-spin text-primary" />
              <span className="text-sm font-medium text-primary">Transcribing audio...</span>
            </div>
          )}
          {/* Recording indicator */}
          {isRecording && (
            <div className="flex items-center gap-3 px-3 py-2 mb-2 bg-destructive/10 border border-destructive/20 rounded-xl animate-fade-in">
              <MicOff className="h-4 w-4 text-destructive animate-pulse" />
              <span className="text-sm font-medium text-destructive">Recording...</span>
            </div>
          )}
          <div className="flex items-end gap-2">
          <div className="flex gap-1 shrink-0">
            <Tooltip>
              <TooltipTrigger asChild>
                <Button
                  variant="ghost"
                  size="sm"
                  className="h-9 w-9 p-0"
                  onClick={() => fileInputRef.current?.click()}
                  disabled={isLoading}
                >
                  <Paperclip className="h-4 w-4" />
                </Button>
              </TooltipTrigger>
              <TooltipContent>Attach file (PDF, DOCX, XLSX, PPTX, image...)</TooltipContent>
            </Tooltip>

            <Tooltip>
              <TooltipTrigger asChild>
                <Button
                  variant={isRecording ? "destructive" : "ghost"}
                  size="sm"
                  className={`h-9 w-9 p-0 ${isRecording ? "animate-pulse" : ""}`}
                  onClick={isRecording ? stopRecording : startRecording}
                  disabled={isTranscribing || isLoading}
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
              <TooltipContent>{isRecording ? "Stop recording" : isTranscribing ? "Transcribing..." : "Voice input"}</TooltipContent>
            </Tooltip>
          </div>

          <Textarea
            ref={textareaRef}
            value={input}
            onChange={(e) => setInput(e.target.value)}
            onKeyDown={handleKeyDown}
            onPaste={handlePaste}
            placeholder={isRecording ? "🎙 Recording... click stop when done" : "Ask about the project, paste an image, attach files..."}
            disabled={isLoading || isRecording}
            className="min-h-[40px] max-h-[100px] resize-none text-sm py-2.5 flex-1"
            rows={1}
          />

          <Button
            onClick={() => handleSend()}
            disabled={isLoading || (!input.trim() && attachedFiles.length === 0 && imageAttachments.length === 0)}
            size="sm"
            className="h-9 w-9 p-0 shrink-0"
          >
            {isLoading ? (
              <Loader2 className="h-4 w-4 animate-spin" />
            ) : (
              <Send className="h-4 w-4" />
            )}
          </Button>
          </div>
        </div>
      </div>

      {/* Document Context Panel */}
      {docPanelOpen && (
        <div className="w-[220px] shrink-0 h-full">
          <DocumentContextPanel
            projectId={projectId}
            selectedDocumentIds={selectedDocumentIds}
            onSelectionChange={setSelectedDocumentIds}
          />
        </div>
      )}

      {/* User Document Selector Modal */}
      <UserDocumentSelectorModal
        open={docSelectorOpen}
        onOpenChange={setDocSelectorOpen}
        userId={user?.id || ''}
        selectedDocIds={selectedUserDocIds}
        onSelectionChange={setSelectedUserDocIds}
      />

      {/* Delete confirmation dialog */}
      <AlertDialog open={!!deleteConfirmId} onOpenChange={() => setDeleteConfirmId(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Delete Chat</AlertDialogTitle>
            <AlertDialogDescription>
              This will permanently delete this chat and all its messages. This action cannot be undone.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancel</AlertDialogCancel>
            <AlertDialogAction
              className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
              onClick={() => { if (deleteConfirmId) { handleDeleteSession(deleteConfirmId); setDeleteConfirmId(null); } }}
            >
              Delete
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}
