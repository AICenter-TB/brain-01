import { useRef, useEffect, useState, useCallback } from 'react';
import { MessageBlock as MessageBlockType, Message } from '@/hooks/useMessages';
import { MessageBlock } from './MessageBlock';
import { Move } from 'lucide-react';

interface MessagesCanvasProps {
  blocks: MessageBlockType[];
  getBlockMessages: (blockId: string) => Message[];
  getBlockMembers: (blockId: string) => any[];
  getLastMessage: (blockId: string) => Message | null;
  updateBlockPosition: (blockId: string, x: number, y: number) => void;
  sendMessage: (blockId: string, content: string) => Promise<void>;
}

export const MessagesCanvas = ({
  blocks,
  getBlockMessages,
  getBlockMembers,
  getLastMessage,
  updateBlockPosition,
  sendMessage
}: MessagesCanvasProps) => {
  const canvasRef = useRef<HTMLDivElement>(null);
  const [scale, setScale] = useState(1);
  const [offset, setOffset] = useState({ x: 0, y: 0 });
  const [isPanning, setIsPanning] = useState(false);
  const [startPan, setStartPan] = useState({ x: 0, y: 0 });
  const [draggingBlock, setDraggingBlock] = useState<string | null>(null);
  const [dragStart, setDragStart] = useState({ x: 0, y: 0 });

  useEffect(() => {
    const handleWheel = (e: WheelEvent) => {
      if (e.ctrlKey || e.metaKey) {
        e.preventDefault();
        const delta = e.deltaY > 0 ? 0.9 : 1.1;
        setScale(prev => Math.max(0.3, Math.min(2, prev * delta)));
      }
    };

    const canvas = canvasRef.current;
    canvas?.addEventListener('wheel', handleWheel, { passive: false });
    return () => canvas?.removeEventListener('wheel', handleWheel);
  }, []);

  const handleMouseDown = (e: React.MouseEvent) => {
    if (e.button === 1 || (e.button === 0 && e.shiftKey)) {
      setIsPanning(true);
      setStartPan({ x: e.clientX - offset.x, y: e.clientY - offset.y });
    }
  };

  const handleMouseMove = (e: React.MouseEvent) => {
    if (isPanning) {
      setOffset({
        x: e.clientX - startPan.x,
        y: e.clientY - startPan.y
      });
    } else if (draggingBlock) {
      handleBlockDrag(e);
    }
  };

  const handleMouseUp = () => {
    setIsPanning(false);
    setDraggingBlock(null);
  };

  const handleBlockDragStart = useCallback((e: React.MouseEvent, blockId: string, currentX: number, currentY: number) => {
    e.stopPropagation();
    e.preventDefault();
    setDraggingBlock(blockId);
    setDragStart({
      x: (e.clientX - offset.x) / scale - currentX,
      y: (e.clientY - offset.y) / scale - currentY
    });
  }, [scale, offset]);

  const handleBlockDrag = useCallback((e: React.MouseEvent) => {
    if (draggingBlock && !isPanning) {
      e.stopPropagation();
      e.preventDefault();
      const newX = (e.clientX - offset.x) / scale - dragStart.x;
      const newY = (e.clientY - offset.y) / scale - dragStart.y;
      updateBlockPosition(draggingBlock, newX, newY);
    }
  }, [draggingBlock, isPanning, dragStart, scale, offset, updateBlockPosition]);

  return (
    <div
      ref={canvasRef}
      className="w-full h-full bg-gradient-to-br from-background via-background to-muted/20 relative overflow-hidden"
      style={{ cursor: isPanning ? 'grabbing' : draggingBlock ? 'grabbing' : 'grab' }}
      onMouseDown={handleMouseDown}
      onMouseMove={handleMouseMove}
      onMouseUp={handleMouseUp}
      onMouseLeave={handleMouseUp}
    >
      {/* Grid Background */}
      <div 
        className="absolute inset-0 opacity-30"
        style={{
          backgroundImage: `
            linear-gradient(hsl(var(--muted-foreground) / 0.3) 1px, transparent 1px),
            linear-gradient(90deg, hsl(var(--muted-foreground) / 0.3) 1px, transparent 1px)
          `,
          backgroundSize: `${50 * scale}px ${50 * scale}px`,
          backgroundPosition: `${offset.x}px ${offset.y}px`
        }}
      />

      {/* Blocks Container */}
      <div
        className="absolute inset-0"
        style={{
          transform: `translate(${offset.x}px, ${offset.y}px) scale(${scale})`,
          transformOrigin: '0 0'
        }}
      >
        <div className="relative w-full h-full flex items-center justify-center p-32">
          {blocks.map((block) => {
            const members = getBlockMembers(block.id);
            const centerX = block.is_general ? 0 : block.position_x;
            const centerY = block.is_general ? 0 : block.position_y;
            
            return (
              <div
                key={block.id}
                className="absolute"
                style={{
                  left: '50%',
                  top: '50%',
                  transform: `translate(calc(-50% + ${centerX}px), calc(-50% + ${centerY}px))`
                }}
              >
                {/* Drag Handle */}
                <div
                  className="absolute -top-8 left-1/2 -translate-x-1/2 cursor-move bg-primary/10 hover:bg-primary/20 rounded-full p-2 transition-colors"
                  onMouseDown={(e) => handleBlockDragStart(e, block.id, centerX, centerY)}
                >
                  <Move className="w-4 h-4 text-primary" />
                </div>

                {/* Central Block */}
                <MessageBlock
                  block={block}
                  messages={getBlockMessages(block.id)}
                  members={members}
                  lastMessage={getLastMessage(block.id)}
                  onPositionChange={(x, y) => updateBlockPosition(block.id, x, y)}
                  onSendMessage={(content) => sendMessage(block.id, content)}
                  isCenter={block.is_general}
                />
                
                {/* User cards around the block */}
                {members.map((member, index) => {
                  const angle = (index * 360) / members.length;
                  const radius = 250;
                  const x = Math.cos((angle * Math.PI) / 180) * radius;
                  const y = Math.sin((angle * Math.PI) / 180) * radius;
                  
                  return (
                    <svg
                      key={`line-${member.id}`}
                      className="absolute pointer-events-none"
                      style={{
                        left: '50%',
                        top: '50%',
                        width: '1px',
                        height: '1px',
                        overflow: 'visible',
                        zIndex: 0
                      }}
                    >
                      <line
                        x1={0}
                        y1={0}
                        x2={x}
                        y2={y}
                        stroke="hsl(var(--primary))"
                        strokeWidth="2"
                        strokeDasharray="5,5"
                        opacity="0.4"
                      />
                    </svg>
                  );
                })}

                {members.map((member, index) => {
                  const angle = (index * 360) / members.length;
                  const radius = 250;
                  const x = Math.cos((angle * Math.PI) / 180) * radius;
                  const y = Math.sin((angle * Math.PI) / 180) * radius;
                  
                  return (
                    <div
                      key={member.id}
                      className="absolute pointer-events-auto"
                      style={{
                        left: '50%',
                        top: '50%',
                        transform: `translate(calc(-50% + ${x}px), calc(-50% + ${y}px))`,
                        zIndex: 1
                      }}
                    >
                      {/* User Card */}
                      <div className="bg-card border-2 border-primary/20 rounded-lg p-3 shadow-lg min-w-[200px] hover:shadow-xl transition-shadow">
                        <div className="flex items-center gap-3">
                          <img
                            src={member.profiles?.foto_perfil || `https://api.dicebear.com/7.x/avataaars/svg?seed=${member.user_id}`}
                            alt={member.profiles?.display_name || 'User'}
                            className="w-12 h-12 rounded-full border-2 border-primary/30"
                          />
                          <div className="flex-1 min-w-0">
                            <p className="font-medium text-sm truncate">
                              {member.profiles?.display_name || 'Usuário'}
                            </p>
                            <p className="text-xs text-muted-foreground truncate">
                              {member.profiles?.email || ''}
                            </p>
                          </div>
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
            );
          })}
        </div>
      </div>

      {/* Zoom Controls */}
      <div className="absolute bottom-4 right-4 flex flex-col gap-2 bg-card border rounded-lg p-2 shadow-lg">
        <button
          onClick={() => setScale(prev => Math.min(2, prev * 1.2))}
          className="p-2 hover:bg-accent rounded"
        >
          +
        </button>
        <div className="text-xs text-center text-muted-foreground">
          {Math.round(scale * 100)}%
        </div>
        <button
          onClick={() => setScale(prev => Math.max(0.3, prev / 1.2))}
          className="p-2 hover:bg-accent rounded"
        >
          −
        </button>
      </div>
    </div>
  );
};
