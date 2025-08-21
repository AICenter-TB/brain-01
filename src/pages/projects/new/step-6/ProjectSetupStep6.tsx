import { useState } from "react";
import { useNavigate } from "react-router-dom";
import { ChevronLeft, Download, CheckCircle, AlertTriangle } from "lucide-react";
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
            editLink="/projects/new/step-1"
            hasError={validation.errors.includes("Informações Básicas")}
          >
            {store.basicInfo ? (
              <div className="space-y-3">
                <div><span className="font-medium">Nome:</span> {store.basicInfo.nomeProjeto}</div>
                <div><span className="font-medium">Tipo:</span> {store.basicInfo.tipoProjeto}</div>
                <div><span className="font-medium">Cliente:</span> {store.basicInfo.cliente}</div>
                <div><span className="font-medium">Setor:</span> {store.basicInfo.setor}</div>
                <div><span className="font-medium">Descrição:</span> {store.basicInfo.descricao}</div>
              </div>
            ) : (
              <p className="text-slate-500">Não informado</p>
            )}
          </SummaryCard>

          {/* Scope & Objectives */}
          <SummaryCard
            title="Escopo & Objetivos"
            editLink="/projects/new/step-2"
            hasError={validation.errors.includes("Escopo & Objetivos")}
          >
            {store.scopeObjectives ? (
              <div className="space-y-4">
                <div>
                  <span className="font-medium">Áreas de foco:</span>
                  {store.scopeObjectives.areasFoco?.length > 0 ? (
                    <div className="flex flex-wrap gap-2 mt-2">
                      {store.scopeObjectives.areasFoco.map((area, index) => (
                        <Badge key={index} variant="secondary">{area}</Badge>
                      ))}
                    </div>
                  ) : (
                    <span className="text-slate-500 ml-1">Nenhuma área definida</span>
                  )}
                </div>
                <div>
                  <span className="font-medium">Prioridades:</span>
                  {store.scopeObjectives.prioridades?.length > 0 ? (
                    <ul className="list-disc list-inside mt-2 space-y-1">
                      {store.scopeObjectives.prioridades.map((prioridade, index) => (
                        <li key={index} className="text-slate-700">{prioridade}</li>
                      ))}
                    </ul>
                  ) : (
                    <span className="text-slate-500 ml-1">Nenhuma prioridade definida</span>
                  )}
                </div>
                <div>
                  <span className="font-medium">Objetivos específicos:</span>
                  {store.scopeObjectives.objetivosEspecificos?.length > 0 ? (
                    <ul className="list-disc list-inside mt-2 space-y-1">
                      {store.scopeObjectives.objetivosEspecificos.map((objetivo, index) => (
                        <li key={index} className="text-slate-700">{objetivo}</li>
                      ))}
                    </ul>
                  ) : (
                    <span className="text-slate-500 ml-1">Nenhum objetivo definido</span>
                  )}
                </div>
              </div>
            ) : (
              <p className="text-slate-500">Não informado</p>
            )}
          </SummaryCard>

          {/* Team */}
          <SummaryCard
            title={`Time (${store.getTeamMembers().length} membros)`}
            editLink="/projects/new/step-3"
            hasError={validation.errors.includes("Time")}
          >
            {store.hasTeamMembers() ? (
              <div className="space-y-3">
                {store.getTeamMembers().slice(0, 3).map((membro, index) => (
                  <div key={index} className="flex justify-between items-center p-3 bg-slate-50 rounded-lg">
                    <div>
                      <div className="font-medium">{membro.nome}</div>
                      <div className="text-sm text-slate-600">{membro.email}</div>
                    </div>
                    <Badge variant={membro.papel === "Owner" ? "default" : "secondary"}>
                      {membro.papel}
                    </Badge>
                  </div>
                ))}
                {store.getTeamMembers().length > 3 && (
                  <p className="text-sm text-slate-600">
                    +{store.getTeamMembers().length - 3} outros membros
                  </p>
                )}
                {!store.getTeamMembers().some(m => m.papel === "Owner") && (
                  <div className="flex items-center gap-2 p-3 bg-amber-50 border border-amber-200 rounded-lg">
                    <AlertTriangle className="w-4 h-4 text-amber-600" />
                    <span className="text-sm text-amber-700">Nenhum Owner definido</span>
                  </div>
                )}
              </div>
            ) : (
              <p className="text-slate-500">Nenhum membro do time adicionado</p>
            )}
          </SummaryCard>

          {/* Schedule */}
          <SummaryCard
            title="Cronograma"
            editLink="/projects/new/step-4"
            hasError={validation.errors.includes("Cronograma")}
          >
            {store.etapas.length > 0 ? (
              <div className="space-y-3">
                {store.etapas.map((etapa) => {
                  const inicio = new Date(etapa.inicio);
                  const fim = new Date(etapa.fimPrevisto);
                  const duracaoDias = Math.ceil((fim.getTime() - inicio.getTime()) / (1000 * 60 * 60 * 24));
                  
                  return (
                    <div key={etapa.id} className="p-3 bg-slate-50 rounded-lg">
                      <div className="font-medium">{etapa.nome}</div>
                      <div className="text-sm text-slate-600 mt-1">
                        <span>Responsável: {etapa.responsavelEmail || "Não definido"}</span>
                      </div>
                      <div className="text-sm text-slate-600">
                        <span>Período: {inicio.toLocaleDateString()} - {fim.toLocaleDateString()}</span>
                        <span className="ml-4">Duração: {duracaoDias} dias</span>
                      </div>
                      {etapa.agentesIA.length > 0 && (
                        <div className="text-sm text-slate-600">
                          <span>Agentes IA: {etapa.agentesIA.length}</span>
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            ) : (
              <p className="text-slate-500">Nenhuma etapa definida</p>
            )}
          </SummaryCard>

          {/* Preferences */}
          <SummaryCard
            title="Preferências"
            editLink="/projects/new/step-5"
          >
            {store.preferences ? (
              <div className="space-y-3">
                <div>
                  <span className="font-medium">Comunicação:</span>
                  <span className="ml-1 capitalize">{store.preferences.comunicacao || "Não definida"}</span>
                </div>
                {store.preferences.agentesIA && store.preferences.agentesIA.length > 0 && (
                  <div>
                    <span className="font-medium">Agentes de IA para Apoio:</span>
                    <div className="flex flex-wrap gap-2 mt-2">
                      {store.preferences.agentesIA.map((agente, index) => (
                        <Badge key={index} variant="outline">{agente}</Badge>
                      ))}
                    </div>
                  </div>
                )}
              </div>
            ) : (
              <p className="text-slate-500">Não informado</p>
            )}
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