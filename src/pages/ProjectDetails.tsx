import { useParams, useNavigate } from "react-router-dom";
import Header from "@/components/Header";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Progress } from "@/components/ui/progress";
import { Avatar, AvatarFallback } from "@/components/ui/avatar";
import { useProjectDetails } from "@/hooks/useProjectDetails";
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
  TrendingUp
} from "lucide-react";
import { formatDistanceToNow } from "date-fns";
import { enUS } from "date-fns/locale";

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

        <div className="grid grid-cols-1 lg:grid-cols-3 gap-8">
          {/* Left Column - Timeline */}
          <div className="lg:col-span-2 space-y-6">
            {/* Project Timeline */}
            <Card>
              <CardHeader>
                <div className="flex items-center gap-3">
                  <div className="w-8 h-8 bg-primary/10 rounded-lg flex items-center justify-center">
                    <Activity className="h-4 w-4 text-primary" />
                  </div>
                  <CardTitle>Project Timeline</CardTitle>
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
                      <div className="text-right">
                        <Button variant="outline" size="sm">
                          View Results
                        </Button>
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
          </div>

          {/* Right Column - Stats & Info */}
          <div className="space-y-6">
            {/* Project Progress */}
            <Card>
              <CardHeader>
                <div className="flex items-center gap-3">
                  <div className="w-8 h-8 bg-primary/10 rounded-lg flex items-center justify-center">
                    <TrendingUp className="h-4 w-4 text-primary" />
                  </div>
                  <CardTitle>Project Progress</CardTitle>
                </div>
              </CardHeader>
              <CardContent className="space-y-4">
                <div className="space-y-2">
                  <div className="flex justify-between text-sm">
                    <span>Overall Progress</span>
                    <span className="font-semibold">{overallProgress}%</span>
                  </div>
                  <Progress value={overallProgress} className="h-2" />
                </div>
                
                <div className="pt-2 border-t">
                  <div className="text-sm font-medium mb-2">Current Stage</div>
                  <div className="text-sm text-muted-foreground">
                    {currentStage?.nome || 'Planning'}
                  </div>
                </div>
              </CardContent>
            </Card>

            {/* Next Actions */}
            <Card>
              <CardHeader>
                <div className="flex items-center gap-3">
                  <div className="w-8 h-8 bg-primary/10 rounded-lg flex items-center justify-center">
                    <Target className="h-4 w-4 text-primary" />
                  </div>
                  <CardTitle>Next Actions</CardTitle>
                </div>
              </CardHeader>
              <CardContent className="space-y-3">
                {project.project_agents.slice(0, 3).map((projectAgent) => (
                  <div key={projectAgent.id} className="space-y-2">
                    <div className="flex items-center justify-between">
                      <div className="text-sm font-medium">{projectAgent.agent.category}</div>
                      <Badge 
                        variant="outline" 
                        className="text-xs bg-green-50 text-green-700 border-green-200"
                      >
                        Next
                      </Badge>
                    </div>
                    <div className="text-xs text-muted-foreground">
                      Continue with {projectAgent.agent.name.toLowerCase()} analysis
                    </div>
                    <Button size="sm" className="w-full">
                      <Zap className="h-3 w-3 mr-2" />
                      Start Agent
                    </Button>
                  </div>
                ))}
              </CardContent>
            </Card>

            {/* Quick Stats */}
            <Card>
              <CardHeader>
                <div className="flex items-center gap-3">
                  <div className="w-8 h-8 bg-primary/10 rounded-lg flex items-center justify-center">
                    <BarChart3 className="h-4 w-4 text-primary" />
                  </div>
                  <CardTitle>Quick Stats</CardTitle>
                </div>
              </CardHeader>
              <CardContent className="space-y-4">
                <div className="grid grid-cols-2 gap-4">
                  <div className="text-center">
                    <div className="text-2xl font-bold text-primary">{project.objectives.length}</div>
                    <div className="text-xs text-muted-foreground">Objectives</div>
                  </div>
                  <div className="text-center">
                    <div className="text-2xl font-bold text-primary">{project.stages.length}</div>
                    <div className="text-xs text-muted-foreground">Stages</div>
                  </div>
                </div>
              </CardContent>
            </Card>

            {/* Available Agents */}
            <Card>
              <CardHeader>
                <CardTitle className="text-base">Available Agents</CardTitle>
              </CardHeader>
              <CardContent className="space-y-3">
                {['Internal Diagnostic', 'Recruitment', 'Digital Transformation', 'Business'].map((agent, index) => (
                  <div key={agent} className="flex items-center justify-between">
                    <div className="flex items-center gap-2">
                      <div className={`w-6 h-6 rounded-full ${
                        index === 0 ? 'bg-gray-800' : 
                        index === 1 ? 'bg-purple-500' :
                        index === 2 ? 'bg-yellow-500' :
                        index === 3 ? 'bg-blue-500' : 'bg-red-500'
                      } text-white text-xs flex items-center justify-center`}>
                        {agent.charAt(0)}
                      </div>
                      <span className="text-sm">{agent}</span>
                    </div>
                    <div className="text-xs text-muted-foreground">
                      {index < 2 ? '4 models' : '1 models'}
                    </div>
                  </div>
                ))}
              </CardContent>
            </Card>
          </div>
        </div>
      </main>
    </div>
  );
}