import { useState, useEffect } from 'react';
import { supabase } from '@/integrations/supabase/client';
import { useToast } from '@/hooks/use-toast';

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

export const useMessages = (projectId: string) => {
  const [blocks, setBlocks] = useState<MessageBlock[]>([]);
  const [messages, setMessages] = useState<Message[]>([]);
  const [members, setMembers] = useState<BlockMember[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const { toast } = useToast();

  useEffect(() => {
    if (projectId) {
      const init = async () => {
        await loadBlocks();
      };
      init();
    }
  }, [projectId]);

  // Carregar mensagens e membros após blocos serem carregados
  useEffect(() => {
    if (blocks.length > 0) {
      loadMessages();
      loadMembers();
      setupRealtimeSubscription();
    }
  }, [blocks.length]);

  const setupRealtimeSubscription = () => {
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
  };

  const loadBlocks = async () => {
    try {
      const { data, error } = await supabase
        .from('message_blocks')
        .select('*')
        .eq('project_id', projectId)
        .order('is_general', { ascending: false });

      if (error) throw error;
      setBlocks(data || []);
    } catch (error: any) {
      toast({
        title: 'Erro ao carregar blocos',
        description: error.message,
        variant: 'destructive'
      });
    } finally {
      setIsLoading(false);
    }
  };

  const loadMessages = async () => {
    try {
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
    } catch (error: any) {
      console.error('Error loading messages:', error);
    }
  };

  const loadMembers = async () => {
    try {
      // Aguardar blocos carregarem antes de buscar membros
      if (blocks.length === 0) {
        console.log('No blocks loaded yet, skipping member load');
        return;
      }

      const { data: membersData, error } = await supabase
        .from('message_block_members')
        .select('*')
        .in('block_id', blocks.map(b => b.id));

      if (error) {
        console.error('Error loading members:', error);
        throw error;
      }

      console.log('Members data loaded:', membersData);

      // Get unique user IDs
      const userIds = [...new Set(membersData?.map(m => m.user_id) || [])];
      
      if (userIds.length === 0) {
        console.log('No user IDs found');
        setMembers([]);
        return;
      }

      // Fetch profiles separately
      const { data: profilesData, error: profilesError } = await supabase
        .from('profiles')
        .select('id, display_name, email, foto_perfil')
        .in('id', userIds);

      if (profilesError) {
        console.error('Error loading profiles:', profilesError);
      }

      console.log('Profiles data loaded:', profilesData);

      // Map profiles to members
      const membersWithProfiles = membersData?.map(member => ({
        ...member,
        profiles: profilesData?.find(p => p.id === member.user_id)
      }));

      console.log('Final members with profiles:', membersWithProfiles);
      setMembers(membersWithProfiles as any || []);
    } catch (error: any) {
      console.error('Error in loadMembers:', error);
    }
  };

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
      const { data: user } = await supabase.auth.getUser();
      if (!user.user) throw new Error('Usuário não autenticado');

      // Verificar se já existe um bloco com o mesmo nome para evitar duplicação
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
          created_by: user.user.id,
          ...data
        })
        .select()
        .single();

      if (error) throw error;

      // Add creator as member
      await supabase.from('message_block_members').insert({
        block_id: newBlock.id,
        user_id: user.user.id,
        added_by: user.user.id
      });

      await loadBlocks();
      toast({
        title: 'Bloco criado',
        description: 'Novo bloco de mensagens criado com sucesso!'
      });
      return newBlock;
    } catch (error: any) {
      toast({
        title: 'Erro ao criar bloco',
        description: error.message,
        variant: 'destructive'
      });
    }
  };

  const sendMessage = async (blockId: string, content: string) => {
    try {
      const { data: user } = await supabase.auth.getUser();
      if (!user.user) throw new Error('Usuário não autenticado');

      // Processar mensagem com IA
      const { data: processedData, error: processError } = await supabase.functions.invoke('process-message', {
        body: { content }
      });

      if (processError) {
        console.error('Error processing message:', processError);
        // Se falhar, enviar mensagem original
        const { data: insertedMessage, error } = await supabase.from('messages').insert({
          block_id: blockId,
          user_id: user.user.id,
          content
        }).select().single();
        
        if (error) throw error;
        
        // Vetorizar mensagem em background
        if (insertedMessage) {
          supabase.functions.invoke('vectorize-message', {
            body: { messageId: insertedMessage.id }
          }).catch(err => console.error('Error vectorizing message:', err));
        }
      } else {
        // Usar mensagem processada
        const { data: insertedMessage, error } = await supabase.from('messages').insert({
          block_id: blockId,
          user_id: user.user.id,
          content: processedData.processedMessage || content
        }).select().single();
        
        if (error) throw error;
        
        // Vetorizar mensagem em background
        if (insertedMessage) {
          supabase.functions.invoke('vectorize-message', {
            body: { messageId: insertedMessage.id }
          }).catch(err => console.error('Error vectorizing message:', err));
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

  const addMemberToBlock = async (blockId: string, userId: string) => {
    try {
      const { data: user } = await supabase.auth.getUser();
      if (!user.user) throw new Error('Usuário não autenticado');

      // Verificar se o membro já existe no bloco
      const { data: existingMember } = await supabase
        .from('message_block_members')
        .select('id')
        .eq('block_id', blockId)
        .eq('user_id', userId)
        .maybeSingle();

      if (existingMember) {
        toast({
          title: 'Membro já existe',
          description: 'Este usuário já está no bloco.',
          variant: 'destructive'
        });
        return;
      }

      // Buscar bloco para pegar project_id
      const { data: block } = await supabase
        .from('message_blocks')
        .select('project_id')
        .eq('id', blockId)
        .single();

      if (!block) throw new Error('Bloco não encontrado');

      // Adicionar membro ao bloco
      const { error } = await supabase.from('message_block_members').insert({
        block_id: blockId,
        user_id: userId,
        added_by: user.user.id
      });

      if (error) {
        console.error('Error adding member:', error);
        throw error;
      }

      // Verificar se já tem role no projeto
      const { data: existingRole } = await supabase
        .from('project_roles')
        .select('id')
        .eq('project_id', block.project_id)
        .eq('user_id', userId)
        .maybeSingle();

      // Se não tiver role, adicionar como member com permissões completas
      if (!existingRole) {
        await supabase.from('project_roles').insert({
          project_id: block.project_id,
          user_id: userId,
          role: 'member',
          assigned_by: user.user.id
        });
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

  const removeMemberFromBlock = async (blockId: string, userId: string) => {
    try {
      const { error } = await supabase
        .from('message_block_members')
        .delete()
        .eq('block_id', blockId)
        .eq('user_id', userId);

      if (error) throw error;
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

  const updateBlockPosition = async (blockId: string, x: number, y: number) => {
    try {
      const { error } = await supabase
        .from('message_blocks')
        .update({ position_x: x, position_y: y })
        .eq('id', blockId);

      if (error) throw error;
      await loadBlocks();
    } catch (error: any) {
      console.error('Error updating block position:', error);
    }
  };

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
      console.error('Error updating member position:', error);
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

  const createNotificationForMessage = async (messageId: string, blockId: string) => {
    try {
      const { data: user } = await supabase.auth.getUser();
      if (!user.user) throw new Error('Usuário não autenticado');

      // Buscar todos os membros do bloco exceto o usuário atual
      const { data: blockMembers } = await supabase
        .from('message_block_members')
        .select('user_id')
        .eq('block_id', blockId)
        .neq('user_id', user.user.id);

      if (!blockMembers || blockMembers.length === 0) {
        toast({
          title: 'Sem membros',
          description: 'Não há outros membros neste bloco para notificar.',
          variant: 'destructive'
        });
        return;
      }

      // Criar notificações para todos os membros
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
