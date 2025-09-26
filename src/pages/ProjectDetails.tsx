import React from "react";
import { useParams, useNavigate } from "react-router-dom";
import Header from "@/components/Header";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Progress } from "@/components/ui/progress";
import { Avatar, AvatarFallback } from "@/components/ui/avatar";
import { useProjectDetails } from "@/hooks/useProjectDetails";
import { useProjectActions } from "@/hooks/useProjectActions";
import { ProjectActionsSidebar } from "@/components/ProjectActionsSidebar";
import { GeneratedDocuments } from "@/components/GeneratedDocuments";
import { 
  ArrowLeft, 
  Calendar, 
  Clock, 
  Users, 
  FileText, 
  Target,
  CheckCircle,
  Circle,
  Download,
  Share,
  BarChart3,
  Zap,
  Activity,
  TrendingUp,
  RefreshCw,
  MapPin,
  Edit
} from "lucide-react";
import { AgentChat } from "@/components/AgentChat";
import { AgentResultsDialog } from "@/components/AgentResultsDialog";
import { formatDistanceToNow } from "date-fns";
import { enUS } from "date-fns/locale";
import { useProjectVectorization } from "@/hooks/useProjectVectorization";
import { useProjectActionsGenerator } from "@/hooks/useProjectActionsGenerator";

const stageStatusColors = {
  completed: "text-green-600 bg-green-50 border-green-200",
  in_progress: "text-blue-600 bg-blue-50 border-blue-200",
  pending: "text-gray-600 bg-gray-50 border-gray-200"
};

const agentColors: Record<string, string> = {
  Discovery: "bg-rose-500",
  Strategy: "bg-emerald-500", 
  Research: "bg-blue-500",
  Technology: "bg-purple-500",
  Business: "bg-red-500",
  Analytics: "bg-cyan-500",
  Innovation: "bg-orange-500",
  Management: "bg-lime-500"
};

