import { useState, useEffect, useCallback, useRef } from "react";
import { useNavigate, useParams } from "react-router-dom";
import { Button } from "@/components/ui/button";
import { ArrowLeft, ArrowRight } from "lucide-react";
import Header from "@/components/Header";
import { useToast } from "@/hooks/use-toast";
import { useProjectSave } from "@/hooks/useProjectSave";
import { buildProjectPayload } from "@/lib/project/buildPayload";
import { useProjectSetup } from "@/hooks/useProjectSetup";
import { useProjectDetails } from "@/hooks/useProjectDetails";
import ProjectStepper from "@/components/project-setup/ProjectStepper";
import BasicInfoForm from "@/components/project-setup/BasicInfoForm";
import ScopeObjectivesForm from "@/components/project-setup/ScopeObjectivesForm";
import TeamForm from "@/components/project-setup/TeamForm";
import ScheduleForm from "@/components/project-setup/ScheduleForm";
import PreferencesForm from "@/components/project-setup/PreferencesForm";

const ProjectSetup = () => {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const { toast } = useToast();
  const { saveActive, isLoading } = useProjectSave();
  
  // Load existing project data if editing
  const { project, isLoading: projectLoading, error: projectError } = useProjectDetails(id || '');
  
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

  const isEditing = Boolean(id);

  // Stable callback references to prevent infinite loops
  const handleBasicInfoValidation = useCallback((isValid: boolean, data?: any) => {
    setStepValid('basicInfoValid', isValid);
    if (isValid && data) setBasicInfo(data);
  }, []); // Empty dependency array - these functions don't need to change

  const handleScopeValidation = useCallback((isValid: boolean, data?: any) => {
    setStepValid('scopeValid', isValid);
    if (isValid && data) setScopeObjectives(data);
  }, []);

  const handleScheduleValidation = useCallback((isValid: boolean, data?: any) => {
    setStepValid('scheduleValid', isValid);
    if (isValid && data) setEtapas(data);
  }, []);

  const handlePreferencesValidation = useCallback((isValid: boolean, data?: any) => {
    setStepValid('preferencesValid', isValid);
    if (isValid && data) setPreferences(data);
  }, []);

  const handleBasicInfoSubmit = useCallback((data: any) => {
    setBasicInfo(data);
    setStepValid('basicInfoValid', true);
  }, []);

  const handleScopeSubmit = useCallback((data: any) => {
    setScopeObjectives(data);
    setStepValid('scopeValid', true);
  }, []);

  const handleTeamSubmit = useCallback((data: any) => {
    setTeamConfig(data);
    setStepValid('teamValid', true);
  }, []);

  const handleScheduleSubmit = useCallback((data: any) => {
    setEtapas(data);
    setStepValid('scheduleValid', true);
  }, []);

  const handlePreferencesSubmit = useCallback((data: any) => {
    setPreferences(data);
    setStepValid('preferencesValid', true);
  }, []);

  // Load project data when editing - prevent infinite loops with ref
  const dataLoadedRef = useRef(false);
  
  useEffect(() => {
    if (isEditing && project && !projectLoading && !dataLoadedRef.current) {
      dataLoadedRef.current = true;
      
      // Load basic info
      if (project.nome) {
        const basicInfoData = {
          nomeProjeto: project.nome,
          cliente: project.cliente || '',
          tipoProjeto: project.tipo_projeto || '',
          descricao: project.descricao || ''
        };
        setBasicInfo(basicInfoData);
        setStepValid('basicInfoValid', true);
      }

      // Load scope and objectives with proper date formatting
      if (project.objectives?.length || project.scope_areas?.length || project.priorities?.length || project.stages?.length) {
        // Get dates from first stage if available
        const firstStage = project.stages?.[0];
        const scopeData = {
          areasFoco: project.scope_areas?.map(area => area.area) || [],
          objetivosEspecificos: project.objectives?.map(obj => obj.objetivo) || [],
          prioridades: project.priorities?.map(priority => priority.prioridade) || [],
          dataInicio: firstStage?.inicio || '',
          dataFimPrevista: firstStage?.fim_previsto || ''
        };
        setScopeObjectives(scopeData);
        setStepValid('scopeValid', true);
      }

      // Load team config
      if (project.team_members?.length) {
        const teamData = {
          membros: project.team_members.map((member: any) => ({
            nome: member.nome,
            email: member.email,
            papel: member.papel,
            permissoes: [] // Load permissions if available
          }))
        };
        setTeamConfig(teamData);
        setStepValid('teamValid', true);
      }

      // Load stages/etapas
      if (project.stages?.length) {
        const etapasData = project.stages.map((stage: any) => ({
          id: stage.id,
          nome: stage.nome,
          descricao: stage.descricao || '',
          inicio: stage.inicio,
          fimPrevisto: stage.fim_previsto,
          responsavelEmail: stage.responsavel_email || '',
          agentesIA: stage.agentes_ia || []
        }));
        setEtapas(etapasData);
        setStepValid('scheduleValid', true);
      }

      // Load preferences
      if (project.preferences?.length) {
        const comunicacaoStyle = project.preferences[0]?.estilo_comunicacao || 'formal';
        const preferencesData = {
          comunicacao: comunicacaoStyle as "formal" | "informal" | "mista"
        };
        setPreferences(preferencesData);
        setStepValid('preferencesValid', true);
      }
    }
  }, [project, projectLoading, isEditing]);

  // Show loading while fetching project data for editing
  if (isEditing && projectLoading) {
    return (
      <div className="min-h-screen bg-background">
        <Header />
        <div className="container mx-auto px-4 py-8">
          <div className="max-w-6xl mx-auto">
            <div className="text-center">
              <h1 className="text-3xl font-bold text-foreground mb-2">Loading Project...</h1>
              <div className="animate-pulse bg-muted h-4 w-48 mx-auto rounded"></div>
            </div>
          </div>
        </div>
      </div>
    );
  }

  // Show error if project not found
  if (isEditing && projectError) {
    return (
      <div className="min-h-screen bg-background">
        <Header />
        <div className="container mx-auto px-4 py-8">
          <div className="max-w-6xl mx-auto">
            <div className="text-center">
              <h1 className="text-3xl font-bold text-foreground mb-2">Project Not Found</h1>
              <p className="text-muted-foreground mb-4">The project you're trying to edit doesn't exist or you don't have permission to access it.</p>
              <Button onClick={() => navigate("/")} variant="outline">
                <ArrowLeft className="w-4 h-4 mr-2" />
                Back to Dashboard
              </Button>
            </div>
          </div>
        </div>
      </div>
    );
  }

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
        description: "Please complete all steps before saving the project."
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
          title: isEditing ? "Project Updated" : "Project Created",
          description: `Your project has been ${isEditing ? "updated" : "created"} successfully!`
        });
        if (!isEditing) reset();
        navigate(isEditing ? `/projects/${id}` : "/");
      } else {
        toast({
          variant: "destructive",
          title: "Error",
          description: result.error || `An error occurred while ${isEditing ? "updating" : "creating"} the project.`
        });
      }
    } catch (error) {
      toast({
        variant: "destructive",
        title: "Error",
        description: `An unexpected error occurred while ${isEditing ? "updating" : "creating"} the project. Please try again.`
      });
    }
  };

  const renderStep = () => {
    switch (currentStep) {
      case 1:
        return (
          <BasicInfoForm
            onSubmit={handleBasicInfoSubmit}
            defaultValues={basicInfo || undefined}
            onValidationChange={handleBasicInfoValidation}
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
            defaultValues={etapas || []}
            hasTeamMembers={teamConfig?.membros?.length > 0}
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
          <div className="space-y-6">
            <div className="text-center">
              <h3 className="text-xl font-semibold mb-4">Project Summary</h3>
              <p className="text-muted-foreground mb-6">
                Review your project configuration before {isEditing ? "saving" : "creating"}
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
              {isEditing ? "Edit Project" : "Create New Project"}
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
                {isLoading ? (isEditing ? "Saving..." : "Creating...") : (isEditing ? "Save Changes" : "Create Project")}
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