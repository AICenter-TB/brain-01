import { useState, useEffect, useRef, useCallback } from 'react';
import { supabase } from '@/integrations/supabase/client';
import { Dialog, DialogContent, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { Textarea } from '@/components/ui/textarea';
import { Badge } from '@/components/ui/badge';
import { ScrollArea } from '@/components/ui/scroll-area';
import { toast } from 'sonner';
import {
  Loader2, Send, FileType2, FileText, ChevronLeft, ChevronRight,
  MessageSquare, Image as ImageIcon, Sparkles, RefreshCw,
} from 'lucide-react';
import { triggerDirectDownload } from '@/lib/utils/downloadHelper';

/**
 * SlidePreviewDialog
 * ------------------
 * Wide modal that lets the user:
 *   1. PREVIEW every slide of a finished Moda canvas (thumbnails grid + focus mode).
 *   2. EDIT the deck via chat — each user message reuses canvas_id + conversation_id
 *      so Moda iterates on the same canvas. Thumbnails refresh when the new job ends.
 *   3. DOWNLOAD PDF/PPTX directly from this view.
 */

interface SlidePreviewDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  job: {
    id: string;
    moda_canvas_id: string | null;
    moda_conversation_id: string | null;
    moda_job_id: string;
    project_id: string | null;
    exports: Record<string, { url: string }> | null;
  } | null;
  onJobUpdated?: () => void;
  /** Display name used for downloaded filenames. */
  filenameHint?: string;
}

interface SlideThumb {
  index: number;
  thumbnail_url: string | null;
  title: string;
}

interface ChatMessage {
  id: string;
  role: 'user' | 'assistant' | 'system';
  content: string;
  created_at: string;
}

