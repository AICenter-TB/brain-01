import { useState } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { entityApi, TokenManager, SUPABASE_FUNCTIONS_URL } from '@/lib/secureClient';
import { toast } from 'sonner';
import { Input } from '@/components/ui/input';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Avatar, AvatarImage, AvatarFallback } from '@/components/ui/avatar';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
  AlertDialogTrigger,
} from '@/components/ui/alert-dialog';
import { Trash2, Search, ChevronLeft, ChevronRight, Users } from 'lucide-react';
import {
  Tooltip,
  TooltipContent,
  TooltipProvider,
  TooltipTrigger,
} from '@/components/ui/tooltip';

interface TeamMember {
  id: string;
  nome: string;
  email: string;
  cargo: string;
  papel: string;
  foto_perfil?: string | null;
}

interface AdminProject {
  id: string;
  nome: string;
  cliente: string | null;
  status: string;
  tipo_projeto: string | null;
  created_at: string;
  user_id: string;
  pm_po_id: string | null;
  owner_profile: { display_name: string | null; email: string | null; foto_perfil: string | null } | null;
  pm_po_profile: { display_name: string | null; email: string | null; foto_perfil: string | null } | null;
  project_team_members: TeamMember[];
}

const statusColors: Record<string, string> = {
  draft: 'bg-muted text-muted-foreground',
  active: 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-400',
  completed: 'bg-blue-500/15 text-blue-700 dark:text-blue-400',
  archived: 'bg-orange-500/15 text-orange-700 dark:text-orange-400',
};

