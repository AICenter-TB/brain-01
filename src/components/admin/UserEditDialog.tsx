import { useState, useEffect } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { supabase } from '@/integrations/supabase/client';
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Badge } from '@/components/ui/badge';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { X } from 'lucide-react';
import { useToast } from '@/hooks/use-toast';
import UserTypeSelect from '@/components/admin/UserTypeSelect';
import { UserType } from '@/lib/types/userTypes';

interface User {
  id: string;
  email: string;
  display_name: string | null;
  user_type: UserType;
  created_at: string;
  roles: Array<{ role: string }>;
  project_roles: Array<{ 
    project_id: string; 
    role: string; 
    project: { nome: string } 
  }>;
}

interface UserEditDialogProps {
  user: User;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onSuccess: () => void;
}

export default function UserEditDialog({ user, open, onOpenChange, onSuccess }: UserEditDialogProps) {
  const [displayName, setDisplayName] = useState(user.display_name || '');
  const [userType, setUserType] = useState<UserType>(user.user_type || 'agent_user');
  const [selectedProjectId, setSelectedProjectId] = useState<string>('');
  const [selectedRole, setSelectedRole] = useState<string>('');
  const { toast } = useToast();
  const queryClient = useQueryClient();

  const { data: projects } = useQuery({
    queryKey: ['projects-for-assignment'],
    queryFn: async () => {
      const { data, error } = await supabase
        .from('projects')
        .select('id, nome')
        .order('nome');

      if (error) throw error;
      return data;
    }
  });

  const updateUserMutation = useMutation({
    mutationFn: async ({ userId, displayName, userType }: { 
      userId: string; 
      displayName: string; 
      userType: UserType;
    }) => {
      const { error } = await supabase
        .from('profiles')
        .update({ 
          display_name: displayName,
          user_type: userType 
        })
        .eq('id', userId);

      if (error) throw error;
    },
    onSuccess: () => {
      toast({
        title: "Success",
        description: "User updated successfully"
      });
      onSuccess();
    },
    onError: () => {
      toast({
        title: "Error",
        description: "Failed to update user",
        variant: "destructive"
      });
    }
  });

  const assignProjectRoleMutation = useMutation({
    mutationFn: async ({ userId, projectId, role }: { userId: string; projectId: string; role: string }) => {
      const { error } = await supabase
        .from('project_roles')
        .insert({ 
          user_id: userId, 
          project_id: projectId, 
          role: role as any 
        });

      if (error) throw error;
    },
    onSuccess: () => {
      toast({
        title: "Success",
        description: "Project role assigned successfully"
      });
      setSelectedProjectId('');
      setSelectedRole('');
      queryClient.invalidateQueries({ queryKey: ['admin-users'] });
    },
    onError: () => {
      toast({
        title: "Error",
        description: "Failed to assign project role",
        variant: "destructive"
      });
    }
  });

  const removeProjectRoleMutation = useMutation({
    mutationFn: async ({ userId, projectId }: { userId: string; projectId: string }) => {
      const { error } = await supabase
        .from('project_roles')
        .delete()
        .eq('user_id', userId)
        .eq('project_id', projectId);

      if (error) throw error;
    },
    onSuccess: () => {
      toast({
        title: "Success",
        description: "Project role removed successfully"
      });
      queryClient.invalidateQueries({ queryKey: ['admin-users'] });
    },
    onError: () => {
      toast({
        title: "Error",
        description: "Failed to remove project role",
        variant: "destructive"
      });
    }
  });

  const handleSaveUser = () => {
    updateUserMutation.mutate({ 
      userId: user.id, 
      displayName,
      userType 
    });
  };

  const handleAssignRole = () => {
    if (selectedProjectId && selectedRole) {
      assignProjectRoleMutation.mutate({
        userId: user.id,
        projectId: selectedProjectId,
        role: selectedRole
      });
    }
  };

  const handleRemoveRole = (projectId: string) => {
    removeProjectRoleMutation.mutate({ userId: user.id, projectId });
  };

  const projectRoles = ['owner', 'manager', 'member', 'viewer', 'guest'];

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-2xl">
        <DialogHeader>
          <DialogTitle>Edit User: {user.email}</DialogTitle>
        </DialogHeader>

        <div className="space-y-6">
          {/* Basic Info */}
          <div className="space-y-4">
            <div>
              <Label htmlFor="displayName">Display Name</Label>
              <Input
                id="displayName"
                value={displayName}
                onChange={(e) => setDisplayName(e.target.value)}
                placeholder="Enter display name"
              />
            </div>
            <div>
              <Label>Email</Label>
              <Input value={user.email} disabled />
            </div>
            <UserTypeSelect 
              value={userType}
              onValueChange={setUserType}
            />
            <div>
              <Label>System Role</Label>
              <div className="flex gap-2">
                {user.roles?.map((role, index) => (
                  <Badge key={index} variant="secondary">
                    {role.role}
                  </Badge>
                ))}
              </div>
            </div>
            <Button onClick={handleSaveUser} disabled={updateUserMutation.isPending}>
              {updateUserMutation.isPending ? 'Saving...' : 'Save Changes'}
            </Button>
          </div>

          {/* Project Permissions */}
          <Card>
            <CardHeader>
              <CardTitle>Project Permissions</CardTitle>
            </CardHeader>
            <CardContent className="space-y-4">
              {/* Current Project Roles */}
              <div>
                <Label>Current Project Roles</Label>
                <div className="space-y-2 mt-2">
                  {user.project_roles?.map((projectRole, index) => (
                    <div key={index} className="flex items-center justify-between p-2 border rounded">
                      <div>
                        <span className="font-medium">{projectRole.project?.nome}</span>
                        <Badge variant="outline" className="ml-2">
                          {projectRole.role}
                        </Badge>
                      </div>
                      <Button
                        variant="outline"
                        size="sm"
                        onClick={() => handleRemoveRole(projectRole.project_id)}
                      >
                        <X className="h-4 w-4" />
                      </Button>
                    </div>
                  ))}
                  {(!user.project_roles || user.project_roles.length === 0) && (
                    <p className="text-muted-foreground text-sm">No project roles assigned</p>
                  )}
                </div>
              </div>

              {/* Assign New Role */}
              <div className="space-y-2">
                <Label>Assign New Project Role</Label>
                <div className="flex gap-2">
                  <Select value={selectedProjectId} onValueChange={setSelectedProjectId}>
                    <SelectTrigger className="flex-1">
                      <SelectValue placeholder="Select project" />
                    </SelectTrigger>
                    <SelectContent>
                      {projects?.map((project) => (
                        <SelectItem key={project.id} value={project.id}>
                          {project.nome}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                  <Select value={selectedRole} onValueChange={setSelectedRole}>
                    <SelectTrigger className="flex-1">
                      <SelectValue placeholder="Select role" />
                    </SelectTrigger>
                    <SelectContent>
                      {projectRoles.map((role) => (
                        <SelectItem key={role} value={role}>
                          {role}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                  <Button 
                    onClick={handleAssignRole}
                    disabled={!selectedProjectId || !selectedRole || assignProjectRoleMutation.isPending}
                  >
                    {assignProjectRoleMutation.isPending ? 'Assigning...' : 'Assign'}
                  </Button>
                </div>
              </div>
            </CardContent>
          </Card>
        </div>
      </DialogContent>
    </Dialog>
  );
}