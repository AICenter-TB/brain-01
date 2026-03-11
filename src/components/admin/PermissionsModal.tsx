import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { supabase } from '@/integrations/supabase/client';
import { Avatar, AvatarImage, AvatarFallback } from '@/components/ui/avatar';
import { Switch } from '@/components/ui/switch';
import { Input } from '@/components/ui/input';
import { Dialog, DialogContent, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Search, Users } from 'lucide-react';
import { PERMISSION_GROUPS, UserRole } from '@/lib/types/permissions';
import {
  useAllPermissionOverrides,
  useTogglePermissionOverride,
  getEffectiveGroups,
} from '@/hooks/usePermissionOverrides';
import { useToast } from '@/hooks/use-toast';

interface UserRow {
  id: string;
  email: string;
  display_name: string | null;
  user_role: UserRole;
  foto_perfil?: string | null;
}

interface PermissionsModalProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
}

export default function PermissionsModal({ open, onOpenChange }: PermissionsModalProps) {
  const [search, setSearch] = useState('');
  const { toast } = useToast();

  const { data: users = [] } = useQuery({
    queryKey: ['admin-users'],
    queryFn: async () => {
      const { data, error } = await supabase
        .from('profiles')
        .select('id, email, display_name, user_role, foto_perfil')
        .order('display_name', { ascending: true });
      if (error) throw error;
      return (data || []).map(u => ({ ...u, user_role: u.user_role || 'especialista' })) as UserRow[];
    },
    enabled: open,
  });

  const { data: allOverrides = {} } = useAllPermissionOverrides();
  const toggleMutation = useTogglePermissionOverride();

  const filtered = users.filter(u =>
    u.email?.toLowerCase().includes(search.toLowerCase()) ||
    u.display_name?.toLowerCase().includes(search.toLowerCase())
  );

  const handleToggle = (userId: string, groupKey: string, currentValue: boolean) => {
    toggleMutation.mutate(
      { userId, permissionGroup: groupKey, enabled: !currentValue },
      {
        onError: (err: any) => {
          toast({ title: 'Erro', description: err.message || 'Falha ao alterar permissão', variant: 'destructive' });
        },
      }
    );
  };

  const getInitials = (name: string | null, email: string | null) =>
    (name || email || '?').split(' ').map(n => n[0]).join('').toUpperCase().slice(0, 2);

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-[95vw] xl:max-w-[1300px] max-h-[90vh] overflow-hidden p-0">
        <DialogHeader className="px-6 pt-6 pb-3">
          <DialogTitle className="flex items-center gap-2 text-lg">
            <Users className="h-5 w-5" />
            Permissions Management
          </DialogTitle>
          <div className="flex items-center gap-2 pt-2">
            <Search className="h-4 w-4 text-muted-foreground" />
            <Input
              placeholder="Search users..."
              value={search}
              onChange={e => setSearch(e.target.value)}
              className="max-w-xs h-8 text-sm"
            />
          </div>
        </DialogHeader>

        <div className="overflow-auto px-2 pb-4" style={{ maxHeight: 'calc(90vh - 130px)' }}>
          <table className="w-full text-sm">
            <thead className="sticky top-0 z-10 bg-muted/80 backdrop-blur-sm">
              <tr className="border-b">
                <th className="text-left py-2.5 px-3 font-medium text-muted-foreground min-w-[200px]">
                  <div className="flex items-center gap-1.5">
                    <Users className="h-3.5 w-3.5" />
                    Admin Users
                  </div>
                </th>
                <th className="text-left py-2.5 px-3 font-medium text-muted-foreground min-w-[160px]">E-mail</th>
                {PERMISSION_GROUPS.map(g => (
                  <th key={g.key} className="text-center py-2.5 px-2 font-medium text-muted-foreground min-w-[90px] text-xs whitespace-nowrap">
                    {g.label}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {filtered.map(user => {
                const overrides = allOverrides[user.id] || {};
                const effective = getEffectiveGroups(user.user_role, overrides);

                return (
                  <tr key={user.id} className="border-b border-border/40 hover:bg-muted/30 transition-colors">
                    <td className="py-2.5 px-3">
                      <div className="flex items-center gap-2.5">
                        <Avatar className="h-7 w-7 border border-border shrink-0">
                          <AvatarImage src={user.foto_perfil || undefined} alt={user.display_name || ''} />
                          <AvatarFallback className="text-[10px] font-bold bg-muted text-muted-foreground">
                            {getInitials(user.display_name, user.email)}
                          </AvatarFallback>
                        </Avatar>
                        <span className="font-medium text-sm truncate max-w-[140px]">
                          {user.display_name || 'No name'}
                        </span>
                      </div>
                    </td>
                    <td className="py-2.5 px-3">
                      <span className="text-xs text-muted-foreground truncate block max-w-[160px]">
                        {user.email}
                      </span>
                    </td>
                    {PERMISSION_GROUPS.map(g => {
                      const isOn = effective[g.key] ?? false;
                      return (
                        <td key={g.key} className="text-center py-2.5 px-2">
                          <Switch
                            checked={isOn}
                            onCheckedChange={() => handleToggle(user.id, g.key, isOn)}
                            disabled={toggleMutation.isPending}
                            className="data-[state=checked]:bg-emerald-500 data-[state=unchecked]:bg-destructive/60 scale-90"
                          />
                        </td>
                      );
                    })}
                  </tr>
                );
              })}
              {filtered.length === 0 && (
                <tr>
                  <td colSpan={2 + PERMISSION_GROUPS.length} className="text-center py-8 text-muted-foreground">
                    No users found
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </DialogContent>
    </Dialog>
  );
}
