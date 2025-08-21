import { useState } from "react";
import { useNavigate } from "react-router-dom";
import { ChevronLeft, Download, CheckCircle, AlertTriangle, FileText, Target, Users, Calendar, Settings } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import Header from "@/components/Header";
import ProjectStepper from "@/components/project-setup/ProjectStepper";
import SummaryCard from "@/components/project-setup/SummaryCard";
import { useToast } from "@/hooks/use-toast";
import { useProjectSetupStore } from "@/lib/stores/projectSetupStore";
import { buildProjectPayload, validateProject, downloadJson } from "@/lib/project/buildPayload";

const ProjectSetupStep6 = () => {
  const navigate = useNavigate();
  const { toast } = useToast();
  const store = useProjectSetupStore();
  
  const totalSteps = 6;
  const currentStep = 6;
  const progress = Math.round((currentStep / totalSteps) * 100);

  const [isSubmitting, setIsSubmitting] = useState(false);

  const validation = validateProject(store);
  const canFinalize = validation.isValid;

  const handlePrevious = () => {
    navigate("/projects/new/step-5");
  };

  const handleSaveDraft = () => {
    const payload = buildProjectPayload(store, "draft");
    // Save to localStorage as draft
    localStorage.setItem('project-draft', JSON.stringify(payload));
    
    toast({
      title: "Rascunho salvo",
      description: "Suas informações foram salvas localmente."
    });
  };

  const handleExportJson = () => {
    const payload = buildProjectPayload(store, "draft");
    downloadJson(payload, `projeto-draft.json`);
    
    toast({
      title: "JSON exportado",
      description: "O arquivo foi baixado com sucesso."
    });
  };

  const handleFinalize = async () => {
    if (!canFinalize) {
      const errors = validation.errors.join(" / ");
      toast({
        variant: "destructive",
        title: "Formulários incompletos",
        description: `Preencha: ${errors}`
      });
      return;
    }

    setIsSubmitting(true);
    
    try {
      const payload = buildProjectPayload(store, "active");
      
      // Mock project creation - replace with actual API call
      await new Promise(resolve => setTimeout(resolve, 1000));
      
      // Clear store after successful creation
      store.reset();
      
      toast({
        title: "Projeto criado com sucesso!",
        description: "Redirecionando para o dashboard..."
      });
      
      // Mock redirect to project dashboard
      setTimeout(() => {
        navigate("/");
      }, 2000);
      
    } catch (error) {
      toast({
        variant: "destructive",
        title: "Erro ao criar projeto",
        description: "Tente novamente em alguns instantes."
      });
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div className="min-h-screen bg-background">
      <Header />
      
      <main className="max-w-6xl mx-auto px-6 py-8">
        {/* Page Header */}
        <div className="mb-6">
          <div>
            <h1 className="text-2xl sm:text-3xl font-semibold text-[#110039] mb-1">
              Project Setup
            </h1>
            <p className="text-slate-500">
              Set up your project in a few steps
            </p>
          </div>
        </div>

        {/* Stepper */}
        <div className="mt-4 mb-8">
          <ProjectStepper currentStep={currentStep} totalSteps={totalSteps} />
        </div>

        {/* Completion Banner */}
        <div className="bg-white rounded-2xl border border-slate-200 p-8 mb-8 text-center">
          <div className="flex justify-center mb-4">
            <div className="w-16 h-16 bg-green-100 rounded-full flex items-center justify-center">
              <CheckCircle className="w-8 h-8 text-green-600" />
            </div>
          </div>
          <h2 className="text-2xl font-semibold text-[#110039] mb-2">
            Configuração Concluída!
          </h2>
          <p className="text-slate-600">
            Revise as informações do seu projeto antes de finalizar
          </p>
        </div>

        {/* Summary Sections */}
        <div className="space-y-6">
          {/* Basic Information */}
          <SummaryCard
            title="Informações Básicas"
            icon={FileText}
            editLink="/projects/new/step-1"
            hasError={validation.errors.includes("Informações Básicas")}
          >
            <div className="space-y-4">
              <div>
                <span className="font-medium text-slate-700">Nome:</span>
                <div className="text-slate-600 mt-1">
                  {store.basicInfo?.nomeProjeto || "Não informado"}
                </div>
              </div>
              <div>
                <span className="font-medium text-slate-700">Tipo:</span>
                <div className="text-slate-600 mt-1">
                  {store.basicInfo?.tipoProjeto || "Não informado"}
                </div>
              </div>
              <div>
                <span className="font-medium text-slate-700">Descrição:</span>
                <div className="text-slate-600 mt-1">
                  {store.basicInfo?.descricao || "Não informado"}
                </div>
              </div>
            </div>
          </SummaryCard>

          {/* Scope & Objectives */}
          <SummaryCard
            title="Escopo & Objetivos"
            icon={Target}
            editLink="/projects/new/step-2"
            hasError={validation.errors.includes("Escopo & Objetivos")}
          >
            <div className="space-y-4">
              <div>
                <span className="font-medium text-slate-700">Não informado</span>
                <div className="text-slate-500 mt-1">Nenhuma área de foco definida</div>
              </div>
              <div>
                <span className="font-medium text-slate-700">Não informado</span>
                <div className="text-slate-500 mt-1">Nenhum objetivo definido</div>
              </div>
            </div>
          </SummaryCard>

          {/* Team */}
          <SummaryCard
            title={`Time (${store.getTeamMembers().length} membros)`}
            icon={Users}
            editLink="/projects/new/step-3"
            hasError={validation.errors.includes("Time")}
          >
            <div className="text-slate-500">
              {store.hasTeamMembers() ? (
                <span>Nenhum membro do time adicionado</span>
              ) : (
                <span>Nenhum membro do time adicionado</span>
              )}
            </div>
          </SummaryCard>

          {/* Schedule */}
          <SummaryCard
            title="Cronograma"
            icon={Calendar}
            editLink="/projects/new/step-4"
            hasError={validation.errors.includes("Cronograma")}
          >
            <div className="text-slate-500">
              Nenhuma etapa definida
            </div>
          </SummaryCard>

          {/* Preferences */}
          <SummaryCard
            title="Preferências"
            icon={Settings}
            editLink="/projects/new/step-5"
          >
            <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
              <div>
                <span className="font-medium text-slate-700">Timeline do Projeto</span>
                <div className="text-slate-500 mt-1">Nenhuma definida</div>
              </div>
              <div>
                <span className="font-medium text-slate-700">Comunicação</span>
                <div className="text-slate-500 mt-1">Nenhuma definida</div>
              </div>
              <div>
                <span className="font-medium text-slate-700">Relatório</span>
                <div className="text-slate-500 mt-1">Nenhuma definida</div>
              </div>
            </div>
          </SummaryCard>
        </div>

        {/* Navigation */}
        <div className="flex flex-col sm:flex-row items-center justify-between mt-8 pt-6 border-t border-slate-200 gap-4">
          <Button
            variant="secondary"
            onClick={handlePrevious}
            className="flex items-center gap-2 w-full sm:w-auto"
          >
            <ChevronLeft className="w-4 h-4" />
            Anterior
          </Button>

          <div className="flex flex-col sm:flex-row gap-3 w-full sm:w-auto">
            <Button
              variant="ghost"
              onClick={handleSaveDraft}
              className="w-full sm:w-auto"
            >
              Salvar Rascunho
            </Button>
            
            <Button
              variant="outline"
              onClick={handleExportJson}
              className="flex items-center gap-2 w-full sm:w-auto"
            >
              <Download className="w-4 h-4" />
              Exportar JSON
            </Button>
            
            <Button
              onClick={handleFinalize}
              disabled={!canFinalize || isSubmitting}
              className="flex items-center gap-2 bg-[#E74266] text-white border border-[#E74266] hover:bg-[#cf3c5c] hover:border-[#cf3c5c] focus-visible:ring-2 focus-visible:ring-[#E74266]/40 w-full sm:w-auto"
            >
              {isSubmitting ? "Criando..." : "Finalizar & Criar Projeto"}
            </Button>
          </div>
        </div>
      </main>
    </div>
  );
};

export default ProjectSetupStep6;