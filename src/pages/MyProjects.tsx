import { useSecureAuth } from "@/hooks/useSecureAuth";
import { useQuery } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { Link } from "react-router-dom";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { FolderKanban, Calendar, Users, ArrowRight, Plus } from "lucide-react";
import { format } from "date-fns";
import { ptBR } from "date-fns/locale";
import { PageBreadcrumb } from "@/components/PageBreadcrumb";

export default function MyProjects() {
  const { userId, userProfile } = useSecureAuth();

  const { data: projects, isLoading } = useQuery({
    queryKey: ['my-projects', userId],
    queryFn: async () => {
      if (!userId) return [];
      
      // Get projects where user is the owner
      const { data: ownedProjects, error: ownedError } = await supabase
        .from('projects')
        .select(`
          id,
          nome,
          descricao,
          status,
          cliente,
          created_at,
          updated_at,
          project_team_members (
            id,
            nome,
            email
          )
        `)
        .eq('user_id', userId)
        .order('updated_at', { ascending: false });

      if (ownedError) throw ownedError;

      // Get projects where user is a team member
      const userEmail = userProfile?.email;
      if (!userEmail) return ownedProjects || [];

      const { data: memberProjects, error: memberError } = await supabase
        .from('project_team_members')
        .select(`
          project_id,
          projects (
            id,
            nome,
            descricao,
            status,
            cliente,
            created_at,
            updated_at,
            project_team_members (
              id,
              nome,
              email
            )
          )
        `)
        .eq('email', userEmail);

      if (memberError) throw memberError;

      // Combine and deduplicate projects
      const memberProjectsFlat = memberProjects
        ?.map(m => m.projects)
        .filter(Boolean) || [];
      
      const allProjects = [...(ownedProjects || [])];
      memberProjectsFlat.forEach(project => {
        if (project && !allProjects.find(p => p.id === project.id)) {
          allProjects.push(project);
        }
      });

      return allProjects;
    },
    enabled: !!userId,
  });

  const getStatusColor = (status: string) => {
    switch (status?.toLowerCase()) {
      case 'active':
      case 'ativo':
        return 'bg-green-500/10 text-green-600 border-green-500/20';
      case 'completed':
      case 'concluido':
        return 'bg-blue-500/10 text-blue-600 border-blue-500/20';
      case 'pending':
      case 'pendente':
        return 'bg-yellow-500/10 text-yellow-600 border-yellow-500/20';
      default:
        return 'bg-muted text-muted-foreground';
    }
  };

  return (
    <div className="container mx-auto py-8 px-4">
      <PageBreadcrumb items={[{ label: "My Projects" }]} />
      <div className="flex items-center justify-between mb-8">
        <div>
          <h1 className="text-3xl font-bold tracking-tight">My Projects</h1>
          <p className="text-muted-foreground mt-1">
            Projects you own or are a team member of
          </p>
        </div>
        <Button asChild>
          <Link to="/projects/new">
            <Plus className="h-4 w-4 mr-2" />
            New Project
          </Link>
        </Button>
      </div>

      {isLoading ? (
        <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
          {[1, 2, 3, 4, 5, 6].map((i) => (
            <Card key={i}>
              <CardHeader>
                <Skeleton className="h-6 w-3/4" />
                <Skeleton className="h-4 w-1/2 mt-2" />
              </CardHeader>
              <CardContent>
                <Skeleton className="h-4 w-full" />
                <Skeleton className="h-4 w-2/3 mt-2" />
              </CardContent>
            </Card>
          ))}
        </div>
      ) : projects && projects.length > 0 ? (
        <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
          {projects.map((project) => (
            <Card 
              key={project.id} 
              className="group hover:shadow-lg transition-all duration-200 hover:border-primary/50"
            >
              <CardHeader className="pb-3">
                <div className="flex items-start justify-between">
                  <div className="flex items-center gap-3">
                    <div className="p-2 rounded-lg bg-primary/10">
                      <FolderKanban className="h-5 w-5 text-primary" />
                    </div>
                    <div>
                      {project.cliente && (
                        <CardTitle className="text-lg line-clamp-1 text-primary font-bold">
                          {project.cliente}
                        </CardTitle>
                      )}
                      <p className="text-sm text-muted-foreground line-clamp-1">
                        {project.nome}
                      </p>
                    </div>
                  </div>
                  <Badge variant="outline" className={getStatusColor(project.status)}>
                    {project.status || 'Draft'}
                  </Badge>
                </div>
              </CardHeader>
              <CardContent className="space-y-4">
                {project.descricao && (
                  <p className="text-sm text-muted-foreground line-clamp-2">
                    {project.descricao}
                  </p>
                )}
                
                <div className="flex items-center gap-4 text-xs text-muted-foreground">
                  <div className="flex items-center gap-1">
                    <Calendar className="h-3.5 w-3.5" />
                    <span>
                      {format(new Date(project.updated_at), "dd MMM yyyy", { locale: ptBR })}
                    </span>
                  </div>
                  {project.project_team_members && project.project_team_members.length > 0 && (
                    <div className="flex items-center gap-1">
                      <Users className="h-3.5 w-3.5" />
                      <span>{project.project_team_members.length} members</span>
                    </div>
                  )}
                </div>

                <Button 
                  variant="ghost" 
                  className="w-full justify-between group-hover:bg-primary/5"
                  asChild
                >
                  <Link to={`/projects/${project.id}`}>
                    View Project
                    <ArrowRight className="h-4 w-4 transition-transform group-hover:translate-x-1" />
                  </Link>
                </Button>
              </CardContent>
            </Card>
          ))}
        </div>
      ) : (
        <Card className="text-center py-12">
          <CardContent>
            <FolderKanban className="h-12 w-12 text-muted-foreground mx-auto mb-4" />
            <h3 className="text-lg font-semibold mb-2">No projects yet</h3>
            <p className="text-muted-foreground mb-4">
              You don't have any projects yet. Create your first project to get started.
            </p>
            <Button asChild>
              <Link to="/projects/new">
                <Plus className="h-4 w-4 mr-2" />
                Create Project
              </Link>
            </Button>
          </CardContent>
        </Card>
      )}
    </div>
  );
}
