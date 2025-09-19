import { useState } from "react";
import { useNavigate } from "react-router-dom";
import { Button } from "@/components/ui/button";
import { ArrowLeft, ArrowRight } from "lucide-react";
import Header from "@/components/Header";
import { useToast } from "@/hooks/use-toast";
import { useProjectSave } from "@/hooks/useProjectSave";
import { buildProjectPayload } from "@/lib/project/buildPayload";
import { useProjectSetup } from "@/hooks/useProjectSetup";
import ProjectStepper from "@/components/project-setup/ProjectStepper";
import BasicInfoForm from "@/components/project-setup/BasicInfoForm";
import ScopeObjectivesForm from "@/components/project-setup/ScopeObjectivesForm";
import TeamForm from "@/components/project-setup/TeamForm";
import ScheduleForm from "@/components/project-setup/ScheduleForm";
import PreferencesForm from "@/components/project-setup/PreferencesForm";

const ProjectSetup = () => {
  const navigate = useNavigate();
  const { toast } = useToast();
  const { saveActive, isLoading } = useProjectSave();
  
  const {
    currentStep,
    setCurrentStep,
    totalSteps,
    basicInfo,
    scopeObjectives,
    teamConfig,
    etapas,
    preferences,
    setBasicInfo,
    setScopeObjectives,
    setTeamConfig,
    setEtapas,
    setPreferences,
    setStepValid,
    canProceedToNext,
    isValidProject,
    reset
  } = useProjectSetup();

  const forceScrollToTop = () => {
    // Force immediate scroll to top with multiple attempts
    window.scrollTo(0, 0);
    setTimeout(() => window.scrollTo({ top: 0, behavior: 'smooth' }), 0);
    setTimeout(() => window.scrollTo(0, 0), 100);
  };

  const handleNext = () => {
    if (canProceedToNext()) {
      setCurrentStep(prev => Math.min(prev + 1, totalSteps));
      forceScrollToTop();
    }
  };

  const handlePrevious = () => {
    if (currentStep > 1) {
      setCurrentStep(prev => prev - 1);
      forceScrollToTop();
    } else {
      navigate("/");
    }
  };

  const handleSubmit = async () => {
    forceScrollToTop();
    
    if (!isValidProject()) {
      toast({
        variant: "destructive",
        title: "Incomplete data",
        description: "Please complete all steps before creating the project."
      });
      return;
    }

    try {
      const store = {
        basicInfo,
        scopeObjectives,
        teamConfig,
        etapas,
        preferences,
        getTeamMembers: () => teamConfig?.membros || []
      };
      const payload = buildProjectPayload(store, "active");
      
      const result = await saveActive(payload);
      
      if (result.success) {
        toast({
          title: "Project Created",
          description: "Your project has been created successfully!"
        });
        reset();
        navigate("/");
      } else {
        toast({
          variant: "destructive",
          title: "Error",
          description: result.error || "An error occurred while creating the project."
        });
      }
    } catch (error) {
      toast({
        variant: "destructive",
        title: "Error",
        description: "An unexpected error occurred while creating the project. Please try again."
      });
    }
  };

  const renderStep = () => {
    switch (currentStep) {
      case 1:
        return (
          <BasicInfoForm
            onSubmit={(data) => {
              setBasicInfo(data);
              setStepValid('basicInfoValid', true);
            }}
            defaultValues={basicInfo || undefined}
            onValidationChange={(isValid, data) => {
              setStepValid('basicInfoValid', isValid);
              if (isValid && data) setBasicInfo(data);
            }}
          />
        );
      
      case 2:
        return (
          <ScopeObjectivesForm
            onSubmit={(data) => {
              setScopeObjectives(data);
              setStepValid('scopeValid', true);
            }}
            onValidationChange={(isValid, data) => {
              setStepValid('scopeValid', isValid);
              if (isValid && data) setScopeObjectives(data);
            }}
            defaultValues={scopeObjectives || undefined}
          />
        );
      
      case 3:
        return (
          <TeamForm
            onSubmit={(data) => {
              setTeamConfig(data);
              setStepValid('teamValid', true);
            }}
            defaultValues={teamConfig || undefined}
          />
        );
      
      case 4:
        return (
          <ScheduleForm
            onSubmit={(data) => {
              setEtapas(data);
              setStepValid('scheduleValid', true);
            }}
            onValidationChange={(isValid, data) => {
              setStepValid('scheduleValid', isValid);
              if (isValid && data) setEtapas(data);
            }}
            defaultValues={etapas || []}
            hasTeamMembers={teamConfig?.membros?.length > 0}
          />
        );
      
      case 5:
        return (
          <PreferencesForm
            onSubmit={(data) => {
              setPreferences(data);
              setStepValid('preferencesValid', true);
            }}
            onValidationChange={(isValid, data) => {
              setStepValid('preferencesValid', isValid);
              if (isValid && data) setPreferences(data);
            }}
            defaultValues={preferences || undefined}
          />
        );
      
      case 6:
        return (
          <div className="space-y-6">
            <div className="text-center">
              <h3 className="text-xl font-semibold mb-4">Project Summary</h3>
              <p className="text-muted-foreground mb-6">
                Review your project configuration before creating
              </p>
            </div>
            
            <div className="space-y-4">
              <div className="bg-muted/50 rounded-lg p-4">
                <h4 className="font-medium mb-2">Basic Information</h4>
                <p className="text-sm text-muted-foreground">
                  {basicInfo?.nomeProjeto || "Not set"} - {basicInfo?.cliente || "Not set"}
                </p>
              </div>
              
              <div className="bg-muted/50 rounded-lg p-4">
                <h4 className="font-medium mb-2">Team</h4>
                <p className="text-sm text-muted-foreground">
                  {teamConfig?.membros?.length || 0} members configured
                </p>
              </div>
              
              <div className="bg-muted/50 rounded-lg p-4">
                <h4 className="font-medium mb-2">Schedule</h4>
                <p className="text-sm text-muted-foreground">
                  {etapas?.length || 0} stages defined
                </p>
              </div>
            </div>
          </div>
        );
      
      default:
        return null;
    }
  };

  return (
    <div className="min-h-screen bg-background">
      <Header />
      
      <div className="container mx-auto px-4 py-8">
        <div className="max-w-6xl mx-auto">
          {/* Header */}
          <div className="mb-8">
            <h1 className="text-3xl font-bold text-foreground mb-2">
              Create New Project
            </h1>
            <p className="text-muted-foreground">
              Step {currentStep} of {totalSteps}
            </p>
          </div>

          {/* Progress Stepper */}
          <div className="mb-8">
            <ProjectStepper currentStep={currentStep} totalSteps={totalSteps} />
          </div>

          {/* Form Content */}
          <div className="mb-8">
            {renderStep()}
          </div>

          {/* Navigation */}
          <div className="flex items-center justify-between">
            <Button
              variant="secondary"
              onClick={handlePrevious}
              className="flex items-center gap-2"
            >
              <ArrowLeft className="w-4 h-4" />
              {currentStep === 1 ? "Back to Dashboard" : "Previous"}
            </Button>

            {currentStep < totalSteps ? (
              <Button
                onClick={handleNext}
                disabled={!canProceedToNext()}
                className="flex items-center gap-2 bg-coral text-coral-foreground hover:bg-coral/90"
              >
                Next
                <ArrowRight className="w-4 h-4" />
              </Button>
            ) : (
              <Button
                onClick={handleSubmit}
                disabled={!isValidProject() || isLoading}
                className="flex items-center gap-2 bg-coral text-coral-foreground hover:bg-coral/90"
              >
                {isLoading ? "Creating..." : "Create Project"}
                <ArrowRight className="w-4 h-4" />
              </Button>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};

export default ProjectSetup;