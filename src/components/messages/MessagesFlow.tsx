import { useCallback, useEffect } from 'react';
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
import * as LucideIcons from 'lucide-react';

interface MessagesFlowProps {
  blocks: MessageBlockType[];
  members: BlockMember[];
  messages: Message[];
  getBlockMessages: (blockId: string) => Message[];
  getBlockMembers: (blockId: string) => BlockMember[];
  getLastMessage: (blockId: string) => Message | null;
  updateBlockPosition: (blockId: string, x: number, y: number) => void;
}

// Componente customizado para bloco de mensagem
const BlockNode = ({ data }: any) => {
  const IconComponent = (LucideIcons as any)[data.icon] || LucideIcons.MessageSquare;
  
  return (
    <div className="relative">
      <Handle type="source" position={Position.Top} className="!bg-primary" />
      <Handle type="source" position={Position.Bottom} className="!bg-primary" />
      <Handle type="source" position={Position.Left} className="!bg-primary" />
      <Handle type="source" position={Position.Right} className="!bg-primary" />
      
      <Card 
        className="min-w-[280px] border-2 shadow-lg hover:shadow-xl transition-all"
        style={{ borderColor: data.color }}
      >
        <div className="p-4">
          <div className="flex items-center gap-3 mb-2">
            <div 
              className="p-2 rounded-full"
              style={{ backgroundColor: `${data.color}20` }}
            >
              <IconComponent className="w-5 h-5" style={{ color: data.color }} />
            </div>
            <div className="flex-1">
              <h3 className="font-semibold text-sm">{data.name}</h3>
              {data.description && (
                <p className="text-xs text-muted-foreground">{data.description}</p>
              )}
            </div>
          </div>
          <div className="flex items-center gap-2 text-xs text-muted-foreground mt-2">
            <LucideIcons.Users className="w-3 h-3" />
            <span>{data.memberCount} membro(s)</span>
          </div>
        </div>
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
      
      <Card className="bg-muted/50 border shadow-md max-w-[250px]">
        <div className="p-3">
          <div className="flex items-start gap-2">
            <LucideIcons.MessageSquare className="w-4 h-4 text-primary mt-1 flex-shrink-0" />
            <div className="flex-1 min-w-0">
              <p className="text-xs text-foreground line-clamp-3">{data.content}</p>
              <p className="text-xs text-muted-foreground mt-1">
                {new Date(data.created_at).toLocaleTimeString('pt-BR', { 
                  hour: '2-digit', 
                  minute: '2-digit' 
                })}
              </p>
            </div>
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

export const MessagesFlow = ({
  blocks,
  members,
  messages,
  getBlockMembers,
  updateBlockPosition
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
      
      newNodes.push({
        id: `block-${block.id}`,
        type: 'block',
        position: { x: block.position_x, y: block.position_y },
        data: {
          ...block,
          memberCount: blockMembers.length
        },
        draggable: true
      });

      // Criar nodes para membros ao redor do bloco
      blockMembers.forEach((member, index) => {
        const angle = (index * 360) / blockMembers.length;
        const radius = 300;
        const x = block.position_x + Math.cos((angle * Math.PI) / 180) * radius;
        const y = block.position_y + Math.sin((angle * Math.PI) / 180) * radius;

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
        const userMessages = messages.filter(
          m => m.block_id === block.id && m.user_id === member.user_id
        );
        
        if (userMessages.length > 0) {
          const lastMessage = userMessages[userMessages.length - 1];
          const messageNodeId = `message-${block.id}-${member.user_id}`;
          
          // Posicionar mensagem abaixo do usuário
          newNodes.push({
            id: messageNodeId,
            type: 'message',
            position: { x, y: y + 100 },
            data: {
              content: lastMessage.content,
              created_at: lastMessage.created_at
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

  // Atualizar posição do bloco quando node for movido
  const handleNodeDragStop = useCallback(
    (_event: any, node: Node) => {
      if (node.id.startsWith('block-')) {
        const blockId = node.id.replace('block-', '');
        updateBlockPosition(blockId, node.position.x, node.position.y);
      }
    },
    [updateBlockPosition]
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
        minZoom={0.2}
        maxZoom={2}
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