export function SlidePreviewDialog({
  open, onOpenChange, job, onJobUpdated, filenameHint,
}: SlidePreviewDialogProps) {
  const [slides, setSlides] = useState<SlideThumb[]>([]);
  const [loadingSlides, setLoadingSlides] = useState(false);
  const [focusedIndex, setFocusedIndex] = useState<number | null>(null);
  const [exporting, setExporting] = useState<'pptx' | 'pdf' | null>(null);

  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [input, setInput] = useState('');
  const [sending, setSending] = useState(false);
  const [activeChatJobId, setActiveChatJobId] = useState<string | null>(null);
  const [chatStatus, setChatStatus] = useState<string | null>(null);
  const pollRef = useRef<number | null>(null);

  // ─── Load thumbnails ───
  const loadThumbnails = useCallback(async () => {
    if (!job?.moda_canvas_id) return;
    setLoadingSlides(true);
    try {
      const { data, error } = await supabase.functions.invoke('moda-slides', {
        body: { action: 'get_canvas_thumbnails', canvas_id: job.moda_canvas_id },
      });
      if (error) throw error;
      const arr: SlideThumb[] = data?.slides || [];
      setSlides(arr);
    } catch (err) {
      console.error('thumbs load failed', err);
      // Soft-fail: dialog still works for downloads even without thumbs.
    } finally {
      setLoadingSlides(false);
    }
  }, [job?.moda_canvas_id]);

  // ─── Load chat history ───
  const loadHistory = useCallback(async () => {
    if (!job?.id) return;
    const { data } = await supabase
      .from('moda_chat_messages')
      .select('id, role, content, created_at')
      .eq('job_id', job.id)
      .order('created_at', { ascending: true });
    setMessages((data as ChatMessage[]) || []);
  }, [job?.id]);

  useEffect(() => {
    if (open && job) {
      loadThumbnails();
      loadHistory();
      setFocusedIndex(null);
      setActiveChatJobId(null);
      setChatStatus(null);
    }
    return () => {
      if (pollRef.current) window.clearInterval(pollRef.current);
    };
  }, [open, job, loadThumbnails, loadHistory]);

  // ─── Download (uses cache + direct anchor — same pattern as Slides.tsx) ───
  const handleDownload = async (format: 'pptx' | 'pdf') => {
    if (!job?.moda_canvas_id) {
      toast.error('Canvas not ready');
      return;
    }
    const cached = job.exports?.[format]?.url;
    if (cached) {
      triggerDirectDownload(cached, `${filenameHint || 'presentation'}.${format}`);
      toast.success(`${format.toUpperCase()} downloaded`);
      return;
    }
    setExporting(format);
    try {
      const { data, error } = await supabase.functions.invoke('moda-slides', {
        body: {
          action: 'export_design',
          canvas_id: job.moda_canvas_id,
          format,
          job_row_id: job.id,
        },
      });
      if (error) throw error;
      if (data?.error) throw new Error(data.error);
      if (data?.url) {
        triggerDirectDownload(data.url, `${filenameHint || 'presentation'}.${format}`);
        toast.success(`${format.toUpperCase()} downloaded`);
        onJobUpdated?.();
      }
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Export failed');
    } finally {
      setExporting(null);
    }
  };

  // ─── Send chat edit message ───
  const sendMessage = async () => {
    const text = input.trim();
    if (!text || !job) return;
    setSending(true);
    try {
      const { data: { user } } = await supabase.auth.getUser();
      if (!user) throw new Error('Not authenticated');

      // 1. Persist user message
      const { data: inserted } = await supabase
        .from('moda_chat_messages')
        .insert({ job_id: job.id, user_id: user.id, role: 'user', content: text })
        .select('id, role, content, created_at')
        .single();
      if (inserted) setMessages(prev => [...prev, inserted as ChatMessage]);
      setInput('');

      // 2. Trigger a Moda iteration on the same canvas
      const { data, error } = await supabase.functions.invoke('moda-slides', {
        body: {
          action: 'start_job',
          project_id: job.project_id,
          prompt: text,
          canvas_id: job.moda_canvas_id,
          conversation_id: job.moda_conversation_id || undefined,
        },
      });
      if (error) throw error;
      if (data?.error) throw new Error(data.error);

      const newJob = data?.job;
      if (newJob?.moda_job_id) {
        setActiveChatJobId(newJob.id);
        setChatStatus(newJob.status || 'running');
        // Persist assistant ack
        await supabase.from('moda_chat_messages').insert({
          job_id: job.id, user_id: user.id, role: 'assistant',
          content: '⏳ Moda is applying your changes...',
          metadata: { triggered_job_id: newJob.id },
        });
        loadHistory();
        startPolling(newJob.moda_job_id, newJob.id, user.id);
      }
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Send failed');
    } finally {
      setSending(false);
    }
  };

  const TERMINAL_OK = ['completed', 'succeeded', 'success', 'done'];
  const TERMINAL_FAIL = ['failed', 'error', 'cancelled', 'canceled'];

  const startPolling = (modaJobId: string, jobRowId: string, userId: string) => {
    if (pollRef.current) window.clearInterval(pollRef.current);
    pollRef.current = window.setInterval(async () => {
      const { data } = await supabase.functions.invoke('moda-slides', {
        body: { action: 'get_job', moda_job_id: modaJobId, job_row_id: jobRowId },
      });
      const status = (data?.moda?.status || '').toLowerCase();
      setChatStatus(status);
      if (TERMINAL_OK.includes(status) || TERMINAL_FAIL.includes(status)) {
        if (pollRef.current) window.clearInterval(pollRef.current);
        if (TERMINAL_OK.includes(status)) {
          // Refresh thumbnails — Moda updated the canvas in place
          await loadThumbnails();
          await supabase.from('moda_chat_messages').insert({
            job_id: job!.id, user_id: userId, role: 'assistant',
            content: '✅ Done. The preview was updated.',
          });
          toast.success('Slides updated');
        } else {
          await supabase.from('moda_chat_messages').insert({
            job_id: job!.id, user_id: userId, role: 'assistant',
            content: `❌ Update failed: ${data?.moda?.error || 'unknown'}`,
          });
          toast.error('Update failed');
        }
        loadHistory();
        onJobUpdated?.();
        setActiveChatJobId(null);
        setChatStatus(null);
      }
    }, 5000);
  };

  // ─── Render ───
  if (!job) return null;

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-[1280px] w-[95vw] h-[90vh] p-0 flex flex-col gap-0">
        <DialogHeader className="px-6 py-4 border-b border-border flex-row items-center justify-between space-y-0">
          <div className="flex items-center gap-3">
            <DialogTitle className="text-base font-semibold">Slide Preview</DialogTitle>
            {chatStatus && (
              <Badge variant="outline" className="gap-1.5 text-[10px]">
                <Loader2 className="h-3 w-3 animate-spin" />
                {chatStatus}
              </Badge>
            )}
          </div>
          <div className="flex items-center gap-2">
            <Button size="sm" variant="outline" className="gap-1.5"
              onClick={() => handleDownload('pdf')} disabled={exporting === 'pdf'}>
              {exporting === 'pdf' ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <FileText className="h-3.5 w-3.5" />}
              PDF
            </Button>
            <Button size="sm" className="gap-1.5"
              onClick={() => handleDownload('pptx')} disabled={exporting === 'pptx'}>
              {exporting === 'pptx' ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <FileType2 className="h-3.5 w-3.5" />}
              PPTX
            </Button>
            <Button size="icon" variant="ghost" className="h-8 w-8"
              onClick={loadThumbnails} disabled={loadingSlides} aria-label="Refresh">
              <RefreshCw className={`h-3.5 w-3.5 ${loadingSlides ? 'animate-spin' : ''}`} />
            </Button>
          </div>
        </DialogHeader>

        <div className="flex-1 grid grid-cols-[1fr_360px] min-h-0">
          {/* ── Slides preview ── */}
          <div className="border-r border-border min-h-0 flex flex-col">
            {focusedIndex !== null && slides[focusedIndex - 1] ? (
              <div className="flex-1 flex flex-col bg-muted/30">
                <div className="flex items-center justify-between px-4 py-2 border-b border-border bg-card">
                  <Button size="sm" variant="ghost" className="gap-1"
                    onClick={() => setFocusedIndex(null)}>
                    <ChevronLeft className="h-3.5 w-3.5" /> All slides
                  </Button>
                  <span className="text-xs text-muted-foreground">
                    {focusedIndex} / {slides.length}
                  </span>
                  <div className="flex gap-1">
                    <Button size="icon" variant="ghost" className="h-7 w-7"
                      disabled={focusedIndex <= 1}
                      onClick={() => setFocusedIndex(i => Math.max(1, (i || 1) - 1))}>
                      <ChevronLeft className="h-3.5 w-3.5" />
                    </Button>
                    <Button size="icon" variant="ghost" className="h-7 w-7"
                      disabled={focusedIndex >= slides.length}
                      onClick={() => setFocusedIndex(i => Math.min(slides.length, (i || 1) + 1))}>
                      <ChevronRight className="h-3.5 w-3.5" />
                    </Button>
                  </div>
                </div>
                <div className="flex-1 flex items-center justify-center p-6 overflow-hidden">
                  {slides[focusedIndex - 1].thumbnail_url ? (
                    <img src={slides[focusedIndex - 1].thumbnail_url!}
                      alt={slides[focusedIndex - 1].title}
                      className="max-h-full max-w-full object-contain rounded-lg shadow-lg" />
                  ) : (
                    <div className="text-muted-foreground text-sm">No preview available</div>
                  )}
                </div>
              </div>
            ) : (
              <ScrollArea className="flex-1">
                <div className="p-6">
                  {loadingSlides && slides.length === 0 ? (
                    <div className="flex flex-col items-center justify-center min-h-[400px] gap-3 text-muted-foreground">
                      <Loader2 className="h-6 w-6 animate-spin" />
                      <p className="text-sm">Loading slide previews...</p>
                    </div>
                  ) : slides.length === 0 ? (
                    <div className="flex flex-col items-center justify-center min-h-[400px] gap-3 text-muted-foreground">
                      <ImageIcon className="h-8 w-8" />
                      <p className="text-sm">No slides found for this canvas.</p>
                    </div>
                  ) : (
                    <div className="grid grid-cols-2 lg:grid-cols-3 gap-4">
                      {slides.map(s => (
                        <button key={s.index} type="button"
                          onClick={() => setFocusedIndex(s.index)}
                          className="group relative rounded-lg overflow-hidden border border-border bg-card aspect-video hover:border-primary hover:shadow-md transition-all">
                          {s.thumbnail_url ? (
                            <img src={s.thumbnail_url} alt={s.title}
                              className="w-full h-full object-cover" loading="lazy" />
                          ) : (
                            <div className="w-full h-full flex items-center justify-center text-xs text-muted-foreground">
                              Slide {s.index}
                            </div>
                          )}
                          <span className="absolute bottom-1 left-1 text-[10px] font-medium px-1.5 py-0.5 rounded bg-background/90 text-foreground">
                            {s.index}
                          </span>
                        </button>
                      ))}
                    </div>
                  )}
                </div>
              </ScrollArea>
            )}
          </div>

          {/* ── Chat panel ── */}
          <div className="flex flex-col min-h-0 bg-muted/20">
            <div className="px-4 py-3 border-b border-border flex items-center gap-2">
              <MessageSquare className="h-4 w-4 text-primary" />
              <span className="text-xs font-semibold">Edit via Chat</span>
            </div>
            <ScrollArea className="flex-1 px-4 py-3">
              {messages.length === 0 ? (
                <div className="text-center text-[11px] text-muted-foreground py-8 space-y-2">
                  <Sparkles className="h-5 w-5 mx-auto text-primary/60" />
                  <p>Ask Moda to edit this deck.</p>
                  <p className="italic">e.g. &quot;darker palette&quot;, &quot;rewrite slide 3 with bullet points&quot;.</p>
                </div>
              ) : (
                <div className="space-y-3">
                  {messages.map(m => (
                    <div key={m.id}
                      className={`text-xs p-2.5 rounded-lg ${
                        m.role === 'user'
                          ? 'bg-primary/10 border border-primary/20 ml-4'
                          : 'bg-card border border-border mr-4'
                      }`}>
                      <p className="text-[9px] uppercase tracking-wider text-muted-foreground mb-1">
                        {m.role}
                      </p>
                      <p className="whitespace-pre-wrap leading-relaxed">{m.content}</p>
                    </div>
                  ))}
                </div>
              )}
            </ScrollArea>
            <div className="border-t border-border p-3 space-y-2">
              <Textarea value={input} onChange={e => setInput(e.target.value)}
                placeholder="Describe the change..."
                className="text-xs min-h-[80px] resize-none"
                onKeyDown={e => {
                  if (e.key === 'Enter' && (e.metaKey || e.ctrlKey)) {
                    e.preventDefault();
                    sendMessage();
                  }
                }}
                disabled={sending || !!activeChatJobId} />
              <Button className="w-full gap-2" size="sm"
                onClick={sendMessage}
                disabled={sending || !input.trim() || !!activeChatJobId}>
                {sending || activeChatJobId
                  ? <Loader2 className="h-3.5 w-3.5 animate-spin" />
                  : <Send className="h-3.5 w-3.5" />}
                {activeChatJobId ? 'Updating...' : 'Send edit (⌘+Enter)'}
              </Button>
            </div>
          </div>
        </div>
      </DialogContent>
    </Dialog>
  );
}
