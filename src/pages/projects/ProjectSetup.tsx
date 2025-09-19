import { useState, useCallback } from "react";
import { useNavigate } from "react-router-dom";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { ArrowLeft, ArrowRight, Check } from "lucide-react";
import Header from "@/components/Header";
import { useToast } from "@/hooks/use-toast";
import { useProjectSetupStore } from "@/lib/stores/projectSetupStore";
import { useProjectSave } from "@/hooks/useProjectSave";
import { buildProjectPayload } from "@/lib/project/buildPayload";
import ProjectStepper from "@/components/project-setup/ProjectStepper";
import BasicInfoForm from "@/components/project-setup/BasicInfoForm";
import ScopeObjectivesForm from "@/components/project-setup/ScopeObjectivesForm";
import TeamForm from "@/components/project-setup/TeamForm";
import ScheduleForm from "@/components/project-setup/ScheduleForm";
import PreferencesForm from "@/components/project-setup/PreferencesForm";
import SummaryCard from "@/components/project-setup/SummaryCard";

const ProjectSetup = () => {
  const navigate = useNavigate();
  const { toast } = useToast();
  
  const store = useProjectSetupStore();
  const { saveActive, isLoading, error } = useProjectSave();
  const [currentStep, setCurrentStep] = useState(1);
  const totalSteps = 6;
  
  // Basic validation states
  const [basicInfoValid, setBasicInfoValid] = useState(false);
  const [scopeValid, setScopeValid] = useState(false);
  const [teamValid, setTeamValid] = useState(false);
  const [scheduleValid, setScheduleValid] = useState(false);
  const [preferencesValid, setPreferencesValid] = useState(false);
  
  // Form submission and validation handlers
  const handleBasicInfoSubmit = useCallback((data: any) => {
    store.setBasicInfo(data);
    setBasicInfoValid(true);
  }, [store]);
  
  const handleBasicInfoValidation = useCallback((isValid: boolean, data: any) => {
    setBasicInfoValid(isValid);
    if (isValid && data) {
      store.setBasicInfo(data);
    }
  }, [store]);
  
  const handleScopeSubmit = useCallback((data: any) => {
    store.setScopeObjectives(data);
    setScopeValid(true);
  }, [store]);
  
  const handleScopeValidation = useCallback((isValid: boolean, data: any) => {
    setScopeValid(isValid);
    if (isValid && data) {
      store.setScopeObjectives(data);
    }
  }, [store]);
  
  const handleTeamSubmit = useCallback((data: any) => {
    store.setTeamConfig(data);
    setTeamValid(true);
  }, [store]);
  
  const handleScheduleSubmit = useCallback((data: any) => {
    store.setEtapas(data);
    setScheduleValid(true);
  }, [store]);
  
  const handleScheduleValidation = useCallback((isValid: boolean, data: any) => {
    setScheduleValid(isValid);
    if (isValid && data) {
      store.setEtapas(data);
    }
  }, [store]);
  
  const handlePreferencesSubmit = useCallback((data: any) => {
    store.setPreferences(data);
    setPreferencesValid(true);
  }, [store]);
  
  const handlePreferencesValidation = useCallback((isValid: boolean, data: any) => {
    setPreferencesValid(isValid);
    if (isValid && data) {
      store.setPreferences(data);
    }
  }, [store]);

  const handleNext = () => {
    if (canProceed()) {
      setCurrentStep(prev => Math.min(prev + 1, totalSteps));
    }
  };

  const handlePrevious = () => {
    if (currentStep > 1) {
      setCurrentStep(prev => prev - 1);
    } else {
      navigate("/");
    }
  };

  const handleSubmit = async () => {
    const isValidProject = basicInfoValid && scopeValid && teamValid && scheduleValid && preferencesValid;
    
    if (!isValidProject) {
      toast({
        variant: "destructive",
        title: "Incomplete data",
        description: "Please complete all steps before creating the project."
      });
      return;
    }

    try {
      // Build project payload from store data
      const payload = buildProjectPayload(store, "active");
      
      // Debug: Log payload to check data
      console.log("Project payload:", payload);
      console.log("Store state:", {
        basicInfo: store.basicInfo,
        scopeObjectives: store.scopeObjectives,
        teamConfig: store.teamConfig,
        etapas: store.etapas,
        preferences: store.preferences
      });
      
      // Save to database
      const result = await saveActive(payload);
      
      if (result.success) {
        toast({
          title: "Project Created",
          description: "Your project has been created successfully!"
        });
        store.reset(); // Reset the store after successful creation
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
            onSubmit={handleBasicInfoSubmit}
            defaultValues={store.basicInfo || undefined}
            onValidationChange={handleBasicInfoValidation}
          />
        );
      
      case 2:
        return (
          <ScopeObjectivesForm
            onSubmit={handleScopeSubmit}
            onValidationChange={handleScopeValidation}
            defaultValues={store.scopeObjectives || undefined}
          />
        );
      
      case 3:
        return (
          <TeamForm
            onSubmit={handleTeamSubmit}
            defaultValues={store.teamConfig || undefined}
          />
        );
      
      case 4:
        return (
          <ScheduleForm
            onSubmit={handleScheduleSubmit}
            onValidationChange={handleScheduleValidation}
            defaultValues={store.etapas || []}
            hasTeamMembers={store.hasTeamMembers()}
          />
        );
      
      case 5:
        return (
          <PreferencesForm
            onSubmit={handlePreferencesSubmit}
            onValidationChange={handlePreferencesValidation}
            defaultValues={store.preferences || undefined}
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
                  {store.basicInfo?.nomeProjeto || "Not set"} - {store.basicInfo?.cliente || "Not set"}
                </p>
              </div>
              
              <div className="bg-muted/50 rounded-lg p-4">
                <h4 className="font-medium mb-2">Team</h4>
                <p className="text-sm text-muted-foreground">
                  {store.teamConfig?.membros?.length || 0} members configured
                </p>
              </div>
              
              <div className="bg-muted/50 rounded-lg p-4">
                <h4 className="font-medium mb-2">Schedule</h4>
                <p className="text-sm text-muted-foreground">
                  {store.etapas?.length || 0} stages defined
                </p>
              </div>
            </div>
          </div>
        );
      
      default:
        return null;
    }
  };

  const canProceed = () => {
    switch (currentStep) {
      case 1:
        return basicInfoValid;
      case 2:
        return scopeValid;
      case 3:
        return teamValid;
      case 4:
        return scheduleValid;
      case 5:
        return preferencesValid;
      case 6:
        return basicInfoValid && scopeValid && teamValid && scheduleValid && preferencesValid;
      default:
        return false;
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
                disabled={!canProceed()}
                className="flex items-center gap-2 bg-coral text-coral-foreground hover:bg-coral/90"
              >
                Next
                <ArrowRight className="w-4 h-4" />
              </Button>
            ) : (
              <Button
                onClick={handleSubmit}
                disabled={!canProceed() || isLoading}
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