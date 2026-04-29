import { useState, useMemo, useEffect } from "react";
import { useSecureAuth } from "@/hooks/useSecureAuth";
import { useQuery } from "@tanstack/react-query";
import { secureClient } from "@/lib/secureClient";
import { Link, useNavigate } from "react-router-dom";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { Input } from "@/components/ui/input";
import {
  Pagination,
  PaginationContent,
  PaginationItem,
  PaginationLink,
  PaginationNext,
  PaginationPrevious,
} from "@/components/ui/pagination";
import { FolderKanban, Calendar, Users, ArrowRight, Plus, Search, Lock } from "lucide-react";
import { format } from "date-fns";
import { ptBR } from "date-fns/locale";
import { PageBreadcrumb } from "@/components/PageBreadcrumb";
import { useSystemPermissions } from "@/hooks/useSystemPermissions";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";
import { toast } from "sonner";

const PAGE_SIZE = 12;

export default function MyProjects() {
  const { userId, user } = useSecureAuth();
  const { canCreateProject, canAccessMyProjects, loading: permissionsLoading } = useSystemPermissions();
  const navigate = useNavigate();
  const [search, setSearch] = useState("");
  const [currentPage, setCurrentPage] = useState(1);

  // Gate: redirect if no permission
  useEffect(() => {
    if (!permissionsLoading && !canAccessMyProjects) {
      toast("You don't have permission to access My Projects", { 
        description: "Contact your administrator for access." 
      });
      navigate("/");
    }
  }, [permissionsLoading, canAccessMyProjects, navigate]);

  const { data: projects, isLoading } = useQuery({
    queryKey: ['my-projects', userId],
    queryFn: async () => {
      if (!userId) return [];

      // 1) Coletar IDs de projetos onde o usuário é owner, PM/PO ou membro via project_roles
      const [ownerRes, pmRes, rolesRes, teamRes] = await Promise.all([
        secureClient.from('projects').select('id').eq('user_id', userId).execute(),
        secureClient.from('projects').select('id').eq('pm_po_id', userId).execute(),
        secureClient.from('project_roles').select('project_id').eq('user_id', userId).execute(),
        // Membros podem estar vinculados por email
        secureClient.from('project_team_members').select('project_id, email').execute(),
      ]);

      const projectIds = new Set<string>();
      (ownerRes.data || []).forEach((p: any) => p?.id && projectIds.add(p.id));
      (pmRes.data || []).forEach((p: any) => p?.id && projectIds.add(p.id));
      (rolesRes.data || []).forEach((r: any) => r?.project_id && projectIds.add(r.project_id));

      // Cruzar team members pelo email do usuário (se disponível)
      const userEmail = (userEmailRef as string | null)?.toLowerCase?.();
      if (userEmail) {
        (teamRes.data || []).forEach((m: any) => {
          if (m?.email?.toLowerCase?.() === userEmail && m?.project_id) {
            projectIds.add(m.project_id);
          }
        });
      }

      if (projectIds.size === 0) return [];

      const { data, error } = await secureClient
        .from('projects')
        .select(`
          id, nome, descricao, status, cliente, created_at, updated_at,
          progress_percentage,
          project_team_members ( id, nome, email )
        `)
        .in('id', Array.from(projectIds))
        .order('updated_at', { ascending: false })
        .execute();
      if (error) throw error;
      return data || [];
    },
    enabled: !!userId,
    staleTime: 2 * 60 * 1000, // Cache 2 min
  });

  // Filtro client-side + paginação
  const filtered = useMemo(() => {
    if (!projects) return [];
    if (!search.trim()) return projects;
    const q = search.toLowerCase();
    return projects.filter(p =>
      p.nome?.toLowerCase().includes(q) ||
      p.cliente?.toLowerCase().includes(q) ||
      p.descricao?.toLowerCase().includes(q)
    );
  }, [projects, search]);

  const totalPages = Math.max(1, Math.ceil(filtered.length / PAGE_SIZE));
  const paginated = useMemo(() => {
    const start = (currentPage - 1) * PAGE_SIZE;
    return filtered.slice(start, start + PAGE_SIZE);
  }, [filtered, currentPage]);

  const handleSearchChange = (value: string) => {
    setSearch(value);
    setCurrentPage(1);
  };

  const getStatusColor = (status: string) => {
    switch (status?.toLowerCase()) {
      case 'active': case 'ativo':
        return 'bg-green-500/10 text-green-600 border-green-500/20';
      case 'completed': case 'concluido':
        return 'bg-blue-500/10 text-blue-600 border-blue-500/20';
      case 'pending': case 'pendente':
        return 'bg-yellow-500/10 text-yellow-600 border-yellow-500/20';
      default:
        return 'bg-muted text-muted-foreground';
    }
  };

  return (
    <div className="container mx-auto py-8 px-4">
      <PageBreadcrumb items={[{ label: "My Projects" }]} />
      <div className="flex items-center justify-between mb-8 flex-wrap gap-4">
        <div>
          <h1 className="text-3xl font-bold tracking-tight">My Projects</h1>
          <p className="text-muted-foreground mt-1">
            Projects you own or are a team member of
          </p>
        </div>
        {canCreateProject ? (
          <Button asChild>
            <Link to="/projects/new">
              <Plus className="h-4 w-4 mr-2" /> New Project
            </Link>
          </Button>
        ) : (
          <Tooltip>
            <TooltipTrigger asChild>
              <Button variant="outline" disabled>
                <Lock className="h-4 w-4 mr-2" /> New Project
              </Button>
            </TooltipTrigger>
            <TooltipContent>You don't have permission to create projects</TooltipContent>
          </Tooltip>
        )}
      </div>

      {/* Search */}
      <div className="relative mb-6 max-w-sm">
        <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
        <Input
          placeholder="Search projects..."
          value={search}
          onChange={e => handleSearchChange(e.target.value)}
          className="pl-9 h-10"
        />
      </div>

      {isLoading ? (
        <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
          {[1, 2, 3, 4, 5, 6].map((i) => (
            <Card key={i}>
              <CardHeader><Skeleton className="h-6 w-3/4" /><Skeleton className="h-4 w-1/2 mt-2" /></CardHeader>
              <CardContent><Skeleton className="h-4 w-full" /><Skeleton className="h-4 w-2/3 mt-2" /></CardContent>
            </Card>
          ))}
        </div>
      ) : paginated.length > 0 ? (
        <>
          <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
            {paginated.map((project) => (
              <Card key={project.id} className="group hover:shadow-lg transition-all duration-200 hover:border-primary/50">
                <CardHeader className="pb-3">
                  <div className="flex items-start justify-between">
                    <div className="flex items-center gap-3">
                      <div className="p-2 rounded-lg bg-primary/10">
                        <FolderKanban className="h-5 w-5 text-primary" />
                      </div>
                      <div>
                        {project.cliente && (
                          <CardTitle className="text-lg line-clamp-1 text-primary font-bold">{project.cliente}</CardTitle>
                        )}
                        <p className="text-sm text-muted-foreground line-clamp-1">{project.nome}</p>
                      </div>
                    </div>
                    <Badge variant="outline" className={getStatusColor(project.status)}>{project.status || 'Draft'}</Badge>
                  </div>
                </CardHeader>
                <CardContent className="space-y-4">
                  {project.descricao && (
                    <p className="text-sm text-muted-foreground line-clamp-2">{project.descricao}</p>
                  )}

                  {/* Progress bar */}
                  {project.progress_percentage != null && project.progress_percentage > 0 && (
                    <div className="space-y-1">
                      <div className="flex justify-between text-xs text-muted-foreground">
                        <span>Progress</span>
                        <span>{Math.round(project.progress_percentage)}%</span>
                      </div>
                      <div className="h-1.5 bg-muted rounded-full overflow-hidden">
                        <div className="h-full bg-primary rounded-full transition-all" style={{ width: `${project.progress_percentage}%` }} />
                      </div>
                    </div>
                  )}

                  <div className="flex items-center gap-4 text-xs text-muted-foreground">
                    <div className="flex items-center gap-1">
                      <Calendar className="h-3.5 w-3.5" />
                      <span>{format(new Date(project.updated_at), "dd MMM yyyy", { locale: ptBR })}</span>
                    </div>
                    {project.project_team_members && project.project_team_members.length > 0 && (
                      <div className="flex items-center gap-1">
                        <Users className="h-3.5 w-3.5" />
                        <span>{project.project_team_members.length} members</span>
                      </div>
                    )}
                  </div>

                  <Button variant="ghost" className="w-full justify-between group-hover:bg-primary/5" asChild>
                    <Link to={`/projects/${project.id}`}>
                      View Project
                      <ArrowRight className="h-4 w-4 transition-transform group-hover:translate-x-1" />
                    </Link>
                  </Button>
                </CardContent>
              </Card>
            ))}
          </div>

          {/* Pagination */}
          {totalPages > 1 && (
            <div className="mt-6">
              <Pagination>
                <PaginationContent>
                  <PaginationItem>
                    <PaginationPrevious
                      onClick={() => setCurrentPage(p => Math.max(1, p - 1))}
                      className={currentPage === 1 ? "pointer-events-none opacity-50" : "cursor-pointer"}
                    />
                  </PaginationItem>
                  {Array.from({ length: Math.min(totalPages, 5) }, (_, i) => {
                    const page = totalPages <= 5 ? i + 1 : Math.max(1, Math.min(currentPage - 2 + i, totalPages));
                    return (
                      <PaginationItem key={page}>
                        <PaginationLink isActive={page === currentPage} onClick={() => setCurrentPage(page)} className="cursor-pointer">
                          {page}
                        </PaginationLink>
                      </PaginationItem>
                    );
                  })}
                  <PaginationItem>
                    <PaginationNext
                      onClick={() => setCurrentPage(p => Math.min(totalPages, p + 1))}
                      className={currentPage === totalPages ? "pointer-events-none opacity-50" : "cursor-pointer"}
                    />
                  </PaginationItem>
                </PaginationContent>
              </Pagination>
            </div>
          )}
        </>
      ) : (
        <Card className="text-center py-12">
          <CardContent>
            <FolderKanban className="h-12 w-12 text-muted-foreground mx-auto mb-4" />
            <h3 className="text-lg font-semibold mb-2">{search ? "No projects found" : "No projects yet"}</h3>
            <p className="text-muted-foreground mb-4">
              {search ? "Try a different search term." : "You don't have any projects yet. Create your first project to get started."}
            </p>
            {!search && canCreateProject && (
              <Button asChild>
                <Link to="/projects/new"><Plus className="h-4 w-4 mr-2" /> Create Project</Link>
              </Button>
            )}
          </CardContent>
        </Card>
      )}
    </div>
  );
}
