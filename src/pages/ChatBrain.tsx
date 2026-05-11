/**
 * ChatBrain - Standalone AI Chat (like ChatGPT)
 * 
 * Full-featured chat with:
 * - Session persistence (sidebar)
 * - Agent selection
 * - File upload context
 * - Audio transcription
 * - PDF export, copy, TTS per message
 * - Charts, images, link previews inline
 */

import { useState, useRef, useEffect, useCallback } from "react";
import { useQueryClient, useQuery } from "@tanstack/react-query";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { ScrollArea } from "@/components/ui/scroll-area";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";
import { Badge } from "@/components/ui/badge";
import {
  Send, Loader2, Bot, User, Plus, Trash2,
  PanelLeftClose, PanelLeftOpen, Paperclip, Mic, MicOff, X,
  FileText, Copy, Check, FileDown, Volume2, Square,
  MessageSquare, Brain, Sparkles, FolderSearch
} from "lucide-react";
import { ChatGptIcon } from "@/components/icons/ChatGptIcon";
import { toast } from "sonner";
import { FormattedText } from "@/components/FormattedText";
import { entityApi, secureClient } from "@/lib/secureClient";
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

const MAX_IMAGES_PER_MESSAGE = 12;
const MAX_VISIBLE_ATTACHMENT_IMAGES = 4;

interface ChatSession {
  id: string;
  title: string;
  agent_id: string | null;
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

const ACCEPTED_FILE_TYPES = ".pdf,.txt,.html,.htm,.doc,.docx,.xls,.xlsx,.pptx,.png,.jpg,.jpeg,.webp,.gif";
const MAX_FILE_SIZE = 10 * 1024 * 1024;
const IMAGE_EXTS = ['.png', '.jpg', '.jpeg', '.webp', '.gif'];

function isImageFile(file: File): boolean {
  if (file.type.startsWith('image/')) return true;
  const name = file.name.toLowerCase();
  return IMAGE_EXTS.some(ext => name.endsWith(ext));
}

function fileToDataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(reader.result as string);
    reader.onerror = reject;
    reader.readAsDataURL(file);
  });
}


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
  return file.type.startsWith('text/') || name.endsWith('.txt') || name.endsWith('.html') || name.endsWith('.htm');
}

function shouldExtractServerSide(file: File): boolean {
  const name = file.name.toLowerCase();
  return (
    file.type === 'application/pdf' ||
    name.endsWith('.pdf') ||
    name.endsWith('.docx') ||
    name.endsWith('.doc') ||
    name.endsWith('.xlsx') ||
    name.endsWith('.xls') ||
    name.endsWith('.pptx') ||
    name.endsWith('.ppt')
  );
}

function isPdfFile(file: File): boolean {
  const name = file.name.toLowerCase();
  return file.type === 'application/pdf' || name.endsWith('.pdf');
}

function isAcceptedFileType(file: File): boolean {
  const name = file.name.toLowerCase();
  if (isImageFile(file)) return true;
  return ['.pdf', '.txt', '.html', '.htm', '.doc', '.docx', '.xls', '.xlsx', '.pptx']
    .some(ext => name.endsWith(ext));
}

