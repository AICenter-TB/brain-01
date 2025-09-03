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
  const [isFormValid, setIsFormValid] = useState<boolean>(false);
  
  const totalSteps = 6;
  const currentStep = 4;
  const progress = Math.round((currentStep / totalSteps) * 100);

  const handleFormSubmit = useCallback((data: EtapaProjeto[]) => {
    setFormData(data);
    setEtapas(data);
  }, [setEtapas]);

  const handleValidationChange = useCallback((isValid: boolean, data: EtapaProjeto[] | null) => {
    setIsFormValid(isValid);
    if (isValid && data) {
      setFormData(data);
      setEtapas(data);
    }
  }, [setEtapas]);

  const handleNext = () => {
    if (!isFormValid || formData.length === 0) {
      toast({
        variant: "destructive", 
        title: "Incomplete form",
        description: "Add at least one valid stage to continue."
      });
      return;
    }

    toast({
      title: "Progress saved", 
      description: "Project schedule saved successfully!"
    });
    
    // Navigate to step 5
    navigate("/projects/new/step-5");
  };

  const handlePrevious = () => {
    navigate("/projects/new/step-3");
  };

  // Check if we can proceed (has at least one valid etapa)
  const canProceed = isFormValid && formData.length > 0;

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


        {/* Form */}
        <ScheduleForm 
          onSubmit={handleFormSubmit}
          onValidationChange={handleValidationChange}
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

export default ProjectSetupStep4;