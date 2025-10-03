import { useCallback, useEffect, useState } from 'react';
import ReactFlow, {
  Node,
  Edge,
  addEdge,
  Connection,
  useNodesState,
  useEdgesState,
  Controls,
  Background,
  BackgroundVariant,
  MiniMap,
  Handle,
  Position
} from 'reactflow';
import 'reactflow/dist/style.css';
import { MessageBlock as MessageBlockType, BlockMember, Message } from '@/hooks/useMessages';
import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar';
import { Card } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { ScrollArea } from '@/components/ui/scroll-area';
import * as LucideIcons from 'lucide-react';

interface MessagesFlowProps {
  blocks: MessageBlockType[];
  members: BlockMember[];
  messages: Message[];
  getBlockMessages: (blockId: string) => Message[];
  getBlockMembers: (blockId: string) => BlockMember[];
  getLastMessage: (blockId: string) => Message | null;
  updateBlockPosition: (blockId: string, x: number, y: number) => void;
  updateMemberPosition: (blockId: string, userId: string, x: number, y: number) => void;
  sendMessage: (blockId: string, content: string) => Promise<void>;
  createNotificationForMessage: (messageId: string, blockId: string) => Promise<void>;
}

// Componente customizado para bloco de mensagem
const BlockNode = ({ data }: any) => {
  const IconComponent = (LucideIcons as any)[data.icon] || LucideIcons.MessageSquare;
  const [showChat, setShowChat] = useState(false);
  const [newMessage, setNewMessage] = useState('');
  const [chatHeight, setChatHeight] = useState(300);
  const [isResizing, setIsResizing] = useState(false);
  const [isSending, setIsSending] = useState(false);
  
  const handleSendMessage = async () => {
    if (!newMessage.trim() || isSending) return;
    setIsSending(true);
    try {
      await data.onSendMessage(newMessage);
      setNewMessage('');
    } finally {
      setIsSending(false);
    }
  };

  const handleMouseDown = (e: React.MouseEvent) => {
    e.preventDefault();
    e.stopPropagation();
    setIsResizing(true);
  };

  useEffect(() => {
    const handleMouseMove = (e: MouseEvent) => {
      if (!isResizing) return;
      setChatHeight(prev => Math.max(200, Math.min(600, prev + e.movementY)));
    };

    const handleMouseUp = () => {
      setIsResizing(false);
    };

    if (isResizing) {
      document.addEventListener('mousemove', handleMouseMove);
      document.addEventListener('mouseup', handleMouseUp);
    }

    return () => {
      document.removeEventListener('mousemove', handleMouseMove);
      document.removeEventListener('mouseup', handleMouseUp);
    };
  }, [isResizing]);
  
  return (
    <div className="relative">
      <Handle type="source" position={Position.Top} className="!bg-primary" />
      <Handle type="source" position={Position.Bottom} className="!bg-primary" />
      <Handle type="source" position={Position.Left} className="!bg-primary" />
      <Handle type="source" position={Position.Right} className="!bg-primary" />
      
      <Card 
        className="min-w-[380px] border-2 shadow-lg hover:shadow-xl transition-all cursor-pointer"
        style={{ borderColor: data.color }}
        onClick={() => setShowChat(!showChat)}
      >
        <div className="p-5">
          <div className="flex items-center gap-4 mb-3">
            <div 
              className="p-3 rounded-full"
              style={{ backgroundColor: `${data.color}20` }}
            >
              <IconComponent className="w-6 h-6" style={{ color: data.color }} />
            </div>
            <div className="flex-1">
              <h3 className="font-semibold text-base">{data.name}</h3>
              {data.description && (
                <p className="text-sm text-muted-foreground">{data.description}</p>
              )}
            </div>
            <Button
              size="sm"
              variant="ghost"
              onClick={(e) => {
                e.stopPropagation();
                setShowChat(!showChat);
              }}
            >
              <LucideIcons.MessageSquare className="w-5 h-5" />
            </Button>
          </div>
          <div className="flex items-center gap-2 text-sm text-muted-foreground">
            <LucideIcons.Users className="w-4 h-4" />
            <span>{data.memberCount} membro(s)</span>
          </div>
        </div>

        {showChat && (
          <div className="border-t" onClick={(e) => e.stopPropagation()}>
            <div className="p-4">
              <ScrollArea style={{ height: `${chatHeight}px` }} className="mb-3">
                <div className="space-y-3 pr-3">
                  {data.messages?.map((msg: Message) => (
                    <div key={msg.id} className="flex gap-2 group">
                      <div className="flex-1 text-sm bg-muted/50 rounded-lg p-3">
                        <span className="font-medium text-foreground">{msg.profiles?.display_name}: </span>
                        <span className="text-foreground">{msg.content}</span>
                      </div>
                      <Button
                        size="icon"
                        variant="ghost"
                        className="h-8 w-8 opacity-0 group-hover:opacity-100 transition-opacity flex-shrink-0"
                        onClick={(e) => {
                          e.stopPropagation();
                          data.onNotifyMessage(msg.id, data.id);
                        }}
                        title="Notificar membros"
                      >
                        <LucideIcons.Bell className="w-4 h-4" />
                      </Button>
                    </div>
                  ))}
                </div>
              </ScrollArea>
              <div 
                className="flex items-center justify-center py-1 cursor-ns-resize hover:bg-muted/50 rounded"
                onMouseDown={handleMouseDown}
              >
                <LucideIcons.GripHorizontal className="w-4 h-4 text-muted-foreground" />
              </div>
              <div className="flex gap-2 mt-2">
                <Input
                  placeholder="Digite uma mensagem..."
                  value={newMessage}
                  onChange={(e) => setNewMessage(e.target.value)}
                  onKeyDown={(e) => e.key === 'Enter' && !isSending && handleSendMessage()}
                  disabled={isSending}
                  className="text-sm"
                />
                <Button size="sm" onClick={handleSendMessage} disabled={isSending || !newMessage.trim()}>
                  {isSending ? (
                    <LucideIcons.Loader2 className="w-4 h-4 animate-spin" />
                  ) : (
                    <LucideIcons.Send className="w-4 h-4" />
                  )}
                </Button>
              </div>
            </div>
          </div>
        )}
      </Card>
    </div>
  );
};

