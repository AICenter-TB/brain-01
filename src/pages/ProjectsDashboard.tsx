import { useState } from "react";
import Header from "@/components/Header";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Slider } from "@/components/ui/slider";
import { Badge } from "@/components/ui/badge";
import { Progress } from "@/components/ui/progress";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { useProjects } from "@/hooks/useProjects";
import { Plus, Search, Filter, FileText, Clock, Users, Activity } from "lucide-react";
import { useNavigate } from "react-router-dom";
import { formatDistanceToNow } from "date-fns";
import { ptBR } from "date-fns/locale";

const stageColors = {
  "Diagnóstico Interno": "bg-purple-100 text-purple-800 border-purple-200",
  "Desenvolvimento": "bg-blue-100 text-blue-800 border-blue-200",
  "Mapeamento de Competências": "bg-yellow-100 text-yellow-800 border-yellow-200",
  "Planejamento": "bg-gray-100 text-gray-800 border-gray-200",
  "Execução": "bg-green-100 text-green-800 border-green-200",
  "Monitoramento": "bg-orange-100 text-orange-800 border-orange-200",
  "Finalização": "bg-slate-100 text-slate-800 border-slate-200"
};

export default function ProjectsDashboard() {
  const navigate = useNavigate();
  const { projects, isLoading } = useProjects();
  
  // Estados dos filtros
  const [stageFilter, setStageFilter] = useState("all");
  const [sortBy, setSortBy] = useState("updated_at");
  const [progressRange, setProgressRange] = useState([0, 100]);
  const [searchTerm, setSearchTerm] = useState("");

  const handleCreateProject = () => {
    navigate("/projects/new");
  };

  // Filtrar e ordenar projetos
  const filteredProjects = projects
    .filter(project => {
      // Filtro por estágio
      if (stageFilter !== "all" && project.stage !== stageFilter) return false;
      
      // Filtro por progresso
      const progress = project.progress || 0;
      if (progress < progressRange[0] || progress > progressRange[1]) return false;
      
      // Filtro por busca no título
      if (searchTerm && !project.nome.toLowerCase().includes(searchTerm.toLowerCase())) return false;
      
      return true;
    })
    .sort((a, b) => {
      switch (sortBy) {
        case "name":
          return a.nome.localeCompare(b.nome);
        case "progress":
          return (b.progress || 0) - (a.progress || 0);
        case "created_at":
          return new Date(b.created_at).getTime() - new Date(a.created_at).getTime();
        default: // updated_at
          return new Date(b.updated_at).getTime() - new Date(a.updated_at).getTime();
      }
    });

  // Extrair estágios únicos para o filtro
  const uniqueStages = Array.from(new Set(projects.map(p => p.stage).filter(Boolean)));

  return (
    <div className="min-h-screen bg-background">
      <Header />
      
      <main className="container mx-auto px-4 py-8 space-y-8">
        {/* Header Section */}
        <div className="flex items-center justify-between">
          <div>
            <h1 className="text-4xl font-bold text-foreground mb-2">
              Dashboard do Projeto
            </h1>
          </div>
          <Button onClick={handleCreateProject} className="flex items-center gap-2">
            <Plus className="h-4 w-4" />
            Novo Projeto
          </Button>
        </div>

        {/* Projects Section */}
        <Card>
          <CardHeader className="border-b">
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 bg-primary/10 rounded-lg flex items-center justify-center">
                <FileText className="h-5 w-5 text-primary" />
              </div>
              <div>
                <CardTitle className="text-xl">Projetos Recentes</CardTitle>
                <p className="text-sm text-muted-foreground">
                  Acompanhe o progresso dos seus projetos ativos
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
                  <span className="font-medium">Filtros</span>
                </div>
                
                <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
                  {/* Filtro por Estágio */}
                  <div>
                    <label className="text-sm font-medium mb-2 block">Estágio</label>
                    <Select value={stageFilter} onValueChange={setStageFilter}>
                      <SelectTrigger>
                        <SelectValue placeholder="Todos os estágios" />
                      </SelectTrigger>
                      <SelectContent>
                        <SelectItem value="all">Todos os estágios</SelectItem>
                        {uniqueStages.map(stage => (
                          <SelectItem key={stage} value={stage}>{stage}</SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  </div>

                  {/* Ordenar por */}
                  <div>
                    <label className="text-sm font-medium mb-2 block">Ordenar por</label>
                    <Select value={sortBy} onValueChange={setSortBy}>
                      <SelectTrigger>
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent>
                        <SelectItem value="updated_at">Última Atualização</SelectItem>
                        <SelectItem value="created_at">Data de Criação</SelectItem>
                        <SelectItem value="name">Nome</SelectItem>
                        <SelectItem value="progress">Progresso</SelectItem>
                      </SelectContent>
                    </Select>
                  </div>

                  {/* Filtro por Progresso */}
                  <div>
                    <label className="text-sm font-medium mb-2 block">
                      Progresso ({progressRange[0]}% - {progressRange[1]}%)
                    </label>
                    <Slider
                      value={progressRange}
                      onValueChange={setProgressRange}
                      max={100}
                      min={0}
                      step={5}
                      className="mt-2"
                    />
                  </div>

                  {/* Buscar no título */}
                  <div>
                    <label className="text-sm font-medium mb-2 block">Buscar no título</label>
                    <Input
                      placeholder="Digite para buscar..."
                      value={searchTerm}
                      onChange={(e) => setSearchTerm(e.target.value)}
                    />
                  </div>
                </div>
              </CardContent>
            </Card>

            {/* Lista de Projetos */}
            {isLoading ? (
              <div className="text-center py-8">
                <p className="text-muted-foreground">Carregando projetos...</p>
              </div>
            ) : filteredProjects.length > 0 ? (
              <div className="grid gap-6 md:grid-cols-2 lg:grid-cols-3">
                {filteredProjects.map((project) => (
                  <Card key={project.id} className="hover:shadow-md transition-shadow">
                    <CardContent className="p-6">
                      {/* Header do Card */}
                      <div className="mb-4">
                        <h3 className="font-semibold text-lg mb-1">
                          {project.nome} {project.cliente && `- ${project.cliente}`}
                        </h3>
                        <Badge 
                          variant="outline" 
                          className={stageColors[project.stage as keyof typeof stageColors] || stageColors["Planejamento"]}
                        >
                          {project.stage}
                        </Badge>
                      </div>

                      {/* Progresso */}
                      <div className="mb-4">
                        <div className="flex justify-between items-center mb-2">
                          <span className="text-sm font-medium">Progresso</span>
                          <span className="text-sm font-bold">{project.progress || 0}%</span>
                        </div>
                        <Progress value={project.progress || 0} className="h-2" />
                      </div>

                      {/* Footer do Card */}
                      <div className="flex items-center justify-between text-xs text-muted-foreground">
                        <div className="flex items-center gap-4">
                          <div className="flex items-center gap-1">
                            <Clock className="h-3 w-3" />
                            {formatDistanceToNow(new Date(project.updated_at), { 
                              addSuffix: true, 
                              locale: ptBR 
                            })}
                          </div>
                          <div className="flex items-center gap-1">
                            <Users className="h-3 w-3" />
                            {project.team_count || 0}
                          </div>
                          <div className="flex items-center gap-1">
                            <Activity className="h-3 w-3" />
                            Ativo
                          </div>
                        </div>
                      </div>

                      {/* Avatares dos colaboradores */}
                      {project.team_members.length > 0 && (
                        <div className="flex items-center gap-1 mt-3">
                          {project.team_members.slice(0, 4).map((member, index) => (
                            <Avatar key={member.id} className="h-6 w-6 border-2 border-background">
                              <AvatarFallback className="text-xs bg-primary/10 text-primary">
                                {member.nome.split(' ').map(n => n[0]).join('').substring(0, 2).toUpperCase()}
                              </AvatarFallback>
                            </Avatar>
                          ))}
                          {project.team_members.length > 4 && (
                            <div className="h-6 w-6 rounded-full bg-muted border-2 border-background flex items-center justify-center">
                              <span className="text-xs text-muted-foreground">
                                +{project.team_members.length - 4}
                              </span>
                            </div>
                          )}
                          <span className="text-xs text-muted-foreground ml-1">colaboradores</span>
                        </div>
                      )}
                    </CardContent>
                  </Card>
                ))}
              </div>
            ) : (
              <div className="text-center py-8">
                <p className="text-muted-foreground mb-4">
                  {projects.length === 0 ? "Nenhum projeto encontrado." : "Nenhum projeto corresponde aos filtros aplicados."}
                </p>
                {projects.length === 0 && (
                  <Button onClick={handleCreateProject}>
                    <Plus className="h-4 w-4 mr-2" />
                    Criar Primeiro Projeto
                  </Button>
                )}
              </div>
            )}
          </CardContent>
        </Card>
      </main>
    </div>
  );
}