export default function ProjectDetails() {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const { project, isLoading, error } = useProjectDetails(id!);
  const { actions, isLoading: actionsLoading, refetch: refetchActions, updateActionStatus } = useProjectActions(id!);
  const { vectorizeProject, isVectorizing } = useProjectVectorization();
  const { generateActionsForProject } = useProjectActionsGenerator();

  // Generate actions if project exists but no actions
  React.useEffect(() => {
    if (project && actions.length === 0 && !actionsLoading) {
      generateActionsForProject(id!);
    }
  }, [project, actions.length, actionsLoading, id, generateActionsForProject]);

  if (isLoading) {
    return (
      <div className="min-h-screen bg-background">
        <Header />
        <main className="container mx-auto px-4 py-8">
          <div className="text-center py-8">
            <p className="text-muted-foreground">Loading project details...</p>
          </div>
        </main>
      </div>
    );
  }

  if (error || !project) {
    return (
      <div className="min-h-screen bg-background">
        <Header />
        <main className="container mx-auto px-4 py-8">
          <div className="text-center py-8">
            <p className="text-muted-foreground">Project not found or error loading project.</p>
            <Button onClick={() => navigate('/projects')} className="mt-4">
              <ArrowLeft className="h-4 w-4 mr-2" />
              Back to Projects
            </Button>
          </div>
        </main>
      </div>
    );
  }

  // Calculate progress based on completed stages
  const completedStages = project.stages.filter(stage => {
    const endDate = new Date(stage.fim_previsto);
    return endDate < new Date();
  });
  const overallProgress = project.stages.length > 0 
    ? Math.round((completedStages.length / project.stages.length) * 100) 
    : 0;

  // Get current stage
  const currentStage = project.stages.find(stage => {
    const startDate = new Date(stage.inicio);
    const endDate = new Date(stage.fim_previsto);
    const now = new Date();
    return startDate <= now && now <= endDate;
  }) || project.stages[0];

  return (
    <div className="min-h-screen bg-background">
      <Header />
      
      <main className="container mx-auto px-4 py-8 space-y-8">
        {/* Header Section */}
        <div className="flex items-start justify-between">
          <div className="space-y-4">
            <div className="flex items-center gap-3">
              <Button 
                variant="ghost" 
                size="sm" 
                onClick={() => navigate('/projects')}
                className="text-muted-foreground hover:text-foreground"
              >
                <ArrowLeft className="h-4 w-4 mr-1" />
                Back
              </Button>
              <span className="text-muted-foreground">|</span>
              <Badge variant="outline" className="bg-red-50 text-red-700 border-red-200">
                Project Details
              </Badge>
            </div>
            
            <div className="space-y-2">
              <h1 className="text-3xl font-bold text-foreground">
                {project.nome}
                {project.cliente && ` - ${project.cliente}`}
              </h1>
              <div className="flex items-center gap-4 text-sm text-muted-foreground">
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

          <div className="flex items-center gap-2">
            <Button 
              variant="outline" 
              size="sm"
              onClick={() => navigate(`/projects/${id}/setup`)}
            >
              <Edit className="h-4 w-4 mr-2" />
              Edit
            </Button>
            <Button 
              variant="outline" 
              size="sm"
              disabled={isVectorizing}
              onClick={() => vectorizeProject(id!)}
            >
              <RefreshCw className={`h-4 w-4 mr-2 ${isVectorizing ? 'animate-spin' : ''}`} />
              {isVectorizing ? 'Vectorizing...' : 'Re-vectorize'}
            </Button>
            <Button variant="outline" size="sm">
              <Share className="h-4 w-4 mr-2" />
              Share
            </Button>
            <Button variant="outline" size="sm">
              <Download className="h-4 w-4 mr-2" />
              Export
            </Button>
          </div>
        </div>

        <div className="flex gap-8">
          <div className="flex-1">
            <div className="space-y-6">
            {/* Project Stages */}
            <Card>
              <CardHeader>
                <div className="flex items-center gap-3">
                  <div className="w-8 h-8 bg-primary/10 rounded-lg flex items-center justify-center">
                    <MapPin className="h-4 w-4 text-primary" />
                  </div>
                  <div className="flex-1">
                    <CardTitle>Project Stages</CardTitle>
                    <p className="text-sm text-muted-foreground">
                      {project.stages.length} stages • {overallProgress}% complete
                    </p>
                  </div>
                </div>
              </CardHeader>
              <CardContent className="space-y-4">
                {project.stages.map((stage, index) => {
                  const startDate = new Date(stage.inicio);
                  const endDate = new Date(stage.fim_previsto);
                  const now = new Date();
                  
                  let status: keyof typeof stageStatusColors;
                  if (endDate < now) {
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
                        <div className={`w-8 h-8 rounded-full border-2 flex items-center justify-center ${
                          status === 'completed' 
                            ? 'bg-green-500 border-green-500 text-white' 
                            : status === 'in_progress'
                            ? 'bg-blue-500 border-blue-500 text-white'
                            : 'bg-background border-muted-foreground text-muted-foreground'
                        }`}>
                          {status === 'completed' ? (
                            <CheckCircle className="h-4 w-4" />
                          ) : (
                            <Circle className="h-4 w-4" />
                          )}
                        </div>
                        {index < project.stages.length - 1 && (
                          <div className="w-px h-12 bg-muted-foreground/20 mt-2" />
                        )}
                      </div>
                      
                      {/* Stage content */}
                      <div className="flex-1 pb-8">
                        <div className="flex items-center justify-between mb-2">
                          <h3 className="font-semibold">{stage.nome}</h3>
                          <Badge 
                            variant="outline" 
                            className={stageStatusColors[status]}
                          >
                            {status === 'completed' ? 'Completed' : 
                             status === 'in_progress' ? 'In Progress' : 'Pending'}
                          </Badge>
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
              </CardContent>
            </Card>

            {/* Agents Utilized */}
            <Card>
              <CardHeader>
                <div className="flex items-center gap-3">
                  <div className="w-8 h-8 bg-primary/10 rounded-lg flex items-center justify-center">
                    <Zap className="h-4 w-4 text-primary" />
                  </div>
                  <CardTitle>Agents Utilized</CardTitle>
                </div>
              </CardHeader>
              <CardContent className="space-y-4">
                {project.project_agents.length > 0 ? (
                  project.project_agents.map((projectAgent) => (
                    <div key={projectAgent.id} className="flex items-center justify-between p-4 border rounded-lg">
                      <div className="flex items-center gap-3">
                        <div 
                          className={`w-10 h-10 rounded-full ${agentColors[projectAgent.agent.category] || 'bg-gray-500'} flex items-center justify-center text-white text-sm font-semibold`}
                        >
                          {projectAgent.agent.name.charAt(0)}
                        </div>
                        <div>
                          <div className="font-medium">{projectAgent.agent.name}</div>
                          <div className="text-sm text-muted-foreground">
                            {projectAgent.agent.category} • {projectAgent.status}
                          </div>
                          <div className="text-xs text-muted-foreground">
                            Expected: {projectAgent.agent.capabilities.join(', ')}
                          </div>
                        </div>
                      </div>
                      <div className="flex items-center gap-2">
                        <AgentResultsDialog 
                          agentId={projectAgent.agent_id}
                          agentName={projectAgent.agent.name}
                          projectId={id!}
                        />
                        <AgentChat 
                          agent={projectAgent.agent}
                          projectId={id!}
                          onNewResult={() => {
                            // Recarregar dados quando novo resultado for gerado
                            window.location.reload();
                          }}
                        />
                      </div>
                    </div>
                  ))
                ) : (
                  <div className="text-center py-8 text-muted-foreground">
                    No agents assigned to this project yet.
                  </div>
                )}
              </CardContent>
            </Card>

            {/* Generated Documents */}
            <Card>
              <CardHeader>
                <div className="flex items-center gap-3">
                  <div className="w-8 h-8 bg-primary/10 rounded-lg flex items-center justify-center">
                    <FileText className="h-4 w-4 text-primary" />
                  </div>
                  <CardTitle>Generated Documents</CardTitle>
                </div>
              </CardHeader>
              <CardContent className="space-y-3">
                {project.documents.length > 0 ? (
                  project.documents.map((doc) => (
                    <div key={doc.id} className="flex items-center justify-between p-3 border rounded-lg">
                      <div className="flex items-center gap-3">
                        <div className="w-8 h-8 bg-green-100 rounded flex items-center justify-center">
                          <FileText className="h-4 w-4 text-green-600" />
                        </div>
                        <div>
                          <div className="font-medium text-sm">
                            {doc.document_type} Document
                          </div>
                          <div className="text-xs text-muted-foreground">
                            PDF • 2.1 MB • Created {formatDistanceToNow(new Date(doc.created_at), { addSuffix: true, locale: enUS })}
                          </div>
                        </div>
                      </div>
                      <div className="flex items-center gap-2">
                        <Button variant="ghost" size="sm">
                          <Download className="h-3 w-3" />
                        </Button>
                        <Button variant="ghost" size="sm">
                          <Share className="h-3 w-3" />
                        </Button>
                      </div>
                    </div>
                  ))
                ) : (
                  <div className="text-center py-8 text-muted-foreground">
                    No documents generated yet.
                  </div>
                )}
              </CardContent>
            </Card>
            
            {/* Generated Documents by Agents */}
            <GeneratedDocuments projectId={id!} />
            </div>
          </div>

          {/* Right Sidebar - Project Actions */}
          <ProjectActionsSidebar 
            projectId={id!}
            actions={actions}
            onActionStart={(actionId) => {
              console.log('Action completed:', actionId);
              refetchActions(); // Refresh actions to update status
            }}
            updateActionStatus={updateActionStatus}
          />
        </div>
      </main>
    </div>
  );
}