// Componente customizado para card de usuário
const UserNode = ({ data }: any) => {
  return (
    <div className="relative">
      <Handle type="target" position={Position.Top} className="!bg-primary" />
      <Handle type="source" position={Position.Bottom} className="!bg-primary" />
      
      <Card className="bg-card border-2 border-primary/20 shadow-lg hover:shadow-xl transition-all min-w-[200px]">
        <div className="p-3">
          <div className="flex items-center gap-3">
            <Avatar className="w-12 h-12 border-2 border-primary/30">
              <AvatarImage src={data.foto_perfil} />
              <AvatarFallback>{data.display_name?.[0] || 'U'}</AvatarFallback>
            </Avatar>
            <div className="flex-1 min-w-0">
              <p className="font-medium text-sm truncate">{data.display_name || 'Usuário'}</p>
              <p className="text-xs text-muted-foreground truncate">{data.email}</p>
            </div>
          </div>
        </div>
      </Card>
    </div>
  );
};

// Componente customizado para card de mensagem
const MessageNode = ({ data }: any) => {
  return (
    <div className="relative">
      <Handle type="target" position={Position.Top} className="!bg-muted" />
      
      <Card className="bg-muted/50 border shadow-md max-w-[280px]">
        <div className="p-3">
          <div className="flex items-start gap-2 mb-2">
            <LucideIcons.MessageSquare className="w-4 h-4 text-primary mt-1 flex-shrink-0" />
            <div className="flex-1 min-w-0">
              <p className="text-xs font-medium text-foreground mb-1">{data.author_name}</p>
              <p className="text-xs text-muted-foreground">Última mensagem</p>
            </div>
          </div>
          <div className="pl-6">
            <p className="text-xs text-foreground line-clamp-3 mb-1">{data.content}</p>
            <p className="text-xs text-muted-foreground">
              {new Date(data.created_at).toLocaleString('pt-BR', { 
                day: '2-digit',
                month: '2-digit',
                hour: '2-digit', 
                minute: '2-digit' 
              })}
            </p>
          </div>
        </div>
      </Card>
    </div>
  );
};

const nodeTypes = {
  block: BlockNode,
  user: UserNode,
  message: MessageNode
};

