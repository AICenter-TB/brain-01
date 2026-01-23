import { useState, useEffect, useCallback } from 'react';
import { supabase } from '@/integrations/supabase/client';
import { useToast } from '@/hooks/use-toast';
import { entityApi } from '@/lib/secureClient';
import { useSecureAuth } from '@/hooks/useSecureAuth';

export interface MessageBlock {
  id: string;
  project_id: string;
  name: string;
  description?: string;
  color: string;
  icon: string;
  position_x: number;
  position_y: number;
  is_general: boolean;
  created_by?: string;
  created_at: string;
  updated_at: string;
}

export interface Message {
  id: string;
  block_id: string;
  user_id: string;
  content: string;
  metadata: any;
  created_at: string;
  updated_at: string;
  profiles?: {
    display_name: string;
    email: string;
    foto_perfil: string | null;
  };
}

export interface BlockMember {
  id: string;
  block_id: string;
  user_id: string;
  position_x?: number | null;
  position_y?: number | null;
  profiles?: {
    display_name: string;
    email: string;
    foto_perfil: string | null;
  };
  joined_at: string;
}

/**
 * Hook para gerenciar mensagens e blocos via Entity API (Keyless)
 * Todas as operações CRUD são feitas através do messages-api
 * Realtime é mantido via Supabase subscriptions
 */
