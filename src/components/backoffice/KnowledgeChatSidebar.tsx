import { useState, useEffect } from 'react';
import { Plus, MessageSquare, Trash2, Loader2, Edit2, Check, X, MoreHorizontal } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { ScrollArea } from '@/components/ui/scroll-area';
import { Input } from '@/components/ui/input';
import { Tooltip, TooltipContent, TooltipTrigger, TooltipProvider } from '@/components/ui/tooltip';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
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

  const startEditing = (session: ChatSession, e?: React.MouseEvent) => {
    e?.stopPropagation();
    setEditingId(session.id);
    setEditTitle(session.title);
  };

  const confirmDelete = (session: ChatSession, e?: React.MouseEvent) => {
    e?.stopPropagation();
    setSessionToDelete(session);
    setDeleteDialogOpen(true);
  };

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
      <div className="flex flex-col h-full border-r border-border/50 bg-background/70 backdrop-blur supports-[backdrop-filter]:bg-background/50">
        {/* Header */}
        <div className="p-3 border-b border-border/50">
          <Button 
            onClick={onNewChat}
            className="w-full gap-2 bg-primary/10 hover:bg-primary/20 text-primary border border-primary/20"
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
              <div className="text-center py-8 text-sm text-muted-foreground px-4">
                <div className="h-12 w-12 mx-auto mb-3 rounded-xl bg-primary/10 flex items-center justify-center">
                  <MessageSquare className="h-6 w-6 text-primary/60" />
                </div>
                <p className="font-medium">No chats yet</p>
                <p className="text-xs mt-1 opacity-70">Start a new conversation</p>
              </div>
            ) : (
              sessions.map((session) => (
                <div
                  key={session.id}
                  className={cn(
                    "group relative flex items-start gap-2 rounded-lg px-2.5 py-3 cursor-pointer transition-all duration-200 min-h-[56px] w-full overflow-hidden",
                    session.session_id === currentSessionId
                      ? "bg-primary/15 text-primary border border-primary/20"
                      : "hover:bg-muted/80 border border-transparent"
                  )}
                  onClick={() => {
                    if (editingId !== session.id) {
                      onSessionChange(session.session_id);
                    }
                  }}
                >
                  <MessageSquare
                    className={cn(
                      "h-4 w-4 flex-shrink-0 mt-0.5",
                      session.session_id === currentSessionId ? "text-primary" : "text-muted-foreground"
                    )}
                  />

                  {editingId === session.id ? (
                    <div
                      className="flex-1 flex items-center gap-1 min-w-0"
                      onClick={(e) => e.stopPropagation()}
                    >
                      <Input
                        value={editTitle}
                        onChange={(e) => setEditTitle(e.target.value)}
                        className="h-8 text-sm flex-1 min-w-0"
                        autoFocus
                        onKeyDown={(e) => {
                          if (e.key === 'Enter') handleUpdateTitle(session);
                          if (e.key === 'Escape') setEditingId(null);
                        }}
                      />
                      <Button
                        variant="ghost"
                        size="icon"
                        className="h-8 w-8 flex-shrink-0 text-primary hover:text-primary"
                        onClick={() => handleUpdateTitle(session)}
                      >
                        <Check className="h-4 w-4" />
                      </Button>
                      <Button
                        variant="ghost"
                        size="icon"
                        className="h-8 w-8 flex-shrink-0"
                        onClick={() => setEditingId(null)}
                      >
                        <X className="h-4 w-4" />
                      </Button>
                    </div>
                  ) : (
                    <>
                      <div className="flex-1 min-w-0 overflow-hidden">
                        <p className="text-sm font-medium truncate leading-5">{session.title}</p>
                        <p className="text-xs text-muted-foreground truncate leading-4">{formatDate(session.updated_at)}</p>
                      </div>

                      {/* Actions: always visible on mobile, hover on desktop */}
                      <div
                        className="flex-shrink-0 opacity-100 md:opacity-0 md:group-hover:opacity-100 transition-opacity"
                        onClick={(e) => e.stopPropagation()}
                      >
                        <DropdownMenu>
                          <DropdownMenuTrigger asChild>
                            <Button
                              variant="ghost"
                              size="icon"
                              className="h-8 w-8 hover:bg-background/80"
                            >
                              <MoreHorizontal className="h-4 w-4" />
                            </Button>
                          </DropdownMenuTrigger>
                          <DropdownMenuContent
                            align="end"
                            className="w-40 bg-popover border border-border shadow-lg z-50"
                          >
                            <DropdownMenuItem
                              onClick={(e) => startEditing(session, e as any)}
                              className="gap-2 cursor-pointer"
                            >
                              <Edit2 className="h-4 w-4" />
                              Rename
                            </DropdownMenuItem>
                            <DropdownMenuItem
                              onClick={(e) => confirmDelete(session, e as any)}
                              className="gap-2 cursor-pointer text-destructive focus:text-destructive"
                            >
                              <Trash2 className="h-4 w-4" />
                              Delete
                            </DropdownMenuItem>
                          </DropdownMenuContent>
                        </DropdownMenu>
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
        <AlertDialogContent className="bg-background border border-border">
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
