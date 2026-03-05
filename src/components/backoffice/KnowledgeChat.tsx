import { useState, useRef, useEffect, useCallback } from 'react';
import { Send, Bot, User, Loader2, Sparkles, Mic, MicOff, FileText, Copy, Check, Volume2, VolumeX, RotateCcw, Clock, Maximize2, Minimize2, RefreshCw, PanelLeftClose, PanelLeft, LogIn, ExternalLink, ShieldCheck } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Textarea } from '@/components/ui/textarea';
import { ScrollArea } from '@/components/ui/scroll-area';
import { FormattedText } from '@/components/FormattedText';
import { Tooltip, TooltipContent, TooltipTrigger, TooltipProvider } from '@/components/ui/tooltip';
import { toast } from 'sonner';
import { supabase } from '@/integrations/supabase/client';
import { KnowledgeChatSidebar } from './KnowledgeChatSidebar';
import { useSecureAuth } from '@/hooks/useSecureAuth';
import { useMicrosoftAuth } from '@/hooks/useMicrosoftAuth';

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
  originalUserMessage?: string;
  requiresAuth?: boolean;
  oauthSignInUrl?: string;
}

const SESSION_STORAGE_KEY = 'bakery_chat_session';

// Helper to get or create session ID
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
  const { isAuthenticated: isMsAuthenticated, isLoading: isMsLoading, account: msAccount, signIn: msSignIn, getToken: getMsToken } = useMicrosoftAuth();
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

  // Copilot Direct Line state
  const [conversationId, setConversationId] = useState<string | null>(null);
  const [conversationToken, setConversationToken] = useState<string | null>(null);
  const [watermark, setWatermark] = useState<string | null>(null);
  const [isStartingAgent, setIsStartingAgent] = useState(false);
  const [waitingForCode, setWaitingForCode] = useState(false);

  const scrollRef = useRef<HTMLDivElement>(null);
  const messagesEndRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLTextAreaElement>(null);
  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const chunksRef = useRef<Blob[]>([]);
  const speechSynthRef = useRef<SpeechSynthesisUtterance | null>(null);

  // Scroll to bottom helper
  const scrollToBottom = useCallback(() => {
    setTimeout(() => {
      messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
    }, 100);
  }, []);

  // Auto-scroll on new messages
  useEffect(() => {
    scrollToBottom();
  }, [messages, scrollToBottom]);

  // Start Copilot conversation with Microsoft token (required for SSO)
  const startCopilotConversation = useCallback(async (tokenOverride?: string) => {
    setIsStartingAgent(true);
    try {
      // Get Microsoft token - required for authenticated Direct Line
      let msToken = tokenOverride || null;
      if (!msToken && isMsAuthenticated) {
        try {
          msToken = await getMsToken();
        } catch (tokenErr) {
          console.warn('[KnowledgeChat] Microsoft token unavailable:', tokenErr);
        }
      }
      
      console.log('[KnowledgeChat] Starting conversation, msToken available:', !!msToken);
      
      const { data, error } = await supabase.functions.invoke('copilot-chat', {
        body: { action: 'start', microsoftToken: msToken },
      });

      if (error) throw error;
      if (!data?.success) throw new Error(data?.error || 'Failed to start conversation');

      setConversationId(data.conversationId);
      setConversationToken(data.token);
      console.log('[KnowledgeChat] Copilot agent connected via', data.channel || 'directline');
    } catch (error: any) {
      console.error('[KnowledgeChat] Failed to start Copilot:', error);
      toast.error('Failed to connect to the AI agent. Please try refreshing.');
    } finally {
      setIsStartingAgent(false);
    }
  }, [isMsAuthenticated, getMsToken]);

  // Start conversation when MS auth becomes ready
  useEffect(() => {
    if (!isMsLoading && isMsAuthenticated && !conversationId && !isStartingAgent) {
      startCopilotConversation();
    }
  }, [isMsLoading, isMsAuthenticated, conversationId, isStartingAgent, startCopilotConversation]);

  // Load chat history on mount or session change
  useEffect(() => {
    let cancelled = false;
    const loadHistory = async () => {
      if (!userId) {
        setIsLoadingHistory(false);
        return;
      }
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

        if (error) {
          console.error('[KnowledgeChat] Error loading history:', error);
          return;
        }

        if (data && data.length > 0) {
          const loadedMessages: ChatMessage[] = data.map((row) => ({
            id: row.id,
            role: row.role as 'user' | 'assistant',
            content: row.content,
            timestamp: new Date(row.created_at),
          }));
          setMessages(loadedMessages);
          setIsFirstMessage(false);
        } else {
          setIsFirstMessage(true);
        }
      } catch (err) {
        console.error('[KnowledgeChat] Failed to load chat history:', err);
      } finally {
        if (!cancelled) {
          setIsLoadingHistory(false);
          inputRef.current?.focus();
        }
      }
    };

    loadHistory();
    return () => { cancelled = true; };
  }, [sessionId, userId]);

  // Focus input on mount
  useEffect(() => {
    if (!isLoadingHistory) {
      inputRef.current?.focus();
    }
  }, [isLoadingHistory]);

  // Audio recording functions
  const startRecording = useCallback(async () => {
    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        audio: {
          sampleRate: 16000,
          channelCount: 1,
          echoCancellation: true,
          noiseSuppression: true,
        }
      });

      const mediaRecorder = new MediaRecorder(stream, {
        mimeType: 'audio/webm'
      });

      chunksRef.current = [];
      mediaRecorderRef.current = mediaRecorder;

      mediaRecorder.ondataavailable = (event) => {
        if (event.data.size > 0) {
          chunksRef.current.push(event.data);
        }
      };

      mediaRecorder.onstop = async () => {
        const audioBlob = new Blob(chunksRef.current, { type: 'audio/webm' });
        await transcribeAudio(audioBlob);
        stream.getTracks().forEach(track => track.stop());
      };

      mediaRecorder.start(250);
      setIsRecording(true);

    } catch (error) {
      console.error('Error starting recording:', error);
      toast.error('Could not access microphone. Please check permissions.');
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

        const { data, error } = await supabase.functions.invoke('transcribe-audio', {
          body: { audio: base64Audio }
        });

        if (error) throw error;

        if (data.text && data.text.trim()) {
          setInput(prev => prev ? `${prev} ${data.text}` : data.text);
          inputRef.current?.focus();
        }

        setIsTranscribing(false);
      };

      reader.onerror = () => {
        throw new Error('Error processing audio');
      };

      reader.readAsDataURL(audioBlob);

    } catch (error: any) {
      console.error('Error transcribing audio:', error);
      toast.error(error.message || 'Error transcribing audio');
      setIsTranscribing(false);
    }
  };

  const handleToggleRecording = useCallback(() => {
    if (isRecording) {
      stopRecording();
    } else {
      startRecording();
    }
  }, [isRecording, stopRecording, startRecording]);

  const handleGeneratePdf = async (messageId: string, content: string) => {
    setMessages(prev => prev.map(m => 
      m.id === messageId ? { ...m, isGeneratingPdf: true } : m
    ));

    try {
      const { data, error } = await supabase.functions.invoke('generate-knowledge-pdf', {
        body: { 
          content,
          title: `Knowledge Base - ${new Date().toLocaleDateString('en-US')}`,
        }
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
      } else {
        throw new Error('No PDF data received');
      }
    } catch (error: any) {
      console.error('PDF generation error:', error);
      toast.error('Error generating PDF. Please try again.');
    } finally {
      setMessages(prev => prev.map(m => 
        m.id === messageId ? { ...m, isGeneratingPdf: false } : m
      ));
    }
  };

  // Copy message to clipboard
  const handleCopyMessage = async (messageId: string, content: string) => {
    try {
      await navigator.clipboard.writeText(content);
      setMessages(prev => prev.map(m => 
        m.id === messageId ? { ...m, isCopied: true } : m
      ));
      toast.success('Message copied!');
      
      setTimeout(() => {
        setMessages(prev => prev.map(m => 
          m.id === messageId ? { ...m, isCopied: false } : m
        ));
      }, 2000);
    } catch (error) {
      console.error('Failed to copy:', error);
      toast.error('Failed to copy message');
    }
  };

  // Format timestamp for display
  const formatTimestamp = (date: Date): string => {
    return date.toLocaleTimeString('en-US', { 
      hour: '2-digit', 
      minute: '2-digit',
      hour12: true 
    });
  };

  // Send message to Copilot agent for auxiliary actions (expand, summarize, regenerate)
  const sendToCopilot = async (message: string): Promise<string> => {
    if (!conversationId) throw new Error('Agent not connected');

    const { data, error } = await supabase.functions.invoke('copilot-chat', {
      body: {
        action: 'send',
        conversationId,
        message,
        token: conversationToken,
        watermark,
      },
    });

    if (error) throw error;
    if (!data?.success) throw new Error(data?.error || 'Failed to get response');

    if (data.watermark) setWatermark(data.watermark);
    return data.response || 'No response received.';
  };

  // Expand message
  const handleExpandMessage = async (messageId: string, content: string) => {
    setMessages(prev => prev.map(m => 
      m.id === messageId ? { ...m, isExpanding: true } : m
    ));

    try {
      const expandedContent = await sendToCopilot(
        `Based on this response, please expand and elaborate with more details, examples, and depth:\n\n${content}`
      );
      
      setMessages(prev => prev.map(m => 
        m.id === messageId ? { ...m, content: expandedContent, isExpanding: false } : m
      ));
      
      toast.success('Content expanded!');
      scrollToBottom();
    } catch (error: any) {
      console.error('Expand error:', error);
      toast.error('Failed to expand content');
      setMessages(prev => prev.map(m => 
        m.id === messageId ? { ...m, isExpanding: false } : m
      ));
    }
  };

  // Summarize message
  const handleSummarizeMessage = async (messageId: string, content: string) => {
    setMessages(prev => prev.map(m => 
      m.id === messageId ? { ...m, isSummarizing: true } : m
    ));

    try {
      const summarizedContent = await sendToCopilot(
        `Please provide a concise summary of the following content, keeping only the key points:\n\n${content}`
      );
      
      setMessages(prev => prev.map(m => 
        m.id === messageId ? { ...m, content: summarizedContent, isSummarizing: false } : m
      ));
      
      toast.success('Content summarized!');
      scrollToBottom();
    } catch (error: any) {
      console.error('Summarize error:', error);
      toast.error('Failed to summarize content');
      setMessages(prev => prev.map(m => 
        m.id === messageId ? { ...m, isSummarizing: false } : m
      ));
    }
  };

  // Regenerate message
  const handleRegenerateMessage = async (messageId: string) => {
    const messageIndex = messages.findIndex(m => m.id === messageId);
    if (messageIndex <= 0) {
      toast.error('Cannot regenerate: no previous message found');
      return;
    }
    
    let userMessage: ChatMessage | null = null;
    for (let i = messageIndex - 1; i >= 0; i--) {
      if (messages[i].role === 'user') {
        userMessage = messages[i];
        break;
      }
    }

    if (!userMessage) {
      toast.error('Cannot regenerate: no user message found');
      return;
    }

    setMessages(prev => prev.map(m => 
      m.id === messageId ? { ...m, isRegenerating: true } : m
    ));

    try {
      const newContent = await sendToCopilot(
        `Please provide a different perspective or alternative response to: ${userMessage.content}`
      );
      
      setMessages(prev => prev.map(m => 
        m.id === messageId ? { ...m, content: newContent, isRegenerating: false, timestamp: new Date() } : m
      ));
      
      toast.success('Response regenerated!');
      scrollToBottom();
    } catch (error: any) {
      console.error('Regenerate error:', error);
      toast.error('Failed to regenerate response');
      setMessages(prev => prev.map(m => 
        m.id === messageId ? { ...m, isRegenerating: false } : m
      ));
    }
  };

  // Clean text for speech (remove markdown and emojis)
  const cleanTextForSpeech = (text: string): string => {
    return text
      .replace(/[\u{1F300}-\u{1F9FF}]|[\u{2600}-\u{26FF}]|[\u{2700}-\u{27BF}]|[\u{1F000}-\u{1F02F}]|[\u{1F0A0}-\u{1F0FF}]|[\u{1F100}-\u{1F64F}]|[\u{1F680}-\u{1F6FF}]|[\u{1FA00}-\u{1FA6F}]|[\u{1FA70}-\u{1FAFF}]|[\u{231A}-\u{231B}]|[\u{23E9}-\u{23F3}]|[\u{23F8}-\u{23FA}]|[\u{25AA}-\u{25AB}]|[\u{25B6}]|[\u{25C0}]|[\u{25FB}-\u{25FE}]|[\u{2614}-\u{2615}]|[\u{2648}-\u{2653}]|[\u{267F}]|[\u{2693}]|[\u{26A1}]|[\u{26AA}-\u{26AB}]|[\u{26BD}-\u{26BE}]|[\u{26C4}-\u{26C5}]|[\u{26CE}]|[\u{26D4}]|[\u{26EA}]|[\u{26F2}-\u{26F3}]|[\u{26F5}]|[\u{26FA}]|[\u{26FD}]|[\u{2702}]|[\u{2705}]|[\u{2708}-\u{270D}]|[\u{270F}]|[\u{2712}]|[\u{2714}]|[\u{2716}]|[\u{271D}]|[\u{2721}]|[\u{2728}]|[\u{2733}-\u{2734}]|[\u{2744}]|[\u{2747}]|[\u{274C}]|[\u{274E}]|[\u{2753}-\u{2755}]|[\u{2757}]|[\u{2763}-\u{2764}]|[\u{2795}-\u{2797}]|[\u{27A1}]|[\u{27B0}]|[\u{27BF}]|[\u{2934}-\u{2935}]|[\u{2B05}-\u{2B07}]|[\u{2B1B}-\u{2B1C}]|[\u{2B50}]|[\u{2B55}]|[\u{3030}]|[\u{303D}]|[\u{3297}]|[\u{3299}]/gu, '')
      .replace(/^#{1,6}\s+/gm, '')
      .replace(/\*\*([^*]+)\*\*/g, '$1')
      .replace(/\*([^*]+)\*/g, '$1')
      .replace(/__([^_]+)__/g, '$1')
      .replace(/_([^_]+)_/g, '$1')
      .replace(/~~([^~]+)~~/g, '$1')
      .replace(/`([^`]+)`/g, '$1')
      .replace(/```[\s\S]*?```/g, '')
      .replace(/\[([^\]]+)\]\([^)]+\)/g, '$1')
      .replace(/!\[([^\]]*)\]\([^)]+\)/g, '')
      .replace(/^[-*_]{3,}\s*$/gm, '')
      .replace(/^>\s+/gm, '')
      .replace(/^[\s]*[-*]\s+/gm, '')
      .replace(/^[\s]*\d+\.\s+/gm, '')
      .replace(/\|/g, '')
      .replace(/\n{3,}/g, '\n\n')
      .trim();
  };

  // Text-to-speech
  const handleSpeakMessage = (messageId: string, content: string) => {
    if (speakingMessageId === messageId) {
      window.speechSynthesis.cancel();
      setSpeakingMessageId(null);
      return;
    }

    window.speechSynthesis.cancel();
    const cleanedContent = cleanTextForSpeech(content);
    const utterance = new SpeechSynthesisUtterance(cleanedContent);
    utterance.lang = 'pt-BR';
    utterance.rate = 2.5;
    utterance.pitch = 1.0;

    utterance.onstart = () => {
      setSpeakingMessageId(messageId);
    };

    utterance.onend = () => {
      setSpeakingMessageId(null);
    };

    utterance.onerror = () => {
      setSpeakingMessageId(null);
      toast.error('Error playing audio');
    };

    speechSynthRef.current = utterance;
    window.speechSynthesis.speak(utterance);
  };

  // Stop speech when component unmounts
  useEffect(() => {
    return () => {
      window.speechSynthesis.cancel();
    };
  }, []);

  // Handle session change from sidebar
  const handleSessionChange = useCallback((newSessionId: string) => {
    window.speechSynthesis.cancel();
    setSpeakingMessageId(null);
    setIsLoadingHistory(true);

    localStorage.setItem(SESSION_STORAGE_KEY, newSessionId);
    setSessionId(newSessionId);
    setMessages([]);
    setIsFirstMessage(true);
  }, []);

  // Reset session and start new chat (mantém autenticação Microsoft)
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

    // Restart the Direct Line conversation (fresh context)
    setConversationId(null);
    setConversationToken(null);
    setWatermark(null);
    // useEffect will restart when conversationId becomes null and isMsAuthenticated is true

    inputRef.current?.focus();
  }, []);

  // Create session in database when first message is sent
  const createSessionInDatabase = useCallback(async (title: string) => {
    if (!userId) return;
    
    try {
      const { error } = await supabase
        .from('knowledge_chat_sessions')
        .upsert({
          user_id: userId,
          session_id: sessionId,
          title: title.substring(0, 50),
        }, {
          onConflict: 'session_id'
        });

      if (error && !error.message?.includes('duplicate key')) {
        console.error('Error creating session:', error);
        return;
      }
      
      window.dispatchEvent(new CustomEvent('knowledge-chat-refresh-sessions'));
      window.dispatchEvent(new CustomEvent('knowledge-chat-update-title', {
        detail: { sessionId, title: title.substring(0, 50) }
      }));
    } catch (err) {
      console.error('Failed to create session:', err);
    }
  }, [userId, sessionId]);

  // Handle Microsoft sign-in for auth flow
  const handleSignIn = (url: string) => {
    window.open(url, '_blank', 'width=600,height=700');
  };

  const handleSubmit = async (e?: React.FormEvent) => {
    e?.preventDefault();

    const trimmedInput = input.trim();
    if (!trimmedInput || isLoading || !userId || !conversationId) return;

    // If waiting for validation code, just send it
    if (waitingForCode) {
      setWaitingForCode(false);
    }

    // Build user message
    const userMessageId = crypto.randomUUID();
    const userMessage: ChatMessage = {
      id: userMessageId,
      role: 'user',
      content: trimmedInput,
      timestamp: new Date(),
    };

    setMessages(prev => [...prev, userMessage]);
    setInput('');
    setIsLoading(true);
    scrollToBottom();

    // Create session in database on first message
    if (isFirstMessage) {
      await createSessionInDatabase(trimmedInput);
      setIsFirstMessage(false);
    }

    try {
      // Send to Copilot agent via Direct Line
      const { data, error } = await supabase.functions.invoke('copilot-chat', {
        body: {
          action: 'send',
          conversationId,
          message: trimmedInput,
          token: conversationToken,
          watermark,
        },
      });

      if (error) throw error;
      if (!data?.success) throw new Error(data?.error || 'Failed to send message');

      if (data.watermark) setWatermark(data.watermark);

      const assistantContent = data.response || 'No response received.';
      const assistantMessageId = crypto.randomUUID();
      const assistantMessage: ChatMessage = {
        id: assistantMessageId,
        role: 'assistant',
        content: assistantContent,
        timestamp: new Date(),
        requiresAuth: data.requiresAuth || false,
        oauthSignInUrl: data.oauthSignInUrl || undefined,
      };

      if (data.requiresAuth) {
        setWaitingForCode(true);
      }

      setMessages(prev => [...prev, assistantMessage]);
      scrollToBottom();

      // Persist both messages in local table (non-blocking)
      supabase
        .from('knowledge_chat_messages')
        .insert([
          { user_id: userId, session_id: sessionId, role: 'user', content: trimmedInput },
          { user_id: userId, session_id: sessionId, role: 'assistant', content: assistantContent },
        ])
        .then(({ error: insertErr }) => {
          if (insertErr) {
            console.error('[KnowledgeChat] Error persisting messages:', insertErr);
          }
        });

    } catch (error: any) {
      console.error('Chat error:', error);
      toast.error('Error processing message. Please try again.');

      const errorMessage: ChatMessage = {
        id: crypto.randomUUID(),
        role: 'assistant',
        content: 'Sorry, an error occurred while processing your request. Please try again.',
        timestamp: new Date(),
      };
      setMessages(prev => [...prev, errorMessage]);
    } finally {
      setIsLoading(false);
      inputRef.current?.focus();
    }
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLTextAreaElement>) => {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault();
      handleSubmit();
    }
  };

  const isAgentReady = !!conversationId;

  // Handle Microsoft sign-in from the gate screen
  const handleMsSignIn = async () => {
    const token = await msSignIn();
    if (token) {
      // Start conversation immediately with the fresh token
      startCopilotConversation(token);
    }
  };

  // Show Microsoft sign-in prompt if not authenticated
  if (!isMsLoading && !isMsAuthenticated) {
    return (
      <div className="flex h-[calc(100vh-12rem)] items-center justify-center rounded-xl border border-border/50 bg-background shadow-sm">
        <div className="text-center space-y-6 max-w-md px-8">
          <div className="mx-auto w-16 h-16 rounded-full bg-primary/10 flex items-center justify-center">
            <ShieldCheck className="w-8 h-8 text-primary" />
          </div>
          <div>
            <h2 className="text-xl font-bold text-foreground mb-2">Microsoft Sign-In Required</h2>
            <p className="text-sm text-muted-foreground">
              To access the Knowledge Management agent, please sign in with your Microsoft account (@thebakery.com).
            </p>
          </div>
          <Button onClick={handleMsSignIn} className="w-full gap-2" size="lg">
            <LogIn className="w-5 h-5" />
            Sign In with Microsoft
          </Button>
        </div>
      </div>
    );
  }

  return (
    <div className="flex h-[calc(100vh-12rem)] gap-0 overflow-hidden rounded-xl border border-border/50 bg-background shadow-sm">
      {/* Sidebar */}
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
                  <Button
                    variant="ghost"
                    size="icon"
                    onClick={() => setSidebarOpen(!sidebarOpen)}
                    className="h-9 w-9 flex-shrink-0"
                  >
                    {sidebarOpen ? (
                      <PanelLeftClose className="h-5 w-5" />
                    ) : (
                      <PanelLeft className="h-5 w-5" />
                    )}
                  </Button>
                </TooltipTrigger>
                <TooltipContent side="bottom">
                  <p>{sidebarOpen ? 'Hide sidebar' : 'Show sidebar'}</p>
                </TooltipContent>
              </Tooltip>
            </TooltipProvider>
            <div className="min-w-0">
              <h2 className="flex items-center gap-2 text-lg font-semibold truncate">
                <Sparkles className="h-5 w-5 text-primary flex-shrink-0" />
                <span className="truncate">Agente_KM</span>
              </h2>
              <p className="text-sm text-muted-foreground truncate">
                {isStartingAgent ? 'Connecting to agent...' : isAgentReady ? 'Connected to Copilot Studio agent' : 'Disconnected'}
              </p>
            </div>
          </div>
          <div className="w-0" />
        </div>

        {/* Messages Area */}
        <div className="flex-1 flex flex-col p-0 min-h-0 overflow-hidden">
          <div className="flex-1 min-h-0 overflow-hidden">
            <ScrollArea ref={scrollRef} className="h-full p-4">
            {isLoadingHistory || isStartingAgent ? (
              <div className="flex flex-col items-center justify-center h-full text-center space-y-4 py-12">
                <div className="h-16 w-16 rounded-2xl bg-primary/10 flex items-center justify-center">
                  <Loader2 className="h-8 w-8 text-primary animate-spin" />
                </div>
                <div className="space-y-2 max-w-md">
                  <h3 className="font-semibold text-foreground">
                    {isStartingAgent ? 'Connecting to agent...' : 'Loading history...'}
                  </h3>
                  <p className="text-sm text-muted-foreground">
                    {isStartingAgent ? 'Starting Copilot Studio session' : 'Fetching your previous conversations'}
                  </p>
                </div>
              </div>
            ) : messages.length === 0 ? (
              <div className="flex flex-col items-center justify-center h-full text-center space-y-4 py-12">
                <div className="h-16 w-16 rounded-2xl bg-primary/10 flex items-center justify-center">
                  <Bot className="h-8 w-8 text-primary" />
                </div>
                <div className="space-y-2 max-w-md">
                  <h3 className="font-semibold text-foreground">
                    Hello! I'm Agente_KM
                  </h3>
                  <p className="text-sm text-muted-foreground">
                    Your Knowledge Management assistant. Ask me about documents, projects, or anything in the knowledge base.
                  </p>
                </div>
                <div className="flex flex-wrap gap-2 justify-center mt-4">
                  {[
                    'How many projects do we have?',
                    'List documents from Natura',
                    'What do they say about innovation?',
                  ].map((suggestion) => (
                    <Button
                      key={suggestion}
                      variant="outline"
                      size="sm"
                      className="text-xs"
                      onClick={() => {
                        setInput(suggestion);
                        inputRef.current?.focus();
                      }}
                    >
                      {suggestion}
                    </Button>
                  ))}
                </div>
              </div>
            ) : (
              <div className="mx-auto w-full max-w-3xl space-y-6 pb-6">
                {messages.map((message) => (
                  <div
                    key={message.id}
                    className={`flex items-start gap-3 ${
                      message.role === 'user' ? 'justify-end' : 'justify-start'
                    }`}
                  >
                    {message.role === 'assistant' && (
                      <div className="flex-shrink-0 h-8 w-8 rounded-full bg-primary/10 ring-1 ring-border/50 flex items-center justify-center">
                        <Bot className="h-4 w-4 text-primary" />
                      </div>
                    )}
                    
                    <div className="flex flex-col gap-2 max-w-[85%]">
                      <div
                        className={
                          message.role === 'user'
                            ? 'rounded-2xl px-4 py-3 bg-primary text-primary-foreground shadow-sm overflow-hidden break-words'
                            : 'rounded-2xl px-4 py-3 bg-card/80 border border-border/60 shadow-sm overflow-hidden break-words'
                        }
                      >
                        {message.role === 'assistant' ? (
                          <div className="prose prose-sm dark:prose-invert max-w-none space-y-3">
                            <FormattedText text={message.content} />
                            {/* Auth sign-in button if needed */}
                            {message.requiresAuth && message.oauthSignInUrl && (
                              <div className="flex flex-col gap-2 pt-2 border-t border-border">
                                <Button
                                  variant="default"
                                  size="sm"
                                  className="w-fit gap-2"
                                  onClick={() => handleSignIn(message.oauthSignInUrl!)}
                                >
                                  <LogIn className="w-4 h-4" />
                                  Sign In with Microsoft
                                  <ExternalLink className="w-3 h-3" />
                                </Button>
                                <p className="text-xs text-muted-foreground">
                                  After signing in, paste the validation code below to continue.
                                </p>
                              </div>
                            )}
                          </div>
                        ) : (
                          <p className="text-sm whitespace-pre-wrap">{message.content}</p>
                        )}
                      </div>
                      
                      {/* Action buttons for assistant messages */}
                      {message.role === 'assistant' && (
                        <div className="flex items-center gap-0.5 -mt-1">
                          <TooltipProvider delayDuration={300}>
                            {/* Timestamp */}
                            <Tooltip>
                              <TooltipTrigger asChild>
                                <Button
                                  variant="ghost"
                                  size="icon"
                                  className="h-6 w-6 text-muted-foreground/70 cursor-default"
                                >
                                  <Clock className="h-3 w-3" />
                                </Button>
                              </TooltipTrigger>
                              <TooltipContent side="bottom">
                                <p>{formatTimestamp(message.timestamp)}</p>
                              </TooltipContent>
                            </Tooltip>

                            {/* Copy button */}
                            <Tooltip>
                              <TooltipTrigger asChild>
                                <Button
                                  variant="ghost"
                                  size="icon"
                                  className="h-6 w-6 text-muted-foreground/70 hover:text-foreground"
                                  onClick={() => handleCopyMessage(message.id, message.content)}
                                >
                                  {message.isCopied ? (
                                    <Check className="h-3 w-3 text-primary" />
                                  ) : (
                                    <Copy className="h-3 w-3" />
                                  )}
                                </Button>
                              </TooltipTrigger>
                              <TooltipContent side="bottom">
                                <p>{message.isCopied ? 'Copied!' : 'Copy'}</p>
                              </TooltipContent>
                            </Tooltip>

                            {/* Listen button */}
                            <Tooltip>
                              <TooltipTrigger asChild>
                                <Button
                                  variant="ghost"
                                  size="icon"
                                  className={`h-6 w-6 ${
                                    speakingMessageId === message.id 
                                      ? 'text-primary animate-pulse' 
                                      : 'text-muted-foreground/70 hover:text-foreground'
                                  }`}
                                  onClick={() => handleSpeakMessage(message.id, message.content)}
                                >
                                  {speakingMessageId === message.id ? (
                                    <VolumeX className="h-3 w-3" />
                                  ) : (
                                    <Volume2 className="h-3 w-3" />
                                  )}
                                </Button>
                              </TooltipTrigger>
                              <TooltipContent side="bottom">
                                <p>{speakingMessageId === message.id ? 'Stop audio' : 'Listen'}</p>
                              </TooltipContent>
                            </Tooltip>

                            {/* PDF button */}
                            <Tooltip>
                              <TooltipTrigger asChild>
                                <Button
                                  variant="ghost"
                                  size="icon"
                                  className="h-6 w-6 text-muted-foreground/70 hover:text-foreground"
                                  onClick={() => handleGeneratePdf(message.id, message.content)}
                                  disabled={message.isGeneratingPdf}
                                >
                                  {message.isGeneratingPdf ? (
                                    <Loader2 className="h-3 w-3 animate-spin" />
                                  ) : (
                                    <FileText className="h-3 w-3" />
                                  )}
                                </Button>
                              </TooltipTrigger>
                              <TooltipContent side="bottom">
                                <p>{message.isGeneratingPdf ? 'Generating...' : 'Save as PDF'}</p>
                              </TooltipContent>
                            </Tooltip>

                            {/* Expand button */}
                            <Tooltip>
                              <TooltipTrigger asChild>
                                <Button
                                  variant="ghost"
                                  size="icon"
                                  className="h-6 w-6 text-muted-foreground/70 hover:text-foreground"
                                  onClick={() => handleExpandMessage(message.id, message.content)}
                                  disabled={message.isExpanding || message.isSummarizing || message.isRegenerating}
                                >
                                  {message.isExpanding ? (
                                    <Loader2 className="h-3 w-3 animate-spin" />
                                  ) : (
                                    <Maximize2 className="h-3 w-3" />
                                  )}
                                </Button>
                              </TooltipTrigger>
                              <TooltipContent side="bottom">
                                <p>{message.isExpanding ? 'Expanding...' : 'Expand'}</p>
                              </TooltipContent>
                            </Tooltip>

                            {/* Summarize button */}
                            <Tooltip>
                              <TooltipTrigger asChild>
                                <Button
                                  variant="ghost"
                                  size="icon"
                                  className="h-6 w-6 text-muted-foreground/70 hover:text-foreground"
                                  onClick={() => handleSummarizeMessage(message.id, message.content)}
                                  disabled={message.isExpanding || message.isSummarizing || message.isRegenerating}
                                >
                                  {message.isSummarizing ? (
                                    <Loader2 className="h-3 w-3 animate-spin" />
                                  ) : (
                                    <Minimize2 className="h-3 w-3" />
                                  )}
                                </Button>
                              </TooltipTrigger>
                              <TooltipContent side="bottom">
                                <p>{message.isSummarizing ? 'Summarizing...' : 'Summarize'}</p>
                              </TooltipContent>
                            </Tooltip>

                            {/* Regenerate button */}
                            <Tooltip>
                              <TooltipTrigger asChild>
                                <Button
                                  variant="ghost"
                                  size="icon"
                                  className="h-6 w-6 text-muted-foreground/70 hover:text-foreground"
                                  onClick={() => handleRegenerateMessage(message.id)}
                                  disabled={message.isExpanding || message.isSummarizing || message.isRegenerating}
                                >
                                  {message.isRegenerating ? (
                                    <Loader2 className="h-3 w-3 animate-spin" />
                                  ) : (
                                    <RefreshCw className="h-3 w-3" />
                                  )}
                                </Button>
                              </TooltipTrigger>
                              <TooltipContent side="bottom">
                                <p>{message.isRegenerating ? 'Regenerating...' : 'Regenerate'}</p>
                              </TooltipContent>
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

                {/* Loading indicator */}
                {isLoading && (
                  <div className="flex gap-3 justify-start">
                    <div className="flex-shrink-0 h-8 w-8 rounded-full bg-primary/10 flex items-center justify-center">
                      <Bot className="h-4 w-4 text-primary" />
                    </div>
                    <div className="bg-muted rounded-2xl px-4 py-3">
                      <div className="flex items-center gap-2">
                        <Loader2 className="h-4 w-4 animate-spin text-primary" />
                        <span className="text-sm text-muted-foreground">
                          Processing...
                        </span>
                      </div>
                    </div>
                  </div>
                )}
                
                {/* Scroll anchor */}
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
                  placeholder={
                    !isAgentReady
                      ? 'Connecting to agent...'
                      : waitingForCode
                      ? 'Paste the validation code here...'
                      : 'Type your question...'
                  }
                  className="min-h-[52px] max-h-32 resize-none pr-12 bg-background/80"
                  disabled={isLoading || isTranscribing || !isAgentReady}
                />
                <Button
                  type="button"
                  variant="ghost"
                  size="icon"
                  className={`absolute right-2 top-1/2 -translate-y-1/2 h-8 w-8 ${
                    isRecording ? 'text-destructive animate-pulse' : 'text-muted-foreground'
                  }`}
                  onClick={handleToggleRecording}
                  disabled={isLoading || isTranscribing || !isAgentReady}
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
                type="submit"
                size="icon"
                className="h-[52px] w-[52px] shadow-sm"
                disabled={!input.trim() || isLoading || !isAgentReady}
              >
                <Send className="h-5 w-5" />
              </Button>
            </form>
          </div>
        </div>
      </div>
    </div>
  );
}
