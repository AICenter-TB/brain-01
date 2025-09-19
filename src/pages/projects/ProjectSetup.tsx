import { useState } from "react";
import { useNavigate } from "react-router-dom";
import { ChevronLeft, ArrowRight, Moon, Sun } from "lucide-react";
import { useTheme } from "next-themes";
import { Button } from "@/components/ui/button";
import Header from "@/components/Header";
import ProjectStepper from "@/components/project-setup/ProjectStepper";
import BasicInfoForm from "@/components/project-setup/BasicInfoForm";
import ScopeObjectivesForm from "@/components/project-setup/ScopeObjectivesForm";
import TeamForm from "@/components/project-setup/TeamForm";
import ScheduleForm from "@/components/project-setup/ScheduleForm";
import PreferencesForm from "@/components/project-setup/PreferencesForm";
import SummaryCard from "@/components/project-setup/SummaryCard";
import { useToast } from "@/hooks/use-toast";
import { useProjectSetupStore } from "@/lib/stores/projectSetupStore";
import { useProjectSave } from "@/hooks/useProjectSave";
import { buildProjectPayload } from "@/lib/project/buildPayload";
import { 
  type BasicInfoFormData,
  type ScopeObjectivesFormData,
  type TeamConfigFormData,
  type Step4FormData,
  type Step5FormData
} from "@/lib/validation/projectSchemas";

