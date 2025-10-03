import { useParams } from 'react-router-dom';
import { useEffect, useState } from 'react';
import { Button } from '@/components/ui/button';
import { Plus, MessageSquare } from 'lucide-react';
import { useMessages } from '@/hooks/useMessages';
import { MessagesCanvas } from '@/components/messages/MessagesCanvas';
import { UserSidebar } from '@/components/messages/UserSidebar';
import { IntelligentChat } from '@/components/messages/IntelligentChat';
import { CreateBlockDialog } from '@/components/messages/CreateBlockDialog';
import Header from '@/components/Header';

const Messages = () => {
  const { id: projectId } = useParams<{ id: string }>();
  const [isCreateDialogOpen, setIsCreateDialogOpen] = useState(false);
  const [isSidebarOpen, setIsSidebarOpen] = useState(true);
  
  const {
    blocks,
    messages,
    members,
    isLoading,
    createBlock,
    sendMessage,
    addMemberToBlock,
    removeMemberFromBlock,
    updateBlockPosition,
    getBlockMessages,
    getBlockMembers,
    getLastMessage
  } = useMessages(projectId!);

  useEffect(() => {
    const initializeGeneralBlock = async () => {
      if (!isLoading && blocks.length === 0 && projectId) {
        await createBlock({
          name: 'Geral',
          description: 'Discussões gerais do projeto',
          color: '#6366f1',
          icon: 'message-circle',
          is_general: true,
          position_x: 0,
          position_y: 0
        });
      }
    };

    initializeGeneralBlock();
  }, [isLoading, blocks, projectId]);

  return (
    <div className="flex flex-col h-screen bg-background">
      <Header />
      
      <div className="flex-1 flex overflow-hidden">
        {/* Canvas Principal */}
        <div className="flex-1 relative overflow-hidden">
          <div className="absolute top-4 left-4 z-10 flex gap-2">
            <Button
              onClick={() => setIsCreateDialogOpen(true)}
              className="bg-primary hover:bg-primary/90 shadow-lg"
            >
              <Plus className="w-4 h-4 mr-2" />
              Novo Bloco
            </Button>
            <Button
              variant="outline"
              onClick={() => setIsSidebarOpen(!isSidebarOpen)}
              className="shadow-lg"
            >
              <MessageSquare className="w-4 h-4 mr-2" />
              {isSidebarOpen ? 'Ocultar' : 'Mostrar'} Usuários
            </Button>
          </div>

          <MessagesCanvas
            blocks={blocks}
            getBlockMessages={getBlockMessages}
            getBlockMembers={getBlockMembers}
            getLastMessage={getLastMessage}
            updateBlockPosition={updateBlockPosition}
            sendMessage={sendMessage}
          />
        </div>

        {/* Sidebar de Usuários */}
        {isSidebarOpen && (
          <UserSidebar
            projectId={projectId!}
            blocks={blocks}
            members={members}
            addMemberToBlock={addMemberToBlock}
            removeMemberFromBlock={removeMemberFromBlock}
          />
        )}
      </div>

      {/* Chat Inteligente */}
      <IntelligentChat
        projectId={projectId!}
        blocks={blocks}
        messages={messages}
      />

      {/* Dialog de Criar Bloco */}
      <CreateBlockDialog
        isOpen={isCreateDialogOpen}
        onClose={() => setIsCreateDialogOpen(false)}
        onCreate={createBlock}
      />
    </div>
  );
};

export default Messages;
