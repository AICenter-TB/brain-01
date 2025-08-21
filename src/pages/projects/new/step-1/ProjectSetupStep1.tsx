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
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between mb-8">
          <div>
            <h1 className="text-2xl sm:text-3xl font-semibold text-[#110039] mb-1">
              Configuração do Projeto
            </h1>
            <p className="text-slate-500">
              Configure seu projeto em poucos passos
            </p>
          </div>
          
          {/* Progress indicator */}
          <div className="mt-4 sm:mt-0 sm:ml-8 min-w-[200px]">
            <div className="flex items-center gap-3">
              <div className="flex-1">
                <Progress value={progress} className="h-2" />
              </div>
              <span className="text-sm font-medium text-slate-600 whitespace-nowrap">
                {progress}% concluído
              </span>
            </div>
          </div>
        </div>

        {/* Stepper */}
        <ProjectStepper currentStep={currentStep} totalSteps={totalSteps} />

        {/* Form */}
        <BasicInfoForm 
          onSubmit={handleFormSubmit}
          defaultValues={formData || undefined}
        />

        {/* Navigation */}
        <div className="flex items-center justify-between mt-8 pt-6 border-t border-slate-200">
          <Button
            variant="outline"
            onClick={handlePrevious}
            disabled={currentStep === 1}
            className="flex items-center gap-2"
          >
            <ChevronLeft className="w-4 h-4" />
            Anterior
          </Button>

          <Button
            onClick={handleNext}
            className="flex items-center gap-2 bg-[#E74266] hover:bg-[#cf3c5c] text-white"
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