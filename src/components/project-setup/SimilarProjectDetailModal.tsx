import { useState, useEffect } from "react";
import {
  Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription
} from "@/components/ui/dialog";
import { Badge } from "@/components/ui/badge";
import { Separator } from "@/components/ui/separator";
import { Skeleton } from "@/components/ui/skeleton";
import { ScrollArea } from "@/components/ui/scroll-area";
import { supabase } from "@/integrations/supabase/client";
import {
  Package, Bot, Users, Calendar, Layers
} from "lucide-react";

interface Props {
  projectId: string | null;
  open: boolean;
  onOpenChange: (open: boolean) => void;
}

interface ProjectDetail {
  id: string;
  name: string;
  description: string;
  client_name: string;
  sector_name: string;
  status: string;
  progress_percentage: number;
  created_at: string;
  deliverables: Array<{
    id: string;
    name: string;
    status: string;
    completion_percentage: number;
    tasks: Array<{
      id: string;
      name: string;
      status: string;
      assignee_name: string | null;
    }>;
  }>;
  team: Array<{
    name: string;
    email: string;
    role: string;
  }>;
  methodologies: string[];
}

const SimilarProjectDetailModal = ({ projectId, open, onOpenChange }: Props) => {
  const [detail, setDetail] = useState<ProjectDetail | null>(null);
  const [isLoading, setIsLoading] = useState(false);

  useEffect(() => {
    if (!projectId || !open) return;
    fetchProjectDetail(projectId);
  }, [projectId, open]);

  const fetchProjectDetail = async (id: string) => {
    setIsLoading(true);
    try {
      // Fetch project basic info
      const { data: project } = await supabase
        .from('projects')
        .select('id, nome, descricao, cliente, tipo_projeto, status, progress_percentage, created_at')
        .eq('id', id)
        .single();

      if (!project) return;

      // Fetch deliverables with tasks
      const { data: deliverables } = await supabase
        .from('project_deliverables')
        .select('id, name, status, completion_percentage')
        .eq('project_id', id)
        .order('order');

      const deliverablesWithTasks = await Promise.all(
        (deliverables || []).map(async (d) => {
          const { data: tasks } = await supabase
            .from('project_tasks')
            .select('id, name, status, assignee_id')
            .eq('deliverable_id', d.id)
            .order('order');

          return {
            ...d,
            tasks: (tasks || []).map(t => ({
              id: t.id,
              name: t.name,
              status: t.status,
              assignee_name: null,
            })),
          };
        })
      );

      // Fetch team members
      const { data: teamMembers } = await supabase
        .from('project_team_members')
        .select('nome, email, papel')
        .eq('project_id', id);

      // Fetch methodologies
      const { data: methLinks } = await supabase
        .from('project_methodologies')
        .select('methodology_id')
        .eq('project_id', id);

      let methNames: string[] = [];
      if (methLinks && methLinks.length > 0) {
        const { data: meths } = await supabase
          .from('methodologies')
          .select('name')
          .in('id', methLinks.map(m => m.methodology_id));
        methNames = (meths || []).map(m => m.name);
      }

      setDetail({
        id: project.id,
        name: project.nome,
        description: project.descricao || '',
        client_name: project.cliente || '',
        sector_name: project.tipo_projeto || '',
        status: project.status || 'draft',
        progress_percentage: Number(project.progress_percentage) || 0,
        created_at: project.created_at,
        deliverables: deliverablesWithTasks,
        team: (teamMembers || []).map(m => ({ name: m.nome, email: m.email, role: m.papel })),
        methodologies: methNames,
      });
    } catch (err) {
      console.error('Error fetching project detail:', err);
    } finally {
      setIsLoading(false);
    }
  };

  const statusColor = (status: string) => {
    switch (status) {
      case 'completed': return 'bg-green-500/10 text-green-700 dark:text-green-400';
      case 'in_progress': return 'bg-blue-500/10 text-blue-700 dark:text-blue-400';
      default: return 'bg-muted text-muted-foreground';
    }
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-2xl max-h-[80vh] p-0">
        <DialogHeader className="p-6 pb-0">
          <DialogTitle className="text-lg">
            {isLoading ? <Skeleton className="h-6 w-48" /> : detail?.name || 'Project Details'}
          </DialogTitle>
          <DialogDescription>
            Reference project — read only
          </DialogDescription>
        </DialogHeader>

        <ScrollArea className="max-h-[60vh] px-6 pb-6">
          {isLoading ? (
            <div className="space-y-4 py-4">
              <Skeleton className="h-16 w-full" />
              <Skeleton className="h-32 w-full" />
              <Skeleton className="h-24 w-full" />
            </div>
          ) : detail ? (
            <div className="space-y-5 py-4">
              {/* Overview */}
              <div className="space-y-2">
                <div className="flex flex-wrap gap-2">
                  {detail.client_name && (
                    <Badge variant="outline" className="text-xs">{detail.client_name}</Badge>
                  )}
                  {detail.sector_name && (
                    <Badge variant="secondary" className="text-xs">{detail.sector_name}</Badge>
                  )}
                  <Badge className={statusColor(detail.status) + " text-xs"}>
                    {detail.status.replace('_', ' ')}
                  </Badge>
                </div>
                {detail.description && (
                  <p className="text-sm text-muted-foreground leading-relaxed">
                    {detail.description}
                  </p>
                )}
              </div>

              {/* Methodologies */}
              {detail.methodologies.length > 0 && (
                <>
                  <Separator />
                  <div>
                    <h4 className="text-sm font-semibold flex items-center gap-1.5 mb-2">
                      <Layers className="w-3.5 h-3.5 text-primary" />
                      Methodologies
                    </h4>
                    <div className="flex flex-wrap gap-1.5">
                      {detail.methodologies.map(m => (
                        <Badge key={m} variant="outline" className="text-xs">{m}</Badge>
                      ))}
                    </div>
                  </div>
                </>
              )}

              {/* Deliverables + Tasks */}
              {detail.deliverables.length > 0 && (
                <>
                  <Separator />
                  <div>
                    <h4 className="text-sm font-semibold flex items-center gap-1.5 mb-3">
                      <Package className="w-3.5 h-3.5 text-primary" />
                      Deliverables ({detail.deliverables.length})
                    </h4>
                    <div className="space-y-3">
                      {detail.deliverables.map(d => (
                        <div key={d.id} className="border border-border/50 rounded-lg p-3 space-y-2">
                          <div className="flex items-center justify-between">
                            <span className="text-sm font-medium">{d.name}</span>
                            <Badge className={statusColor(d.status) + " text-[10px] h-5"}>
                              {Math.round(d.completion_percentage)}%
                            </Badge>
                          </div>
                          {d.tasks.length > 0 && (
                            <div className="space-y-1 pl-3 border-l-2 border-border/30">
                              {d.tasks.map(t => (
                                <div key={t.id} className="flex items-center gap-2 text-xs text-muted-foreground">
                                  <Bot className="w-3 h-3 shrink-0" />
                                  <span className="flex-1 truncate">{t.name}</span>
                                  <Badge variant="outline" className="text-[10px] h-4">
                                    {t.status.replace('_', ' ')}
                                  </Badge>
                                </div>
                              ))}
                            </div>
                          )}
                        </div>
                      ))}
                    </div>
                  </div>
                </>
              )}

              {/* Team */}
              {detail.team.length > 0 && (
                <>
                  <Separator />
                  <div>
                    <h4 className="text-sm font-semibold flex items-center gap-1.5 mb-2">
                      <Users className="w-3.5 h-3.5 text-primary" />
                      Team ({detail.team.length})
                    </h4>
                    <div className="grid grid-cols-2 gap-2">
                      {detail.team.map((m, i) => (
                        <div key={i} className="flex items-center gap-2 text-xs p-2 rounded-md bg-muted/50">
                          <div className="w-6 h-6 rounded-full bg-primary/10 flex items-center justify-center text-[10px] font-bold text-primary shrink-0">
                            {m.name?.charAt(0)?.toUpperCase() || '?'}
                          </div>
                          <div className="min-w-0">
                            <p className="font-medium truncate">{m.name}</p>
                            <p className="text-muted-foreground truncate">{m.role}</p>
                          </div>
                        </div>
                      ))}
                    </div>
                  </div>
                </>
              )}
            </div>
          ) : null}
        </ScrollArea>
      </DialogContent>
    </Dialog>
  );
};

export default SimilarProjectDetailModal;