export function ProjectsManagement() {
  const queryClient = useQueryClient();
  const [searchTerm, setSearchTerm] = useState('');
  const [page, setPage] = useState(1);
  const limit = 15;

  const { data, isLoading, error } = useQuery({
    queryKey: ['admin-projects', page, searchTerm],
    queryFn: async () => {
      // entityApi.call retorna { data, error } onde data é o payload
      // Para listar_admin, o backend retorna { success, data: [...], pagination: {...} }
      // mas createSuccessResponse espalha o objeto, e entityApi.call extrai result.data (o array)
      // Precisamos acessar a resposta raw para obter a paginação
      const tokens = TokenManager.getTokens();
      if (!tokens) throw new Error('Not authenticated');
      
      const response = await fetch(
        `${SUPABASE_FUNCTIONS_URL}/projects-api`,
        {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            'x-opaque-token': tokens.opaqueToken,
            'x-csrf-token': tokens.csrfToken,
          },
          body: JSON.stringify({ action: 'listar_admin', page, limit, busca: searchTerm || undefined }),
        }
      );
      
      const result = await response.json();
      if (!result.success) throw new Error(result.error || 'Failed to load projects');
      
      return {
        data: (result.data || []) as AdminProject[],
        pagination: result.pagination || { page: 1, limit, total: 0, totalPages: 1 },
      };
    },
  });

  const deleteMutation = useMutation({
    mutationFn: async (projectId: string) => {
      const { error } = await entityApi.projects.deleteAdmin(projectId);
      if (error) throw new Error(error.message);
    },
    onSuccess: () => {
      toast.success('Project deleted successfully');
      queryClient.invalidateQueries({ queryKey: ['admin-projects'] });
    },
    onError: (err) => {
      toast.error(`Failed to delete project: ${err.message}`);
    },
  });

  const projects = data?.data || [];
  const pagination = data?.pagination || { page: 1, limit, total: 0, totalPages: 1 };

  const getInitials = (name: string | null | undefined) => {
    if (!name) return '?';
    return name.split(' ').map(n => n[0]).join('').toUpperCase().slice(0, 2);
  };

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-3xl font-bold">Projects</h1>
          <p className="text-muted-foreground">
            Manage all projects — {pagination.total} total
          </p>
        </div>
      </div>

      <div className="flex items-center gap-4">
        <div className="relative max-w-sm flex-1">
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
          <Input
            placeholder="Search projects..."
            value={searchTerm}
            onChange={(e) => {
              setSearchTerm(e.target.value);
              setPage(1);
            }}
            className="pl-9"
          />
        </div>
      </div>

      <Card>
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>Project</TableHead>
              <TableHead>Client</TableHead>
              <TableHead>Status</TableHead>
              <TableHead>Owner</TableHead>
              <TableHead>Team</TableHead>
              <TableHead>Created</TableHead>
              <TableHead className="w-[60px]">Actions</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {isLoading ? (
              <TableRow>
                <TableCell colSpan={7} className="text-center py-8">
                  <div className="flex items-center justify-center gap-2 text-muted-foreground">
                    <div className="h-4 w-4 animate-spin rounded-full border-2 border-primary border-t-transparent" />
                    Loading...
                  </div>
                </TableCell>
              </TableRow>
            ) : error ? (
              <TableRow>
                <TableCell colSpan={7} className="text-center py-8 text-destructive">
                  Error: {(error as any)?.message}
                </TableCell>
              </TableRow>
            ) : projects.length === 0 ? (
              <TableRow>
                <TableCell colSpan={7} className="text-center py-8 text-muted-foreground">
                  No projects found
                </TableCell>
              </TableRow>
            ) : (
              projects.map((project) => (
                <TableRow key={project.id}>
                  <TableCell>
                    <div className="min-w-0">
                      <div className="font-medium truncate max-w-[200px]">{project.nome}</div>
                      {project.tipo_projeto && (
                        <div className="text-xs text-muted-foreground truncate">{project.tipo_projeto}</div>
                      )}
                    </div>
                  </TableCell>
                  <TableCell>
                    <span className="text-sm truncate max-w-[120px] block">
                      {project.cliente || '—'}
                    </span>
                  </TableCell>
                  <TableCell>
                    <Badge className={`${statusColors[project.status] || 'bg-muted text-muted-foreground'} border-0 text-xs`}>
                      {project.status}
                    </Badge>
                  </TableCell>
                  <TableCell>
                    {project.owner_profile ? (
                      <div className="flex items-center gap-2">
                        <Avatar className="h-7 w-7 border border-border">
                          <AvatarImage src={project.owner_profile.foto_perfil || undefined} />
                          <AvatarFallback className="text-[10px] bg-muted">
                            {getInitials(project.owner_profile.display_name)}
                          </AvatarFallback>
                        </Avatar>
                        <span className="text-sm truncate max-w-[100px]">
                          {project.owner_profile.display_name || project.owner_profile.email}
                        </span>
                      </div>
                    ) : (
                      <span className="text-sm text-muted-foreground">—</span>
                    )}
                  </TableCell>
                  <TableCell>
                    <TooltipProvider>
                      <div className="flex items-center gap-1">
                        <div className="flex -space-x-2">
                          {project.project_team_members.slice(0, 4).map((member) => (
                            <Tooltip key={member.id}>
                              <TooltipTrigger asChild>
                                <Avatar className="h-7 w-7 border-2 border-background">
                                  <AvatarImage src={member.foto_perfil || undefined} />
                                  <AvatarFallback className="text-[10px] bg-muted">
                                    {getInitials(member.nome)}
                                  </AvatarFallback>
                                </Avatar>
                              </TooltipTrigger>
                              <TooltipContent>
                                <p className="font-medium">{member.nome}</p>
                                <p className="text-xs text-muted-foreground">{member.papel} • {member.cargo}</p>
                              </TooltipContent>
                            </Tooltip>
                          ))}
                        </div>
                        {project.project_team_members.length > 4 && (
                          <span className="text-xs text-muted-foreground ml-1">
                            +{project.project_team_members.length - 4}
                          </span>
                        )}
                        {project.project_team_members.length === 0 && (
                          <span className="text-xs text-muted-foreground flex items-center gap-1">
                            <Users className="h-3 w-3" /> 0
                          </span>
                        )}
                      </div>
                    </TooltipProvider>
                  </TableCell>
                  <TableCell>
                    <span className="text-sm text-muted-foreground">
                      {(() => {
                        const d = project.created_at ? new Date(project.created_at) : null;
                        return d && !Number.isNaN(d.getTime()) ? d.toLocaleDateString() : '—';
                      })()}
                    </span>
                  </TableCell>
                  <TableCell>
                    <AlertDialog>
                      <AlertDialogTrigger asChild>
                        <Button variant="ghost" size="icon" className="text-destructive hover:text-destructive">
                          <Trash2 className="h-4 w-4" />
                        </Button>
                      </AlertDialogTrigger>
                      <AlertDialogContent>
                        <AlertDialogHeader>
                          <AlertDialogTitle>Delete Project</AlertDialogTitle>
                          <AlertDialogDescription>
                            Are you sure you want to permanently delete the project <strong>"{project.nome}"</strong>?
                            This action cannot be undone and will remove all associated data (stages, tasks, documents, etc.).
                          </AlertDialogDescription>
                        </AlertDialogHeader>
                        <AlertDialogFooter>
                          <AlertDialogCancel>Cancel</AlertDialogCancel>
                          <AlertDialogAction
                            onClick={() => deleteMutation.mutate(project.id)}
                            className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
                          >
                            Delete
                          </AlertDialogAction>
                        </AlertDialogFooter>
                      </AlertDialogContent>
                    </AlertDialog>
                  </TableCell>
                </TableRow>
              ))
            )}
          </TableBody>
        </Table>
      </Card>

      {/* Pagination */}
      {pagination.totalPages > 1 && (
        <div className="flex items-center justify-between">
          <span className="text-sm text-muted-foreground">
            Page {pagination.page} of {pagination.totalPages}
          </span>
          <div className="flex items-center gap-2">
            <Button
              variant="outline"
              size="sm"
              onClick={() => setPage((p) => Math.max(1, p - 1))}
              disabled={page <= 1}
            >
              <ChevronLeft className="h-4 w-4" />
              Previous
            </Button>
            <Button
              variant="outline"
              size="sm"
              onClick={() => setPage((p) => Math.min(pagination.totalPages, p + 1))}
              disabled={page >= pagination.totalPages}
            >
              Next
              <ChevronRight className="h-4 w-4" />
            </Button>
          </div>
        </div>
      )}
    </div>
  );
}
