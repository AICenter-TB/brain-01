import { useState, useCallback } from "react";
import { useNavigate } from "react-router-dom";
import { ChevronLeft, ArrowRight } from "lucide-react";
import { Button } from "@/components/ui/button";
import Header from "@/components/Header";
import ProjectStepper from "@/components/project-setup/ProjectStepper";
import ScheduleForm from "@/components/project-setup/ScheduleForm";
import { useProjectSetupStore, type EtapaProjeto } from "@/lib/stores/projectSetupStore";
import { useToast } from "@/hooks/use-toast";

const ProjectSetupStep4 = () => {
  const navigate = useNavigate();
  const { toast } = useToast();
  
  const { etapas, setEtapas, hasTeamMembers } = useProjectSetupStore();
  const [formData, setFormData] = useState<EtapaProjeto[]>(etapas);
  
  const totalSteps = 7;
  const currentStep = 4;
  const progress = Math.round((currentStep / totalSteps) * 100);

  const handleFormSubmit = useCallback((data: EtapaProjeto[]) => {
    setFormData(data);
    setEtapas(data);
  }, [setEtapas]);

  const handleNext = () => {
    if (formData.length === 0) {
      toast({
        variant: "destructive", 
        title: "Formulário incompleto",
        description: "Adicione pelo menos uma etapa para continuar."
      });
      return;
    }

    toast({
      title: "Progresso salvo", 
      description: "Cronograma do projeto salvo com sucesso!"
    });
    
    // Navigate to step 5 (placeholder for now)
    console.log("Would navigate to step 5");
    // navigate("/projects/new/step-5");
  };

  const handlePrevious = () => {
    navigate("/projects/new/step-3");
  };

  // Check if we can proceed (has at least one etapa)
  const canProceed = formData.length > 0;

  return (
    <div className="min-h-screen bg-background">
      <Header />
      
      <main className="max-w-6xl mx-auto px-6 py-8">
        {/* Page Header */}
        <div className="mb-6">
          <div>
            <h1 className="text-2xl sm:text-3xl font-semibold text-[#110039] mb-1">
              Configuração do Projeto
            </h1>
            <p className="text-slate-500">
              Configure seu projeto em poucos passos
            </p>
          </div>
        </div>

        {/* Stepper */}
        <div className="mt-4 mb-8">
          <ProjectStepper currentStep={currentStep} totalSteps={totalSteps} />
        </div>

        {/* Progress indicator */}
        <div className="mb-6">
          <div className="flex justify-between items-center mb-2">
            <span className="text-sm font-medium text-slate-600">Etapa {currentStep} de {totalSteps}</span>
            <span className="text-sm text-slate-500">{progress}% concluído</span>
          </div>
        </div>

        {/* Form */}
        <ScheduleForm 
          onSubmit={handleFormSubmit}
          defaultValues={formData}
          hasTeamMembers={hasTeamMembers()}
        />

        {/* Navigation */}
        <div className="flex items-center justify-between mt-8 pt-6 border-t border-slate-200">
          <Button
            variant="secondary"
            onClick={handlePrevious}
            className="flex items-center gap-2"
          >
            <ChevronLeft className="w-4 h-4" />
            Anterior
          </Button>

          <Button
            onClick={handleNext}
            className="flex items-center gap-2 bg-[#E74266] text-white border border-[#E74266] hover:bg-[#cf3c5c] hover:border-[#cf3c5c] focus-visible:ring-2 focus-visible:ring-[#E74266]/40"
            disabled={!canProceed}
          >
            Próximo
            <ArrowRight className="w-4 h-4" />
          </Button>
        </div>
      </main>
    </div>
  );
};

export default ProjectSetupStep4;