const MessagesFlow = ({
  blocks,
  members,
  messages,
  getBlockMembers,
  updateBlockPosition,
  updateMemberPosition,
  sendMessage,
  createNotificationForMessage
}: MessagesFlowProps) => {
  const [nodes, setNodes, onNodesChange] = useNodesState([]);
  const [edges, setEdges, onEdgesChange] = useEdgesState([]);

    // Atualizar nodes e edges quando blocks ou members mudarem
  useEffect(() => {
    const newNodes: Node[] = [];
    const newEdges: Edge[] = [];

    // Criar nodes para blocos
    blocks.forEach((block) => {
      const blockMembers = getBlockMembers(block.id);
      const blockMessages = messages.filter(m => m.block_id === block.id)
        .sort((a, b) => new Date(b.created_at).getTime() - new Date(a.created_at).getTime());
      
      newNodes.push({
        id: `block-${block.id}`,
        type: 'block',
        position: { x: block.position_x, y: block.position_y },
        data: {
          ...block,
          memberCount: blockMembers.length,
          messages: blockMessages,
          onSendMessage: (content: string) => sendMessage(block.id, content),
          onNotifyMessage: (messageId: string, blockId: string) => createNotificationForMessage(messageId, blockId)
        },
        draggable: true
      });

      // Criar nodes para membros ao redor do bloco
      blockMembers.forEach((member, index) => {
        // Se o membro tem posição salva, usar ela; senão calcular baseado no ângulo
        let x, y;
        if (member.position_x !== null && member.position_x !== undefined && 
            member.position_y !== null && member.position_y !== undefined) {
          x = member.position_x;
          y = member.position_y;
        } else {
          const angle = (index * 360) / blockMembers.length;
          const radius = 300;
          x = block.position_x + Math.cos((angle * Math.PI) / 180) * radius;
          y = block.position_y + Math.sin((angle * Math.PI) / 180) * radius;
        }

        const userNodeId = `user-${block.id}-${member.user_id}`;
        
        newNodes.push({
          id: userNodeId,
          type: 'user',
          position: { x, y },
          data: {
            ...member.profiles,
            user_id: member.user_id,
            block_id: block.id
          },
          draggable: true
        });

        // Criar edge entre bloco e usuário
        newEdges.push({
          id: `edge-block-user-${block.id}-${member.user_id}`,
          source: `block-${block.id}`,
          target: userNodeId,
          animated: true,
          style: { stroke: block.color, strokeWidth: 2, strokeDasharray: '5,5' }
        });

        // Buscar última mensagem deste usuário neste bloco
        const userMessages = messages
          .filter(m => m.block_id === block.id && m.user_id === member.user_id)
          .sort((a, b) => new Date(b.created_at).getTime() - new Date(a.created_at).getTime());
        
        if (userMessages.length > 0) {
          const lastMessage = userMessages[0]; // Primeira após ordenação = mais recente
          const messageNodeId = `message-${block.id}-${member.user_id}`;
          
          // Posicionar mensagem abaixo do usuário
          newNodes.push({
            id: messageNodeId,
            type: 'message',
            position: { x, y: y + 100 },
            data: {
              content: lastMessage.content,
              created_at: lastMessage.created_at,
              author_name: member.profiles?.display_name || 'Usuário'
            },
            draggable: true
          });

          // Criar edge entre usuário e mensagem
          newEdges.push({
            id: `edge-user-message-${block.id}-${member.user_id}`,
            source: userNodeId,
            target: messageNodeId,
            style: { stroke: 'hsl(var(--muted-foreground))', strokeWidth: 1 }
          });
        }
      });
    });

    setNodes(newNodes);
    setEdges(newEdges);
  }, [blocks, members, messages, getBlockMembers]);

  // Atualizar posição quando node for movido
  const handleNodeDragStop = useCallback(
    (_event: any, node: Node) => {
      if (node.id.startsWith('block-')) {
        const blockId = node.id.replace('block-', '');
        updateBlockPosition(blockId, node.position.x, node.position.y);
      } else if (node.id.startsWith('user-')) {
        // ID no formato: user-{blockId}-{userId}
        // Remover o prefixo 'user-'
        const idWithoutPrefix = node.id.substring(5); // Remove 'user-'
        
        // Encontrar a segunda ocorrência de hífen que separa blockId de userId
        // Os UUIDs têm o formato: xxxxxxxx-xxxx-xxxx-xxxx-xxxxxxxxxxxx
        // Então precisamos pular os primeiros 36 caracteres (tamanho do UUID) + 1 (hífen separador)
        const blockId = idWithoutPrefix.substring(0, 36);
        const userId = idWithoutPrefix.substring(37);
        
        console.log('Updating member position:', { blockId, userId, x: node.position.x, y: node.position.y });
        updateMemberPosition(blockId, userId, node.position.x, node.position.y);
      }
    },
    [updateBlockPosition, updateMemberPosition]
  );

  const onConnect = useCallback(
    (params: Connection) => setEdges((eds) => addEdge(params, eds)),
    [setEdges]
  );

  return (
    <div className="w-full h-full bg-background">
      <ReactFlow
        nodes={nodes}
        edges={edges}
        onNodesChange={onNodesChange}
        onEdgesChange={onEdgesChange}
        onNodeDragStop={handleNodeDragStop}
        onConnect={onConnect}
        nodeTypes={nodeTypes}
        fitView
        fitViewOptions={{ padding: 0.3, minZoom: 0.4, maxZoom: 1 }}
        minZoom={0.2}
        maxZoom={2}
        defaultViewport={{ x: 0, y: 0, zoom: 0.6 }}
      >
        <Controls />
        <MiniMap 
          nodeColor={(node) => {
            if (node.type === 'block') return node.data.color;
            if (node.type === 'user') return 'hsl(var(--primary))';
            return 'hsl(var(--muted))';
          }}
        />
        <Background variant={BackgroundVariant.Dots} gap={12} size={1} />
      </ReactFlow>
    </div>
  );
};

export { MessagesFlow };
