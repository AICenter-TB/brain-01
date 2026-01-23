import { useState, useEffect } from 'react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { ScrollArea } from '@/components/ui/scroll-area';
import { Search, UserPlus, UserMinus } from 'lucide-react';
import { entityApi } from '@/lib/secureClient';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';

interface UserSidebarProps {
  projectId: string;
  blocks: any[];
  members: any[];
  addMemberToBlock: (blockId: string, userId: string) => Promise<void>;
  removeMemberFromBlock: (blockId: string, userId: string) => Promise<void>;
  canManageMembers: boolean;
  selectedBlockId: string | null;
  onSelectBlock: (blockId: string | null) => void;
}

export const UserSidebar = ({
  blocks,
  members,
  addMemberToBlock,
  removeMemberFromBlock,
  canManageMembers,
  selectedBlockId,
  onSelectBlock
}: UserSidebarProps) => {
  const [allUsers, setAllUsers] = useState<any[]>([]);
  const [searchQuery, setSearchQuery] = useState('');
  const [isLoading, setIsLoading] = useState(true);

  useEffect(() => {
    loadUsers();
  }, []);

  const loadUsers = async () => {
    setIsLoading(true);
    try {
      const response = await entityApi.profiles.list({ limit: 100 });
      if (response.data) {
        setAllUsers(response.data);
      }
    } catch (error) {
      console.error('[UserSidebar] Error loading users:', error);
    } finally {
      setIsLoading(false);
    }
  };

  const filteredUsers = allUsers.filter(user =>
    user.display_name?.toLowerCase().includes(searchQuery.toLowerCase()) ||
    user.email?.toLowerCase().includes(searchQuery.toLowerCase())
  );

  const isUserInBlock = (userId: string, blockId: string) => {
    return members.some(m => m.user_id === userId && m.block_id === blockId);
  };

  return (
    <div className="h-full flex flex-col">
      <div className="p-3 border-b">
        <h3 className="font-semibold text-sm mb-3">Usuários da Plataforma</h3>

        <div className="space-y-2">
          <div className="relative">
            <Search className="absolute left-2 top-1/2 -translate-y-1/2 w-3 h-3 text-muted-foreground" />
            <Input
              placeholder="Buscar usuários..."
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              className="pl-7 h-9 text-xs"
            />
          </div>

          <Select value={selectedBlockId || undefined} onValueChange={(value) => onSelectBlock(value || null)}>
            <SelectTrigger className="h-9">
              <SelectValue placeholder="Selecione um bloco" />
            </SelectTrigger>
            <SelectContent>
              {blocks.map(block => (
                <SelectItem key={block.id} value={block.id}>
                  {block.name}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
      </div>

      <ScrollArea className="flex-1">
        <div className="p-2 space-y-2">
          {isLoading ? (
            <div className="text-center py-4 text-muted-foreground text-xs">
              Carregando usuários...
            </div>
          ) : filteredUsers.length === 0 ? (
            <div className="text-center py-4 text-muted-foreground text-xs">
              Nenhum usuário encontrado
            </div>
          ) : (
            filteredUsers.map(user => (
              <div
                key={user.id}
                className="flex items-center gap-2 p-2 rounded-lg hover:bg-accent/50 transition-colors"
              >
                <img
                  src={user.foto_perfil || `https://api.dicebear.com/7.x/avataaars/svg?seed=${user.id}`}
                  alt={user.display_name || 'User'}
                  className="w-10 h-10 rounded-full"
                />
                <div className="flex-1 min-w-0">
                  <p className="font-medium text-xs truncate">
                    {user.display_name || 'Sem nome'}
                  </p>
                  <p className="text-[10px] text-muted-foreground truncate">
                    {user.email}
                  </p>
                </div>
                {selectedBlockId && canManageMembers && (
                  <Button
                    size="sm"
                    variant={isUserInBlock(user.id, selectedBlockId) ? 'destructive' : 'default'}
                    onClick={() =>
                      isUserInBlock(user.id, selectedBlockId)
                        ? removeMemberFromBlock(selectedBlockId, user.id)
                        : addMemberToBlock(selectedBlockId, user.id)
                    }
                    className="shrink-0 h-7 w-7 p-0"
                  >
                    {isUserInBlock(user.id, selectedBlockId) ? (
                      <UserMinus className="w-3 h-3" />
                    ) : (
                      <UserPlus className="w-3 h-3" />
                    )}
                  </Button>
                )}
              </div>
            ))
          )}
        </div>
      </ScrollArea>
    </div>
  );
};