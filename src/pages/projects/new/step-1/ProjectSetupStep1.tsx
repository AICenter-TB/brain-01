import { useState } from "react";
import { useNavigate } from "react-router-dom";
import { ChevronLeft, ArrowRight } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Progress } from "@/components/ui/progress";
import Header from "@/components/Header";
import ProjectStepper from "@/components/project-setup/ProjectStepper";
import BasicInfoForm from "@/components/project-setup/BasicInfoForm";
import { type BasicInfoFormData } from "@/lib/validation/projectSchemas";
import { useToast } from "@/hooks/use-toast";

const ProjectSetupStep1 = () => {
  const navigate = useNavigate();
  const { toast } = useToast();
  
  const [formData, setFormData] = useState<BasicInfoFormData | null>(null);
  
  const totalSteps = 7;
  const currentStep = 1;
  const progress = Math.round((currentStep / totalSteps) * 100);

  const handleFormSubmit = (data: BasicInfoFormData) => {
    setFormData(data);
  };

  const handleNext = () => {
    if (!formData) {
      toast({
        variant: "destructive",
        title: "Formulário incompleto",
        description: "Por favor, preencha todos os campos obrigatórios antes de continuar."
      });
      return;
    }

    // TODO: Save to context/localStorage for persistence
    console.log("Form data to save:", formData);
    
    // Navigate to step 2 (placeholder)
    toast({
      title: "Progresso salvo", 
      description: "Informações básicas salvas com sucesso!"
    });
    
    // For now, just show success since step 2 doesn't exist yet
    // navigate("/projects/new/step-2");
  };

  const handlePrevious = () => {
    navigate("/");
  };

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

        {/* Stepper and Progress */}
        <div className="grid grid-cols-[1fr_auto] items-center gap-6 mt-4 mb-8">
          <ProjectStepper currentStep={currentStep} totalSteps={totalSteps} />
          
          {/* Progress indicator */}
          <div className="min-w-[200px]">
            <div className="flex items-center gap-3">
              <div className="flex-1">
                <Progress 
                  value={progress} 
                  className="h-2" 
                  role="progressbar"
                  aria-valuenow={progress}
                  aria-valuemin={0}
                  aria-valuemax={100}
                />
              </div>
              <span className="text-sm font-medium text-slate-600 whitespace-nowrap">
                {progress}% concluído
              </span>
            </div>
          </div>
        </div>

        {/* Form */}
        <BasicInfoForm 
          onSubmit={handleFormSubmit}
          defaultValues={formData || undefined}
        />

        {/* Navigation */}
        <div className="flex items-center justify-between mt-8 pt-6 border-t border-slate-200">
          <Button
            variant="secondary"
            onClick={handlePrevious}
            disabled={currentStep === 1}
            aria-disabled={currentStep === 1}
            className="flex items-center gap-2 cursor-not-allowed"
          >
            <ChevronLeft className="w-4 h-4" />
            Anterior
          </Button>

          <Button
            onClick={handleNext}
            className="flex items-center gap-2 bg-[#E74266] text-white border border-[#E74266] hover:bg-[#cf3c5c] hover:border-[#cf3c5c] focus-visible:ring-2 focus-visible:ring-[#E74266]/40"
            disabled={!formData}
          >
            Próximo
            <ArrowRight className="w-4 h-4" />
          </Button>
        </div>
      </main>
    </div>
  );
};

export default ProjectSetupStep1;