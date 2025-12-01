import { Bell, FileText, MessageCircle, CheckCircle, XCircle } from 'lucide-react';
import { Button } from '@/components/ui/button';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import { ScrollArea } from '@/components/ui/scroll-area';
import { Badge } from '@/components/ui/badge';
import { useNotifications } from '@/hooks/useNotifications';
import { formatDistanceToNow } from 'date-fns';
import { ptBR } from 'date-fns/locale';

export const NotificationsDropdown = () => {
  const { notifications, unreadCount, markAsRead, markAllAsRead } = useNotifications();

  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button variant="ghost" size="sm" className="h-9 w-9 relative">
          <Bell className="h-4 w-4" />
          {unreadCount > 0 && (
            <Badge 
              variant="destructive" 
              className="absolute -top-1 -right-1 h-5 w-5 flex items-center justify-center p-0 text-xs"
            >
              {unreadCount > 9 ? '9+' : unreadCount}
            </Badge>
          )}
          <span className="sr-only">Notificações</span>
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="w-80 p-0">
        <div className="flex items-center justify-between p-3 border-b">
          <h3 className="font-semibold text-sm">Notificações</h3>
          {unreadCount > 0 && (
            <Button
              variant="ghost"
              size="sm"
              onClick={markAllAsRead}
              className="h-7 text-xs"
            >
              Marcar todas como lidas
            </Button>
          )}
        </div>
        
        <ScrollArea className="h-[400px]">
          {notifications.length === 0 ? (
            <div className="p-4 text-center text-sm text-muted-foreground">
              Nenhuma notificação
            </div>
          ) : (
            <div className="divide-y">
              {notifications.map((notification) => {
                const isMessage = notification.type === 'message';
                const isDocument = notification.type === 'document';
                
                return (
                  <div
                    key={notification.id}
                    className={`p-3 hover:bg-muted/50 cursor-pointer transition-colors ${
                      !notification.read_at ? 'bg-primary/5' : ''
                    }`}
                    onClick={() => !notification.read_at && markAsRead(notification.id, notification.type)}
                  >
                    <div className="flex items-start gap-2">
                      {isMessage ? (
                        <div
                          className="w-2 h-2 rounded-full mt-1.5 flex-shrink-0"
                          style={{
                            backgroundColor: notification.message_blocks?.color || '#6366f1'
                          }}
                        />
                      ) : (
                        <div className="mt-1 flex-shrink-0">
                          {notification.notification_type === 'approval_request' ? (
                            <FileText className="h-4 w-4 text-primary" />
                          ) : notification.status === 'approved' ? (
                            <CheckCircle className="h-4 w-4 text-green-600" />
                          ) : (
                            <XCircle className="h-4 w-4 text-red-600" />
                          )}
                        </div>
                      )}
                      <div className="flex-1 min-w-0">
                        <div className="flex items-center gap-2 mb-1">
                          {isMessage ? (
                            <span className="font-medium text-xs">
                              {notification.message_blocks?.name || 'Bloco'}
                            </span>
                          ) : (
                            <span className="font-medium text-xs">
                              {notification.notification_type === 'approval_request' 
                                ? 'Documento para Aprovação' 
                                : notification.status === 'approved'
                                  ? 'Documento Aprovado'
                                  : 'Documento Rejeitado'}
                            </span>
                          )}
                          {!notification.read_at && (
                            <Badge variant="secondary" className="h-4 px-1 text-[10px]">
                              Nova
                            </Badge>
                          )}
                        </div>
                        
                        {isMessage ? (
                          <p className="text-xs text-foreground line-clamp-2 mb-1">
                            <span className="font-medium">
                              {notification.messages?.profiles?.display_name || 'Usuário'}:
                            </span>{' '}
                            {notification.messages?.content}
                          </p>
                        ) : (
                          <p className="text-xs text-foreground line-clamp-2 mb-1">
                            <span className="font-medium">
                              {notification.notification_type === 'approval_request'
                                ? notification.sender_profile?.display_name || notification.sender_profile?.email || 'Usuário'
                                : 'PM/PO'}:
                            </span>{' '}
                            {notification.notification_type === 'approval_request' 
                              ? `Documento "${notification.agent_documents?.title}" aguarda aprovação`
                              : notification.status === 'approved'
                                ? `Aprovou o documento "${notification.agent_documents?.title}"`
                                : `Rejeitou o documento "${notification.agent_documents?.title}"${notification.rejection_reason ? ': ' + notification.rejection_reason : ''}`
                            }
                          </p>
                        )}
                        
                        <p className="text-[10px] text-muted-foreground">
                          {formatDistanceToNow(new Date(notification.created_at), {
                            addSuffix: true,
                            locale: ptBR
                          })}
                        </p>
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </ScrollArea>
      </DropdownMenuContent>
    </DropdownMenu>
  );
};
