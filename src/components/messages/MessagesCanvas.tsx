import { useRef, useEffect, useState } from 'react';
import { MessageBlock as MessageBlockType, Message } from '@/hooks/useMessages';
import { MessageBlock } from './MessageBlock';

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
    }
  };

  const handleMouseUp = () => {
    setIsPanning(false);
  };

  return (
    <div
      ref={canvasRef}
      className="w-full h-full bg-gradient-to-br from-background via-background to-muted/20 relative overflow-hidden cursor-grab active:cursor-grabbing"
      onMouseDown={handleMouseDown}
      onMouseMove={handleMouseMove}
      onMouseUp={handleMouseUp}
      onMouseLeave={handleMouseUp}
    >
      {/* Grid Background */}
      <div 
        className="absolute inset-0 opacity-10"
        style={{
          backgroundImage: `
            linear-gradient(hsl(var(--muted-foreground) / 0.1) 1px, transparent 1px),
            linear-gradient(90deg, hsl(var(--muted-foreground) / 0.1) 1px, transparent 1px)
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
        <div className="relative w-full h-full flex items-center justify-center">
          <div className="grid grid-cols-3 gap-32">
            {blocks.map((block, index) => (
              <MessageBlock
                key={block.id}
                block={block}
                messages={getBlockMessages(block.id)}
                members={getBlockMembers(block.id)}
                lastMessage={getLastMessage(block.id)}
                onPositionChange={(x, y) => updateBlockPosition(block.id, x, y)}
                onSendMessage={(content) => sendMessage(block.id, content)}
                isCenter={block.is_general}
                style={{
                  gridColumn: block.is_general ? 2 : undefined,
                  gridRow: block.is_general ? 1 : undefined
                }}
              />
            ))}
          </div>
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
