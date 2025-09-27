import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Brain, Settings, Layers, Target } from "lucide-react";
import { AgentsManagement } from "@/components/ai-center/AgentsManagement";
import { StageCategoriesManagement } from "@/components/ai-center/StageCategoriesManagement";
import { StagesManagement } from "@/components/ai-center/StagesManagement";

export default function AICenter() {
  return (
    <div className="min-h-screen bg-background">
      <div className="container mx-auto p-6">
        <div className="mb-8">
          <h1 className="text-3xl font-bold text-foreground mb-2">AI Center</h1>
          <p className="text-muted-foreground">
            Gerencie agentes de IA, categorias de etapas e etapas do sistema
          </p>
        </div>

        <Tabs defaultValue="agents" className="space-y-6">
          <TabsList className="grid w-full grid-cols-3">
            <TabsTrigger value="agents" className="flex items-center gap-2">
              <Brain className="w-4 h-4" />
              Agentes
            </TabsTrigger>
            <TabsTrigger value="stage-categories" className="flex items-center gap-2">
              <Layers className="w-4 h-4" />
              Categorias de Etapas
            </TabsTrigger>
            <TabsTrigger value="stages" className="flex items-center gap-2">
              <Target className="w-4 h-4" />
              Etapas
            </TabsTrigger>
          </TabsList>

          <TabsContent value="agents">
            <Card>
              <CardHeader>
                <CardTitle className="flex items-center gap-2">
                  <Brain className="w-5 h-5" />
                  Gerenciamento de Agentes
                </CardTitle>
                <CardDescription>
                  Crie, edite e gerencie agentes de IA do sistema
                </CardDescription>
              </CardHeader>
              <CardContent>
                <AgentsManagement />
              </CardContent>
            </Card>
          </TabsContent>

          <TabsContent value="stage-categories">
            <Card>
              <CardHeader>
                <CardTitle className="flex items-center gap-2">
                  <Layers className="w-5 h-5" />
                  Categorias de Etapas
                </CardTitle>
                <CardDescription>
                  Organize etapas em categorias para melhor estruturação
                </CardDescription>
              </CardHeader>
              <CardContent>
                <StageCategoriesManagement />
              </CardContent>
            </Card>
          </TabsContent>

          <TabsContent value="stages">
            <Card>
              <CardHeader>
                <CardTitle className="flex items-center gap-2">
                  <Target className="w-5 h-5" />
                  Gerenciamento de Etapas
                </CardTitle>
                <CardDescription>
                  Configure etapas do processo e seus requisitos
                </CardDescription>
              </CardHeader>
              <CardContent>
                <StagesManagement />
              </CardContent>
            </Card>
          </TabsContent>
        </Tabs>
      </div>
    </div>
  );
}