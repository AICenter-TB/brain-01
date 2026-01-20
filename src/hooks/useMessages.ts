import { useState, useEffect, useCallback } from 'react';
import { supabase } from '@/integrations/supabase/client';
import { useToast } from '@/hooks/use-toast';
import { entityApi, useSecureMode } from '@/lib/secureClient';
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
 * Hook para gerenciar mensagens e blocos
 * Usa Entity API (keyless) ou supabase direto conforme configuração
 */
export const useMessages = (projectId: string) => {
  const [blocks, setBlocks] = useState<MessageBlock[]>([]);
  const [messages, setMessages] = useState<Message[]>([]);
  const [members, setMembers] = useState<BlockMember[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const { toast } = useToast();
  const { user } = useSecureAuth();
  const secureMode = useSecureMode();

  /**
   * Carrega blocos via Entity API
   */
  const loadBlocksSecure = useCallback(async () => {
    const response = await entityApi.messages.listBlocks(projectId);
    if (response.error) throw new Error(response.error.message);
    return response.data || [];
  }, [projectId]);

  /**
   * Carrega blocos via Supabase direto
   */
  const loadBlocksLegacy = useCallback(async () => {
    const { data, error } = await supabase
      .from('message_blocks')
      .select('*')
      .eq('project_id', projectId)
      .order('is_general', { ascending: false });

    if (error) throw error;
    return data || [];
  }, [projectId]);

  /**
   * Função principal para carregar blocos
   */
  const loadBlocks = useCallback(async () => {
    try {
      const blocksData = secureMode ? await loadBlocksSecure() : await loadBlocksLegacy();
      setBlocks(blocksData);
    } catch (error: any) {
      toast({
        title: 'Erro ao carregar blocos',
        description: error.message,
        variant: 'destructive'
      });
    } finally {
      setIsLoading(false);
    }
  }, [secureMode, loadBlocksSecure, loadBlocksLegacy, toast]);

  /**
   * Carrega mensagens
   */
  const loadMessages = useCallback(async () => {
    if (blocks.length === 0) return;

    try {
      if (secureMode) {
        // Buscar mensagens de cada bloco via API
        const allMessages: Message[] = [];
        for (const block of blocks) {
          const response = await entityApi.messages.listMessages(block.id, 100);
          if (response.data) {
            allMessages.push(...response.data);
          }
        }
        setMessages(allMessages);
      } else {
        const { data: messagesData, error } = await supabase
          .from('messages')
          .select('*')
          .in('block_id', blocks.map(b => b.id))
          .order('created_at', { ascending: false })
          .limit(100);

        if (error) throw error;

        // Get unique user IDs
        const userIds = [...new Set(messagesData?.map(m => m.user_id) || [])];
        
        // Fetch profiles separately
        const { data: profilesData } = await supabase
          .from('profiles')
          .select('id, display_name, email, foto_perfil')
          .in('id', userIds);

        // Map profiles to messages
        const messagesWithProfiles = messagesData?.map(msg => ({
          ...msg,
          profiles: profilesData?.find(p => p.id === msg.user_id)
        }));

        setMessages(messagesWithProfiles as any || []);
      }
    } catch (error: any) {
      console.error('[useMessages] Error loading messages:', error);
    }
  }, [blocks, secureMode]);

  /**
   * Carrega membros dos blocos
   */
  const loadMembers = useCallback(async () => {
    if (blocks.length === 0) return;

    try {
      if (secureMode) {
        // Buscar membros de cada bloco via API
        const allMembers: BlockMember[] = [];
        for (const block of blocks) {
          const response = await entityApi.messages.listMembers(block.id);
          if (response.data) {
            allMembers.push(...response.data);
          }
        }
        setMembers(allMembers);
      } else {
        const { data: membersData, error } = await supabase
          .from('message_block_members')
          .select('*')
          .in('block_id', blocks.map(b => b.id));

        if (error) throw error;

        // Get unique user IDs
        const userIds = [...new Set(membersData?.map(m => m.user_id) || [])];
        
        if (userIds.length === 0) {
          setMembers([]);
          return;
        }

        // Fetch profiles separately
        const { data: profilesData } = await supabase
          .from('profiles')
          .select('id, display_name, email, foto_perfil')
          .in('id', userIds);

        // Map profiles to members
        const membersWithProfiles = membersData?.map(member => ({
          ...member,
          profiles: profilesData?.find(p => p.id === member.user_id)
        }));

        setMembers(membersWithProfiles as any || []);
      }
    } catch (error: any) {
      console.error('[useMessages] Error loading members:', error);
    }
  }, [blocks, secureMode]);

  /**
   * Configura realtime subscription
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
   * Cria um novo bloco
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
      if (!user) throw new Error('Usuário não autenticado');

      if (secureMode) {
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
      } else {
        // Verificar duplicação
        const { data: existingBlock } = await supabase
          .from('message_blocks')
          .select('id')
          .eq('project_id', projectId)
          .eq('name', data.name)
          .maybeSingle();

        if (existingBlock) {
          toast({
            title: 'Bloco já existe',
            description: 'Um bloco com este nome já foi criado.',
            variant: 'destructive'
          });
          return existingBlock;
        }

        const { data: newBlock, error } = await supabase
          .from('message_blocks')
          .insert({
            project_id: projectId,
            created_by: user.id,
            ...data
          })
          .select()
          .single();

        if (error) throw error;

        // Add creator as member
        await supabase.from('message_block_members').insert({
          block_id: newBlock.id,
          user_id: user.id,
          added_by: user.id
        });

        await loadBlocks();
        toast({
          title: 'Bloco criado',
          description: 'Novo bloco de mensagens criado com sucesso!'
        });
        return newBlock;
      }
    } catch (error: any) {
      toast({
        title: 'Erro ao criar bloco',
        description: error.message,
        variant: 'destructive'
      });
    }
  };

  /**
   * Envia uma mensagem
   */
  const sendMessage = async (blockId: string, content: string) => {
    try {
      if (!user) throw new Error('Usuário não autenticado');

      if (secureMode) {
        const response = await entityApi.messages.createMessage(blockId, content);
        if (response.error) throw new Error(response.error.message);
        
        // Vetorizar em background
        supabase.functions.invoke('vectorize-message', {
          body: { messageId: response.data.id }
        }).catch(err => console.error('[useMessages] Error vectorizing:', err));
      } else {
        // Processar mensagem com IA
        const { data: processedData, error: processError } = await supabase.functions.invoke('process-message', {
          body: { content }
        });

        const finalContent = processError ? content : (processedData?.processedMessage || content);

        const { data: insertedMessage, error } = await supabase.from('messages').insert({
          block_id: blockId,
          user_id: user.id,
          content: finalContent
        }).select().single();
        
        if (error) throw error;
        
        // Vetorizar em background
        if (insertedMessage) {
          supabase.functions.invoke('vectorize-message', {
            body: { messageId: insertedMessage.id }
          }).catch(err => console.error('[useMessages] Error vectorizing:', err));
        }
      }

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
   * Adiciona membro ao bloco
   */
  const addMemberToBlock = async (blockId: string, userId: string) => {
    try {
      if (!user) throw new Error('Usuário não autenticado');

      // Verificar se já existe
      const existingMember = members.find(m => m.block_id === blockId && m.user_id === userId);
      if (existingMember) {
        toast({
          title: 'Membro já existe',
          description: 'Este usuário já está no bloco.',
          variant: 'destructive'
        });
        return;
      }

      if (secureMode) {
        const response = await entityApi.messages.addMember(blockId, userId);
        if (response.error) throw new Error(response.error.message);
      } else {
        // Buscar bloco para pegar project_id
        const { data: block } = await supabase
          .from('message_blocks')
          .select('project_id')
          .eq('id', blockId)
          .single();

        if (!block) throw new Error('Bloco não encontrado');

        // Adicionar membro
        const { error } = await supabase.from('message_block_members').insert({
          block_id: blockId,
          user_id: userId,
          added_by: user.id
        });

        if (error) throw error;

        // Verificar/criar role no projeto
        const { data: existingRole } = await supabase
          .from('project_roles')
          .select('id')
          .eq('project_id', block.project_id)
          .eq('user_id', userId)
          .maybeSingle();

        if (!existingRole) {
          await supabase.from('project_roles').insert({
            project_id: block.project_id,
            user_id: userId,
            role: 'member',
            assigned_by: user.id
          });
        }
      }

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
   * Remove membro do bloco
   */
  const removeMemberFromBlock = async (blockId: string, userId: string) => {
    try {
      if (secureMode) {
        const response = await entityApi.messages.removeMember(blockId, userId);
        if (response.error) throw new Error(response.error.message);
      } else {
        const { error } = await supabase
          .from('message_block_members')
          .delete()
          .eq('block_id', blockId)
          .eq('user_id', userId);

        if (error) throw error;
      }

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
   * Atualiza posição do bloco
   */
  const updateBlockPosition = async (blockId: string, x: number, y: number) => {
    try {
      if (secureMode) {
        await entityApi.messages.updateBlock(blockId, { position_x: x, position_y: y });
      } else {
        const { error } = await supabase
          .from('message_blocks')
          .update({ position_x: x, position_y: y })
          .eq('id', blockId);
        if (error) throw error;
      }
      await loadBlocks();
    } catch (error: any) {
      console.error('[useMessages] Error updating block position:', error);
    }
  };

  /**
   * Atualiza posição do membro
   */
  const updateMemberPosition = async (blockId: string, userId: string, x: number, y: number) => {
    try {
      const { error } = await supabase
        .from('message_block_members')
        .update({ position_x: x, position_y: y })
        .eq('block_id', blockId)
        .eq('user_id', userId);

      if (error) throw error;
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
   * Cria notificações para uma mensagem
   */
  const createNotificationForMessage = async (messageId: string, blockId: string) => {
    try {
      if (!user) throw new Error('Usuário não autenticado');

      // Buscar membros do bloco exceto o atual
      const blockMembers = members.filter(m => m.block_id === blockId && m.user_id !== user.id);

      if (blockMembers.length === 0) {
        toast({
          title: 'Sem membros',
          description: 'Não há outros membros neste bloco para notificar.',
          variant: 'destructive'
        });
        return;
      }

      // Criar notificações
      const notifications = blockMembers.map(member => ({
        message_id: messageId,
        block_id: blockId,
        user_id: member.user_id
      }));

      const { error } = await supabase
        .from('message_notifications')
        .insert(notifications);

      if (error) throw error;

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
