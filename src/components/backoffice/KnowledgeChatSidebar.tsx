import { useState, useEffect } from 'react';
import { Plus, MessageSquare, Trash2, Loader2, Edit2, Check, X } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { ScrollArea } from '@/components/ui/scroll-area';
import { Input } from '@/components/ui/input';
import { Tooltip, TooltipContent, TooltipTrigger, TooltipProvider } from '@/components/ui/tooltip';
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from '@/components/ui/alert-dialog';
import { toast } from 'sonner';
import { supabase } from '@/integrations/supabase/client';
import { cn } from '@/lib/utils';

interface ChatSession {
  id: string;
  session_id: string;
  title: string;
  created_at: string;
  updated_at: string;
}

interface KnowledgeChatSidebarProps {
  currentSessionId: string;
  onSessionChange: (sessionId: string) => void;
  onNewChat: () => void;
  userId: string | null;
}

export function KnowledgeChatSidebar({
  currentSessionId,
  onSessionChange,
  onNewChat,
  userId,
}: KnowledgeChatSidebarProps) {
  const [sessions, setSessions] = useState<ChatSession[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editTitle, setEditTitle] = useState('');
  const [deleteDialogOpen, setDeleteDialogOpen] = useState(false);
  const [sessionToDelete, setSessionToDelete] = useState<ChatSession | null>(null);

  // Load sessions on mount
  useEffect(() => {
    if (userId) {
      loadSessions();
    }
  }, [userId]);

  const loadSessions = async () => {
    if (!userId) return;
    
    try {
      setIsLoading(true);
      const { data, error } = await supabase
        .from('knowledge_chat_sessions')
        .select('*')
        .eq('user_id', userId)
        .order('updated_at', { ascending: false });

      if (error) throw error;
      setSessions(data || []);
    } catch (error) {
      console.error('Error loading chat sessions:', error);
    } finally {
      setIsLoading(false);
    }
  };

  const handleCreateSession = async (sessionId: string, title: string = 'New Chat') => {
    if (!userId) return;

    try {
      const { error } = await supabase
        .from('knowledge_chat_sessions')
        .insert({
          user_id: userId,
          session_id: sessionId,
          title: title,
        });

      if (error) throw error;
      loadSessions();
    } catch (error: any) {
      // Session might already exist, ignore duplicate key errors
      if (!error.message?.includes('duplicate key')) {
        console.error('Error creating session:', error);
      }
    }
  };

  const handleUpdateTitle = async (session: ChatSession) => {
    if (!editTitle.trim() || editTitle === session.title) {
      setEditingId(null);
      return;
    }

    try {
      const { error } = await supabase
        .from('knowledge_chat_sessions')
        .update({ title: editTitle.trim() })
        .eq('id', session.id);

      if (error) throw error;
      
      setSessions(prev => prev.map(s => 
        s.id === session.id ? { ...s, title: editTitle.trim() } : s
      ));
      setEditingId(null);
      toast.success('Chat renamed!');
    } catch (error) {
      console.error('Error updating title:', error);
      toast.error('Failed to rename chat');
    }
  };

  const handleDeleteSession = async () => {
    if (!sessionToDelete) return;

    try {
      const { error } = await supabase
        .from('knowledge_chat_sessions')
        .delete()
        .eq('id', sessionToDelete.id);

      if (error) throw error;
      
      setSessions(prev => prev.filter(s => s.id !== sessionToDelete.id));
      
      // If we deleted the current session, create a new one
      if (sessionToDelete.session_id === currentSessionId) {
        onNewChat();
      }
      
      toast.success('Chat deleted!');
    } catch (error) {
      console.error('Error deleting session:', error);
      toast.error('Failed to delete chat');
    } finally {
      setDeleteDialogOpen(false);
      setSessionToDelete(null);
    }
  };

  const handleNewChat = () => {
    onNewChat();
  };

  const startEditing = (session: ChatSession) => {
    setEditingId(session.id);
    setEditTitle(session.title);
  };

  const confirmDelete = (session: ChatSession) => {
    setSessionToDelete(session);
    setDeleteDialogOpen(true);
  };

  // Register the create session function for parent use
  useEffect(() => {
    // Expose createSession to parent via a custom event
    const handleCreateEvent = (e: CustomEvent) => {
      handleCreateSession(e.detail.sessionId, e.detail.title);
    };
    
    window.addEventListener('knowledge-chat-create-session' as any, handleCreateEvent);
    return () => {
      window.removeEventListener('knowledge-chat-create-session' as any, handleCreateEvent);
    };
  }, [userId]);

  // Refetch sessions list when a new session is created
  useEffect(() => {
    const handleRefreshEvent = () => {
      loadSessions();
    };
    
    window.addEventListener('knowledge-chat-refresh-sessions' as any, handleRefreshEvent);
    return () => {
      window.removeEventListener('knowledge-chat-refresh-sessions' as any, handleRefreshEvent);
    };
  }, [userId]);

  // Update session title when first message is sent
  useEffect(() => {
    const handleUpdateEvent = (e: CustomEvent) => {
      const { sessionId, title } = e.detail;
      setSessions(prev => {
        // Check if session exists
        const exists = prev.some(s => s.session_id === sessionId);
        if (!exists) {
          // Refetch to get the new session
          loadSessions();
          return prev;
        }
        return prev.map(s => 
          s.session_id === sessionId ? { ...s, title: title.substring(0, 50) } : s
        );
      });
    };
    
    window.addEventListener('knowledge-chat-update-title' as any, handleUpdateEvent);
    return () => {
      window.removeEventListener('knowledge-chat-update-title' as any, handleUpdateEvent);
    };
  }, [userId]);

  const formatDate = (dateStr: string) => {
    const date = new Date(dateStr);
    const now = new Date();
    const diffDays = Math.floor((now.getTime() - date.getTime()) / (1000 * 60 * 60 * 24));
    
    if (diffDays === 0) return 'Today';
    if (diffDays === 1) return 'Yesterday';
    if (diffDays < 7) return `${diffDays} days ago`;
    return date.toLocaleDateString('en-US', { month: 'short', day: 'numeric' });
  };

  return (
    <>
      <div className="flex flex-col h-full border-r border-border/50 bg-muted/30">
        {/* Header */}
        <div className="p-3 border-b border-border/50">
          <Button 
            onClick={handleNewChat}
            className="w-full gap-2"
            variant="outline"
          >
            <Plus className="h-4 w-4" />
            New Chat
          </Button>
        </div>

        {/* Sessions List */}
        <ScrollArea className="flex-1">
          <div className="p-2 space-y-1">
            {isLoading ? (
              <div className="flex items-center justify-center py-8">
                <Loader2 className="h-5 w-5 animate-spin text-muted-foreground" />
              </div>
            ) : sessions.length === 0 ? (
              <div className="text-center py-8 text-sm text-muted-foreground">
                <MessageSquare className="h-8 w-8 mx-auto mb-2 opacity-50" />
                <p>No chats yet</p>
                <p className="text-xs mt-1">Start a new conversation</p>
              </div>
            ) : (
              sessions.map((session) => (
                <div
                  key={session.id}
                  className={cn(
                    "group relative flex items-center gap-2 rounded-lg p-2 cursor-pointer transition-colors",
                    session.session_id === currentSessionId
                      ? "bg-primary/10 text-primary"
                      : "hover:bg-muted"
                  )}
                  onClick={() => {
                    if (editingId !== session.id) {
                      onSessionChange(session.session_id);
                    }
                  }}
                >
                  <MessageSquare className="h-4 w-4 flex-shrink-0" />
                  
                  {editingId === session.id ? (
                    <div className="flex-1 flex items-center gap-1" onClick={(e) => e.stopPropagation()}>
                      <Input
                        value={editTitle}
                        onChange={(e) => setEditTitle(e.target.value)}
                        className="h-7 text-sm"
                        autoFocus
                        onKeyDown={(e) => {
                          if (e.key === 'Enter') handleUpdateTitle(session);
                          if (e.key === 'Escape') setEditingId(null);
                        }}
                      />
                      <Button
                        variant="ghost"
                        size="icon"
                        className="h-6 w-6"
                        onClick={() => handleUpdateTitle(session)}
                      >
                        <Check className="h-3 w-3" />
                      </Button>
                      <Button
                        variant="ghost"
                        size="icon"
                        className="h-6 w-6"
                        onClick={() => setEditingId(null)}
                      >
                        <X className="h-3 w-3" />
                      </Button>
                    </div>
                  ) : (
                    <>
                      <div className="flex-1 min-w-0">
                        <p className="text-sm font-medium truncate">{session.title}</p>
                        <p className="text-xs text-muted-foreground">{formatDate(session.updated_at)}</p>
                      </div>
                      
                      {/* Action buttons - show on hover */}
                      <div className="hidden group-hover:flex items-center gap-1" onClick={(e) => e.stopPropagation()}>
                        <TooltipProvider delayDuration={300}>
                          <Tooltip>
                            <TooltipTrigger asChild>
                              <Button
                                variant="ghost"
                                size="icon"
                                className="h-6 w-6"
                                onClick={() => startEditing(session)}
                              >
                                <Edit2 className="h-3 w-3" />
                              </Button>
                            </TooltipTrigger>
                            <TooltipContent side="top">
                              <p>Rename</p>
                            </TooltipContent>
                          </Tooltip>
                          
                          <Tooltip>
                            <TooltipTrigger asChild>
                              <Button
                                variant="ghost"
                                size="icon"
                                className="h-6 w-6 text-destructive hover:text-destructive"
                                onClick={() => confirmDelete(session)}
                              >
                                <Trash2 className="h-3 w-3" />
                              </Button>
                            </TooltipTrigger>
                            <TooltipContent side="top">
                              <p>Delete</p>
                            </TooltipContent>
                          </Tooltip>
                        </TooltipProvider>
                      </div>
                    </>
                  )}
                </div>
              ))
            )}
          </div>
        </ScrollArea>
      </div>

      {/* Delete Confirmation Dialog */}
      <AlertDialog open={deleteDialogOpen} onOpenChange={setDeleteDialogOpen}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Delete Chat</AlertDialogTitle>
            <AlertDialogDescription>
              Are you sure you want to delete "{sessionToDelete?.title}"? This action cannot be undone.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancel</AlertDialogCancel>
            <AlertDialogAction
              onClick={handleDeleteSession}
              className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
            >
              Delete
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </>
  );
}
