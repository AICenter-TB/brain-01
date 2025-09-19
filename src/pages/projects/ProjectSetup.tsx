import { useNavigate } from "react-router-dom";
import { ChevronLeft, ArrowRight, CheckCircle, AlertTriangle } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import Header from "@/components/Header";
import ProjectStepper from "@/components/project-setup/ProjectStepper";
import BasicInfoForm from "@/components/project-setup/BasicInfoForm";
import ScopeObjectivesForm from "@/components/project-setup/ScopeObjectivesForm";
import TeamForm from "@/components/project-setup/TeamForm";
import ScheduleForm from "@/components/project-setup/ScheduleForm";
import PreferencesForm from "@/components/project-setup/PreferencesForm";
import SummaryCard from "@/components/project-setup/SummaryCard";
import { useToast } from "@/hooks/use-toast";
import { useProjectSave } from "@/hooks/useProjectSave";
import { useProjectSetup } from "@/hooks/useProjectSetup";
import { buildProjectPayload } from "@/lib/project/buildPayload";

const ProjectSetup = () => {
  const navigate = useNavigate();
  const { toast } = useToast();
  const { saveActive } = useProjectSave();
  
  const {
    currentStep,
    setCurrentStep,
    isSubmitting,
    setIsSubmitting,
    isSaving,
    setIsSaving,
    totalSteps,
    basicInfo,
    scopeObjectives,
    teamConfig,
    etapas,
    preferences,
    hasTeamMembers,
    handleBasicInfoSubmit,
    handleBasicInfoValidation,
    handleScopeSubmit,
    handleScopeValidation,
    handleTeamSubmit,
    handleScheduleSubmit,
    handleScheduleValidation,
    handlePreferencesSubmit,
    handlePreferencesValidation,
    canProceedToNext,
    isValidProject
  } = useProjectSetup();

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
        title: "Incomplete project",
        description: "Please complete all steps before finalizing the project."
      });
      return;
    }

    setIsSubmitting(true);
    setIsSaving(true);

    try {
      // Build the complete payload
      const payload = buildProjectPayload({
        basicInfo,
        scopeObjectives,
        etapas,
        preferences,
        getTeamMembers: () => teamConfig?.membros || []
      }, "active");

      console.log('Final project payload:', payload);

      // Save the project
      const result = await saveActive(payload);

      if (result.success) {
        toast({
          title: "Project created successfully!",
          description: "Your project has been created and is now active."
        });
        
        // Navigate to project dashboard or list
        navigate("/dashboard");
      } else {
        toast({
          variant: "destructive",
          title: "Error creating project",
          description: result.error || "Failed to create project. Please try again."
        });
      }
    } catch (error) {
      console.error('Error finalizing project:', error);
      toast({
        variant: "destructive",
        title: "Unexpected error",
        description: "An unexpected error occurred. Please try again."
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
        return (
          <div className="space-y-8">
            {/* Completion Banner */}
            <Card className="border-green-200 bg-green-50">
              <CardHeader className="text-center">
                <div className="mx-auto mb-4 h-16 w-16 rounded-full bg-green-100 flex items-center justify-center">
                  <CheckCircle className="h-8 w-8 text-green-600" />
                </div>
                <CardTitle className="text-2xl text-green-800">
                  Project Setup Complete!
                </CardTitle>
              </CardHeader>
              <CardContent className="text-center">
                <p className="text-green-700">
                  Your project configuration is ready. Review the summary below and finalize your project.
                </p>
              </CardContent>
            </Card>

            {/* Project Summary */}
            <div className="space-y-6">
              <h2 className="text-2xl font-bold text-foreground">Project Summary</h2>
              
              {basicInfo && (
                <SummaryCard 
                  title="Basic Information" 
                  editLink="/projects/new?step=1"
                  hasError={!basicInfo}
                >
                  <div className="space-y-2">
                    <p><strong>Project:</strong> {basicInfo.nomeProjeto}</p>
                    <p><strong>Client:</strong> {basicInfo.cliente}</p>
                    <p><strong>Type:</strong> {basicInfo.tipoProjeto}</p>
                    <p><strong>Sector:</strong> {basicInfo.setor}</p>
                  </div>
                </SummaryCard>
              )}

              {scopeObjectives && (
                <SummaryCard 
                  title="Scope & Objectives" 
                  editLink="/projects/new?step=2"
                  hasError={!scopeObjectives}
                >
                  <div className="space-y-2">
                    <p><strong>Focus Areas:</strong> {scopeObjectives.areasFoco?.join(", ")}</p>
                    <p><strong>Priorities:</strong> {scopeObjectives.prioridades?.length} defined</p>
                    <p><strong>Objectives:</strong> {scopeObjectives.objetivosEspecificos?.length} specific objectives</p>
                  </div>
                </SummaryCard>
              )}

              {teamConfig && (
                <SummaryCard 
                  title="Team Configuration" 
                  editLink="/projects/new?step=3"
                  hasError={!teamConfig || teamConfig.membros.length === 0}
                >
                  <div className="space-y-2">
                    <p><strong>Team Size:</strong> {teamConfig.membros.length} members</p>
                    <p><strong>Team Lead:</strong> {teamConfig.membros.find(m => m.papel === 'owner')?.nome || 'Not assigned'}</p>
                  </div>
                </SummaryCard>
              )}

              {etapas && etapas.length > 0 && (
                <SummaryCard 
                  title="Project Schedule" 
                  editLink="/projects/new?step=4"
                  hasError={etapas.length === 0}
                >
                  <div className="space-y-2">
                    <p><strong>Phases:</strong> {etapas.length} project phases defined</p>
                    <p><strong>Duration:</strong> {etapas[0]?.inicio} - {etapas[etapas.length - 1]?.fimPrevisto}</p>
                  </div>
                </SummaryCard>
              )}

              {preferences && (
                <SummaryCard 
                  title="Preferences" 
                  editLink="/projects/new?step=5"
                  hasError={!preferences}
                >
                  <div className="space-y-2">
                    <p><strong>Communication:</strong> {preferences.comunicacao}</p>
                    <p><strong>AI Agents:</strong> {preferences.agentesIA?.length || 0} selected</p>
                  </div>
                </SummaryCard>
              )}
            </div>

            {/* Validation Warning */}
            {!isValidProject && (
              <Card className="border-amber-200 bg-amber-50">
                <CardContent className="pt-6">
                  <div className="flex items-center space-x-3">
                    <AlertTriangle className="h-5 w-5 text-amber-600" />
                    <p className="text-amber-800">
                      Please complete all required steps before finalizing your project.
                    </p>
                  </div>
                </CardContent>
              </Card>
            )}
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
        <div className="max-w-4xl mx-auto">
          {/* Header */}
          <div className="mb-8">
            <h1 className="text-3xl font-bold text-foreground mb-2">
              Create New Project
            </h1>
            <p className="text-muted-foreground">
              Set up your project step by step with all the necessary information
            </p>
          </div>

          {/* Stepper */}
          <div className="mb-8">
            <ProjectStepper 
              currentStep={currentStep} 
              totalSteps={totalSteps}
            />
          </div>

          {/* Form Content */}
          <div className="bg-card border border-border rounded-lg p-8 mb-8">
            {renderCurrentStep()}
          </div>

          {/* Navigation */}
          <div className="flex items-center justify-between pt-6 border-t border-border">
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
                className="flex items-center gap-2 bg-coral text-coral-foreground border border-coral hover:bg-coral/90 hover:border-coral/90 focus-visible:ring-2 focus-visible:ring-coral/40"
                disabled={!canProceedToNext()}
              >
                Next
                <ArrowRight className="w-4 h-4" />
              </Button>
            ) : (
              <Button
                onClick={handleFinalize}
                className="flex items-center gap-2 bg-coral text-coral-foreground border border-coral hover:bg-coral/90 hover:border-coral/90 focus-visible:ring-2 focus-visible:ring-coral/40"
                disabled={!isValidProject || isSubmitting || isSaving}
              >
                {isSaving ? "Creating..." : "Finalize & Create Project"}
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