import { useState } from "react";
import { useNavigate } from "react-router-dom";
import { ChevronLeft, ArrowRight } from "lucide-react";
import { Button } from "@/components/ui/button";
import Header from "@/components/Header";
import ProjectStepper from "@/components/project-setup/ProjectStepper";
import TeamForm from "@/components/project-setup/TeamForm";
import { type TeamConfigFormData } from "@/lib/validation/projectSchemas";
import { useToast } from "@/hooks/use-toast";

const ProjectSetupStep3 = () => {
  const navigate = useNavigate();
  const { toast } = useToast();
  
  const [formData, setFormData] = useState<TeamConfigFormData | null>(null);
  
  const totalSteps = 7;
  const currentStep = 3;
  const progress = Math.round((currentStep / totalSteps) * 100);

  const handleFormSubmit = (data: TeamConfigFormData) => {
    setFormData(data);
  };

  const handleNext = () => {
    if (!formData) {
      toast({
        variant: "destructive", 
        title: "Formulário incompleto",
        description: "Adicione pelo menos um membro ao time para continuar."
      });
      return;
    }

    // Check if there's at least one Owner
    const owners = formData.membros.filter(m => m.papel === "Owner");
    if (owners.length === 0) {
      toast({
        variant: "destructive",
        title: "Owner obrigatório",
        description: "Deve existir pelo menos um membro com papel de Owner."
      });
      return;
    }

    // TODO: Save to context/localStorage for persistence
    console.log("Step 3 team data to save:", formData);
    
    toast({
      title: "Progresso salvo", 
      description: "Configuração do time salva com sucesso!"
    });
    
    // Navigate to step 4 (placeholder for now)
    // navigate("/projects/new/step-4");
    console.log("Would navigate to step 4");
  };

  const handlePrevious = () => {
    navigate("/projects/new/step-2");
  };

  // Check if we can proceed (has members and at least one owner)
  const canProceed = formData && 
    formData.membros.length > 0 && 
    formData.membros.some(m => m.papel === "Owner");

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

        {/* Stepper and Progress */}
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6 items-center mb-8">
          <div>
            <ProjectStepper currentStep={currentStep} totalSteps={totalSteps} />
          </div>
          
          <div className="lg:justify-self-end">
            <div className="flex justify-between items-center mb-2">
              <span className="text-sm font-medium text-slate-600">
                Step {currentStep} of {totalSteps}
              </span>
              <span className="text-sm text-slate-500">
                {progress}% completed
              </span>
            </div>
          </div>
        </div>

        {/* Form */}
        <TeamForm 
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

export default ProjectSetupStep3;