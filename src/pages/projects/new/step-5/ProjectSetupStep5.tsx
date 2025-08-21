import { useState } from "react";
import { useNavigate } from "react-router-dom";
import { ChevronLeft, ArrowRight } from "lucide-react";
import { Button } from "@/components/ui/button";
import Header from "@/components/Header";
import ProjectStepper from "@/components/project-setup/ProjectStepper";
import PreferencesForm from "@/components/project-setup/PreferencesForm";
import { type Step5FormData } from "@/lib/validation/projectSchemas";
import { useToast } from "@/hooks/use-toast";
import { useProjectSetupStore } from "@/lib/stores/projectSetupStore";

const ProjectSetupStep5 = () => {
  const navigate = useNavigate();
  const { toast } = useToast();
  const { preferences, setPreferences } = useProjectSetupStore();
  
  const [formData, setFormData] = useState<Step5FormData | null>(preferences);
  
  const totalSteps = 7;
  const currentStep = 5;
  const progress = Math.round((currentStep / totalSteps) * 100);

  const handleFormSubmit = (data: Step5FormData) => {
    setFormData(data);
  };

  const handleNext = () => {
    if (!formData) {
      toast({
        variant: "destructive", 
        title: "Formulário incompleto",
        description: "Selecione o estilo de comunicação para continuar."
      });
      return;
    }

    // Save to store
    setPreferences(formData);
    
    toast({
      title: "Progresso salvo", 
      description: "Preferências salvas com sucesso!"
    });
    
    // Navigate to step 6
    navigate("/projects/new/step-6");
  };

  const handlePrevious = () => {
    navigate("/projects/new/step-4");
  };

  // Check if we can proceed (has communication style selected)
  const canProceed = formData && formData.comunicacao;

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

        {/* Progress indicator */}
        <div className="mb-6">
          <div className="flex justify-between items-center mb-2">
            <span className="text-sm font-medium text-slate-600">Step {currentStep} of {totalSteps}</span>
            <span className="text-sm text-slate-500">{progress}% completed</span>
          </div>
        </div>

        {/* Form */}
        <PreferencesForm 
          onSubmit={handleFormSubmit}
          defaultValues={formData || undefined}
        />

        {/* Navigation */}
        <div className="flex items-center justify-between mt-8 pt-6 border-t border-slate-200">
          <Button
            variant="secondary"
            onClick={handlePrevious}
            className="flex items-center gap-2"
          >
            <ChevronLeft className="w-4 h-4" />
            Previous
          </Button>

          <Button
            onClick={handleNext}
            className="flex items-center gap-2 bg-[#E74266] text-white border border-[#E74266] hover:bg-[#cf3c5c] hover:border-[#cf3c5c] focus-visible:ring-2 focus-visible:ring-[#E74266]/40"
            disabled={!canProceed}
          >
            Next
            <ArrowRight className="w-4 h-4" />
          </Button>
        </div>
      </main>
    </div>
  );
};

export default ProjectSetupStep5;