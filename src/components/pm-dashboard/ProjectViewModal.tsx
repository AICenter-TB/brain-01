import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Accordion, AccordionContent, AccordionItem, AccordionTrigger } from "@/components/ui/accordion";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { Calendar, CheckCircle2, Clock, AlertCircle, FileCheck, UserCog, Pencil } from "lucide-react";
import { format } from "date-fns";
import { Skeleton } from "@/components/ui/skeleton";
import { ScrollArea } from "@/components/ui/scroll-area";
import { ProjectChat } from "./ProjectChat";
import { StageApprovalSection } from "./StageApprovalSection";
import { DocumentApprovalsSection } from "./DocumentApprovalsSection";
import { SelectPMPOModal } from "./SelectPMPOModal";
import { StageEditModal } from "./StageEditModal";
import { useState } from "react";
import { useSecureAuth } from "@/hooks/useSecureAuth";
import { BasicInfoEditor } from "./inline-edit/BasicInfoEditor";
import { ObjectivesEditor } from "./inline-edit/ObjectivesEditor";
import { PrioritiesEditor } from "./inline-edit/PrioritiesEditor";
import { ScopeAreasEditor } from "./inline-edit/ScopeAreasEditor";
import { TeamMembersEditor } from "./inline-edit/TeamMembersEditor";

interface ProjectViewModalProps {
  projectId: string | null;
  open: boolean;
  onOpenChange: (open: boolean) => void;
}

export function ProjectViewModal({ projectId, open, onOpenChange }: ProjectViewModalProps) {
  const [pmpoModalOpen, setPmpoModalOpen] = useState(false);
  const [stageEditModalOpen, setStageEditModalOpen] = useState(false);
  const [selectedStage, setSelectedStage] = useState<any>(null);
  const queryClient = useQueryClient();
  const { userId, isAdmin: isAdminFn } = useSecureAuth();
  const isAdminUser = typeof isAdminFn === 'function' ? isAdminFn() : isAdminFn;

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

  const handlePmpoModalClose = () => {
    setPmpoModalOpen(false);
    queryClient.invalidateQueries({ queryKey: ['project-details', projectId] });
  };

  const canEdit = isAdminUser || userId === project?.user_id || userId === project?.pm_po_id;

  if (!open || !projectId) return null;

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-6xl max-h-[90vh]">
        <DialogHeader>
          <DialogTitle className="text-2xl">{project?.nome || 'Project Details'}</DialogTitle>
        </DialogHeader>

        {isLoading ? (
          <div className="space-y-4 p-6">
            <Skeleton className="h-20 w-full" />
            <Skeleton className="h-40 w-full" />
          </div>
        ) : (
          <div className="grid grid-cols-1 lg:grid-cols-3 gap-6 max-h-[calc(90vh-120px)]">
            <ScrollArea className="lg:col-span-2 pr-4">
              <div className="space-y-6">
                {/* Basic Info with inline edit */}
                {project && (
                  <BasicInfoEditor project={project} canEdit={canEdit} />
                )}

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
                    </div>
                  ) : (
                    <p className="text-sm text-muted-foreground">No PM/PO assigned</p>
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
                                    {canEdit && (
                                      <Button
                                        variant="ghost"
                                        size="icon"
                                        className="h-6 w-6"
                                        onClick={(e) => {
                                          e.stopPropagation();
                                          setSelectedStage(stage);
                                          setStageEditModalOpen(true);
                                        }}
                                      >
                                        <Pencil className="h-3 w-3" />
                                      </Button>
                                    )}
                                  </div>
                                </div>
                              </AccordionTrigger>
                              <AccordionContent>
                                <div className="space-y-3 pl-8 pt-2">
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
                                  </div>
                                </div>
                              </AccordionContent>
                            </AccordionItem>
                          );
                        })}
                    </Accordion>
                  </div>
                )}

                {/* Objectives with inline edit */}
                <ObjectivesEditor 
                  projectId={projectId} 
                  objectives={project?.project_objectives || []} 
                  canEdit={canEdit} 
                />

                {/* Team Members with inline edit */}
                <TeamMembersEditor 
                  projectId={projectId} 
                  teamMembers={project?.project_team_members || []} 
                  canEdit={canEdit} 
                />

                {/* Priorities with inline edit */}
                <PrioritiesEditor 
                  projectId={projectId} 
                  priorities={project?.project_priorities || []} 
                  canEdit={canEdit} 
                />

                {/* Scope Areas with inline edit */}
                <ScopeAreasEditor 
                  projectId={projectId} 
                  scopeAreas={project?.project_scope_areas || []} 
                  canEdit={canEdit} 
                />
              </div>
            </ScrollArea>

            <div className="lg:col-span-1 border-l pl-6">
              <div className="h-[calc(90vh-160px)]">
                <ProjectChat projectData={project} />
              </div>
            </div>
          </div>
        )}
      </DialogContent>

      <SelectPMPOModal
        open={pmpoModalOpen}
        onClose={handlePmpoModalClose}
        projectId={projectId}
        currentPMPO={project?.pm_po_id || undefined}
      />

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
