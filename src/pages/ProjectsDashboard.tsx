import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Slider } from "@/components/ui/slider";
import { Badge } from "@/components/ui/badge";
import { Progress } from "@/components/ui/progress";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { Accordion, AccordionContent, AccordionItem, AccordionTrigger } from "@/components/ui/accordion";
import { useProjects } from "@/hooks/useProjects";
import { Plus, Filter, FileText, Clock, Users, Activity, Eye, MapPin, ChevronDown } from "lucide-react";
import { useNavigate } from "react-router-dom";
import { formatDistanceToNow } from "date-fns";
import { enUS } from "date-fns/locale";
import { useProjectVectorization } from "@/hooks/useProjectVectorization";
const stageColors: Record<string, string> = {
  "Internal Diagnosis": "bg-purple-600 text-white",
  "Development": "bg-blue-600 text-white",
  "Competency Mapping": "bg-yellow-600 text-white",
  "Planning": "bg-gray-600 text-white",
  "Execution": "bg-green-600 text-white",
  "Monitoring": "bg-orange-600 text-white",
  "Finalization": "bg-slate-600 text-white",
  "Diagnóstico Interno": "bg-purple-600 text-white",
  "Desenvolvimento": "bg-blue-600 text-white",
  "Mapeamento de Competências": "bg-yellow-600 text-white",
  "Planejamento": "bg-gray-600 text-white",
  "Execução": "bg-green-600 text-white",
  "Monitoramento": "bg-orange-600 text-white",
  "Finalização": "bg-slate-600 text-white",
  "Interview Co-Creator": "bg-purple-600 text-white",
  "default": "bg-coral text-white"
};

