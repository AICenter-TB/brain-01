import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Accordion, AccordionContent, AccordionItem, AccordionTrigger } from "@/components/ui/accordion";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { Calendar, Users, Target, CheckCircle2, Clock, AlertCircle, FileCheck, UserCog, Pencil } from "lucide-react";
import { format } from "date-fns";
import { Skeleton } from "@/components/ui/skeleton";
import { ScrollArea } from "@/components/ui/scroll-area";
import { ProjectChat } from "./ProjectChat";
import { StageApprovalSection } from "./StageApprovalSection";
import { DocumentApprovalsSection } from "./DocumentApprovalsSection";
import { SelectPMPOModal } from "./SelectPMPOModal";
import { ProjectEditModal } from "./ProjectEditModal";
import { StageEditModal } from "./StageEditModal";
import { useState, useEffect } from "react";
import { useAuth } from "@/hooks/useAuth";

interface ProjectViewModalProps {
  projectId: string | null;
  open: boolean;
  onOpenChange: (open: boolean) => void;
}

export function ProjectViewModal({ projectId, open, onOpenChange }: ProjectViewModalProps) {
  const [pmpoModalOpen, setPmpoModalOpen] = useState(false);
  const [editModalOpen, setEditModalOpen] = useState(false);
  const [stageEditModalOpen, setStageEditModalOpen] = useState(false);
  const [selectedStage, setSelectedStage] = useState<any>(null);
  const queryClient = useQueryClient();
  const { user, isAdmin } = useAuth();

  const { data: project, isLoading } = useQuery({
    queryKey: ['project-details', projectId],
    queryFn: async () => {
      if (!projectId) return null;
      
      const { data, error } = await supabase
        .from('projects')
        .select(`
          *,
          project_stages(
            id,
            nome,
            descricao,
            status,
            ordem,
            inicio,
            fim_previsto,
            responsavel_email,
            completed_at
          ),
          project_objectives(id, objetivo),
          project_priorities(id, prioridade),
          project_scope_areas(id, area),
          project_team_members(id, nome, email, cargo, papel)
        `)
        .eq('id', projectId)
        .single();

      if (error) throw error;
      return data;
    },
    enabled: !!projectId && open,
  });

  // Fetch PM/PO profile if assigned
  const { data: pmpoProfile } = useQuery({
    queryKey: ['pmpo-profile', project?.pm_po_id],
    queryFn: async () => {
      if (!project?.pm_po_id) return null;
      
      const { data, error } = await supabase
        .from('profiles')
        .select('id, display_name, email, cargo')
        .eq('id', project.pm_po_id)
        .single();

      if (error) return null;
      return data;
    },
    enabled: !!project?.pm_po_id,
  });

  // Invalidate queries when PM/PO modal closes
  const handlePmpoModalClose = () => {
    setPmpoModalOpen(false);
    queryClient.invalidateQueries({ queryKey: ['project-details', projectId] });
  };

  if (!open || !projectId) return null;

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-6xl max-h-[90vh]">
        <DialogHeader className="flex flex-row items-center justify-between">
          <DialogTitle className="text-2xl">{project?.nome || 'Project Details'}</DialogTitle>
          {(isAdmin || user?.id === project?.user_id || user?.id === project?.pm_po_id) && (
            <Button
              variant="outline"
              size="sm"
              onClick={() => setEditModalOpen(true)}
              className="ml-4"
            >
              <Pencil className="h-4 w-4 mr-2" />
              Edit Project
            </Button>
          )}
        </DialogHeader>

        {isLoading ? (
          <div className="space-y-4 p-6">
            <Skeleton className="h-20 w-full" />
            <Skeleton className="h-40 w-full" />
            <Skeleton className="h-40 w-full" />
          </div>
        ) : (
          <div className="grid grid-cols-1 lg:grid-cols-3 gap-6 max-h-[calc(90vh-120px)]">
            {/* Project Details - 2 columns */}
            <ScrollArea className="lg:col-span-2 pr-4">
              <div className="space-y-6">
                {/* Project Overview */}
                <div className="space-y-4">
                  <div className="grid grid-cols-2 gap-4">
                    <div className="space-y-1">
                      <p className="text-sm text-muted-foreground">Client</p>
                      <p className="font-medium">{project?.cliente || 'Not specified'}</p>
                    </div>
                    <div className="space-y-1">
                      <p className="text-sm text-muted-foreground">Type</p>
                      <p className="font-medium">{project?.tipo_projeto || 'Not specified'}</p>
                    </div>
                    <div className="space-y-1">
                      <p className="text-sm text-muted-foreground">Status</p>
                      <Badge variant={
                        project?.status === 'completed' ? 'default' :
                        project?.status === 'active' || project?.status === 'in_progress' ? 'secondary' :
                        'destructive'
                      }>
                        {project?.status || 'Unknown'}
                      </Badge>
                    </div>
                    <div className="space-y-1">
                      <p className="text-sm text-muted-foreground">Created</p>
                      <p className="text-sm">{project?.created_at ? format(new Date(project.created_at), 'PPP') : 'N/A'}</p>
                    </div>
                  </div>

                  {/* PM/PO Assignment */}
                  <div className="space-y-2 p-3 bg-muted/50 rounded-lg border border-border">
                    <div className="flex items-center justify-between">
                      <div className="flex items-center gap-2">
                        <UserCog className="h-4 w-4 text-muted-foreground" />
                        <p className="text-sm font-medium">PM/PO Responsible</p>
                      </div>
                      <Button
                        variant="outline"
                        size="sm"
                        onClick={() => setPmpoModalOpen(true)}
                      >
                        {pmpoProfile ? 'Change' : 'Assign'}
                      </Button>
                    </div>
                    {pmpoProfile ? (
                      <div className="text-sm">
                        <p className="font-medium">{pmpoProfile.display_name}</p>
                        <p className="text-muted-foreground">{pmpoProfile.email}</p>
                        {pmpoProfile.cargo && (
                          <p className="text-xs text-muted-foreground">{pmpoProfile.cargo}</p>
                        )}
                      </div>
                    ) : (
                      <p className="text-sm text-muted-foreground">No PM/PO assigned</p>
                    )}
                  </div>

                  {project?.descricao && (
                    <div className="space-y-1">
                      <p className="text-sm text-muted-foreground">Description</p>
                      <p className="text-sm">{project.descricao}</p>
                    </div>
                  )}
                </div>

                {/* Document Approvals */}
                <div>
                  <h3 className="text-lg font-semibold mb-3 flex items-center gap-2">
                    <FileCheck className="h-5 w-5" />
                    Aprovações de Documentos
                  </h3>
                  <DocumentApprovalsSection projectId={projectId} />
                </div>

                {/* Stage Approvals */}
                <div>
                  <h3 className="text-lg font-semibold mb-3 flex items-center gap-2">
                    <FileCheck className="h-5 w-5" />
                    Aprovações de Etapas
                  </h3>
                  <StageApprovalSection projectId={projectId} />
                </div>

                {/* Project Stages */}
                {project?.project_stages && project.project_stages.length > 0 && (
                  <div>
                    <h3 className="text-lg font-semibold mb-3 flex items-center gap-2">
                      <Calendar className="h-5 w-5" />
                      Project Stages
                    </h3>
                    <Accordion type="single" collapsible className="w-full">
                      {project.project_stages
                        .sort((a: any, b: any) => a.ordem - b.ordem)
                        .map((stage: any, index: number) => {
                          const isCompleted = stage.status === 'completed';
                          const isInProgress = stage.status === 'in_progress';
                          
                          return (
                            <AccordionItem key={stage.id} value={`stage-${index}`}>
                              <AccordionTrigger className="hover:no-underline">
                                <div className="flex items-center justify-between w-full pr-4">
                                  <div className="flex items-center gap-3">
                                    {isCompleted ? (
                                      <CheckCircle2 className="h-5 w-5 text-green-500" />
                                    ) : isInProgress ? (
                                      <Clock className="h-5 w-5 text-blue-500" />
                                    ) : (
                                      <AlertCircle className="h-5 w-5 text-muted-foreground" />
                                    )}
                                    <span className="font-medium">{stage.nome}</span>
                                  </div>
                                  <div className="flex items-center gap-2">
                                    <Badge variant={
                                      isCompleted ? 'default' :
                                      isInProgress ? 'secondary' :
                                      'outline'
                                    }>
                                      {stage.status || 'pending'}
                                    </Badge>
                                  </div>
                                </div>
                              </AccordionTrigger>
                              <AccordionContent>
                                <div className="space-y-3 pl-8 pt-2">
                                  <div className="flex justify-end mb-2">
                                    <Button
                                      variant="outline"
                                      size="sm"
                                      onClick={() => {
                                        setSelectedStage(stage);
                                        setStageEditModalOpen(true);
                                      }}
                                    >
                                      <Pencil className="h-4 w-4 mr-2" />
                                      Edit Stage
                                    </Button>
                                  </div>
                                  
                                  {stage.descricao && (
                                    <div>
                                      <p className="text-sm text-muted-foreground">Description</p>
                                      <p className="text-sm">{stage.descricao}</p>
                                    </div>
                                  )}
                                  
                                  <div className="grid grid-cols-2 gap-4 text-sm">
                                    <div>
                                      <p className="text-muted-foreground">Start Date</p>
                                      <p>{stage.inicio ? format(new Date(stage.inicio), 'PP') : 'Not set'}</p>
                                    </div>
                                    <div>
                                      <p className="text-muted-foreground">End Date</p>
                                      <p>{stage.fim_previsto ? format(new Date(stage.fim_previsto), 'PP') : 'Not set'}</p>
                                    </div>
                                    {stage.responsavel_email && (
                                      <div className="col-span-2">
                                        <p className="text-muted-foreground">Responsible</p>
                                        <p>{stage.responsavel_email}</p>
                                      </div>
                                    )}
                                    {stage.completed_at && (
                                      <div className="col-span-2">
                                        <p className="text-muted-foreground">Completed At</p>
                                        <p className="text-green-600">{format(new Date(stage.completed_at), 'PPP')}</p>
                                      </div>
                                    )}
                                  </div>
                                </div>
                              </AccordionContent>
                            </AccordionItem>
                          );
                        })}
                    </Accordion>
                  </div>
                )}

                {/* Project Objectives */}
                {project?.project_objectives && project.project_objectives.length > 0 && (
                  <div>
                    <h3 className="text-lg font-semibold mb-3 flex items-center gap-2">
                      <Target className="h-5 w-5" />
                      Objectives
                    </h3>
                    <ul className="space-y-2">
                      {project.project_objectives.map((obj: any) => (
                        <li key={obj.id} className="flex items-start gap-2 text-sm">
                          <CheckCircle2 className="h-4 w-4 text-green-500 mt-0.5 flex-shrink-0" />
                          <span>{obj.objetivo}</span>
                        </li>
                      ))}
                    </ul>
                  </div>
                )}

                {/* Team Members */}
                {project?.project_team_members && project.project_team_members.length > 0 && (
                  <div>
                    <h3 className="text-lg font-semibold mb-3 flex items-center gap-2">
                      <Users className="h-5 w-5" />
                      Team Members
                    </h3>
                    <div className="space-y-2">
                      {project.project_team_members.map((member: any) => (
                        <div key={member.id} className="flex items-center justify-between p-3 border rounded-lg">
                          <div>
                            <p className="font-medium">{member.nome}</p>
                            <p className="text-sm text-muted-foreground">{member.email}</p>
                          </div>
                          <div className="text-right">
                            <p className="text-sm font-medium">{member.cargo}</p>
                            <p className="text-xs text-muted-foreground">{member.papel}</p>
                          </div>
                        </div>
                      ))}
                    </div>
                  </div>
                )}

                {/* Priorities */}
                {project?.project_priorities && project.project_priorities.length > 0 && (
                  <div>
                    <h3 className="text-lg font-semibold mb-3">Priorities</h3>
                    <div className="flex flex-wrap gap-2">
                      {project.project_priorities.map((priority: any) => (
                        <Badge key={priority.id} variant="secondary">
                          {priority.prioridade}
                        </Badge>
                      ))}
                    </div>
                  </div>
                )}

                {/* Scope Areas */}
                {project?.project_scope_areas && project.project_scope_areas.length > 0 && (
                  <div>
                    <h3 className="text-lg font-semibold mb-3">Scope Areas</h3>
                    <div className="flex flex-wrap gap-2">
                      {project.project_scope_areas.map((area: any) => (
                        <Badge key={area.id} variant="outline">
                          {area.area}
                        </Badge>
                      ))}
                    </div>
                  </div>
                )}
              </div>
            </ScrollArea>

            {/* Project Chat - 1 column */}
            <div className="lg:col-span-1 border-l pl-6">
              <div className="h-[calc(90vh-160px)]">
                <ProjectChat projectData={project} />
              </div>
            </div>
          </div>
        )}
      </DialogContent>

      {/* PM/PO Selection Modal */}
      <SelectPMPOModal
        open={pmpoModalOpen}
        onClose={handlePmpoModalClose}
        projectId={projectId}
        currentPMPO={project?.pm_po_id || undefined}
      />

      {/* Project Edit Modal */}
      <ProjectEditModal
        open={editModalOpen}
        onClose={() => setEditModalOpen(false)}
        project={project}
      />

      {/* Stage Edit Modal */}
      <StageEditModal
        open={stageEditModalOpen}
        onClose={() => {
          setStageEditModalOpen(false);
          setSelectedStage(null);
        }}
        stage={selectedStage}
        projectId={projectId}
      />
    </Dialog>
  );
}
