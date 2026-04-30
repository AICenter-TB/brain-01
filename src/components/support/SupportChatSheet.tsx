import { useEffect, useRef, useState } from 'react';
import { format } from 'date-fns';
import { Loader2, Send, MessageSquare, Sparkles, Trash2 } from 'lucide-react';
import { toast } from 'sonner';
import {
  Sheet,
  SheetContent,
  SheetHeader,
  SheetTitle,
  SheetDescription,
} from '@/components/ui/sheet';
import { Button } from '@/components/ui/button';
import { Textarea } from '@/components/ui/textarea';
import { ScrollArea } from '@/components/ui/scroll-area';
import { cn } from '@/lib/utils';
import { supabase } from '@/integrations/supabase/client';
import { useSecureAuth } from '@/hooks/useSecureAuth';
import { FormattedText } from '@/components/FormattedText';

interface SupportChatSheetProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
}

interface ChatMessage {
  id: string;
  role: 'user' | 'assistant' | 'system';
  content: string;
  created_at: string;
}

/**
 * SUPPT10 — Chat with Support sheet.
 * Side panel chat connected to the IA Center support assistant
 * (Lovable AI Gateway). Persists history per user in `support_chat_messages`.
 */
export function SupportChatSheet({ open, onOpenChange }: SupportChatSheetProps) {
  const { user } = useSecureAuth();
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [input, setInput] = useState('');
  const [sending, setSending] = useState(false);
  const [loading, setLoading] = useState(false);
  const scrollRef = useRef<HTMLDivElement | null>(null);

  // Load history when opened
  useEffect(() => {
    if (!open || !user) return;
    let cancelled = false;
    (async () => {
      setLoading(true);
      const { data, error } = await supabase
        .from('support_chat_messages')
        .select('id, role, content, created_at')
        .eq('user_id', user.id)
        .order('created_at', { ascending: true })
        .limit(200);
      if (cancelled) return;
      if (error) {
        toast.error('Could not load chat history');
      } else {
        setMessages((data ?? []) as ChatMessage[]);
      }
      setLoading(false);
    })();
    return () => {
      cancelled = true;
    };
  }, [open, user]);

  // Auto scroll to bottom
  useEffect(() => {
    if (!scrollRef.current) return;
    scrollRef.current.scrollTo({
      top: scrollRef.current.scrollHeight,
      behavior: 'smooth',
    });
  }, [messages, sending]);

  const handleSend = async () => {
    const text = input.trim();
    if (!text || sending) return;
    if (text.length > 4000) {
      toast.error('Message too long (max 4000 chars)');
      return;
    }

    const optimistic: ChatMessage = {
      id: `tmp-${Date.now()}`,
      role: 'user',
      content: text,
      created_at: new Date().toISOString(),
    };
    setMessages((m) => [...m, optimistic]);
    setInput('');
    setSending(true);

    try {
      const { data, error } = await supabase.functions.invoke('support-chat', {
        body: { message: text },
      });
      if (error) throw error;
      const reply = (data as { reply?: string })?.reply ?? '';
      setMessages((m) => [
        ...m,
        {
          id: `assistant-${Date.now()}`,
          role: 'assistant',
          content: reply,
          created_at: new Date().toISOString(),
        },
      ]);
    } catch (e) {
      toast.error('Could not reach support', {
        description: e instanceof Error ? e.message : 'Please try again.',
      });
      // Roll back optimistic on hard failure? Keep it; user sees their msg sent.
    } finally {
      setSending(false);
    }
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLTextAreaElement>) => {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault();
      handleSend();
    }
  };

  const handleClear = async () => {
    if (!user) return;
    if (!confirm('Clear this entire conversation?')) return;
    const { error } = await supabase
      .from('support_chat_messages')
      .delete()
      .eq('user_id', user.id);
    if (error) {
      toast.error('Could not clear chat');
      return;
    }
    setMessages([]);
    toast.success('Conversation cleared');
  };

  return (
    <Sheet open={open} onOpenChange={onOpenChange}>
      <SheetContent
        side="right"
        className="w-full sm:max-w-lg p-0 flex flex-col"
      >
        <SheetHeader className="px-5 py-4 border-b border-border">
          <div className="flex items-center justify-between gap-3">
            <div className="flex items-center gap-3">
              <div className="h-10 w-10 rounded-full bg-primary text-primary-foreground flex items-center justify-center">
                <Sparkles className="h-5 w-5" />
              </div>
              <div>
                <SheetTitle className="text-base">IA Center Support</SheetTitle>
                <SheetDescription className="text-xs">
                  We typically reply instantly
                </SheetDescription>
              </div>
            </div>
            {messages.length > 0 && (
              <Button
                variant="ghost"
                size="icon"
                onClick={handleClear}
                aria-label="Clear conversation"
              >
                <Trash2 className="h-4 w-4" />
              </Button>
            )}
          </div>
        </SheetHeader>

        {/* Messages */}
        <ScrollArea className="flex-1 px-5 py-4" viewportRef={scrollRef as never}>
          {loading ? (
            <div className="h-full flex items-center justify-center text-sm text-muted-foreground">
              <Loader2 className="h-4 w-4 animate-spin mr-2" /> Loading…
            </div>
          ) : messages.length === 0 ? (
            <EmptyState onPick={(t) => setInput(t)} />
          ) : (
            <div className="space-y-4">
              {messages.map((m) => (
                <MessageBubble key={m.id} message={m} />
              ))}
              {sending && (
                <div className="flex items-center gap-2 text-sm text-muted-foreground">
                  <Loader2 className="h-4 w-4 animate-spin" />
                  IA Center is typing…
                </div>
              )}
            </div>
          )}
        </ScrollArea>

        {/* Composer */}
        <div className="border-t border-border p-4 space-y-2">
          <div className="flex items-end gap-2">
            <Textarea
              value={input}
              onChange={(e) => setInput(e.target.value)}
              onKeyDown={handleKeyDown}
              placeholder="Type your message…"
              rows={2}
              maxLength={4000}
              disabled={sending}
              className="resize-none min-h-[56px]"
            />
            <Button
              onClick={handleSend}
              disabled={!input.trim() || sending}
              className="h-[56px] w-[56px] p-0 shrink-0"
              aria-label="Send message"
            >
              {sending ? (
                <Loader2 className="h-4 w-4 animate-spin" />
              ) : (
                <Send className="h-4 w-4" />
              )}
            </Button>
          </div>
          <p className="text-[11px] text-muted-foreground">
            Press <kbd className="px-1 rounded bg-muted">Enter</kbd> to send,{' '}
            <kbd className="px-1 rounded bg-muted">Shift+Enter</kbd> for new line.
          </p>
        </div>
      </SheetContent>
    </Sheet>
  );
}

