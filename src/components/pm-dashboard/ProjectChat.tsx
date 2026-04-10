/**
 * ProjectChat - Chat com assistente IA sobre o projeto
 * 
 * SEGURANÇA: Migrado para arquitetura Keyless usando entityApi.
 * Não expõe VITE_SUPABASE_ANON_KEY no frontend.
 * 
 * Features: text chat, file upload (PDF/TXT/DOCX), audio transcription
 */

import { useState, useRef, useEffect, useMemo, useCallback } from "react";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { ScrollArea } from "@/components/ui/scroll-area";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";
import {
  Send, Loader2, Bot, User, Layers, Users, Target, ListChecks,
  Paperclip, Mic, MicOff, X, FileText, File as FileIcon
} from "lucide-react";
import { toast } from "sonner";
import { FormattedText } from "@/components/FormattedText";
import { entityApi } from "@/lib/secureClient";
import { supabase } from "@/integrations/supabase/client";

interface Message {
  role: "user" | "assistant";
  content: string;
  attachments?: { name: string; type: string }[];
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

const ACCEPTED_FILE_TYPES = ".pdf,.txt,.md,.doc,.docx,.csv,.json,.xml";

export function ProjectChat({ projectData }: ProjectChatProps) {
  const [messages, setMessages] = useState<Message[]>([]);
  const [input, setInput] = useState("");
  const [isLoading, setIsLoading] = useState(false);
  const [attachedFiles, setAttachedFiles] = useState<File[]>([]);
  const [isRecording, setIsRecording] = useState(false);
  const [isTranscribing, setIsTranscribing] = useState(false);
  const scrollRef = useRef<HTMLDivElement>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const chunksRef = useRef<Blob[]>([]);
  const textareaRef = useRef<HTMLTextAreaElement>(null);

  useEffect(() => {
    if (scrollRef.current) {
      scrollRef.current.scrollTop = scrollRef.current.scrollHeight;
    }
  }, [messages]);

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

  // --- File handling ---
  const handleFileSelect = useCallback((e: React.ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(e.target.files || []);
    const validFiles = files.filter(f => f.size <= 10 * 1024 * 1024); // 10MB max
    if (validFiles.length < files.length) {
      toast.warning("Some files exceeded 10MB and were excluded.");
    }
    setAttachedFiles(prev => [...prev, ...validFiles]);
    if (fileInputRef.current) fileInputRef.current.value = "";
  }, []);

  const removeFile = useCallback((idx: number) => {
    setAttachedFiles(prev => prev.filter((_, i) => i !== idx));
  }, []);

  const readFileAsText = (file: File): Promise<string> => {
    return new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = () => resolve(reader.result as string);
      reader.onerror = reject;
      reader.readAsText(file);
    });
  };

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
  const handleSend = async (text?: string) => {
    const messageText = text || input.trim();
    if ((!messageText && attachedFiles.length === 0) || isLoading) return;

    // Build file context
    let fileContext = "";
    const attachmentsMeta: { name: string; type: string }[] = [];
    if (attachedFiles.length > 0) {
      for (const file of attachedFiles) {
        attachmentsMeta.push({ name: file.name, type: file.type || 'unknown' });
        try {
          const content = await readFileAsText(file);
          const truncated = content.slice(0, 8000);
          fileContext += `\n\n--- File: ${file.name} ---\n${truncated}${content.length > 8000 ? '\n[...truncated]' : ''}`;
        } catch {
          fileContext += `\n\n--- File: ${file.name} (could not read) ---`;
        }
      }
    }

    const fullContent = fileContext
      ? `${messageText}\n\n[Attached files context]:${fileContext}`
      : messageText;

    const userMessage: Message = {
      role: "user",
      content: fullContent,
      attachments: attachmentsMeta.length > 0 ? attachmentsMeta : undefined,
    };

    setMessages((prev) => [...prev, userMessage]);
    setInput("");
    setAttachedFiles([]);
    setIsLoading(true);

    try {
      const response = await entityApi.call('project-chat', 'enviar', {
        messages: [...messages, { role: "user", content: fullContent }],
        projectData: enrichedProjectData,
      });

      if (response.error) {
        if (response.error.includes('429') || response.error.includes('rate limit')) {
          toast.error("Rate limit exceeded. Please try again later.");
          setMessages((prev) => prev.slice(0, -1));
          return;
        }
        if (response.error.includes('402') || response.error.includes('credits')) {
          toast.error("AI credits depleted. Please contact support.");
          setMessages((prev) => prev.slice(0, -1));
          return;
        }
        throw new Error(response.error);
      }

      const assistantContent = response.data?.content || response.data?.response || 'Unable to get response. Please try again.';
      setMessages((prev) => [...prev, { role: "assistant", content: assistantContent }]);
    } catch (error) {
      console.error("Chat error:", error);
      toast.error("Failed to send message");
      setMessages((prev) => prev.slice(0, -1));
    } finally {
      setIsLoading(false);
    }
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLTextAreaElement>) => {
    if (e.key === "Enter" && !e.shiftKey) {
      e.preventDefault();
      handleSend();
    }
  };

  // Display-friendly content (strip file context from display)
  const displayContent = (msg: Message) => {
    if (msg.role === "user" && msg.content.includes("[Attached files context]:")) {
      return msg.content.split("[Attached files context]:")[0].trim();
    }
    return msg.content;
  };

  return (
    <div className="flex flex-col h-full min-h-0">
      <input
        ref={fileInputRef}
        type="file"
        accept={ACCEPTED_FILE_TYPES}
        multiple
        className="hidden"
        onChange={handleFileSelect}
      />

      <ScrollArea className="flex-1 pr-2 py-3 min-h-0" ref={scrollRef}>
        <div className="space-y-4">
          {messages.length === 0 && (
            <div className="space-y-4 py-6">
              <div className="text-center text-muted-foreground">
                <div className="h-12 w-12 rounded-2xl bg-primary/10 flex items-center justify-center mx-auto mb-3">
                  <Bot className="h-6 w-6 text-primary" />
                </div>
                <p className="text-sm font-semibold text-foreground mb-1">Project Assistant</p>
                <p className="text-xs">Ask questions, upload files, or use voice input</p>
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
              className={`flex gap-3 ${message.role === "user" ? "justify-end" : "justify-start"}`}
            >
              {message.role === "assistant" && (
                <div className="flex-shrink-0 mt-1">
                  <div className="h-7 w-7 rounded-lg bg-primary/10 flex items-center justify-center">
                    <Bot className="h-3.5 w-3.5 text-primary" />
                  </div>
                </div>
              )}
              <div className={`rounded-xl px-4 py-2.5 max-w-[85%] ${
                message.role === "user"
                  ? "bg-primary text-primary-foreground"
                  : "bg-muted/80 border border-border/50"
              }`}>
                {/* File attachments badges */}
                {message.attachments && message.attachments.length > 0 && (
                  <div className="flex flex-wrap gap-1 mb-1.5">
                    {message.attachments.map((a, i) => (
                      <span key={i} className="inline-flex items-center gap-1 text-[10px] px-1.5 py-0.5 rounded bg-background/20 text-inherit opacity-80">
                        <FileText className="h-2.5 w-2.5" />
                        {a.name}
                      </span>
                    ))}
                  </div>
                )}
                {message.role === "user" ? (
                  <p className="text-sm whitespace-pre-wrap">{displayContent(message)}</p>
                ) : (
                  <FormattedText text={message.content} className="text-sm" />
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

          {isLoading && messages[messages.length - 1]?.role === "user" && (
            <div className="flex gap-3 justify-start">
              <div className="flex-shrink-0 mt-1">
                <div className="h-7 w-7 rounded-lg bg-primary/10 flex items-center justify-center">
                  <Bot className="h-3.5 w-3.5 text-primary" />
                </div>
              </div>
              <div className="rounded-xl px-4 py-3 bg-muted/80 border border-border/50">
                <div className="flex gap-1.5">
                  <span className="h-2 w-2 bg-primary/60 rounded-full animate-bounce [animation-delay:-0.3s]" />
                  <span className="h-2 w-2 bg-primary/60 rounded-full animate-bounce [animation-delay:-0.15s]" />
                  <span className="h-2 w-2 bg-primary/60 rounded-full animate-bounce" />
                </div>
              </div>
            </div>
          )}
        </div>
      </ScrollArea>

      {/* Attached files preview */}
      {attachedFiles.length > 0 && (
        <div className="flex flex-wrap gap-1.5 px-1 py-2 border-t border-border/50">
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
      <div className="flex items-end gap-2 pt-3 border-t border-border flex-shrink-0">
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
            <TooltipContent>Attach file (PDF, TXT, DOCX...)</TooltipContent>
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
          placeholder={isRecording ? "🎙 Recording... click stop when done" : "Ask about the project, attach files..."}
          disabled={isLoading || isRecording}
          className="min-h-[40px] max-h-[100px] resize-none text-sm py-2.5 flex-1"
          rows={1}
        />

        <Button
          onClick={() => handleSend()}
          disabled={isLoading || (!input.trim() && attachedFiles.length === 0)}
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
  );
}
