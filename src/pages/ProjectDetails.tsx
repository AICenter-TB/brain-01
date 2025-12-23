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
import { ArrowLeft, Calendar, Clock, Users, FileText, Target, CheckCircle, Circle, BarChart3, Zap, Activity, TrendingUp, MapPin, Brain, Kanban as KanbanIcon, MessageSquare, Upload, AlertCircle, Eye } from "lucide-react";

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
  return <div className="min-h-full bg-muted/30">
      
      <SelectPMPOModal 
        open={showPMPOModal}
        onClose={() => {
          setShowPMPOModal(false);
          refetch();
        }}
        projectId={id!}
        currentPMPO={project?.pm_po_id}
      />
      
      <main className="container mx-auto px-4 py-8 space-y-8">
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

        <div className="flex flex-col lg:flex-row gap-6 lg:gap-8">
          <div className="flex-1 min-w-0">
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
                  {(() => {
                    // Group stages by category (only stages with categories)
                    const stagesByCategory = project.stages.reduce((acc: any, stage: any) => {
                      // Skip stages without category
                      if (!stage.stage_categories?.name) {
                        return acc;
                      }
                      const categoryKey = stage.stage_categories.name;
                      if (!acc[categoryKey]) {
                        acc[categoryKey] = {
                          name: categoryKey,
                          color: stage.stage_categories.color || '#6366f1',
                          stages: []
                        };
                      }
                      acc[categoryKey].stages.push(stage);
                      return acc;
                    }, {});

                    // Get stages without category
                    const uncategorizedStages = project.stages.filter((stage: any) => !stage.stage_categories?.name);

                    return (
                      <div className="space-y-4">
                        {/* Categorized stages with accordion */}
                        {Object.keys(stagesByCategory).length > 0 && (
                          <Accordion type="multiple" className="space-y-4">
                            {Object.values(stagesByCategory).map((category: any) => (
                          <AccordionItem 
                            key={category.name} 
                            value={category.name}
                            className="border rounded-lg bg-background"
                          >
                            <AccordionTrigger className="hover:no-underline px-4 py-3">
                              <div className="flex items-center gap-3">
                                <div 
                                  className="w-3 h-3 rounded-full"
                                  style={{ backgroundColor: category.color }}
                                />
                                <span className="font-medium">{category.name}</span>
                                <Badge variant="outline" className="text-xs">
                                  {category.stages.length} stages
                                </Badge>
                              </div>
                            </AccordionTrigger>
                            <AccordionContent className="px-4 pb-4">
                              <div className="space-y-4">
                                {category.stages.map((stage: any, index: number) => {
                                  const startDate = new Date(stage.inicio);
                                  const endDate = new Date(stage.fim_previsto);
                                  const now = new Date();

                                  // Use database status if available, otherwise fallback to date-based calculation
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
                                  return (
                                    <div key={stage.id} className="flex gap-4">
                                      {/* Timeline indicator */}
                                      <div className="flex flex-col items-center">
                                        <div className={`w-8 h-8 rounded-full border-2 flex items-center justify-center ${status === 'completed' ? 'bg-green-500 border-green-500 text-white' : status === 'in_progress' ? 'bg-blue-500 border-blue-500 text-white' : 'bg-background border-muted-foreground text-muted-foreground'}`}>
                                          {status === 'completed' ? <CheckCircle className="h-4 w-4" /> : <Circle className="h-4 w-4" />}
                                        </div>
                                        {index < category.stages.length - 1 && <div className="w-px h-12 bg-muted-foreground/20 mt-2" />}
                                      </div>
                                      
                                      {/* Stage content */}
                                      <div className="flex-1 pb-8">
                                        <div className="flex items-center justify-between mb-2">
                                          <div className="flex items-center gap-2">
                                            <button
                                              onClick={() => {
                                                const agentName = stage.agentes_ia && stage.agentes_ia.length > 0 ? stage.agentes_ia[0] : null;
                                                if (agentName) {
                                                  // Scroll to agents section
                                                  const agentsSection = document.querySelector('[value="agents"]');
                                                  if (agentsSection) {
                                                    agentsSection.scrollIntoView({ behavior: 'smooth', block: 'start' });
                                                    // Open the accordion if it's not already open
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
                                            {/* Show agents as badges - grouped if multiple */}
                                            {stage.agentes_ia && stage.agentes_ia.length > 0 ? (
                                              <div className="flex flex-wrap gap-1">
                                                {stage.agentes_ia.slice(0, 2).map((agentName: string, agentIndex: number) => (
                                                  <Badge key={agentIndex} variant="secondary" className="text-xs">
                                                    {agentName}
                                                  </Badge>
                                                ))}
                                                {stage.agentes_ia.length > 2 && (
                                                  <Badge variant="outline" className="text-xs">
                                                    +{stage.agentes_ia.length - 2}
                                                  </Badge>
                                                )}
                                              </div>
                                            ) : (
                                              <Badge variant="secondary" className="text-xs text-muted-foreground">
                                                No agent
                                              </Badge>
                                            )}
                                          </div>
                                          <div className="flex items-center gap-2">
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
                            ))}
                          </Accordion>
                        )}

                        {/* Uncategorized stages without header - just show the stages directly */}
                        {uncategorizedStages.length > 0 && (
                          <div className="space-y-4">
                            {uncategorizedStages.map((stage: any, index: number) => {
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
                              return (
                                <div key={stage.id} className="flex gap-4 border rounded-lg p-4 bg-background">
                                  <div className="flex flex-col items-center">
                                    <div className={`w-8 h-8 rounded-full border-2 flex items-center justify-center ${status === 'completed' ? 'bg-green-500 border-green-500 text-white' : status === 'in_progress' ? 'bg-blue-500 border-blue-500 text-white' : 'bg-background border-muted-foreground text-muted-foreground'}`}>
                                      {status === 'completed' ? <CheckCircle className="h-4 w-4" /> : <Circle className="h-4 w-4" />}
                                    </div>
                                  </div>
                                  
                                  <div className="flex-1">
                                    <div className="flex items-center justify-between mb-2">
                                      <div className="flex items-center gap-2 flex-wrap">
                                        <span className="font-semibold">{stage.nome}</span>
                                        {/* Show agents as badges - grouped if multiple */}
                                        {stage.agentes_ia && stage.agentes_ia.length > 0 ? (
                                          <div className="flex flex-wrap gap-1">
                                            {stage.agentes_ia.slice(0, 2).map((agentName: string, agentIndex: number) => (
                                              <Badge key={agentIndex} variant="secondary" className="text-xs">
                                                {agentName}
                                              </Badge>
                                            ))}
                                            {stage.agentes_ia.length > 2 && (
                                              <Badge variant="outline" className="text-xs">
                                                +{stage.agentes_ia.length - 2}
                                              </Badge>
                                            )}
                                          </div>
                                        ) : (
                                          <Badge variant="secondary" className="text-xs text-muted-foreground">
                                            No agent
                                          </Badge>
                                        )}
                                      </div>
                                      <div className="flex items-center gap-2">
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
                        )}
                      </div>
                    );
                  })()}
                </AccordionContent>
              </AccordionItem>

              {/* Agents Utilized */}
              <AccordionItem value="agents" className="border rounded-lg bg-card">
                <AccordionTrigger className="hover:no-underline px-6 py-4">
                  <div className="flex items-center gap-3 w-full">
                    <div className="w-8 h-8 bg-primary/10 rounded-lg flex items-center justify-center">
                      <Zap className="h-4 w-4 text-primary" />
                    </div>
                    <div className="font-semibold text-left">Available Agents</div>
                  </div>
                </AccordionTrigger>
                <AccordionContent className="px-6 pb-4">
                  <div className="space-y-4">
                    {(() => {
                      // Get all agent names from project_stages
                      const stageAgentNames = new Set(project.stages.flatMap(stage => stage.agentes_ia || []).filter(Boolean));

                      // Filter to show only agents that are either:
                      // 1. Linked to at least one project stage, OR
                      // 2. Have generated documents (results_generated > 0)
                      const linkedAgents = project.project_agents.filter(pa => stageAgentNames.has(pa.agent.name) || pa.results_generated > 0);
                      
                      if (linkedAgents.length === 0) {
                        return (
                          <div className="text-center py-8 text-muted-foreground">
                            No agents linked to project stages yet.
                          </div>
                        );
                      }

                      // Group agents by category
                      const agentsByCategory = linkedAgents.reduce((acc: Record<string, typeof linkedAgents>, pa) => {
                        const category = pa.agent.category || 'Other';
                        if (!acc[category]) {
                          acc[category] = [];
                        }
                        acc[category].push(pa);
                        return acc;
                      }, {});

                      return (
                        <Accordion type="multiple" className="space-y-3">
                          {Object.entries(agentsByCategory).map(([category, agents]) => (
                            <AccordionItem 
                              key={category} 
                              value={category}
                              className="border rounded-lg bg-background"
                            >
                              <AccordionTrigger className="hover:no-underline px-4 py-3">
                                <div className="flex items-center gap-3">
                                  <div 
                                    className={`w-3 h-3 rounded-full ${agentColors[category] || 'bg-primary'}`}
                                  />
                                  <span className="font-medium">{category}</span>
                                  <Badge variant="outline" className="text-xs">
                                    {agents.length} agent{agents.length > 1 ? 's' : ''}
                                  </Badge>
                                </div>
                              </AccordionTrigger>
                              <AccordionContent className="px-4 pb-4">
                                <div className="space-y-3">
                                  {agents.map(projectAgent => (
                                    <div key={projectAgent.id} className="flex items-center justify-between p-4 border rounded-lg bg-muted/30">
                                      <div className="flex items-center gap-3">
                                        <div 
                                          className={`w-2.5 h-2.5 rounded-full ${agentColors[projectAgent.agent.category] || 'bg-primary'}`}
                                        />
                                        <div>
                                          <div className="font-medium">{projectAgent.agent.name}</div>
                                          <div className="text-sm text-muted-foreground">
                                            {projectAgent.status}
                                          </div>
                                          {projectAgent.agent.capabilities && projectAgent.agent.capabilities.length > 0 && (
                                            <div className="text-xs text-muted-foreground mt-1">
                                              {projectAgent.agent.capabilities.join(', ')}
                                            </div>
                                          )}
                                        </div>
                                      </div>
                                      <div className="flex items-center gap-2">
                                        <AgentResultsDialog agentId={projectAgent.agent_id} agentName={projectAgent.agent.name} projectId={id!} />
                                      </div>
                                    </div>
                                  ))}
                                </div>
                              </AccordionContent>
                            </AccordionItem>
                          ))}
                        </Accordion>
                      );
                    })()}
                  </div>
                </AccordionContent>
              </AccordionItem>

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
                <AccordionContent className="px-6 pb-4">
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
          <div className="lg:sticky lg:top-4 lg:self-start">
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