const getStageColor = (stage: string | null | undefined) => {
  if (!stage) return stageColors["default"];
  return stageColors[stage] || stageColors["default"];
};
export default function ProjectsDashboard() {
  const navigate = useNavigate();
  const {
    projects,
    isLoading
  } = useProjects();
  const {
    vectorizeProject,
    isVectorizing
  } = useProjectVectorization();

  // Estados dos filtros
  const [stageFilter, setStageFilter] = useState("all");
  const [sortBy, setSortBy] = useState("updated_at");
  const [progressRange, setProgressRange] = useState([0, 100]);
  const [searchTerm, setSearchTerm] = useState("");
  const [previewIndex, setPreviewIndex] = useState(0);
  const handleCreateProject = () => {
    navigate("/projects/new");
  };
  const handleVectorizeProject = async (projectId: string, e: React.MouseEvent) => {
    e.stopPropagation(); // Evita navegação do card
    await vectorizeProject(projectId);
  };

  // Filtrar e ordenar projetos
  const filteredProjects = projects.filter(project => {
    // Filtro por estágio
    if (stageFilter !== "all" && project.stage !== stageFilter) return false;

    // Filtro por progresso
    const progress = project.progress || 0;
    if (progress < progressRange[0] || progress > progressRange[1]) return false;

    // Filter by title search
    if (searchTerm && !project.nome.toLowerCase().includes(searchTerm.toLowerCase())) return false;
    return true;
  }).sort((a, b) => {
    switch (sortBy) {
      case "name":
        return a.nome.localeCompare(b.nome);
      case "progress":
        return (b.progress || 0) - (a.progress || 0);
      case "created_at":
        return new Date(b.created_at).getTime() - new Date(a.created_at).getTime();
      default:
        // updated_at
        return new Date(b.updated_at).getTime() - new Date(a.updated_at).getTime();
    }
  });

  // Extrair estágios únicos para o filtro
  const uniqueStages = Array.from(new Set(projects.map(p => p.stage).filter(Boolean)));

  // Get most recent projects for accordion (limit to 3)
  const recentProjects = [...projects]
    .sort((a, b) => new Date(b.updated_at).getTime() - new Date(a.updated_at).getTime())
    .slice(0, 3);

  const scrollToRecent = () => {
    const element = document.getElementById("recent-projects-section");
    element?.scrollIntoView({ behavior: "smooth" });
  };
  return <div className="min-h-full bg-background">
      
      <main className="container mx-auto px-4 py-8 space-y-8">
        {/* Header Section */}
        <div className="flex items-center justify-between">
          <div>
            <h1 className="text-4xl font-bold text-foreground mb-2">
              Projects Dashboard
            </h1>
            <p className="text-muted-foreground">
              Track and manage all your projects
            </p>
          </div>
          <Button onClick={handleCreateProject} className="flex items-center gap-2">
            <Plus className="h-4 w-4" />
            New Project
          </Button>
        </div>

        {/* Continue from where you stopped - Accordion */}
        {recentProjects.length > 0 && (
          <div>
            <div className="mb-4">
              <h2 className="text-2xl font-bold text-foreground mb-1">Continue Where You Stopped</h2>
              <p className="text-sm text-muted-foreground">Your most recent projects are waiting for you</p>
            </div>
            
            <Card>
              <CardContent className="p-0">
                <Accordion type="single" collapsible className="w-full">
                  {recentProjects.map((project, index) => (
                    <AccordionItem key={project.id} value={`item-${index}`} className="border-b last:border-0">
                      <AccordionTrigger className="px-6 py-4 hover:no-underline hover:bg-muted/50">
                        <div className="flex items-center justify-between w-full pr-4">
                          <div className="flex flex-col items-start gap-2">
                            <span className="font-semibold text-foreground text-left">
                              {project.nome}
                              {project.cliente && (
                                <span className="text-muted-foreground font-normal"> – {project.cliente}</span>
                              )}
                            </span>
                            <div className="flex flex-wrap gap-2">
                              <Badge className={`${getStageColor(project.stage)} px-3 py-1 text-xs font-medium rounded-full`}>
                                {project.stage || "No Stage"}
                              </Badge>
                              {project.tipo_projeto && (
                                <Badge variant="outline" className="px-3 py-1 text-xs font-medium rounded-full border-muted-foreground/30">
                                  {project.tipo_projeto}
                                </Badge>
                              )}
                            </div>
                          </div>
                          <span className="text-sm text-muted-foreground whitespace-nowrap ml-4">
                            {formatDistanceToNow(new Date(project.updated_at), { addSuffix: true, locale: enUS })}
                          </span>
                        </div>
                      </AccordionTrigger>
                      <AccordionContent className="px-6 pb-4">
                        <div className="space-y-4">
                          <div className="flex items-center gap-4 text-sm text-muted-foreground">
                            <div className="flex items-center gap-1">
                              <Clock className="h-4 w-4" />
                              <span>{project.stages?.length || 0} Stages</span>
                            </div>
                            <div className="flex items-center gap-1">
                              <Users className="h-4 w-4" />
                              <span>{project.team_count || 0} Team</span>
                            </div>
                          </div>
                          <Progress value={project.progress || 0} className="h-2" />
                          <Button 
                            onClick={() => navigate(`/projects/${project.id}`)}
                            className="w-full"
                            variant="default"
                          >
                            View Project Details
                          </Button>
                        </div>
                      </AccordionContent>
                    </AccordionItem>
                  ))}
                </Accordion>
                
                <div className="p-4 border-t bg-muted/30">
                  <Button 
                    onClick={scrollToRecent}
                    variant="ghost" 
                    className="w-full"
                  >
                    View More
                  </Button>
                </div>
              </CardContent>
            </Card>
          </div>
        )}

        {/* Projects Section */}
        <Card id="recent-projects-section">
          <CardHeader className="border-b">
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 bg-primary/10 rounded-lg flex items-center justify-center">
                <FileText className="h-5 w-5 text-primary" />
              </div>
              <div>
                <CardTitle className="text-xl">Recent Projects</CardTitle>
                <p className="text-sm text-muted-foreground">
                  Track the progress of your active projects
                </p>
              </div>
            </div>
          </CardHeader>

          <CardContent className="p-6">
            {/* Filtros */}
            <Card className="mb-6">
              <CardContent className="p-4">
                <div className="flex items-center gap-2 mb-4">
                  <Filter className="h-4 w-4" />
                  <span className="font-medium">Filters</span>
                </div>
                
                <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
                  {/* Stage Filter */}
                  <div>
                    <label className="text-sm font-medium mb-2 block">Stage</label>
                    <Select value={stageFilter} onValueChange={setStageFilter}>
                      <SelectTrigger>
                        <SelectValue placeholder="All stages" />
                      </SelectTrigger>
                      <SelectContent>
                        <SelectItem value="all">All stages</SelectItem>
                        {uniqueStages.map(stage => <SelectItem key={stage} value={stage}>{stage}</SelectItem>)}
                      </SelectContent>
                    </Select>
                  </div>

                  {/* Sort by */}
                  <div>
                    <label className="text-sm font-medium mb-2 block">Sort by</label>
                    <Select value={sortBy} onValueChange={setSortBy}>
                      <SelectTrigger>
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent>
                        <SelectItem value="updated_at">Last Updated</SelectItem>
                        <SelectItem value="created_at">Creation Date</SelectItem>
                        <SelectItem value="name">Name</SelectItem>
                        <SelectItem value="progress">Progress</SelectItem>
                      </SelectContent>
                    </Select>
                  </div>

                  {/* Progress Filter */}
                  <div>
                    <label className="text-sm font-medium mb-2 block">
                      Progress ({progressRange[0]}% - {progressRange[1]}%)
                    </label>
                    <Slider value={progressRange} onValueChange={setProgressRange} max={100} min={0} step={5} className="mt-2" />
                  </div>

                  {/* Search by title */}
                  <div>
                    <label className="text-sm font-medium mb-2 block">Search by title</label>
                    <Input placeholder="Type to search..." value={searchTerm} onChange={e => setSearchTerm(e.target.value)} />
                  </div>
                </div>
              </CardContent>
            </Card>

            {/* Project List */}
            {isLoading ? <div className="text-center py-8">
                <p className="text-muted-foreground">Loading projects...</p>
              </div> : filteredProjects.length > 0 ? <div className="grid gap-6 md:grid-cols-2 lg:grid-cols-3">
                {filteredProjects.map(project => <Card 
                    key={project.id} 
                    className="hover:shadow-md transition-shadow cursor-pointer group"
                    onClick={() => navigate(`/projects/${project.id}`)}
                  >
                    <CardContent className="p-6">
                      {/* Card Header */}
                      <div className="mb-4">
                        <h3 className="font-semibold text-lg mb-2 line-clamp-2">
                          {project.nome}
                          {project.cliente && (
                            <span className="text-muted-foreground font-normal text-base"> – {project.cliente}</span>
                          )}
                        </h3>
                        <div className="flex flex-wrap gap-2">
                          <Badge className={`${getStageColor(project.stage)} px-3 py-1 text-xs font-medium rounded-full`}>
                            {project.stage || "No Stage"}
                          </Badge>
                          {project.tipo_projeto && (
                            <Badge variant="outline" className="px-3 py-1 text-xs font-medium rounded-full border-muted-foreground/30">
                              {project.tipo_projeto}
                            </Badge>
                          )}
                        </div>
                      </div>

                      {/* Progress */}
                      <div className="mb-4">
                        <div className="flex justify-between items-center mb-2">
                          <span className="text-sm font-medium">Progress</span>
                          <span className="text-sm font-bold">{project.progress || 0}%</span>
                        </div>
                        <Progress value={project.progress || 0} className="h-2" />
                      </div>

                      {/* Stages */}
                      {project.stages && project.stages.length > 0 && <div className="mb-4">
                          <div className="flex items-center gap-1 mb-2">
                            <MapPin className="h-3 w-3 text-muted-foreground" />
                            <span className="text-sm font-medium">Stages ({project.stages.length})</span>
                          </div>
                          <div className="flex flex-wrap gap-1">
                            {project.stages.slice(0, 3).map(stage => <Badge key={stage.id} variant="secondary" className="text-xs px-2 py-0.5">
                                {stage.nome}
                              </Badge>)}
                            {project.stages.length > 3 && <Badge variant="outline" className="text-xs px-2 py-0.5">
                                +{project.stages.length - 3} more
                              </Badge>}
                          </div>
                        </div>}

                      {/* Card Footer */}
                      <div className="space-y-3">
                        <div className="flex items-center justify-between text-xs text-muted-foreground">
                          <div className="flex items-center gap-4">
                            <div className="flex items-center gap-1">
                              <Clock className="h-3 w-3" />
                              {formatDistanceToNow(new Date(project.updated_at), {
                          addSuffix: true,
                          locale: enUS
                        })}
                            </div>
                            <div className="flex items-center gap-1">
                              <Users className="h-3 w-3" />
                              {project.team_count || 0}
                            </div>
                            <div className="flex items-center gap-1">
                              <Activity className="h-3 w-3" />
                              Active
                            </div>
                          </div>
                        </div>

                        {/* Team member avatars */}
                        {project.team_members.length > 0 && <div className="flex items-center gap-1 justify-between">
                            <div className="flex items-center gap-1">
                              {project.team_members.slice(0, 4).map((member, index) => <Avatar key={member.id} className="h-6 w-6 border-2 border-background">
                                  <AvatarFallback className="text-xs bg-primary/10 text-primary">
                                    {member.nome.split(' ').map(n => n[0]).join('').substring(0, 2).toUpperCase()}
                                  </AvatarFallback>
                                </Avatar>)}
                              {project.team_members.length > 4 && <div className="h-6 w-6 rounded-full bg-muted border-2 border-background flex items-center justify-center">
                                  <span className="text-xs text-muted-foreground">
                                    +{project.team_members.length - 4}
                                  </span>
                                </div>}
                              <span className="text-xs text-muted-foreground ml-1">collaborators</span>
                            </div>
                          </div>}

                        {/* Action Buttons */}
                        <div className="flex gap-2 opacity-0 group-hover:opacity-100 transition-opacity">
                          <Button 
                            variant="outline" 
                            size="sm" 
                            className="flex-1" 
                            onClick={(e) => {
                              e.stopPropagation();
                              navigate(`/projects/${project.id}`);
                            }}
                          >
                            <Eye className="h-3 w-3 mr-2" />
                            View Details
                          </Button>
                          
                        </div>
                      </div>
                    </CardContent>
                  </Card>)}
              </div> : <div className="text-center py-8">
                <p className="text-muted-foreground mb-4">
                  {projects.length === 0 ? "No projects found." : "No projects match the applied filters."}
                </p>
                {projects.length === 0 && <Button onClick={handleCreateProject}>
                    <Plus className="h-4 w-4 mr-2" />
                    Create First Project
                  </Button>}
              </div>}
          </CardContent>
        </Card>
      </main>
    </div>;
}