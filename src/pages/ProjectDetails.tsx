import React, { useState, useEffect } from "react";
import { useParams, useNavigate } from "react-router-dom";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Progress } from "@/components/ui/progress";
import { Avatar, AvatarFallback } from "@/components/ui/avatar";
import { useProjectDetails } from "@/hooks/useProjectDetails";
import { useProjectOwnership } from "@/hooks/useProjectOwnership";
import { ProjectActionsSidebar } from "@/components/ProjectActionsSidebar";
import { GeneratedDocuments } from "@/components/GeneratedDocuments";
import { DocumentUpload } from "@/components/DocumentUpload";
import { SelectPMPOModal } from "@/components/pm-dashboard/SelectPMPOModal";
import { PageBreadcrumb } from "@/components/PageBreadcrumb";
import { StageDetailsModal } from "@/components/StageDetailsModal";
import { ArrowLeft, Calendar, Clock, Users, FileText, Target, CheckCircle, Circle, BarChart3, Zap, Activity, TrendingUp, MapPin, Brain, Kanban as KanbanIcon, MessageSquare, Upload, AlertCircle, Eye, ChevronsUpDown, ChevronsDownUp } from "lucide-react";

import { AgentResultsDialog } from "@/components/AgentResultsDialog";
import { formatDistanceToNow } from "date-fns";
import { enUS } from "date-fns/locale";
import { useProjectVectorization } from "@/hooks/useProjectVectorization";
import { Accordion, AccordionContent, AccordionItem, AccordionTrigger } from "@/components/ui/accordion";
import { Alert, AlertDescription } from "@/components/ui/alert";
const stageStatusColors = {
  completed: "text-green-600 bg-green-50 border-green-200",
  in_progress: "text-blue-600 bg-blue-50 border-blue-200",
  pending: "text-gray-600 bg-gray-50 border-gray-200"
};
const agentColors: Record<string, string> = {
  // Real categories from database
  Analysis: "bg-cyan-500",
  Planning: "bg-amber-500",
  Research: "bg-blue-500",
  // Fallback categories
  Discovery: "bg-rose-500",
  Strategy: "bg-emerald-500",
  Technology: "bg-purple-500",
  Business: "bg-red-500",
  Analytics: "bg-teal-500",
  Innovation: "bg-orange-500",
  Management: "bg-lime-500",
  Other: "bg-gray-500"
};

