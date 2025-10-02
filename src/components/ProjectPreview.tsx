import { Card, CardContent } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Progress } from "@/components/ui/progress";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from "@/components/ui/tooltip";
import { ChevronLeft, ChevronRight, Clock, Users, FileText, ArrowRight, Sparkles } from "lucide-react";
import { formatDistanceToNow } from "date-fns";
import { enUS } from "date-fns/locale";
import { useNavigate } from "react-router-dom";

interface ProjectPreviewProps {
  project: any;
  onPrevious: () => void;
  onNext: () => void;
  hasMultiple: boolean;
}

const stageColors = {
  "Internal Diagnosis": "bg-gradient-to-r from-purple-500 to-purple-600 text-white border-0",
  "Development": "bg-gradient-to-r from-blue-500 to-blue-600 text-white border-0",
  "Competency Mapping": "bg-gradient-to-r from-yellow-500 to-yellow-600 text-white border-0",
  "Planning": "bg-gradient-to-r from-gray-500 to-gray-600 text-white border-0",
  "Execution": "bg-gradient-to-r from-green-500 to-green-600 text-white border-0",
  "Monitoring": "bg-gradient-to-r from-orange-500 to-orange-600 text-white border-0",
  "Finalization": "bg-gradient-to-r from-slate-500 to-slate-600 text-white border-0",
  "Diagnóstico Interno": "bg-gradient-to-r from-purple-500 to-purple-600 text-white border-0",
  "Desenvolvimento": "bg-gradient-to-r from-blue-500 to-blue-600 text-white border-0",
  "Mapeamento de Competências": "bg-gradient-to-r from-yellow-500 to-yellow-600 text-white border-0",
  "Planejamento": "bg-gradient-to-r from-gray-500 to-gray-600 text-white border-0",
  "Execução": "bg-gradient-to-r from-green-500 to-green-600 text-white border-0",
  "Monitoramento": "bg-gradient-to-r from-orange-500 to-orange-600 text-white border-0",
  "Finalização": "bg-gradient-to-r from-slate-500 to-slate-600 text-white border-0"
};