function generateMessagePdf(content: string) {
  const pdf = new jsPDF({ orientation: 'portrait', unit: 'mm', format: 'a4' });
  const pageWidth = pdf.internal.pageSize.getWidth();
  const pageHeight = pdf.internal.pageSize.getHeight();
  const margin = 20;
  const maxWidth = pageWidth - margin * 2;
  let y = margin;

  const barHeight = 14;
  pdf.setFillColor(99, 91, 255);
  pdf.rect(0, 0, pageWidth, barHeight, 'F');
  pdf.setFontSize(14);
  pdf.setFont('helvetica', 'bold');
  pdf.setTextColor(255, 255, 255);
  pdf.text('Chat-GPT', margin, barHeight - 4);

  const dateStr = new Date().toLocaleDateString('pt-BR', { day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit' });
  pdf.setFontSize(9);
  pdf.setFont('helvetica', 'normal');
  pdf.text(dateStr, pageWidth - margin, barHeight - 4, { align: 'right' });

  y = barHeight + 10;
  pdf.setTextColor(51, 51, 51);
  pdf.setFontSize(11);
  pdf.setFont('helvetica', 'normal');

  const clean = content
    .replace(/```chart[\s\S]*?```/g, '[Chart]')
    .replace(/\*\*(.*?)\*\*/g, '$1')
    .replace(/### (.*)/g, '\n$1\n')
    .replace(/[•●]/g, '-');

  const lines = pdf.splitTextToSize(clean, maxWidth);
  for (const line of lines) {
    if (y > pageHeight - margin) { pdf.addPage(); y = margin; }
    pdf.text(line, margin, y);
    y += 6;
  }

  pdf.save(`chat-brain-${Date.now()}.pdf`);
}

export default function ChatBrain() {
  const { user } = useSecureAuth();
  const queryClient = useQueryClient();
  const [messages, setMessages] = useState<Message[]>([]);
  const [input, setInput] = useState("");
  const [isLoading, setIsLoading] = useState(false);
  const [sessions, setSessions] = useState<ChatSession[]>([]);
  const [activeSessionId, setActiveSessionId] = useState<string | null>(null);
  const [sidebarOpen, setSidebarOpen] = useState(true);
  const [deleteSessionId, setDeleteSessionId] = useState<string | null>(null);
  const [copiedIdx, setCopiedIdx] = useState<number | null>(null);
  const [agents, setAgents] = useState<Agent[]>([]);
  const [selectedAgentId, setSelectedAgentId] = useState<string | null>(null);
  const [uploadedFiles, setUploadedFiles] = useState<File[]>([]);
  const [uploadedFileContents, setUploadedFileContents] = useState<Record<string, string>>({});
  const [isProcessingUpload, setIsProcessingUpload] = useState(false);
  const [isRecording, setIsRecording] = useState(false);
  const [isTranscribing, setIsTranscribing] = useState(false);
  const [speakingIdx, setSpeakingIdx] = useState<number | null>(null);
  const [isGeneratingTitle, setIsGeneratingTitle] = useState(false);
  // Web search is now auto-detected by the backend — no manual toggle needed
  const [chatPhase, setChatPhase] = useState<'idle' | 'vectorizing' | 'thinking'>('idle');
  const [vectorizingFileName, setVectorizingFileName] = useState<string | null>(null);
  const [docSelectorOpen, setDocSelectorOpen] = useState(false);
  const [selectedUserDocIds, setSelectedUserDocIds] = useState<string[]>([]);
  const [imageAttachments, setImageAttachments] = useState<{ name: string; dataUrl: string }[]>([]);
  const [isDragging, setIsDragging] = useState(false);
  // Model selection is handled automatically by the backend (multimodal-capable model).
  const [selectedProjectId, setSelectedProjectId] = useState<string | null>(() => localStorage.getItem('chatbrain.projectId'));
  useEffect(() => {
    if (selectedProjectId) localStorage.setItem('chatbrain.projectId', selectedProjectId);
    else localStorage.removeItem('chatbrain.projectId');
  }, [selectedProjectId]);
  const { data: userProjects = [] } = useQuery({
    queryKey: ['chatbrain-user-projects', user?.id],
    queryFn: async () => {
      if (!user?.id) return [];
      const { data } = await secureClient
        .from('projects')
        .select('id, name')
        .order('updated_at', { ascending: false })
        .limit(50)
        .execute();
      return (data as any[]) || [];
    },
    enabled: !!user?.id,
    staleTime: 5 * 60 * 1000,
  });
  const dragCounterRef = useRef(0);

  const scrollRef = useRef<HTMLDivElement>(null);
  const skipNextLoadRef = useRef(false);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const audioChunksRef = useRef<Blob[]>([]);
  const textareaRef = useRef<HTMLTextAreaElement>(null);
  const messagesRef = useRef<Message[]>([]);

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

  // Load sessions
  useEffect(() => {
    if (!user?.id) return;
    supabase
      .from('standalone_chat_sessions')
      .select('*')
      .eq('user_id', user.id)
      .order('updated_at', { ascending: false })
      .then(({ data }) => {
        if (data) setSessions(data as any);
      });
  }, [user?.id]);

  // Load messages when session changes
  useEffect(() => {
    if (!activeSessionId) { setMessages([]); return; }
    // Skip reload if we just created this session programmatically
    if (skipNextLoadRef.current) {
      skipNextLoadRef.current = false;
      return;
    }
    supabase
      .from('standalone_chat_messages')
      .select('*')
      .eq('session_id', activeSessionId)
      .order('created_at', { ascending: true })
      .then(({ data }) => {
        if (data) {
          setMessages(data.map((m: any) => ({
            role: m.role as "user" | "assistant",
            content: m.content,
            attachments: m.attachments || undefined,
          })));
        }
      });
    // Set agent from session
    const session = sessions.find(s => s.id === activeSessionId);
    if (session?.agent_id) setSelectedAgentId(session.agent_id);
  }, [activeSessionId]);

  // Auto scroll
  useEffect(() => {
    if (scrollRef.current) {
      scrollRef.current.scrollTop = scrollRef.current.scrollHeight;
    }
  }, [messages, isLoading]);

  const createNewSession = useCallback(async () => {
    if (!user?.id) return;
    const { data, error } = await supabase
      .from('standalone_chat_sessions')
      .insert({ user_id: user.id, title: 'New Chat', agent_id: selectedAgentId })
      .select()
      .single();

    if (data) {
      setSessions(prev => [data as any, ...prev]);
      setActiveSessionId(data.id);
      setMessages([]);
    }
  }, [user?.id, selectedAgentId]);

  const deleteSession = useCallback(async (sessionId: string) => {
    await supabase.from('standalone_chat_messages').delete().eq('session_id', sessionId);
    await supabase.from('standalone_chat_sessions').delete().eq('id', sessionId);
    setSessions(prev => prev.filter(s => s.id !== sessionId));
    if (activeSessionId === sessionId) {
      setActiveSessionId(null);
      setMessages([]);
    }
    setDeleteSessionId(null);
    toast.success('Chat deleted');
  }, [activeSessionId]);

  const generateSmartTitle = useCallback(async (sessionId: string, content: string) => {
    if (isGeneratingTitle) return;
    setIsGeneratingTitle(true);
    try {
      const res = await entityApi.call('standalone-chat', 'enviar', {
        messages: [{ role: 'user', content: `Generate a very short title (max 5 words, no quotes) summarizing: "${content.slice(0, 200)}"` }],
      });
      const smartTitle = res.data?.content?.replace(/["']/g, '').trim().slice(0, 50);
      if (smartTitle) {
        await supabase.from('standalone_chat_sessions').update({ title: smartTitle }).eq('id', sessionId);
        setSessions(prev => prev.map(s => s.id === sessionId ? { ...s, title: smartTitle } : s));
      }
    } catch {} finally { setIsGeneratingTitle(false); }
  }, [isGeneratingTitle]);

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

          // Send to backend FIRST: it does native PDF text + vision pass on
          // embedded images/charts, and supports DOCX/XLSX/PPTX via OpenAI Files.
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
          toast.warning(`File type not supported for content extraction: ${file.name}`);
          content = `Unsupported binary file: ${file.name}`;
        }

        processedContents[fileKey] = content;
        setUploadedFileContents(prev => ({ ...prev, [fileKey]: content }));

        // Auto-vectorize to My Documents (background, don't block chat)
        if (user?.id && shouldVectorizeContent) {
          const vectorizePayload = {
            file_name: file.name,
            file_type: file.type || "application/octet-stream",
            file_size: file.size,
            extracted_text: content,
          };

          entityApi.call("vectorize-uploaded-document", "vectorizar_usuario", vectorizePayload).then(res => {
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

  const fetchUserDocContext = useCallback(async (query: string): Promise<string | null> => {
    if (selectedUserDocIds.length === 0 || !user?.id) return null;
    try {
      // Create embedding for the query
      const { data: embData, error: embError } = await supabase.functions.invoke('create-embedding', {
        body: { text: query },
      });
      if (embError || !embData?.embedding) return null;

      // Semantic search on user's document chunks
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

  const fetchProjectContext = useCallback(async (query: string): Promise<string | null> => {
    if (!selectedProjectId) return null;
    try {
      const { data: embData } = await supabase.functions.invoke('create-embedding', { body: { text: query } });
      if (!embData?.embedding) return null;
      const { data: chunks } = await supabase.rpc('match_document_chunks' as any, {
        query_embedding: embData.embedding,
        project_id_filter: selectedProjectId,
        match_count: 8,
      });
      if (!chunks?.length) return null;
      return (chunks as any[])
        .map((c: any) => `[Project doc] ${c.content}`)
        .join('\n\n');
    } catch (err) {
      console.error('fetchProjectContext error:', err);
      return null;
    }
  }, [selectedProjectId]);

  const handleAttachFiles = useCallback(async (files: File[]) => {
    const accepted = files.filter(isAcceptedFileType);
    const rejected = files.length - accepted.length;
    if (rejected > 0) {
      toast.error(`${rejected} file(s) rejected. Supported: PDF, DOC, DOCX, XLS, XLSX, PPTX, TXT, HTML, PNG, JPG, JPEG, WEBP, GIF.`);
    }
    if (accepted.length === 0) return;

    const images: File[] = [];
    const docs: File[] = [];
    for (const f of accepted) {
      if (f.size > MAX_FILE_SIZE) {
        toast.error(`"${f.name}" exceeds 10MB limit.`);
        continue;
      }
      (isImageFile(f) ? images : docs).push(f);
    }

    if (images.length > 0) {
      const remainingSlots = Math.max(0, MAX_IMAGES_PER_MESSAGE - imageAttachments.length);
      const toAdd = images.slice(0, remainingSlots);
      if (images.length > remainingSlots) {
        toast.warning(`Maximum ${MAX_IMAGES_PER_MESSAGE} images per message.`);
      }
      const newImages = await Promise.all(
        toAdd.map(async (f) => ({ name: f.name, dataUrl: await fileToDataUrl(f) }))
      );
      setImageAttachments(prev => [...prev, ...newImages]);
    }

    if (docs.length > 0) {
      setUploadedFiles(prev => [...prev, ...docs]);
      processSelectedFiles(docs);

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
  }, [imageAttachments.length, processSelectedFiles]);

  const handleSend = useCallback(async () => {
    const trimmed = input.trim();
    if (!trimmed && uploadedFiles.length === 0 && imageAttachments.length === 0) return;
    if (!user?.id) return;

    // Auto-create session if needed
    let sessionId = activeSessionId;
    if (!sessionId) {
      const { data } = await supabase
        .from('standalone_chat_sessions')
        .insert({ user_id: user.id, title: 'New Chat', agent_id: selectedAgentId })
        .select()
        .single();
      if (!data) { toast.error('Failed to create session'); return; }
      sessionId = data.id;
      setSessions(prev => [data as any, ...prev]);
      skipNextLoadRef.current = true;
      setActiveSessionId(sessionId);
    }

    let userContent = trimmed;
    const filesToProcess = [...uploadedFiles];
    const imagesToSend = [...imageAttachments];

    const attachmentsList = [
      ...uploadedFiles.map(f => ({ name: f.name, type: f.type })),
      ...imagesToSend.map((img, index) => ({
        name: img.name,
        type: 'image',
        imageDataUrl: img.dataUrl,
        // Hide all PDF-derived visual samples; only manually attached images stay visible.
        hiddenPreview: /visual sample page/i.test(img.name) || index >= MAX_VISIBLE_ATTACHMENT_IMAGES,
      })),
    ];

    const userMsg: Message = {
      role: "user",
      content: trimmed,
      attachments: attachmentsList,
    };

    setMessages(prev => [...prev, userMsg]);
    setInput("");
    setUploadedFiles([]);
    setImageAttachments([]);
    setIsLoading(true);

    // Save user message to DB
    await supabase.from('standalone_chat_messages').insert({
      session_id: sessionId,
      role: 'user',
      content: trimmed,
      attachments: attachmentsList.length > 0 ? attachmentsList : null,
    });

    try {
      let effectiveFileContents = uploadedFileContents;
      if (filesToProcess.some(file => uploadedFileContents[getFileKey(file)] === undefined)) {
        const processedContents = await processSelectedFiles(filesToProcess.filter(file => uploadedFileContents[getFileKey(file)] === undefined));
        effectiveFileContents = { ...uploadedFileContents, ...processedContents };
      }

      const fileContexts = filesToProcess
        .map(file => ({ file, content: effectiveFileContents[getFileKey(file)] }))
        .filter(item => item.content)
        .map(({ file, content }) => `[File: ${file.name}]\n${content!.slice(0, 80000)}`);

      if (fileContexts.length) userContent += '\n\n' + fileContexts.join('\n\n');
      setChatPhase('thinking');

      // Fetch RAG context from user's vectorized documents + selected project
      const [userDocCtx, projectCtx] = await Promise.all([
        fetchUserDocContext(trimmed),
        fetchProjectContext(trimmed),
      ]);
      const combinedContext = [userDocCtx, projectCtx].filter(Boolean).join('\n\n---\n\n') || undefined;

      // Build context using ref for latest messages (avoids stale closure)
      const currentMessages = messagesRef.current;
      const contextMessages = [...currentMessages.slice(-10), { role: 'user' as const, content: userContent }]
        .map(m => ({ role: m.role, content: m.content }));

      const res = await entityApi.call('standalone-chat', 'enviar', {
        messages: contextMessages,
        agentId: selectedAgentId,
        documentContext: combinedContext,
        images: imagesToSend.length > 0 ? imagesToSend.map(i => i.dataUrl) : undefined,
      });

      const aiContent = res.data?.content || res.data?.response || 'Unable to generate response.';
      const assistantMsg: Message = { role: "assistant", content: aiContent };
      setMessages(prev => [...prev, assistantMsg]);

      // Save assistant message
      await supabase.from('standalone_chat_messages').insert({
        session_id: sessionId,
        role: 'assistant',
        content: aiContent,
      });

      // Update session timestamp
      await supabase.from('standalone_chat_sessions').update({ updated_at: new Date().toISOString() }).eq('id', sessionId);

      // Generate smart title on first message
      if (messages.length === 0) {
        generateSmartTitle(sessionId, trimmed);
      }
    } catch (err: any) {
      toast.error(err.message || 'Error communicating with AI');
      setMessages(prev => [...prev, { role: 'assistant', content: '⚠️ Error generating response. Please try again.' }]);
    } finally {
      setIsLoading(false);
      setChatPhase('idle');
      setVectorizingFileName(null);
    }
  }, [input, uploadedFiles, imageAttachments, activeSessionId, messages, selectedAgentId, user?.id, generateSmartTitle, uploadedFileContents, getFileKey, processSelectedFiles, fetchUserDocContext, fetchProjectContext]);

  // Paste handler — captures images from clipboard
  const handlePaste = useCallback(async (e: ClipboardEvent | React.ClipboardEvent) => {
    const items = (e as any).clipboardData?.items as DataTransferItemList | undefined;
    if (!items) return;
    const imageFiles: File[] = [];
    for (let i = 0; i < items.length; i++) {
      const it = items[i];
      if (it.kind === 'file' && it.type.startsWith('image/')) {
        const f = it.getAsFile();
        if (f) {
          // Give pasted images a friendly name
          const ext = f.type.split('/')[1] || 'png';
          const named = new File([f], f.name && f.name !== 'image.png' ? f.name : `pasted-${Date.now()}.${ext}`, { type: f.type });
          imageFiles.push(named);
        }
      }
    }
    if (imageFiles.length > 0) {
      e.preventDefault();
      handleAttachFiles(imageFiles);
    }
  }, [handleAttachFiles]);

  // Global window-level guards: prevent browser from opening dropped images,
  // and allow paste-anywhere when on this page.
  useEffect(() => {
    const preventDefault = (e: DragEvent) => {
      // Only intercept file drags
      if (e.dataTransfer?.types?.includes('Files')) e.preventDefault();
    };
    const onPasteWindow = (e: ClipboardEvent) => {
      // Skip when the textarea already received the paste — its onPaste handler
      // will fire and we don't want to attach the same image twice.
      if (document.activeElement === textareaRef.current) return;
      const items = e.clipboardData?.items;
      if (!items) return;
      for (let i = 0; i < items.length; i++) {
        if (items[i].kind === 'file' && items[i].type.startsWith('image/')) {
          handlePaste(e);
          return;
        }
      }
    };
    window.addEventListener('dragover', preventDefault);
    window.addEventListener('drop', preventDefault);
    window.addEventListener('paste', onPasteWindow);
    return () => {
      window.removeEventListener('dragover', preventDefault);
      window.removeEventListener('drop', preventDefault);
      window.removeEventListener('paste', onPasteWindow);
    };
  }, [handlePaste]);

  const hasFilesInDragEvent = (e: React.DragEvent) =>
    Array.from(e.dataTransfer?.types || []).includes('Files');

  const handleDragEnter = useCallback((e: React.DragEvent) => {
    if (!hasFilesInDragEvent(e)) return;
    e.preventDefault();
    dragCounterRef.current += 1;
    setIsDragging(true);
  }, []);
  const handleDragOver = useCallback((e: React.DragEvent) => {
    if (!hasFilesInDragEvent(e)) return;
    e.preventDefault();
  }, []);
  const handleDragLeave = useCallback((e: React.DragEvent) => {
    if (!hasFilesInDragEvent(e)) return;
    e.preventDefault();
    dragCounterRef.current = Math.max(0, dragCounterRef.current - 1);
    if (dragCounterRef.current === 0) setIsDragging(false);
  }, []);
  const handleDrop = useCallback((e: React.DragEvent) => {
    if (!hasFilesInDragEvent(e)) return;
    e.preventDefault();
    dragCounterRef.current = 0;
    setIsDragging(false);
    if (isLoading || isProcessingUpload) return;
    const files = Array.from(e.dataTransfer?.files || []);
    if (files.length > 0) handleAttachFiles(files);
  }, [handleAttachFiles, isLoading, isProcessingUpload]);

  // Audio recording
  const toggleRecording = useCallback(async () => {
    if (isRecording) {
      mediaRecorderRef.current?.stop();
      setIsRecording(false);
      return;
    }
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      const recorder = new MediaRecorder(stream);
      audioChunksRef.current = [];
      recorder.ondataavailable = (e) => audioChunksRef.current.push(e.data);
      recorder.onstop = async () => {
        stream.getTracks().forEach(t => t.stop());
        const blob = new Blob(audioChunksRef.current, { type: 'audio/webm' });
        setIsTranscribing(true);
        const reader = new FileReader();
        reader.onloadend = async () => {
          const base64Audio = (reader.result as string).split(',')[1];
          try {
            const { data, error } = await supabase.functions.invoke('transcribe-audio', {
              body: { audio: base64Audio },
            });
            if (error) throw error;
            if (data?.text) setInput(prev => prev + (prev ? ' ' : '') + data.text);
          } catch { toast.error('Transcription failed'); }
          finally { setIsTranscribing(false); }
        };
        reader.readAsDataURL(blob);
      };
      recorder.start();
      mediaRecorderRef.current = recorder;
      setIsRecording(true);
    } catch { toast.error('Microphone access denied'); }
  }, [isRecording]);

  // TTS
  const handleSpeak = useCallback((content: string, idx: number) => {
    if (speakingIdx === idx) {
      speechSynthesis.cancel();
      setSpeakingIdx(null);
      return;
    }
    const clean = content.replace(/```[\s\S]*?```/g, '').replace(/\*\*/g, '').replace(/###/g, '');
    const utterance = new SpeechSynthesisUtterance(clean);
    utterance.lang = 'pt-BR';
    utterance.onend = () => setSpeakingIdx(null);
    speechSynthesis.cancel();
    speechSynthesis.speak(utterance);
    setSpeakingIdx(idx);
  }, [speakingIdx]);

  const handleCopy = useCallback((content: string, idx: number) => {
    navigator.clipboard.writeText(content);
    setCopiedIdx(idx);
    setTimeout(() => setCopiedIdx(null), 2000);
  }, []);

  const handleKeyDown = useCallback((e: React.KeyboardEvent) => {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault();
      handleSend();
    }
  }, [handleSend]);

  const selectedAgent = agents.find(a => a.id === selectedAgentId);

  return (
    <div
      className="flex h-[calc(100vh-3.5rem)] overflow-hidden relative"
      onDragEnter={handleDragEnter}
      onDragOver={handleDragOver}
      onDragLeave={handleDragLeave}
      onDrop={handleDrop}
    >
      {isDragging && (
        <div className="absolute inset-0 z-50 flex items-center justify-center bg-background/80 backdrop-blur-sm border-2 border-dashed border-primary rounded-lg pointer-events-none">
          <div className="text-center">
            <Paperclip className="h-10 w-10 mx-auto mb-2 text-primary" />
            <p className="text-base font-semibold text-primary">Drop files to attach</p>
            <p className="text-xs text-muted-foreground mt-1">Images, PDFs, DOCX, XLSX, PPTX, TXT</p>
          </div>
        </div>
      )}
      {/* Sessions Sidebar */}
      <div className={`${sidebarOpen ? 'w-56' : 'w-0'} transition-all duration-300 overflow-hidden border-r border-border/30 bg-muted/30 flex flex-col`}>
        <div className="p-3 border-b border-border/30 flex items-center justify-between">
          <h3 className="text-sm font-semibold text-foreground truncate">Chat History</h3>
          <Button variant="ghost" size="icon" className="h-7 w-7" onClick={createNewSession}>
            <Plus className="h-4 w-4" />
          </Button>
        </div>
        <ScrollArea className="flex-1 p-2">
          <div className="space-y-1">
            {sessions.map(session => (
              <button
                key={session.id}
                onClick={() => setActiveSessionId(session.id)}
                className={`w-full text-left px-3 py-2 rounded-lg text-sm transition-colors group flex items-center gap-2 min-w-0 ${
                  activeSessionId === session.id
                    ? 'bg-primary/10 text-primary font-medium'
                    : 'text-muted-foreground hover:bg-accent/50'
                }`}
              >
                <MessageSquare className="h-3.5 w-3.5 shrink-0" />
                <span className="truncate flex-1">{session.title?.replace(/\*\*(.*?)\*\*/g, '$1').replace(/[#*_`>]/g, '').trim()}</span>
                <button
                  onClick={(e) => { e.stopPropagation(); setDeleteSessionId(session.id); }}
                  className="opacity-0 group-hover:opacity-100 shrink-0 hover:text-destructive transition-opacity"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                </button>
              </button>
            ))}
            {sessions.length === 0 && (
              <p className="text-xs text-muted-foreground text-center py-4">No conversations yet</p>
            )}
          </div>
        </ScrollArea>
        <div className="p-3 border-t border-border/30">
          <Button
            variant={selectedUserDocIds.length > 0 ? "default" : "outline"}
            size="sm"
            className="w-full justify-start gap-2 relative"
            onClick={() => setDocSelectorOpen(true)}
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

      {/* Main Chat */}
      <div className="flex-1 flex flex-col min-w-0">
        {/* Header */}
        <div className="flex items-center gap-2 px-4 py-3 border-b border-border/30">
          <Button variant="ghost" size="icon" className="h-8 w-8 shrink-0" onClick={() => setSidebarOpen(!sidebarOpen)}>
            {sidebarOpen ? <PanelLeftClose className="h-4 w-4" /> : <PanelLeftOpen className="h-4 w-4" />}
          </Button>
          <ChatGptIcon size={20} className="text-primary shrink-0" />
          <h2 className="text-base font-semibold text-foreground truncate">Chat-GPT</h2>
          <div className="flex-1" />
          
          {/* Agent selector */}
          <Select
            value={selectedAgentId || "general"}
            onValueChange={(v) => setSelectedAgentId(v === "general" ? null : v)}
          >
            <SelectTrigger className="w-48 h-8 text-xs">
              <SelectValue placeholder="General Assistant" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="general">
                <div className="flex items-center gap-2">
                  <Sparkles className="h-3.5 w-3.5" />
                  <span>General Assistant</span>
                </div>
              </SelectItem>
              {agents.map(agent => (
                <SelectItem key={agent.id} value={agent.id}>
                  <div className="flex items-center gap-2">
                    <div className="h-3.5 w-3.5 rounded-full shrink-0" style={{ backgroundColor: agent.color || '#6366f1' }} />
                    <span className="truncate">{agent.name}</span>
                  </div>
                </SelectItem>
              ))}
            </SelectContent>
          </Select>

          {/* Model is selected automatically by the backend (multimodal). */}

          {/* Project context selector */}
          <Select
            value={selectedProjectId || "none"}
            onValueChange={(v) => setSelectedProjectId(v === "none" ? null : v)}
          >
            <SelectTrigger className="w-44 h-8 text-xs">
              <SelectValue placeholder="No project context" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="none">No project context</SelectItem>
              {(userProjects as any[]).map((p: any) => (
                <SelectItem key={p.id} value={p.id}>{p.name}</SelectItem>
              ))}
            </SelectContent>
          </Select>

          {activeSessionId && (
            <Tooltip>
              <TooltipTrigger asChild>
                <Button variant="ghost" size="icon" className="h-8 w-8 text-destructive" onClick={() => setDeleteSessionId(activeSessionId)}>
                  <Trash2 className="h-4 w-4" />
                </Button>
              </TooltipTrigger>
              <TooltipContent>Delete chat</TooltipContent>
            </Tooltip>
          )}
        </div>

        {/* Messages area */}
        <div ref={scrollRef} className="flex-1 overflow-y-auto px-4 py-4 space-y-4 scroll-smooth">
          {messages.length === 0 && !isLoading ? (
            <div className="flex flex-col items-center justify-center h-full text-center space-y-6">
              <div className="w-16 h-16 rounded-2xl bg-primary/10 flex items-center justify-center">
                <ChatGptIcon size={32} className="text-primary" />
              </div>
              <div>
                <h3 className="text-xl font-bold text-foreground mb-1">Chat-GPT</h3>
                <p className="text-sm text-muted-foreground max-w-md">
                  {selectedAgent
                    ? `Conversando com ${selectedAgent.name}. ${selectedAgent.description || ''}`
                    : 'Your personal AI assistant. Ask anything — strategy, writing, analysis, brainstorming, and more.'}
                </p>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 max-w-lg w-full">
                {[
                  "Help me write a project proposal",
                  "Analyze pros and cons of...",
                  "Create a marketing strategy",
                  "Brainstorm ideas for..."
                ].map((suggestion, i) => (
                  <button
                    key={i}
                    onClick={() => { setInput(suggestion); textareaRef.current?.focus(); }}
                    className="px-4 py-3 text-sm text-left text-muted-foreground rounded-xl border border-border/50 hover:bg-accent/50 hover:text-foreground transition-colors"
                  >
                    {suggestion}
                  </button>
                ))}
              </div>
            </div>
          ) : (
            messages.map((msg, idx) => (
              <div key={idx} className={`flex gap-3 ${msg.role === 'user' ? 'justify-end' : 'justify-start'}`}>
                {msg.role === 'assistant' && (
                  <div className="w-8 h-8 rounded-lg bg-primary/10 flex items-center justify-center shrink-0 mt-1">
                    <Bot className="h-4 w-4 text-primary" />
                  </div>
                )}
                <div className={`max-w-[75%] rounded-2xl px-4 py-3 ${
                  msg.role === 'user'
                    ? 'bg-primary text-primary-foreground'
                    : 'bg-muted/60 text-foreground border border-border/30'
                }`}>
                  {msg.attachments && msg.attachments.length > 0 && (
                    <div className="flex flex-wrap gap-1.5 mb-2">
                      {msg.attachments.filter(a => !a.hiddenPreview).map((a, i) => (
                        a.imageDataUrl ? (
                          <img
                            key={i}
                            src={a.imageDataUrl}
                            alt={a.name}
                            className="max-h-40 rounded-lg border border-border/30 object-cover"
                          />
                        ) : (
                          <Badge key={i} variant="secondary" className="text-[10px] gap-1">
                            <FileText className="h-3 w-3" />{a.name}
                          </Badge>
                        )
                      ))}
                      {msg.attachments.filter(a => a.hiddenPreview).length > 0 && (
                        <Badge variant="secondary" className="text-[10px] gap-1">
                          +{msg.attachments.filter(a => a.hiddenPreview).length} visual samples sent
                        </Badge>
                      )}
                    </div>
                  )}
                  {msg.role === 'assistant' ? (
                    <div className="prose prose-sm dark:prose-invert max-w-none">
                      <FormattedText text={msg.content} />
                    </div>
                  ) : (
                    <p className="text-sm whitespace-pre-wrap">{msg.content}</p>
                  )}
                  {msg.role === 'assistant' && (
                    <div className="flex gap-1 mt-2 pt-2 border-t border-border/20">
                      <Tooltip>
                        <TooltipTrigger asChild>
                          <Button variant="ghost" size="icon" className="h-6 w-6" onClick={() => handleCopy(msg.content, idx)}>
                            {copiedIdx === idx ? <Check className="h-3 w-3 text-green-500" /> : <Copy className="h-3 w-3" />}
                          </Button>
                        </TooltipTrigger>
                        <TooltipContent>Copy</TooltipContent>
                      </Tooltip>
                      <Tooltip>
                        <TooltipTrigger asChild>
                          <Button variant="ghost" size="icon" className="h-6 w-6" onClick={() => generateMessagePdf(msg.content)}>
                            <FileDown className="h-3 w-3" />
                          </Button>
                        </TooltipTrigger>
                        <TooltipContent>Export PDF</TooltipContent>
                      </Tooltip>
                      <Tooltip>
                        <TooltipTrigger asChild>
                          <Button variant="ghost" size="icon" className="h-6 w-6" onClick={() => handleSpeak(msg.content, idx)}>
                            {speakingIdx === idx ? <Square className="h-3 w-3" /> : <Volume2 className="h-3 w-3" />}
                          </Button>
                        </TooltipTrigger>
                        <TooltipContent>{speakingIdx === idx ? 'Stop' : 'Read aloud'}</TooltipContent>
                      </Tooltip>
                    </div>
                  )}
                </div>
                {msg.role === 'user' && (
                  <div className="w-8 h-8 rounded-lg bg-secondary flex items-center justify-center shrink-0 mt-1">
                    <User className="h-4 w-4" />
                  </div>
                )}
              </div>
            ))
          )}
          {isLoading && (
            <div className="flex gap-3">
              <div className="w-8 h-8 rounded-lg bg-primary/10 flex items-center justify-center shrink-0">
                <Bot className="h-4 w-4 text-primary" />
              </div>
              <div className="bg-muted/60 border border-border/30 rounded-2xl px-4 py-3">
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
        </div>

        {/* Input area */}
        <div className="border-t border-border/30 px-4 py-3">
          {isProcessingUpload && (
            <div className="mb-2 flex items-center gap-2 rounded-xl border border-primary/20 bg-primary/10 px-3 py-2 text-sm font-medium text-primary">
              <Loader2 className="h-4 w-4 animate-spin" />
              <span>Vectorizing {vectorizingFileName || 'document'}, please wait a moment...</span>
            </div>
          )}
          {(uploadedFiles.length > 0 || imageAttachments.some(img => !/visual sample page/i.test(img.name))) && (
            <div className="flex flex-wrap gap-1.5 mb-2">
              {imageAttachments
                .map((img, originalIdx) => ({ img, originalIdx }))
                .filter(({ img }) => !/visual sample page/i.test(img.name))
                .slice(0, MAX_VISIBLE_ATTACHMENT_IMAGES)
                .map(({ img, originalIdx }) => (
                <div key={`img-${originalIdx}`} className="relative group">
                  <img
                    src={img.dataUrl}
                    alt={img.name}
                    className="h-16 w-16 object-cover rounded-lg border border-border/30"
                  />
                  <button
                    onClick={() => setImageAttachments(prev => prev.filter((_, j) => j !== originalIdx))}
                    className="absolute -top-1 -right-1 bg-destructive text-destructive-foreground rounded-full p-0.5 opacity-0 group-hover:opacity-100 transition-opacity"
                    aria-label="Remove image"
                  >
                    <X className="h-3 w-3" />
                  </button>
                </div>
              ))}
              {uploadedFiles.map((f, i) => (
                <Badge key={i} variant="secondary" className="text-xs gap-1 pr-1">
                  <FileText className="h-3 w-3" />{f.name}
                  <button onClick={() => {
                    const fileKey = getFileKey(f);
                    setUploadedFiles(prev => prev.filter((_, j) => j !== i));
                    setImageAttachments(prev => prev.filter(img => !img.name.startsWith(`${f.name} — visual sample`)));
                    setUploadedFileContents(prev => {
                      const next = { ...prev };
                      delete next[fileKey];
                      return next;
                    });
                  }} className="ml-1 hover:text-destructive">
                    <X className="h-3 w-3" />
                  </button>
                </Badge>
              ))}
            </div>
          )}
          <div className="flex items-end gap-2">
            <input
              ref={fileInputRef}
              type="file"
              accept={ACCEPTED_FILE_TYPES}
              multiple
              className="hidden"
              onChange={(e) => {
                if (e.target.files && e.target.files.length > 0) {
                  handleAttachFiles(Array.from(e.target.files));
                }
                e.target.value = '';
              }}
            />
            <Tooltip>
              <TooltipTrigger asChild>
                <Button variant="ghost" size="icon" className="h-9 w-9 shrink-0" onClick={() => fileInputRef.current?.click()} disabled={isLoading || isProcessingUpload}>
                  <Paperclip className="h-4 w-4" />
                </Button>
              </TooltipTrigger>
              <TooltipContent>Attach file</TooltipContent>
            </Tooltip>
            
            <Tooltip>
              <TooltipTrigger asChild>
                <Button
                  variant="ghost"
                  size="icon"
                  className={`h-9 w-9 shrink-0 ${isRecording ? 'text-destructive animate-pulse' : ''}`}
                  onClick={toggleRecording}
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
              <TooltipContent>{isTranscribing ? 'Transcribing...' : isRecording ? 'Stop recording' : 'Voice input'}</TooltipContent>
            </Tooltip>
            <Textarea
              ref={textareaRef}
              value={input}
              onChange={(e) => setInput(e.target.value)}
              onKeyDown={handleKeyDown}
              onPaste={handlePaste}
              placeholder={selectedAgent ? `Ask ${selectedAgent.name}...` : "Ask Chat-GPT anything... (paste or drop images here)"}
              className="min-h-[112px] max-h-[320px] resize-none flex-1 text-sm"
              disabled={isProcessingUpload}
              rows={4}
            />
            <Button
              onClick={handleSend}
              disabled={isLoading || isProcessingUpload || (!input.trim() && uploadedFiles.length === 0 && imageAttachments.length === 0)}
              size="icon"
              className="h-9 w-9 shrink-0"
            >
              {isLoading ? <Loader2 className="h-4 w-4 animate-spin" /> : <Send className="h-4 w-4" />}
            </Button>
          </div>
        </div>
      </div>

      {/* Delete confirmation */}
      <AlertDialog open={!!deleteSessionId} onOpenChange={() => setDeleteSessionId(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Delete this conversation?</AlertDialogTitle>
            <AlertDialogDescription>This action cannot be undone. All messages will be permanently removed.</AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancel</AlertDialogCancel>
            <AlertDialogAction onClick={() => deleteSessionId && deleteSession(deleteSessionId)} className="bg-destructive text-destructive-foreground hover:bg-destructive/90">
              Delete
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      {/* Document Selector Modal */}
      {user?.id && (
        <UserDocumentSelectorModal
          open={docSelectorOpen}
          onOpenChange={setDocSelectorOpen}
          userId={user.id}
          selectedDocIds={selectedUserDocIds}
          onSelectionChange={setSelectedUserDocIds}
        />
      )}
    </div>
  );
}