export const useMessages = (projectId: string) => {
  const [blocks, setBlocks] = useState<MessageBlock[]>([]);
  const [messages, setMessages] = useState<Message[]>([]);
  const [members, setMembers] = useState<BlockMember[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const { toast } = useToast();
  const { userId, userProfile } = useSecureAuth();

  /**
   * Carrega blocos via Entity API
   */
  const loadBlocks = useCallback(async () => {
    try {
      const response = await entityApi.messages.listBlocks(projectId);
      if (response.error) throw new Error(response.error.message);
      setBlocks(response.data || []);
    } catch (error: any) {
      toast({
        title: 'Erro ao carregar blocos',
        description: error.message,
        variant: 'destructive'
      });
    } finally {
      setIsLoading(false);
    }
  }, [projectId, toast]);

  /**
   * Carrega mensagens via Entity API
   */
  const loadMessages = useCallback(async () => {
    if (blocks.length === 0) return;

    try {
      const allMessages: Message[] = [];
      for (const block of blocks) {
        const response = await entityApi.messages.listMessages(block.id, 100);
        if (response.data) {
          allMessages.push(...response.data);
        }
      }
      setMessages(allMessages);
    } catch (error: any) {
      console.error('[useMessages] Error loading messages:', error);
    }
  }, [blocks]);

  /**
   * Carrega membros dos blocos via Entity API
   */
  const loadMembers = useCallback(async () => {
    if (blocks.length === 0) return;

    try {
      const allMembers: BlockMember[] = [];
      for (const block of blocks) {
        const response = await entityApi.messages.listMembers(block.id);
        if (response.data) {
          allMembers.push(...response.data);
        }
      }
      setMembers(allMembers);
    } catch (error: any) {
      console.error('[useMessages] Error loading members:', error);
    }
  }, [blocks]);

  /**
   * Configura realtime subscription (mantido via Supabase para updates em tempo real)
   */
  const setupRealtimeSubscription = useCallback(() => {
    if (blocks.length === 0) return;

    const channel = supabase
      .channel('message-changes')
      .on(
        'postgres_changes',
        {
          event: '*',
          schema: 'public',
          table: 'messages',
          filter: `block_id=in.(${blocks.map(b => b.id).join(',')})`
        },
        () => {
          loadMessages();
        }
      )
      .subscribe();

    return () => {
      supabase.removeChannel(channel);
    };
  }, [blocks, loadMessages]);

  useEffect(() => {
    if (projectId) {
      loadBlocks();
    }
  }, [projectId, loadBlocks]);

  useEffect(() => {
    if (blocks.length > 0) {
      loadMessages();
      loadMembers();
      const cleanup = setupRealtimeSubscription();
      return cleanup;
    }
  }, [blocks.length, loadMessages, loadMembers, setupRealtimeSubscription]);

  /**
   * Cria um novo bloco via Entity API
   */
  const createBlock = async (data: {
    name: string;
    description?: string;
    color?: string;
    icon?: string;
    position_x?: number;
    position_y?: number;
    is_general?: boolean;
  }) => {
    try {
      if (!userId) throw new Error('Usuário não autenticado');

      // Verificar duplicação
      const existingBlock = blocks.find(b => b.name === data.name);
      if (existingBlock) {
        toast({
          title: 'Bloco já existe',
          description: 'Um bloco com este nome já foi criado.',
          variant: 'destructive'
        });
        return existingBlock;
      }

      const response = await entityApi.messages.createBlock({
        project_id: projectId,
        ...data
      });

      if (response.error) throw new Error(response.error.message);

      await loadBlocks();
      toast({
        title: 'Bloco criado',
        description: 'Novo bloco de mensagens criado com sucesso!'
      });
      return response.data;
    } catch (error: any) {
      toast({
        title: 'Erro ao criar bloco',
        description: error.message,
        variant: 'destructive'
      });
    }
  };

  /**
   * Envia uma mensagem via Entity API
   */
  const sendMessage = async (blockId: string, content: string) => {
    try {
      if (!userId) throw new Error('Usuário não autenticado');

      const response = await entityApi.messages.createMessage(blockId, content);
      if (response.error) throw new Error(response.error.message);
      
      // Vetorizar em background
      supabase.functions.invoke('vectorize-message', {
        body: { messageId: response.data.id }
      }).catch(err => console.error('[useMessages] Error vectorizing:', err));

      await loadMessages();
    } catch (error: any) {
      toast({
        title: 'Erro ao enviar mensagem',
        description: error.message,
        variant: 'destructive'
      });
    }
  };

  /**
   * Adiciona membro ao bloco via Entity API
   */
  const addMemberToBlock = async (blockId: string, memberUserId: string) => {
    try {
      if (!userId) throw new Error('Usuário não autenticado');

      // Verificar se já existe
      const existingMember = members.find(m => m.block_id === blockId && m.user_id === memberUserId);
      if (existingMember) {
        toast({
          title: 'Membro já existe',
          description: 'Este usuário já está no bloco.',
          variant: 'destructive'
        });
        return;
      }

      const response = await entityApi.messages.addMember(blockId, memberUserId);
      if (response.error) throw new Error(response.error.message);

      toast({
        title: 'Membro adicionado',
        description: 'Usuário adicionado ao bloco e projeto com sucesso.'
      });

      await loadMembers();
    } catch (error: any) {
      toast({
        title: 'Erro ao adicionar membro',
        description: error.message,
        variant: 'destructive'
      });
    }
  };

  /**
   * Remove membro do bloco via Entity API
   */
  const removeMemberFromBlock = async (blockId: string, memberUserId: string) => {
    try {
      const response = await entityApi.messages.removeMember(blockId, memberUserId);
      if (response.error) throw new Error(response.error.message);

      await loadMembers();

      toast({
        title: 'Membro removido',
        description: 'Membro removido do bloco com sucesso!'
      });
    } catch (error: any) {
      toast({
        title: 'Erro ao remover membro',
        description: error.message,
        variant: 'destructive'
      });
    }
  };

  /**
   * Atualiza posição do bloco via Entity API
   */
  const updateBlockPosition = async (blockId: string, x: number, y: number) => {
    try {
      await entityApi.messages.updateBlock(blockId, { position_x: x, position_y: y });
      await loadBlocks();
    } catch (error: any) {
      console.error('[useMessages] Error updating block position:', error);
    }
  };

  /**
   * Atualiza posição do membro via Entity API
   */
  const updateMemberPosition = async (blockId: string, userId: string, x: number, y: number) => {
    try {
      await entityApi.messages.updateMemberPosition(blockId, userId, x, y);
      await loadMembers();
    } catch (error: any) {
      console.error('[useMessages] Error updating member position:', error);
    }
  };

  const getBlockMessages = (blockId: string) => {
    return messages.filter(m => m.block_id === blockId);
  };

  const getBlockMembers = (blockId: string) => {
    return members.filter(m => m.block_id === blockId);
  };

  const getLastMessage = (blockId: string) => {
    const blockMessages = getBlockMessages(blockId);
    return blockMessages.length > 0 ? blockMessages[0] : null;
  };

  /**
   * Cria notificações para uma mensagem via Entity API
   */
  const createNotificationForMessage = async (messageId: string, blockId: string) => {
    try {
      if (!userId) throw new Error('Usuário não autenticado');

      // Buscar membros do bloco exceto o atual
      const blockMembers = members.filter(m => m.block_id === blockId && m.user_id !== userId);

      if (blockMembers.length === 0) {
        toast({
          title: 'Sem membros',
          description: 'Não há outros membros neste bloco para notificar.',
          variant: 'destructive'
        });
        return;
      }

      const response = await entityApi.messages.createNotifications(messageId, blockId, blockMembers.map(m => m.user_id));
      
      if (response.error) throw new Error(response.error.message);

      toast({
        title: 'Notificações enviadas',
        description: `${blockMembers.length} membro(s) foram notificados.`
      });
    } catch (error: any) {
      toast({
        title: 'Erro ao criar notificações',
        description: error.message,
        variant: 'destructive'
      });
    }
  };

  return {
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
    createNotificationForMessage,
    refetch: loadBlocks
  };
};
