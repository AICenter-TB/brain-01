import { Bell, FileText, MessageCircle, CheckCircle, XCircle, Clock } from 'lucide-react';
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
import { useNavigate } from 'react-router-dom';

export const NotificationsDropdown = () => {
  const { notifications, unreadCount, markAsRead, markAllAsRead } = useNotifications();
  const navigate = useNavigate();

  const handleNotificationClick = (notification: any) => {
    if (!notification.read_at) {
      markAsRead(notification.id, notification.type);
    }
    
    // Navigate to the project if it's a document notification
    if (notification.type === 'document' && notification.project_id) {
      navigate(`/projects/${notification.project_id}`);
    }
  };

  const getNotificationIcon = (notification: any) => {
    if (notification.type === 'message') {
      return (
        <div
          className="w-2 h-2 rounded-full mt-1.5 flex-shrink-0"
          style={{
            backgroundColor: notification.message_blocks?.color || '#6366f1'
          }}
        />
      );
    }

    if (notification.notification_type === 'approval_request') {
      return <Clock className="h-4 w-4 text-amber-500" />;
    }
    
    if (notification.status === 'approved') {
      return <CheckCircle className="h-4 w-4 text-green-600" />;
    }
    
    return <XCircle className="h-4 w-4 text-red-600" />;
  };

  const getNotificationTitle = (notification: any) => {
    if (notification.type === 'message') {
      return notification.message_blocks?.name || 'Bloco';
    }

    if (notification.notification_type === 'approval_request') {
      return 'Documento para Aprovação';
    }
    
    if (notification.status === 'approved') {
      return 'Documento Aprovado';
    }
    
    return 'Documento Rejeitado';
  };

  const getNotificationContent = (notification: any) => {
    if (notification.type === 'message') {
      return (
        <>
          <span className="font-medium">
            {notification.messages?.profiles?.display_name || 'Usuário'}:
          </span>{' '}
          {notification.messages?.content}
        </>
      );
    }

    const senderName = notification.sender_profile?.display_name || notification.sender_profile?.email || 'Usuário';
    const docTitle = notification.agent_documents?.title || 'Documento';

    if (notification.notification_type === 'approval_request') {
      return (
        <>
          <span className="font-medium">{senderName}</span> solicitou aprovação do documento <span className="font-medium">"{docTitle}"</span>
        </>
      );
    }
    
    if (notification.status === 'approved') {
      return (
        <>
          <span className="font-medium">{senderName}</span> aprovou o documento <span className="font-medium">"{docTitle}"</span>
        </>
      );
    }
    
    return (
      <>
        <span className="font-medium">{senderName}</span> rejeitou o documento <span className="font-medium">"{docTitle}"</span>
        {notification.rejection_reason && (
          <span className="block text-muted-foreground mt-1">Motivo: {notification.rejection_reason}</span>
        )}
      </>
    );
  };

  const getStatusBadge = (notification: any) => {
    if (notification.type === 'message') return null;

    if (notification.notification_type === 'approval_request') {
      return (
        <Badge variant="outline" className="h-5 px-1.5 text-[10px] bg-amber-50 text-amber-700 border-amber-200">
          Pendente
        </Badge>
      );
    }
    
    if (notification.status === 'approved') {
      return (
        <Badge variant="outline" className="h-5 px-1.5 text-[10px] bg-green-50 text-green-700 border-green-200">
          Aprovado
        </Badge>
      );
    }
    
    return (
      <Badge variant="outline" className="h-5 px-1.5 text-[10px] bg-red-50 text-red-700 border-red-200">
        Rejeitado
      </Badge>
    );
  };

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
      <DropdownMenuContent align="end" className="w-96 p-0">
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
              {notifications.map((notification) => (
                <div
                  key={notification.id}
                  className={`p-3 hover:bg-muted/50 cursor-pointer transition-colors ${
                    !notification.read_at ? 'bg-primary/5' : ''
                  }`}
                  onClick={() => handleNotificationClick(notification)}
                >
                  <div className="flex items-start gap-3">
                    <div className="mt-0.5 flex-shrink-0">
                      {getNotificationIcon(notification)}
                    </div>
                    <div className="flex-1 min-w-0">
                      <div className="flex items-center justify-between gap-2 mb-1">
                        <span className="font-medium text-xs">
                          {getNotificationTitle(notification)}
                        </span>
                        <div className="flex items-center gap-1">
                          {getStatusBadge(notification)}
                          {!notification.read_at && (
                            <Badge variant="secondary" className="h-4 px-1 text-[10px]">
                              Nova
                            </Badge>
                          )}
                        </div>
                      </div>
                      
                      <p className="text-xs text-foreground line-clamp-3 mb-1">
                        {getNotificationContent(notification)}
                      </p>
                      
                      {notification.projects?.nome && (
                        <p className="text-[10px] text-primary mb-1">
                          Projeto: {notification.projects.nome}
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
              ))}
            </div>
          )}
        </ScrollArea>
      </DropdownMenuContent>
    </DropdownMenu>
  );
};
