import { useState } from 'react';
import { Card } from '@/components/ui/card';
import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar';
import { Badge } from '@/components/ui/badge';
import { MessageBlock as MessageBlockType, Message } from '@/hooks/useMessages';
import { MessageCircle, Users } from 'lucide-react';
import { Dialog, DialogContent, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { Button } from '@/components/ui/button';
import { ScrollArea } from '@/components/ui/scroll-area';
import { supabase } from '@/integrations/supabase/client';

interface MessageBlockProps {
  block: MessageBlockType;
  messages: Message[];
  members: any[];
  lastMessage: Message | null;
  onPositionChange: (x: number, y: number) => void;
  onSendMessage: (content: string) => Promise<void>;
  isCenter?: boolean;
  style?: React.CSSProperties;
}

export const MessageBlock = ({
  block,
  messages,
  members,
  lastMessage,
  onSendMessage,
  isCenter,
  style
}: MessageBlockProps) => {
  const [isDialogOpen, setIsDialogOpen] = useState(false);
  const [newMessage, setNewMessage] = useState('');

  const handleSendMessage = async () => {
    if (!newMessage.trim()) return;
    
    try {
      // Processar mensagem com IA antes de enviar
      const { data, error } = await supabase.functions.invoke('process-message', {
        body: { content: newMessage }
      });

      if (error) throw error;

      const processedContent = data?.processedMessage || newMessage;
      await onSendMessage(processedContent);
      setNewMessage('');
    } catch (error) {
      console.error('Error processing message:', error);
      // Em caso de erro, enviar mensagem original
      await onSendMessage(newMessage);
      setNewMessage('');
    }
  };

  return (
    <>
      <Card
        className="relative p-6 cursor-pointer hover:shadow-xl transition-all duration-300 group"
        style={{
          borderColor: block.color,
          ...style,
          minWidth: '300px',
          maxWidth: '400px'
        }}
        onClick={() => setIsDialogOpen(true)}
      >
        {/* Header */}
        <div className="flex items-center gap-3 mb-4">
          <div
            className="w-12 h-12 rounded-full flex items-center justify-center"
            style={{ backgroundColor: `${block.color}20` }}
          >
            <MessageCircle className="w-6 h-6" style={{ color: block.color }} />
          </div>
          <div className="flex-1">
            <h3 className="font-semibold text-lg">{block.name}</h3>
            {block.description && (
              <p className="text-xs text-muted-foreground">{block.description}</p>
            )}
          </div>
          {isCenter && (
            <Badge variant="secondary" className="text-xs">
              Geral
            </Badge>
          )}
        </div>

        {/* Members Preview */}
        <div className="flex items-center gap-2 mb-4">
          <Users className="w-4 h-4 text-muted-foreground" />
          <div className="flex -space-x-2">
            {members.slice(0, 3).map((member, idx) => (
              <Avatar key={idx} className="w-6 h-6 border-2 border-background">
                <AvatarImage src={member.profiles?.foto_perfil || undefined} />
                <AvatarFallback className="text-xs">
                  {member.profiles?.display_name?.[0] || '?'}
                </AvatarFallback>
              </Avatar>
            ))}
          </div>
          <span className="text-xs text-muted-foreground">
            {members.length} {members.length === 1 ? 'membro' : 'membros'}
          </span>
        </div>

        {/* Last Message */}
        {lastMessage && (
          <div className="bg-muted/50 rounded-lg p-3">
            <div className="flex items-start gap-2">
              <Avatar className="w-8 h-8">
                <AvatarImage src={lastMessage.profiles?.foto_perfil || undefined} />
                <AvatarFallback className="text-xs">
                  {lastMessage.profiles?.display_name?.[0] || '?'}
                </AvatarFallback>
              </Avatar>
              <div className="flex-1 min-w-0">
                <p className="text-xs font-medium">
                  {lastMessage.profiles?.display_name || 'Usuário'}
                </p>
                <p className="text-xs text-muted-foreground truncate">
                  {lastMessage.content}
                </p>
              </div>
            </div>
          </div>
        )}

        {/* Message Count */}
        <div className="absolute top-2 right-2">
          <Badge variant="secondary" className="text-xs">
            {messages.length}
          </Badge>
        </div>
      </Card>

      {/* Full Chat Dialog */}
      <Dialog open={isDialogOpen} onOpenChange={setIsDialogOpen}>
        <DialogContent className="max-w-2xl h-[600px] flex flex-col">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-3">
              <div
                className="w-10 h-10 rounded-full flex items-center justify-center"
                style={{ backgroundColor: `${block.color}20` }}
              >
                <MessageCircle className="w-5 h-5" style={{ color: block.color }} />
              </div>
              <div>
                <div>{block.name}</div>
                {block.description && (
                  <p className="text-sm text-muted-foreground font-normal">
                    {block.description}
                  </p>
                )}
              </div>
            </DialogTitle>
          </DialogHeader>

          <ScrollArea className="flex-1 pr-4">
            <div className="space-y-4">
              {messages.map((message) => (
                <div key={message.id} className="flex items-start gap-3">
                  <Avatar className="w-10 h-10">
                    <AvatarImage src={message.profiles?.foto_perfil || undefined} />
                    <AvatarFallback>
                      {message.profiles?.display_name?.[0] || '?'}
                    </AvatarFallback>
                  </Avatar>
                  <div className="flex-1">
                    <div className="flex items-baseline gap-2">
                      <span className="font-medium text-sm">
                        {message.profiles?.display_name || 'Usuário'}
                      </span>
                      <span className="text-xs text-muted-foreground">
                        {new Date(message.created_at).toLocaleString('pt-BR')}
                      </span>
                    </div>
                    <p className="text-sm mt-1">{message.content}</p>
                  </div>
                </div>
              ))}
            </div>
          </ScrollArea>

          <div className="flex gap-2 pt-4 border-t">
            <Input
              placeholder="Digite sua mensagem..."
              value={newMessage}
              onChange={(e) => setNewMessage(e.target.value)}
              onKeyPress={(e) => e.key === 'Enter' && handleSendMessage()}
            />
            <Button onClick={handleSendMessage}>Enviar</Button>
          </div>
        </DialogContent>
      </Dialog>
    </>
  );
};