// Component for agents section with expand/collapse all functionality
function AgentsAccordionSection({ project, projectId }: { project: any; projectId: string }) {
  const [expandedCategories, setExpandedCategories] = useState<string[]>([]);

  // Get all agent names from project_stages
  const stageAgentNames = new Set(
    project.stages.flatMap((stage: any) => stage.agentes_ia || []).filter(Boolean)
  );

  // Filter to show only agents that are either:
  // 1. Linked to at least one project stage, OR
  // 2. Have generated documents (results_generated > 0)
  const linkedAgents = project.project_agents.filter(
    (pa: any) => stageAgentNames.has(pa.agent.name) || pa.results_generated > 0
  );

  // Group agents by category
  const agentsByCategory = linkedAgents.reduce((acc: Record<string, typeof linkedAgents>, pa: any) => {
    const category = pa.agent.category || "Other";
    if (!acc[category]) acc[category] = [];
    acc[category].push(pa);
    return acc;
  }, {});

  const allCategories = Object.keys(agentsByCategory);
  const allExpanded = expandedCategories.length === allCategories.length && allCategories.length > 0;

  const toggleAll = (e: React.MouseEvent) => {
    e.preventDefault();
    e.stopPropagation();
    if (allExpanded) setExpandedCategories([]);
    else setExpandedCategories(allCategories);
  };

  return (
    <AccordionItem value="agents" className="border rounded-lg bg-card">
      <AccordionTrigger className="hover:no-underline px-6 py-4">
        <div className="flex items-center gap-3 w-full">
          <div className="w-8 h-8 bg-primary/10 rounded-lg flex items-center justify-center">
            <Zap className="h-4 w-4 text-primary" />
          </div>

          <div className="flex-1 text-left">
            <div className="font-semibold">Available Agents</div>
            <p className="text-sm text-muted-foreground font-normal">
              {linkedAgents.length} agent{linkedAgents.length !== 1 ? "s" : ""} linked
            </p>
          </div>

          {linkedAgents.length > 0 && (
            <Button
              variant="ghost"
              size="icon"
              onClick={toggleAll}
              className="h-8 w-8 text-muted-foreground hover:text-foreground shrink-0"
              aria-label={allExpanded ? "Collapse all agent groups" : "Expand all agent groups"}
            >
              {allExpanded ? (
                <ChevronsDownUp className="h-4 w-4" />
              ) : (
                <ChevronsUpDown className="h-4 w-4" />
              )}
            </Button>
          )}
        </div>
      </AccordionTrigger>

      <AccordionContent className="px-6 pb-4">
        {linkedAgents.length === 0 ? (
          <div className="text-center py-8 text-muted-foreground">No agents linked to project stages yet.</div>
        ) : (
          <Accordion
            type="multiple"
            value={expandedCategories}
            onValueChange={setExpandedCategories}
            className="space-y-3"
          >
            {Object.entries(agentsByCategory).map(([category, agents]: [string, any[]]) => (
              <AccordionItem key={category} value={category} className="border rounded-lg bg-background overflow-hidden">
                <AccordionTrigger className="hover:no-underline px-4 py-3">
                  <div className="flex items-center gap-3">
                    <div className={`w-3 h-3 rounded-full ${agentColors[category] || "bg-primary"}`} />
                    <span className="font-medium">{category}</span>
                    <Badge variant="outline" className="text-xs">
                      {agents.length} agent{agents.length > 1 ? "s" : ""}
                    </Badge>
                  </div>
                </AccordionTrigger>
                <AccordionContent className="px-4 pb-4 pt-0">
                  <div className="space-y-3 pt-2">
                    {agents.map((projectAgent: any) => (
                      <div
                        key={projectAgent.id}
                        className="flex items-center justify-between p-4 border rounded-lg bg-muted/30"
                      >
                        <div className="flex items-center gap-3">
                          <div
                            className={`w-2.5 h-2.5 rounded-full ${agentColors[projectAgent.agent.category] || "bg-primary"}`}
                          />
                          <div className="min-w-0">
                            <div className="font-medium break-words max-w-full">{projectAgent.agent.name}</div>
                            <div className="text-sm text-muted-foreground">{projectAgent.status}</div>
                            {projectAgent.agent.capabilities && projectAgent.agent.capabilities.length > 0 && (
                              <div className="text-xs text-muted-foreground mt-1 break-words max-w-full">
                                {projectAgent.agent.capabilities.join(", ")}
                              </div>
                            )}
                          </div>
                        </div>
                        <div className="flex items-center gap-2">
                          <AgentResultsDialog
                            agentId={projectAgent.agent_id}
                            agentName={projectAgent.agent.name}
                            projectId={projectId}
                          />
                        </div>
                      </div>
                    ))}
                  </div>
                </AccordionContent>
              </AccordionItem>
            ))}
          </Accordion>
        )}
      </AccordionContent>
    </AccordionItem>
  );
}
export default function ProjectDetails() {
  const {
    id
  } = useParams<{
    id: string;
  }>();
  const navigate = useNavigate();
  const {
    project,
    isLoading,
    error,
    refetch
  } = useProjectDetails(id!);
  const { isReadOnly } = useProjectOwnership(id);
  const {
    vectorizeProject,
    isVectorizing
  } = useProjectVectorization();
  const [showPMPOModal, setShowPMPOModal] = useState(false);
  const [selectedStage, setSelectedStage] = useState<any>(null);
  const [showStageModal, setShowStageModal] = useState(false);

  // Check if project has PM/PO assigned
  useEffect(() => {
    if (project && !project.pm_po_id) {
      setShowPMPOModal(true);
    }
  }, [project]);
  if (isLoading) {
    return <div className="min-h-full bg-background">
        <main className="container mx-auto px-4 py-8">
          <div className="text-center py-8">
            <p className="text-muted-foreground">Loading project details...</p>
          </div>
        </main>
      </div>;
  }
  if (error || !project) {
    return <div className="min-h-full bg-background">
        <main className="container mx-auto px-4 py-8">
          <div className="text-center py-8">
            <p className="text-muted-foreground">Project not found or error loading project.</p>
            <Button onClick={() => navigate('/projects')} className="mt-4">
              <ArrowLeft className="h-4 w-4 mr-2" />
              Back to Projects
            </Button>
          </div>
        </main>
      </div>;
  }

  // Calculate progress based on completed stages (status from stage_completion_requests)
  const completedStages = project.stages.filter(stage => stage.status === 'completed');
  const overallProgress = project.stages.length > 0 ? Math.round(completedStages.length / project.stages.length * 100) : 0;

  // Get current stage
  const currentStage = project.stages.find(stage => {
    const startDate = new Date(stage.inicio);
    const endDate = new Date(stage.fim_previsto);
    const now = new Date();
    return startDate <= now && now <= endDate;
  }) || project.stages[0];
  return <div className="min-h-full bg-muted/30 overflow-hidden w-full max-w-full">
      
      <SelectPMPOModal 
        open={showPMPOModal}
        onClose={() => {
          setShowPMPOModal(false);
          refetch();
        }}
        projectId={id!}
        currentPMPO={project?.pm_po_id}
      />
      
      <main className="w-full max-w-7xl mx-auto px-4 py-8 space-y-8 overflow-hidden box-border">
        <PageBreadcrumb
          items={[
            { label: "Projects", href: "/projects" },
            { label: project.nome }
          ]}
        />

        {isReadOnly && (
          <Alert className="border-amber-200 bg-amber-50">
            <AlertCircle className="h-4 w-4 text-amber-600" />
            <AlertDescription className="text-amber-800">
              Você está visualizando este projeto no modo somente leitura. Você não pode editar, criar etapas, interagir com agentes ou modificar documentos.
            </AlertDescription>
          </Alert>
        )}

        {/* Header Section */}
        <div className="flex flex-col lg:flex-row items-start justify-between gap-4">
          <div className="space-y-4 flex-1 min-w-0">
            <div className="flex flex-wrap items-center gap-3">
              <Badge variant="outline" className="bg-red-50 text-red-700 border-red-200">
                Project Details
              </Badge>
            </div>
            
            <div className="space-y-2">
              <h1 className="text-2xl lg:text-3xl font-bold text-foreground break-words">
                {project.nome}
                {project.cliente && ` - ${project.cliente}`}
              </h1>
              <div className="flex flex-wrap items-center gap-3 lg:gap-4 text-sm text-muted-foreground">
                <div className="flex items-center gap-1">
                  <Calendar className="h-4 w-4" />
                  {project.stages.length} stages
                </div>
                <div className="flex items-center gap-1">
                  <Users className="h-4 w-4" />
                  {project.team_members.length} collaborators
                </div>
                <div className="flex items-center gap-1">
                  <Target className="h-4 w-4" />
                  {overallProgress}% complete
                </div>
              </div>
            </div>
          </div>

          <div className="flex gap-2">
            <Button onClick={() => navigate(`/projects/${id}/kanban`)} variant="outline" className="gap-2">
              <KanbanIcon className="h-4 w-4" />
              Kanban
            </Button>
            <Button onClick={() => navigate(`/projects/${id}/messages`)} variant="outline" className="gap-2">
              <MessageSquare className="h-4 w-4" />
              Messages
            </Button>
            <Button onClick={() => navigate(`/projects/${id}/mindmap`)} className="gap-2">
              <Brain className="h-4 w-4" />
              Open Mind Map
            </Button>
          </div>
        </div>

        <div className="flex flex-col lg:flex-row items-start gap-6 lg:gap-8 w-full overflow-hidden">
          <div className="flex-1 min-w-0 w-full overflow-hidden">
            <Accordion type="multiple" defaultValue={["stages", "agents", "documents", "upload"]} className="space-y-4">
              {/* Project Stages */}
              <AccordionItem value="stages" className="border rounded-lg bg-card">
                <AccordionTrigger className="hover:no-underline px-6 py-4">
                  <div className="flex items-center gap-3 w-full">
                    <div className="w-8 h-8 bg-primary/10 rounded-lg flex items-center justify-center">
                      <MapPin className="h-4 w-4 text-primary" />
                    </div>
                    <div className="flex-1 text-left">
                      <div className="font-semibold">Project Stages</div>
                      <p className="text-sm text-muted-foreground font-normal">
                        {project.stages.length} stages • {overallProgress}% complete
                      </p>
                    </div>
                  </div>
                </AccordionTrigger>
                <AccordionContent className="px-6 pb-4">
                  <div className="space-y-3">
                    {project.stages.map((stage: any) => {
                      const startDate = new Date(stage.inicio);
                      const endDate = new Date(stage.fim_previsto);
                      const now = new Date();

                      let status: keyof typeof stageStatusColors;
                      if (stage.status === 'completed') {
                        status = 'completed';
                      } else if (stage.status === 'pending') {
                        status = 'pending';
                      } else if (endDate < now) {
                        status = 'completed';
                      } else if (startDate <= now && now <= endDate) {
                        status = 'in_progress';
                      } else {
                        status = 'pending';
                      }

                      const agentName = stage.agentes_ia && stage.agentes_ia.length > 0 
                        ? stage.agentes_ia[0] 
                        : null;

                      return (
                        <div 
                          key={stage.id} 
                          className="flex gap-4 border rounded-lg p-4 bg-background hover:shadow-sm transition-shadow"
                        >
                          <div className="flex flex-col items-center">
                            <div className={`w-10 h-10 rounded-full border-2 flex items-center justify-center ${status === 'completed' ? 'bg-green-500 border-green-500 text-white' : status === 'in_progress' ? 'bg-primary border-primary text-primary-foreground' : 'bg-background border-muted-foreground/30 text-muted-foreground'}`}>
                              {status === 'completed' ? <CheckCircle className="h-5 w-5" /> : <Circle className="h-5 w-5" />}
                            </div>
                          </div>
                          
                          <div className="flex-1 min-w-0">
                            <div className="flex items-start justify-between gap-2 mb-2">
                              <div className="flex items-center gap-2 flex-wrap min-w-0">
                                <button
                                  onClick={() => {
                                    if (agentName) {
                                      const agentsSection = document.querySelector('[value="agents"]');
                                      if (agentsSection) {
                                        agentsSection.scrollIntoView({ behavior: 'smooth', block: 'start' });
                                        const trigger = agentsSection.querySelector('[data-state]');
                                        if (trigger && trigger.getAttribute('data-state') === 'closed') {
                                          (trigger as HTMLElement).click();
                                        }
                                      }
                                    }
                                  }}
                                  className="font-semibold hover:text-primary transition-colors cursor-pointer text-left"
                                >
                                  {stage.nome}
                                </button>
                                {agentName ? (
                                  <Badge variant="secondary" className="text-xs whitespace-nowrap">
                                    {agentName}
                                  </Badge>
                                ) : (
                                  <Badge variant="outline" className="text-xs text-muted-foreground whitespace-nowrap">
                                    No agent
                                  </Badge>
                                )}
                              </div>
                              <div className="flex items-center gap-2 flex-shrink-0">
                                <Badge variant="outline" className={stageStatusColors[status]}>
                                  {status === 'completed' ? 'Completed' : status === 'in_progress' ? 'In Progress' : 'Pending'}
                                </Badge>
                                <Button
                                  variant="ghost"
                                  size="icon"
                                  className="h-8 w-8"
                                  onClick={(e) => {
                                    e.stopPropagation();
                                    setSelectedStage(stage);
                                    setShowStageModal(true);
                                  }}
                                >
                                  <Eye className="h-4 w-4" />
                                </Button>
                              </div>
                            </div>
                            
                            {stage.descricao && (
                              <p className="text-sm text-muted-foreground mb-3">
                                {stage.descricao}
                              </p>
                            )}
                            
                            <div className="flex items-center gap-4 text-xs text-muted-foreground">
                              <div className="flex items-center gap-1">
                                <Calendar className="h-3 w-3" />
                                {startDate.toLocaleDateString()} - {endDate.toLocaleDateString()}
                              </div>
                              {stage.responsavel_email && (
                                <div className="flex items-center gap-1">
                                  <Users className="h-3 w-3" />
                                  {stage.responsavel_email}
                                </div>
                              )}
                            </div>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </AccordionContent>
              </AccordionItem>

              {/* Agents Utilized */}
              <AgentsAccordionSection project={project} projectId={id!} />

              {/* Generated Documents */}
              <AccordionItem value="documents" className="border rounded-lg bg-card">
                <AccordionTrigger className="hover:no-underline px-6 py-4">
                  <div className="flex items-center gap-3 w-full">
                    <div className="w-8 h-8 bg-primary/10 rounded-lg flex items-center justify-center">
                      <FileText className="h-4 w-4 text-primary" />
                    </div>
                    <div className="font-semibold text-left">Generated Documents</div>
                  </div>
                </AccordionTrigger>
                <AccordionContent className="px-6 pb-4 min-w-0 max-w-full overflow-hidden">
                  <GeneratedDocuments projectId={id!} />
                </AccordionContent>
              </AccordionItem>

              {/* Upload Documents */}
              <AccordionItem value="upload" className="border rounded-lg bg-card">
                <AccordionTrigger className="hover:no-underline px-6 py-4">
                  <div className="flex items-center gap-3 w-full">
                    <div className="w-8 h-8 bg-primary/10 rounded-lg flex items-center justify-center">
                      <Upload className="h-4 w-4 text-primary" />
                    </div>
                    <div className="font-semibold text-left">Upload Documents</div>
                  </div>
                </AccordionTrigger>
                <AccordionContent className="px-6 pb-4">
                  <DocumentUpload projectId={id!} />
                </AccordionContent>
              </AccordionItem>
            </Accordion>
          </div>

          {/* Right Sidebar - Project Actions */}
          <div className="w-full lg:w-auto lg:flex-shrink-0 lg:sticky lg:top-0 lg:self-start overflow-hidden">
            <ProjectActionsSidebar projectId={id!} onActionStart={() => {
            console.log('Agent completed');
          }} />
          </div>
        </div>
      </main>

      {/* Stage Details Modal */}
      <StageDetailsModal
        open={showStageModal}
        onClose={() => {
          setShowStageModal(false);
          setSelectedStage(null);
        }}
        stage={selectedStage}
        projectId={id!}
      />
    </div>;
}