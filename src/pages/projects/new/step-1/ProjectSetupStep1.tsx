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
import { useProjectSetupStore } from "@/lib/stores/projectSetupStore";

const ProjectSetupStep1 = () => {
  const navigate = useNavigate();
  const { toast } = useToast();
  const { basicInfo, setBasicInfo } = useProjectSetupStore();
  
  const [formData, setFormData] = useState<BasicInfoFormData | null>(basicInfo);
  const [isFormValid, setIsFormValid] = useState(false);
  
  const totalSteps = 6;
  const currentStep = 1;
  const progress = Math.round((currentStep / totalSteps) * 100);

  const handleFormSubmit = (data: BasicInfoFormData) => {
    setFormData(data);
  };

  const handleValidationChange = (valid: boolean, data: BasicInfoFormData | null) => {
    setIsFormValid(valid);
    if (data) {
      setFormData(data);
    }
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
    setBasicInfo(formData);
    
    // Navigate to step 2 (placeholder)
    toast({
      title: "Progress saved", 
      description: "Basic information saved successfully!"
    });
    
    // Navigate to step 2
    navigate("/projects/new/step-2");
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
        <BasicInfoForm 
          onSubmit={handleFormSubmit}
          defaultValues={formData || undefined}
          onValidationChange={handleValidationChange}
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
            Previous
          </Button>

          <Button
            onClick={handleNext}
            className="flex items-center gap-2 bg-[#E74266] text-white border border-[#E74266] hover:bg-[#cf3c5c] hover:border-[#cf3c5c] focus-visible:ring-2 focus-visible:ring-[#E74266]/40"
            disabled={!isFormValid || !formData}
          >
            Next
            <ArrowRight className="w-4 h-4" />
          </Button>
        </div>
      </main>
    </div>
  );
};

export default ProjectSetupStep1;