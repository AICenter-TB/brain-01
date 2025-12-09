import { useParams } from 'react-router-dom';
import { useEffect, useState } from 'react';
import { Button } from '@/components/ui/button';
import { Plus } from 'lucide-react';
import { useMessages } from '@/hooks/useMessages';
import { MessagesFlow } from '@/components/messages/MessagesFlow';
import { UserSidebar } from '@/components/messages/UserSidebar';
import { IntelligentChat } from '@/components/messages/IntelligentChat';
import { CreateBlockDialog } from '@/components/messages/CreateBlockDialog';
import { PageBreadcrumb } from '@/components/PageBreadcrumb';
import { supabase } from '@/integrations/supabase/client';
import { useAuth } from '@/hooks/useAuth';

const Messages = () => {
  const { id: projectId } = useParams<{ id: string }>();
  const [isCreateDialogOpen, setIsCreateDialogOpen] = useState(false);
  const [isSidebarOpen, setIsSidebarOpen] = useState(true);
  const [isProjectOwner, setIsProjectOwner] = useState(false);
  const [selectedBlockId, setSelectedBlockId] = useState<string | null>(null);
  const [projectName, setProjectName] = useState<string>('');
  const { isAdmin } = useAuth();
  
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
    updateMemberPosition,
    getBlockMessages,
    getBlockMembers,
    getLastMessage,
    createNotificationForMessage
  } = useMessages(projectId!);

  // Verificar se usuário é dono do projeto e buscar nome
  useEffect(() => {
    const checkProjectOwner = async () => {
      if (!projectId) return;
      
      const { data: user } = await supabase.auth.getUser();
      if (!user.user) return;

      const { data: project } = await supabase
        .from('projects')
        .select('user_id, nome')
        .eq('id', projectId)
        .single();

      setIsProjectOwner(project?.user_id === user.user.id);
      if (project?.nome) setProjectName(project.nome);
    };

    checkProjectOwner();
  }, [projectId]);

  // Criar bloco geral apenas se for admin ou dono do projeto
  useEffect(() => {
    const initializeGeneralBlock = async () => {
      if (!isLoading && blocks.length === 0 && projectId && (isProjectOwner || isAdmin())) {
        // Verificar se já existe um bloco geral antes de criar
        const { data: existingGeneral } = await supabase
          .from('message_blocks')
          .select('id')
          .eq('project_id', projectId)
          .eq('is_general', true)
          .maybeSingle();

        if (!existingGeneral) {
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
      }
    };

    initializeGeneralBlock();
  }, [isLoading, blocks.length, projectId, isProjectOwner, isAdmin]);

  return (
    <div className="flex flex-col h-full bg-background">
      <div className="container mx-auto px-4 py-4">
        <PageBreadcrumb
          items={[
            { label: "Projects", href: "/projects" },
            { label: projectName || "Project", href: `/projects/${projectId}` },
            { label: "Messages" }
          ]}
        />
      </div>
      
      <div className="flex-1 flex overflow-hidden">
        {/* Canvas Principal */}
        <div className="flex-1 relative overflow-hidden">
          {(isProjectOwner || isAdmin()) && (
            <div className="absolute top-4 left-4 z-10 flex gap-2">
              <Button
                onClick={() => setIsCreateDialogOpen(true)}
                className="bg-primary hover:bg-primary/90 shadow-lg"
              >
                <Plus className="w-4 h-4 mr-2" />
                Novo Bloco
              </Button>
            </div>
          )}

          <MessagesFlow
            blocks={blocks}
            members={members}
            messages={messages}
            getBlockMessages={getBlockMessages}
            getBlockMembers={getBlockMembers}
            getLastMessage={getLastMessage}
            updateBlockPosition={updateBlockPosition}
            updateMemberPosition={updateMemberPosition}
            sendMessage={sendMessage}
            createNotificationForMessage={createNotificationForMessage}
          />
        </div>

        {/* Sidebar Direita com Usuários e Chat */}
        <div className="w-80 border-l bg-background flex flex-col">
          {/* Lista de Usuários */}
          <div className="flex-1 overflow-hidden">
            <UserSidebar
              projectId={projectId!}
              blocks={blocks}
              members={members}
              addMemberToBlock={addMemberToBlock}
              removeMemberFromBlock={removeMemberFromBlock}
              canManageMembers={isProjectOwner || isAdmin()}
              selectedBlockId={selectedBlockId}
              onSelectBlock={setSelectedBlockId}
            />
          </div>
          
          {/* Chat Inteligente */}
          <div className="border-t">
            <IntelligentChat
              projectId={projectId!}
              blocks={blocks}
              messages={messages}
              selectedBlockId={selectedBlockId}
              onSendMessage={sendMessage}
            />
          </div>
        </div>
      </div>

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