const ProjectSetup = () => {
  const navigate = useNavigate();
  const { toast } = useToast();
  const { theme, setTheme } = useTheme();
  const { saveActive } = useProjectSave();
  
  const {
    basicInfo,
    setBasicInfo,
    scopeObjectives,
    setScopeObjectives,
    teamConfig,
    setTeamConfig,
    etapas,
    setEtapas,
    preferences,
    setPreferences,
    hasTeamMembers
  } = useProjectSetupStore();

  const [currentStep, setCurrentStep] = useState(1);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [isSaving, setIsSaving] = useState(false);
  
  // Form validation states
  const [basicInfoValid, setBasicInfoValid] = useState(false);
  const [scopeValid, setScopeValid] = useState(false);
  const [teamValid, setTeamValid] = useState(false);
  const [scheduleValid, setScheduleValid] = useState(false);
  const [preferencesValid, setPreferencesValid] = useState(false);

  const totalSteps = 6;

  const handleBasicInfoSubmit = (data: BasicInfoFormData) => {
    setBasicInfo(data);
  };

  const handleBasicInfoValidation = (isValid: boolean, data: BasicInfoFormData | null) => {
    setBasicInfoValid(isValid);
    if (isValid && data) {
      setBasicInfo(data);
    }
  };

  const handleScopeSubmit = (data: ScopeObjectivesFormData) => {
    setScopeObjectives(data);
  };

  const handleScopeValidation = (isValid: boolean, data: ScopeObjectivesFormData | null) => {
    setScopeValid(isValid);
    if (isValid && data) {
      setScopeObjectives(data);
    }
  };

  const handleTeamSubmit = (data: TeamConfigFormData) => {
    setTeamConfig(data);
    setTeamValid(true);
  };

  const handleScheduleSubmit = (data: any) => {
    setEtapas(data);
    setScheduleValid(true);
  };

  const handleScheduleValidation = (isValid: boolean, data: any) => {
    setScheduleValid(isValid);
    if (isValid && data) {
      setEtapas(data);
    }
  };

  const handlePreferencesSubmit = (data: Step5FormData) => {
    setPreferences(data);
  };

  const handlePreferencesValidation = (isValid: boolean, data: Step5FormData | null) => {
    setPreferencesValid(isValid);
    if (isValid && data) {
      setPreferences(data);
    }
  };

  const canProceedToNext = () => {
    switch (currentStep) {
      case 1: return basicInfoValid;
      case 2: return scopeValid;
      case 3: return teamValid && teamConfig && teamConfig.membros.length > 0;
      case 4: return scheduleValid && etapas.length > 0;
      case 5: return preferencesValid && preferences?.comunicacao;
      case 6: return true;
      default: return false;
    }
  };

  const handleNext = () => {
    if (!canProceedToNext()) {
      toast({
        variant: "destructive",
        title: "Incomplete step",
        description: "Please complete all required fields before continuing."
      });
      return;
    }

    if (currentStep < totalSteps) {
      setCurrentStep(currentStep + 1);
      toast({
        title: "Progress saved",
        description: "Step completed successfully!"
      });
    }
  };

  const handlePrevious = () => {
    if (currentStep > 1) {
      setCurrentStep(currentStep - 1);
    } else {
      navigate("/");
    }
  };

  const handleFinalize = async () => {
    if (isSubmitting || isSaving) return;

    // Basic validation
    if (!basicInfo || !scopeObjectives || !teamConfig || !preferences) {
      toast({
        variant: "destructive",
        title: "Incomplete Data",
        description: "Please complete all steps before finalizing."
      });
      return;
    }

    setIsSubmitting(true);
    setIsSaving(true);

    try {
      const payload = buildProjectPayload({
        basicInfo: basicInfo!,
        scopeObjectives: scopeObjectives!,
        etapas,
        preferences: preferences!,
        getTeamMembers: () => teamConfig?.membros || []
      });

      const result = await saveActive(payload);

      if (result.success) {
        toast({
          title: "Project Created!",
          description: "Your project has been successfully created and is now active."
        });
        
        navigate("/");
      } else {
        toast({
          variant: "destructive",
          title: "Save Failed",
          description: result.error || "Failed to save project"
        });
      }
    } catch (error) {
      toast({
        variant: "destructive",
        title: "Error",
        description: "An unexpected error occurred while saving the project"
      });
    } finally {
      setIsSubmitting(false);
      setIsSaving(false);
    }
  };

  const renderCurrentStep = () => {
    switch (currentStep) {
      case 1:
        return (
          <BasicInfoForm
            onSubmit={handleBasicInfoSubmit}
            onValidationChange={handleBasicInfoValidation}
            defaultValues={basicInfo || undefined}
          />
        );
      case 2:
        return (
          <ScopeObjectivesForm
            onSubmit={handleScopeSubmit}
            onValidationChange={handleScopeValidation}
            defaultValues={scopeObjectives || undefined}
          />
        );
      case 3:
        return (
          <TeamForm
            onSubmit={handleTeamSubmit}
            defaultValues={teamConfig || undefined}
          />
        );
      case 4:
        return (
          <ScheduleForm
            onSubmit={handleScheduleSubmit}
            onValidationChange={handleScheduleValidation}
            defaultValues={etapas}
            hasTeamMembers={hasTeamMembers()}
          />
        );
      case 5:
        return (
          <PreferencesForm
            onSubmit={handlePreferencesSubmit}
            onValidationChange={handlePreferencesValidation}
            defaultValues={preferences || undefined}
          />
        );
      case 6:
        const isValidProject = basicInfo && scopeObjectives && teamConfig && preferences && etapas.length > 0;

        return (
          <div className="space-y-8">
            {/* Completion Banner */}
            <div className="bg-green-50 border border-green-200 rounded-lg p-6 text-center">
              <div className="w-16 h-16 bg-green-100 rounded-full flex items-center justify-center mx-auto mb-4">
                <svg className="w-8 h-8 text-green-600" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M5 13l4 4L19 7" />
                </svg>
              </div>
              <h2 className="text-2xl font-semibold text-green-800 mb-2">
                Project Setup Complete!
              </h2>
              <p className="text-green-600">
                Review your project details below and finalize to create your project.
              </p>
            </div>

            {/* Project Summary */}
            <div className="grid gap-6">
              <SummaryCard
                title="Basic Information"
                editLink="#"
                hasError={!basicInfo}
              >
                {basicInfo ? (
                  <div className="space-y-2">
                    <p><span className="font-medium">Project Name:</span> {basicInfo.nomeProjeto}</p>
                    <p><span className="font-medium">Client:</span> {basicInfo.cliente}</p>
                    <p><span className="font-medium">Description:</span> {basicInfo.descricao}</p>
                  </div>
                ) : (
                  <p className="text-slate-500">Not completed</p>
                )}
              </SummaryCard>

              <SummaryCard
                title="Scope & Objectives"
                editLink="#"
                hasError={!scopeObjectives}
              >
                {scopeObjectives ? (
                  <div className="space-y-2">
                    <p><span className="font-medium">Focus Areas:</span> {scopeObjectives.areasFoco?.join(", ") || "Not specified"}</p>
                    <p><span className="font-medium">Priorities:</span> {scopeObjectives.prioridades?.length || 0} items</p>
                    <p><span className="font-medium">Objectives:</span> {scopeObjectives.objetivosEspecificos?.length || 0} items</p>
                  </div>
                ) : (
                  <p className="text-slate-500">Not completed</p>
                )}
              </SummaryCard>

              <SummaryCard
                title="Team"
                editLink="#"
                hasError={!teamConfig}
              >
                {teamConfig ? (
                  <div className="space-y-2">
                    <p><span className="font-medium">Team Members:</span> {teamConfig.membros?.length || 0}</p>
                    <p><span className="font-medium">Owners:</span> {teamConfig.membros?.filter(m => m.papel === 'Owner').length || 0}</p>
                  </div>
                ) : (
                  <p className="text-slate-500">Not completed</p>
                )}
              </SummaryCard>

              <SummaryCard
                title="Schedule"
                editLink="#"
                hasError={etapas.length === 0}
              >
                {etapas.length > 0 ? (
                  <div className="space-y-2">
                    <p><span className="font-medium">Project Stages:</span> {etapas.length}</p>
                    <p><span className="font-medium">Duration:</span> {etapas[0].inicio} - {etapas[etapas.length - 1].fimPrevisto}</p>
                  </div>
                ) : (
                  <p className="text-slate-500">Not completed</p>
                )}
              </SummaryCard>

              <SummaryCard
                title="Preferences"
                editLink="#"
                hasError={!preferences}
              >
                {preferences ? (
                  <div className="space-y-2">
                    <p><span className="font-medium">Communication Style:</span> {preferences.comunicacao}</p>
                  </div>
                ) : (
                  <p className="text-slate-500">Not completed</p>
                )}
              </SummaryCard>
            </div>

            {/* Validation Status */}
            {!isValidProject && (
              <div className="bg-red-50 border border-red-200 rounded-lg p-4">
                <h3 className="font-medium text-red-800 mb-2">Please complete all steps to finalize your project</h3>
              </div>
            )}
          </div>
        );
      default:
        return null;
    }
  };

  const isValidProject = basicInfo && scopeObjectives && teamConfig && preferences && etapas.length > 0;

  return (
    <div className="min-h-screen bg-background">
      {/* Theme Toggle */}
      <div className="absolute top-4 right-4 z-50">
        <Button 
          variant="ghost" 
          size="sm" 
          className="h-9 w-9"
          onClick={() => setTheme(theme === 'dark' ? 'light' : 'dark')}
        >
          {theme === 'dark' ? (
            <Sun className="h-4 w-4" />
          ) : (
            <Moon className="h-4 w-4" />
          )}
          <span className="sr-only">Alternar tema</span>
        </Button>
      </div>
      
      <Header />
      
      <main className="max-w-6xl mx-auto px-6 py-8">
        {/* Page Header */}
        <div className="mb-6">
          <h1 className="text-2xl sm:text-3xl font-semibold text-foreground mb-1">
            New Project
          </h1>
          <p className="text-slate-500">
            Set up your project in a few steps
          </p>
        </div>

        {/* Stepper */}
        <div className="mt-4 mb-8">
          <ProjectStepper currentStep={currentStep} totalSteps={totalSteps} />
        </div>

        {/* Current Step Content */}
        <div className="mb-8">
          {renderCurrentStep()}
        </div>

        {/* Navigation */}
        <div className="flex items-center justify-between mt-8 pt-6 border-t border-slate-200">
          <Button
            variant="secondary"
            onClick={handlePrevious}
            className="flex items-center gap-2"
          >
            <ChevronLeft className="w-4 h-4" />
            {currentStep === 1 ? "Back to Dashboard" : "Previous"}
          </Button>

          {currentStep < totalSteps ? (
            <Button
              onClick={handleNext}
              className="flex items-center gap-2 bg-[#E74266] text-white border border-[#E74266] hover:bg-[#cf3c5c] hover:border-[#cf3c5c] focus-visible:ring-2 focus-visible:ring-[#E74266]/40"
              disabled={!canProceedToNext()}
            >
              Next
              <ArrowRight className="w-4 h-4" />
            </Button>
          ) : (
            <Button
              onClick={handleFinalize}
              className="flex items-center gap-2 bg-[#E74266] text-white border border-[#E74266] hover:bg-[#cf3c5c] hover:border-[#cf3c5c] focus-visible:ring-2 focus-visible:ring-[#E74266]/40"
              disabled={!isValidProject || isSubmitting || isSaving}
            >
              {isSaving ? "Creating..." : "Finalize & Create Project"}
              <ArrowRight className="w-4 h-4" />
            </Button>
          )}
        </div>
      </main>
    </div>
  );
};

export default ProjectSetup;