export default function ProjectPreview({ project, onPrevious, onNext, hasMultiple }: ProjectPreviewProps) {
  const navigate = useNavigate();

  if (!project) return null;

  return (
    <Card 
      className="relative overflow-hidden border-2 hover:shadow-lg transition-shadow cursor-pointer"
      onClick={() => navigate(`/projects/${project.id}`)}
    >
      {/* Background gradient */}
      <div className="absolute inset-0 bg-gradient-to-br from-primary/5 via-transparent to-accent/5" />
      
      <CardContent className="relative p-8">
        {/* Header with navigation */}
        <div className="flex items-start justify-between mb-6">
          <div className="flex-1">
            <div className="flex items-center gap-3 mb-2">
              <h2 className="text-3xl font-bold text-foreground">
                {project.nome}
              </h2>
              {hasMultiple && (
                <div className="flex items-center gap-2">
                  <Button
                    variant="ghost"
                    size="icon"
                    onClick={(e) => {
                      e.stopPropagation();
                      onPrevious();
                    }}
                    className="h-8 w-8 rounded-full"
                  >
                    <ChevronLeft className="h-4 w-4" />
                  </Button>
                  <Button
                    variant="ghost"
                    size="icon"
                    onClick={(e) => {
                      e.stopPropagation();
                      onNext();
                    }}
                    className="h-8 w-8 rounded-full"
                  >
                    <ChevronRight className="h-4 w-4" />
                  </Button>
                </div>
              )}
            </div>
            {project.cliente && (
              <p className="text-lg text-muted-foreground">{project.cliente}</p>
            )}
          </div>
          
          <Badge 
            variant="outline" 
            className={`${stageColors[project.stage as keyof typeof stageColors] || stageColors["Planning"]} px-4 py-2 text-sm font-semibold`}
          >
            {project.stage}
          </Badge>
        </div>

        {/* Main content grid */}
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
          {/* Left column - Progress & Info */}
          <div className="lg:col-span-2 space-y-6">
            {/* Overall Progress */}
            <div>
              <div className="flex items-center justify-between mb-3">
                <span className="text-sm font-semibold text-foreground">Overall Progress</span>
                <span className="text-2xl font-bold text-primary">{project.progress || 0}%</span>
              </div>
              <Progress value={project.progress || 0} className="h-3" />
            </div>

            {/* Stats row */}
            <div className="flex flex-wrap gap-6">
              <div className="flex items-center gap-2">
                <Clock className="h-4 w-4 text-muted-foreground" />
                <div>
                  <p className="text-xs text-muted-foreground">Updated</p>
                  <p className="text-sm font-medium">
                    {formatDistanceToNow(new Date(project.updated_at), {
                      addSuffix: true,
                      locale: enUS
                    })}
                  </p>
                </div>
              </div>

              <div className="flex items-center gap-2">
                <Users className="h-4 w-4 text-muted-foreground" />
                <div>
                  <p className="text-xs text-muted-foreground">Team</p>
                  <p className="text-sm font-medium">{project.team_count || 0} members</p>
                </div>
              </div>

              {project.stages && (
                <div className="flex items-center gap-2">
                  <FileText className="h-4 w-4 text-muted-foreground" />
                  <div>
                    <p className="text-xs text-muted-foreground">Stages</p>
                    <p className="text-sm font-medium">{project.stages.length} total</p>
                  </div>
                </div>
              )}
            </div>

            {/* Team Members */}
            {project.team_members && project.team_members.length > 0 && (
              <Card className="bg-muted/30">
                <CardContent className="p-4">
                  <div className="flex items-center gap-3 mb-3">
                    <div className="w-8 h-8 rounded-full bg-primary/10 flex items-center justify-center shrink-0">
                      <Users className="h-4 w-4 text-primary" />
                    </div>
                    <p className="text-sm font-semibold text-foreground">Team Members</p>
                  </div>
                  <TooltipProvider>
                    <div className="flex flex-wrap items-center gap-2">
                      {project.team_members.slice(0, 6).map((member: any, index: number) => (
                        <Tooltip key={member.id || index}>
                          <TooltipTrigger asChild>
                            <Avatar className="h-9 w-9 border-2 border-background cursor-pointer hover:scale-110 transition-transform">
                              <AvatarImage src={`https://api.dicebear.com/7.x/initials/svg?seed=${member.nome}`} />
                              <AvatarFallback className="bg-primary/10 text-primary text-xs font-semibold">
                                {member.nome.split(' ').map((n: string) => n[0]).join('').slice(0, 2).toUpperCase()}
                              </AvatarFallback>
                            </Avatar>
                          </TooltipTrigger>
                          <TooltipContent>
                            <div className="text-left">
                              <p className="font-semibold">{member.nome}</p>
                              <p className="text-xs text-muted-foreground">{member.cargo}</p>
                              <p className="text-xs text-muted-foreground">{member.email}</p>
                            </div>
                          </TooltipContent>
                        </Tooltip>
                      ))}
                      {project.team_members.length > 6 && (
                        <div className="h-9 w-9 rounded-full bg-muted border-2 border-background flex items-center justify-center">
                          <span className="text-xs font-semibold text-muted-foreground">
                            +{project.team_members.length - 6}
                          </span>
                        </div>
                      )}
                    </div>
                  </TooltipProvider>
                </CardContent>
              </Card>
            )}
          </div>

          {/* Right column - Actions */}
          <div className="space-y-4">
            <Button 
              className="w-full h-auto py-4 flex items-center justify-between group"
              onClick={(e) => {
                e.stopPropagation();
                navigate(`/projects/${project.id}`);
              }}
            >
              <span className="text-base font-semibold">View Project Details</span>
              <ArrowRight className="h-5 w-5 group-hover:translate-x-1 transition-transform" />
            </Button>

            {/* Next Action Card */}
            <Card className="bg-gradient-to-br from-primary/10 to-accent/10 border-primary/20">
              <CardContent className="p-4">
                <div className="flex items-start gap-3">
                  <div className="w-8 h-8 rounded-full bg-primary/20 flex items-center justify-center shrink-0">
                    <Sparkles className="h-4 w-4 text-primary" />
                  </div>
                  <div>
                    <p className="text-sm font-semibold text-foreground mb-1">Recommended Action</p>
                    <p className="text-xs text-muted-foreground mb-3">
                      Continue project development
                    </p>
                    <Button 
                      variant="outline" 
                      size="sm"
                      className="w-full"
                      onClick={(e) => {
                        e.stopPropagation();
                        navigate(`/projects/${project.id}/setup`);
                      }}
                    >
                      Continue Setup
                      <ArrowRight className="h-3 w-3 ml-2" />
                    </Button>
                  </div>
                </div>
              </CardContent>
            </Card>
          </div>
        </div>
      </CardContent>
    </Card>
  );
}
