import { useState } from "react";
import Header from "@/components/Header";
import { VectorSearch } from "@/components/VectorSearch";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { useMarketingPlans } from "@/hooks/useMarketingPlans";
import { useProjectVectorization } from "@/hooks/useProjectVectorization";
import { Plus, Search, Database, Zap } from "lucide-react";
import { useNavigate } from "react-router-dom";

export default function ProjectsDashboard() {
  const navigate = useNavigate();
  const { plans, isLoading } = useMarketingPlans();
  const { vectorizeProject, isVectorizing } = useProjectVectorization();

  const handleCreateProject = () => {
    navigate("/projects/new");
  };

  const handleVectorizeProject = async (projectId: string) => {
    const result = await vectorizeProject(projectId);
    if (result.success) {
      console.log('Projeto vetorizado:', result.document_id);
    }
  };

  return (
    <div className="min-h-screen bg-background">
      <Header />
      
      <main className="container mx-auto px-4 py-8 space-y-8">
        {/* Header Section */}
        <div className="text-center space-y-4">
          <h1 className="whitespace-nowrap leading-tight tracking-tight text-[#110039] text-[clamp(20px,4.5vw,52px)] sm:text-[clamp(24px,4.5vw,56px)] font-bold mb-6">
            Dashboard de Projetos
          </h1>
          <p className="text-xl text-muted-foreground max-w-3xl mx-auto text-center leading-relaxed">
            Gerencie e encontre seus projetos usando tecnologia de busca vetorial com IA
          </p>
        </div>

        {/* Quick Actions */}
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <Zap className="h-5 w-5" />
              Ações Rápidas
            </CardTitle>
          </CardHeader>
          <CardContent>
            <div className="flex flex-wrap gap-4">
              <Button onClick={handleCreateProject} className="flex items-center gap-2">
                <Plus className="h-4 w-4" />
                Novo Projeto
              </Button>
              <Button variant="outline" className="flex items-center gap-2">
                <Database className="h-4 w-4" />
                Vetorizar Todos os Projetos
              </Button>
            </div>
          </CardContent>
        </Card>

        {/* Main Content Tabs */}
        <Tabs defaultValue="search" className="space-y-6">
          <TabsList className="grid w-full grid-cols-2">
            <TabsTrigger value="search" className="flex items-center gap-2">
              <Search className="h-4 w-4" />
              Busca Vetorial
            </TabsTrigger>
            <TabsTrigger value="projects" className="flex items-center gap-2">
              <Database className="h-4 w-4" />
              Meus Projetos
            </TabsTrigger>
          </TabsList>

          <TabsContent value="search" className="space-y-6">
            <VectorSearch />
          </TabsContent>

          <TabsContent value="projects" className="space-y-6">
            <Card>
              <CardHeader>
                <CardTitle>Projetos Recentes</CardTitle>
              </CardHeader>
              <CardContent>
                {isLoading ? (
                  <div className="text-center py-8">
                    <p className="text-muted-foreground">Carregando projetos...</p>
                  </div>
                ) : plans.length > 0 ? (
                  <div className="grid gap-4">
                    {plans.slice(0, 5).map((plan) => (
                      <Card key={plan.id} className="border-l-4 border-l-primary">
                        <CardHeader className="pb-3">
                          <div className="flex items-start justify-between">
                            <CardTitle className="text-base">{plan.title}</CardTitle>
                            <Button
                              variant="outline"
                              size="sm"
                              onClick={() => handleVectorizeProject(plan.id)}
                              disabled={isVectorizing}
                              className="flex items-center gap-1"
                            >
                              <Database className="h-3 w-3" />
                              Vetorizar
                            </Button>
                          </div>
                        </CardHeader>
                        <CardContent>
                          <p className="text-sm text-muted-foreground line-clamp-2">
                            {plan.content.substring(0, 150)}...
                          </p>
                          <div className="mt-2 flex items-center gap-2 text-xs text-muted-foreground">
                            <span>Tipo: {plan.type}</span>
                            <span>•</span>
                            <span>Status: {plan.status}</span>
                            <span>•</span>
                            <span>Criado em: {new Date(plan.created_at).toLocaleDateString('pt-BR')}</span>
                          </div>
                        </CardContent>
                      </Card>
                    ))}
                  </div>
                ) : (
                  <div className="text-center py-8">
                    <p className="text-muted-foreground">Nenhum projeto encontrado.</p>
                    <Button onClick={handleCreateProject} className="mt-4">
                      <Plus className="h-4 w-4 mr-2" />
                      Criar Primeiro Projeto
                    </Button>
                  </div>
                )}
              </CardContent>
            </Card>
          </TabsContent>
        </Tabs>

        {/* Info Card */}
        <Card className="bg-gradient-to-r from-primary/10 to-primary/5 border-primary/20">
          <CardContent className="pt-6">
            <div className="flex items-start gap-4">
              <div className="rounded-full bg-primary/10 p-3">
                <Search className="h-6 w-6 text-primary" />
              </div>
              <div className="space-y-2">
                <h3 className="font-semibold">Busca Vetorial Inteligente</h3>
                <p className="text-sm text-muted-foreground">
                  Use nossa tecnologia de busca vetorial para encontrar projetos similares baseado no conteúdo e contexto. 
                  Simplesmente descreva o que você está procurando e deixe a IA encontrar os projetos mais relevantes.
                </p>
              </div>
            </div>
          </CardContent>
        </Card>
      </main>
    </div>
  );
}