import { useState } from "react";
import { useNavigate } from "react-router-dom";
import { ChevronLeft, ArrowRight } from "lucide-react";
import { Button } from "@/components/ui/button";
import Header from "@/components/Header";
import ProjectStepper from "@/components/project-setup/ProjectStepper";
import ScopeObjectivesForm from "@/components/project-setup/ScopeObjectivesForm";
import { type ScopeObjectivesFormData } from "@/lib/validation/projectSchemas";
import { useToast } from "@/hooks/use-toast";
import { useProjectSetupStore } from "@/lib/stores/projectSetupStore";

const ProjectSetupStep2 = () => {
  const navigate = useNavigate();
  const { toast } = useToast();
  const { scopeObjectives, setScopeObjectives } = useProjectSetupStore();
  
  const [formData, setFormData] = useState<ScopeObjectivesFormData | null>(scopeObjectives);
  
  const totalSteps = 7;
  const currentStep = 2;
  const progress = Math.round((currentStep / totalSteps) * 100);

  const handleFormSubmit = (data: ScopeObjectivesFormData) => {
    setFormData(data);
  };

  const handleNext = () => {
    if (!formData) {
      toast({
        variant: "destructive", 
        title: "Incomplete form",
        description: "Please fill in all required fields before continuing."
      });
      return;
    }

    // Save to store
    setScopeObjectives(formData);
    
    // Navigate to step 3 (placeholder)
    toast({
      title: "Progress saved", 
      description: "Scope and objectives saved successfully!"
    });
    
    // Navigate to step 3
    navigate("/projects/new/step-3");
  };

  const handlePrevious = () => {
    navigate("/projects/new/step-1");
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

        {/* Progress indicator */}
        <div className="mb-6">
          <div className="flex justify-between items-center mb-2">
            <span className="text-sm font-medium text-slate-600">Step {currentStep} of {totalSteps}</span>
            <span className="text-sm text-slate-500">{progress}% completed</span>
          </div>
        </div>

        {/* Form */}
        <ScopeObjectivesForm 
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
            disabled={!formData}
          >
            Next
            <ArrowRight className="w-4 h-4" />
          </Button>
        </div>
      </main>
    </div>
  );
};

export default ProjectSetupStep2;