function MessageBubble({ message }: { message: ChatMessage }) {
  const isUser = message.role === 'user';
  return (
    <div className={cn('flex', isUser ? 'justify-end' : 'justify-start')}>
      <div
        className={cn(
          'max-w-[85%] rounded-2xl px-4 py-2.5 text-sm leading-relaxed',
          isUser
            ? 'bg-primary text-primary-foreground rounded-br-sm'
            : 'bg-muted text-foreground rounded-bl-sm',
        )}
      >
        {isUser ? (
          <p className="whitespace-pre-wrap">{message.content}</p>
        ) : (
          <FormattedText text={message.content} />
        )}
        <div
          className={cn(
            'text-[10px] mt-1 opacity-70',
            isUser ? 'text-primary-foreground' : 'text-muted-foreground',
          )}
        >
          {format(new Date(message.created_at), 'HH:mm')}
        </div>
      </div>
    </div>
  );
}

function EmptyState({ onPick }: { onPick: (text: string) => void }) {
  const suggestions = [
    'How do I create a new project?',
    'I found a bug — what should I do?',
    'How does the AI Center work?',
    'How can I invite team members?',
  ];
  return (
    <div className="h-full flex flex-col items-center justify-center text-center py-10 space-y-5">
      <div className="h-14 w-14 rounded-2xl bg-primary/10 text-primary flex items-center justify-center">
        <MessageSquare className="h-6 w-6" />
      </div>
      <div className="space-y-1">
        <h3 className="text-base font-semibold">Hi! How can we help?</h3>
        <p className="text-sm text-muted-foreground max-w-xs">
          Ask anything about BRAIN. The IA Center will reply instantly.
        </p>
      </div>
      <div className="grid grid-cols-1 gap-2 w-full max-w-sm">
        {suggestions.map((s) => (
          <button
            key={s}
            type="button"
            onClick={() => onPick(s)}
            className="text-left text-sm px-3 py-2 rounded-lg border border-border bg-card hover:bg-accent hover:text-accent-foreground transition-colors"
          >
            {s}
          </button>
        ))}
      </div>
    </div>
  );
}
