import { useState, useEffect } from "react";
import { useNavigate } from "react-router-dom";
import { Button } from "@/components/ui/button";
import { ArrowLeft, ArrowRight, ShieldAlert } from "lucide-react";
import { useToast } from "@/hooks/use-toast";
import { useNewProjectSetupStore } from "@/lib/stores/newProjectSetupStore";
import { useSecureAuth } from "@/hooks/useSecureAuth";
import { saveNewProject } from "@/lib/services/newProjectService";
import { PageBreadcrumb } from "@/components/PageBreadcrumb";
import NewProjectStepper from "@/components/project-setup/NewProjectStepper";
import Step1BasicInfo from "@/components/project-setup/Step1BasicInfo";
import Step2ExecutionBlocks from "@/components/project-setup/Step2ExecutionBlocks";
import Step2TeamSchedule from "@/components/project-setup/Step2TeamSchedule";
import Step3Definition from "@/components/project-setup/Step3Definition";
import { useSystemPermissions } from "@/hooks/useSystemPermissions";

const ProjectSetup = () => {
  const navigate = useNavigate();
  const { toast } = useToast();
  const store = useNewProjectSetupStore();
  const { user } = useSecureAuth();
  const { canCreateProject, loading: permissionsLoading } = useSystemPermissions();

  const [currentStep, setCurrentStep] = useState(1);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [completedSteps, setCompletedSteps] = useState<number[]>([]);

  // Redirect if user doesn't have permission
  useEffect(() => {
    if (!permissionsLoading && !canCreateProject) {
      toast({
        variant: "destructive",
        title: "Access Denied",
        description: "You don't have permission to create projects.",
      });
      navigate("/projects");
    }
  }, [permissionsLoading, canCreateProject, navigate, toast]);

  const totalSteps = 4;

  const canProceed = () => {
    switch (currentStep) {
      case 1:
        return !!store.clientId && !!store.projectName.trim() && !!store.sectorId;
      case 2:
        return true;
      case 3:
        return true;
      case 4:
        return true;
      default:
        return false;
    }
  };

  const handleNext = () => {
    if (!canProceed()) {
      toast({
        variant: "destructive",
        title: "Incomplete fields",
        description: "Please fill in the required fields before proceeding.",
      });
      return;
    }

    if (!completedSteps.includes(currentStep)) {
      setCompletedSteps(prev => [...prev, currentStep]);
    }

    setCurrentStep(prev => Math.min(prev + 1, totalSteps));
    window.scrollTo(0, 0);
  };

  const handlePrevious = () => {
    if (currentStep > 1) {
      setCurrentStep(prev => prev - 1);
      window.scrollTo(0, 0);
    } else {
      navigate("/");
    }
  };

  const handleStepClick = (step: number) => {
    // Allow navigating to any previously visited step
    if (step < currentStep || completedSteps.includes(step)) {
      setCurrentStep(step);
      window.scrollTo(0, 0);
      return;
    }
    // Allow navigating forward to the next step if current step can proceed
    if (step === currentStep + 1 && canProceed()) {
      if (!completedSteps.includes(currentStep)) {
        setCompletedSteps(prev => [...prev, currentStep]);
      }
      setCurrentStep(step);
      window.scrollTo(0, 0);
    }
  };

  const handleStartProject = async () => {
    if (!user?.id) {
      toast({
        variant: "destructive",
        title: "Error",
        description: "You must be logged in to create a project.",
      });
      return;
    }

    setIsSubmitting(true);
    try {
      const result = await saveNewProject(
        {
          clientId: store.clientId!,
          clientName: store.clientName || '',
          projectName: store.projectName,
          sectorId: store.sectorId!,
          sectorName: store.sectorName || '',
          description: store.description,
          selectedMethodologyIds: store.selectedMethodologyIds,
          projectDeliverables: store.projectDeliverables,
          executionBlocks: store.executionBlocks,
          projectTasks: store.projectTasks,
          teamMembers: store.teamMembers,
          uploadedDocuments: store.uploadedDocuments,
          status: 'active',
        },
        user.id
      );

      if (!result.success) {
        toast({
          variant: "destructive",
          title: "Error",
          description: result.error || "An error occurred while creating the project.",
        });
        return;
      }

      toast({
        title: "Project Created",
        description: "Your project has been created successfully!",
      });
      store.reset();
      navigate("/projects");
    } catch {
      toast({
        variant: "destructive",
        title: "Error",
        description: "An unexpected error occurred while creating the project.",
      });
    } finally {
      setIsSubmitting(false);
    }
  };

  const renderStep = () => {
    switch (currentStep) {
      case 1:
        return <Step1BasicInfo />;
      case 2:
        return <Step2ExecutionBlocks />;
      case 3:
        return <Step2TeamSchedule />;
      case 4:
        return <Step3Definition onStartProject={handleStartProject} isSubmitting={isSubmitting} onPrevious={handlePrevious} onGoToStep={(step) => {
          setCurrentStep(step);
          if (!completedSteps.includes(step)) {
            setCompletedSteps(prev => [...prev, step]);
          }
          window.scrollTo(0, 0);
        }} />;
      default:
        return null;
    }
  };

  return (
    <div className="min-h-full bg-background">
      <div className="container mx-auto px-4 py-6">
        <div className="max-w-6xl mx-auto">
          {/* Breadcrumb */}
          <PageBreadcrumb
            items={[
              { label: "Projects", href: "/projects" },
              { label: "New Project" },
            ]}
          />

          {/* Stepper */}
          <div className="mt-4 mb-4">
            <NewProjectStepper
              currentStep={currentStep}
              completedSteps={completedSteps}
              onStepClick={handleStepClick}
              canProceedToNext={canProceed()}
              onPrevious={currentStep > 1 ? handlePrevious : undefined}
            />
          </div>

          {/* Step Content */}
          <div className="mb-8">
            {renderStep()}
          </div>

          {/* Navigation Buttons */}
          {currentStep < 4 && (
            <div className="flex items-center justify-between pt-4 border-t border-border">
              <Button variant="outline" onClick={handlePrevious}>
                <ArrowLeft className="w-4 h-4 mr-2" />
                {currentStep === 1 ? "Cancel" : "Previous"}
              </Button>
              <Button onClick={handleNext} disabled={!canProceed()}>
                Next Step
                <ArrowRight className="w-4 h-4 ml-2" />
              </Button>
            </div>
          )}

        </div>
      </div>
    </div>
  );
};

export default ProjectSetup;
