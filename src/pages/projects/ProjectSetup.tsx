import { useState, useEffect, useCallback, useRef } from "react";
import { useNavigate, useParams } from "react-router-dom";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { ArrowLeft, ArrowRight, FileText } from "lucide-react";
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
import { PDFGenerator } from "@/lib/utils/pdfGenerator";
import { ROLE_TEMPLATES, type ProjectRole } from "@/lib/roles";
import { PageBreadcrumb } from "@/components/PageBreadcrumb";
import type { GeneratedProjectData } from "@/components/project-setup/AIAutofillDialog";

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

  // Handle AI-generated data - only steps 1, 2, 4
  const handleAIGenerate = useCallback((data: GeneratedProjectData) => {
    // Set basic info (without pmpoId - user must select)
    setBasicInfo({
      ...data.basicInfo,
      pmpoId: '' // User must select PM/PO manually
    });
    setStepValid('basicInfoValid', false); // Not fully valid until PM/PO is selected

    // Set scope & objectives
    setScopeObjectives(data.scopeObjectives);
    setStepValid('scopeValid', true);

    // Don't set team - user must add manually
    // Step 3 remains empty

    // Set etapas with unique IDs
    setEtapas(data.etapas.map((etapa) => ({
      ...etapa,
      id: crypto.randomUUID(),
      agentesIA: [],
      responsavelEmail: ''
    })));
    setStepValid('scheduleValid', true);

    // Don't set preferences - user must configure manually
    // Step 5 remains empty

    // Stay on step 1 so user can select PM/PO
    setCurrentStep(1);
  }, [setBasicInfo, setScopeObjectives, setEtapas, setStepValid, setCurrentStep]);

  // Handle clearing AI-generated data
  const handleAIClear = useCallback(() => {
    // Clear basic info
    setBasicInfo({
      nomeProjeto: '',
      cliente: '',
      tipoProjeto: '',
      setor: '',
      descricao: '',
      pmpoId: ''
    });
    setStepValid('basicInfoValid', false);

    // Clear scope & objectives
    setScopeObjectives({
      areasFoco: [],
      prioridades: [],
      objetivosEspecificos: [],
      dataInicio: '',
      dataFimPrevista: ''
    });
    setStepValid('scopeValid', false);

    // Clear etapas
    setEtapas([]);
    setStepValid('scheduleValid', false);

    // Go to step 1
    setCurrentStep(1);
  }, [setBasicInfo, setScopeObjectives, setEtapas, setStepValid, setCurrentStep]);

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
            permissoes: ROLE_TEMPLATES[member.papel as ProjectRole] || []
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
      <div className="min-h-full bg-background">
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
      <div className="min-h-full bg-background">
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

    if (!basicInfo?.pmpoId) {
      toast({
        variant: "destructive",
        title: "PM/PO Required",
        description: "Please select a Project Manager/Product Owner."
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
      
      const result = await saveActive(payload, basicInfo.pmpoId);
      
      if (result.success) {
        toast({
          title: isEditing ? "Project Updated" : "Project Created",
          description: `Your project has been ${isEditing ? "updated" : "created"} successfully!`
        });
        if (!isEditing) reset();
        navigate(`/projects/${result.projectId || id}`);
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

  // Calculate validated steps
  const getValidatedSteps = () => {
    const validated: number[] = [];
    if (basicInfo) validated.push(1);
    if (scopeObjectives) validated.push(2);
    if (teamConfig && teamConfig.membros.length > 0) validated.push(3);
    if (etapas.length > 0) validated.push(4);
    if (preferences) validated.push(5);
    return validated;
  };

  const handleStepClick = (step: number) => {
    // Only allow clicking on completed steps or the next sequential step
    const validatedSteps = getValidatedSteps();
    const maxAllowedStep = Math.max(...validatedSteps, 0) + 1;
    
    if (step > maxAllowedStep) {
      toast({
        variant: "destructive",
        title: "Complete previous steps",
        description: "Please complete the previous steps before proceeding."
      });
      return;
    }
    
    setCurrentStep(step);
    forceScrollToTop();
  };

  const handleGeneratePDF = () => {
    const generator = new PDFGenerator();
    
    let content = `# PROJECT SUMMARY\n\n`;
    
    // Basic Information
    content += `## 1. Basic Information\n\n`;
    content += `**Project Name:** ${basicInfo?.nomeProjeto || "Not set"}\n`;
    content += `**Client:** ${basicInfo?.cliente || "Not set"}\n`;
    content += `**Project Type:** ${basicInfo?.tipoProjeto || "Not set"}\n`;
    content += `**Sector:** ${basicInfo?.setor || "Not set"}\n`;
    if (basicInfo?.descricao) {
      content += `**Description:** ${basicInfo.descricao}\n`;
    }
    content += `\n`;

    // Scope & Objectives
    content += `## 2. Scope & Objectives\n\n`;
    content += `### Focus Areas\n`;
    scopeObjectives?.areasFoco?.forEach((area, i) => {
      content += `- ${area}\n`;
    });
    content += `\n### Main Priorities\n`;
    scopeObjectives?.prioridades?.forEach((priority, i) => {
      content += `- ${priority}\n`;
    });
    content += `\n### Specific Objectives\n`;
    scopeObjectives?.objetivosEspecificos?.forEach((obj, i) => {
      content += `- ${obj}\n`;
    });
    content += `\n### Timeline\n`;
    content += `**Start Date:** ${scopeObjectives?.dataInicio || "Not set"}\n`;
    content += `**Expected End Date:** ${scopeObjectives?.dataFimPrevista || "Not set"}\n`;
    content += `\n`;

    // Team Configuration
    content += `## 3. Team Configuration\n\n`;
    if (teamConfig?.membros && teamConfig.membros.length > 0) {
      teamConfig.membros.forEach((member, i) => {
        content += `### ${member.nome}\n`;
        content += `- Email: ${member.email}\n`;
        content += `- Role: ${member.papel}\n`;
        content += `- Permissions: ${member.permissoes.join(", ")}\n\n`;
      });
    } else {
      content += `No team members added.\n\n`;
    }

    // Schedule
    content += `## 4. Project Schedule\n\n`;
    if (etapas && etapas.length > 0) {
      etapas.forEach((etapa, i) => {
        content += `### ${i + 1}. ${etapa.nome}\n`;
        if (etapa.descricao) {
          content += `${etapa.descricao}\n`;
        }
        content += `- Start: ${new Date(etapa.inicio).toLocaleDateString()}\n`;
        content += `- End: ${new Date(etapa.fimPrevisto).toLocaleDateString()}\n`;
        if (etapa.responsavelEmail) {
          content += `- Responsible: ${etapa.responsavelEmail}\n`;
        }
        content += `\n`;
      });
    } else {
      content += `No stages defined.\n\n`;
    }

    // Preferences
    content += `## 5. Preferences\n\n`;
    content += `**Communication Style:** ${preferences?.comunicacao || "Not set"}\n`;

    generator.generate({
      title: basicInfo?.nomeProjeto || "Project Summary",
      agentName: "Project Setup",
      date: new Date().toLocaleDateString(),
      content
    });

    const filename = `${(basicInfo?.nomeProjeto || "project").replace(/\s+/g, "_")}_summary.pdf`;
    generator.save(filename);

    toast({
      title: "PDF Generated",
      description: "The project summary has been downloaded."
    });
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
            <div className="mb-6">
              <h3 className="text-2xl font-bold mb-2">Project Summary</h3>
              <p className="text-muted-foreground">
                Review all information before {isEditing ? "saving" : "creating"} the project
              </p>
            </div>
            
            <div className="space-y-6">
              {/* Basic Information */}
              <Card className="border-border">
                <CardHeader className="flex flex-row items-center justify-between">
                  <div>
                    <h4 className="text-lg font-semibold">1. Basic Information</h4>
                  </div>
                  <Button variant="outline" size="sm" onClick={() => setCurrentStep(1)}>
                    Edit
                  </Button>
                </CardHeader>
                <CardContent className="space-y-3">
                  <div className="grid grid-cols-2 gap-4">
                    <div>
                      <p className="text-sm font-medium text-muted-foreground">Project Name</p>
                      <p className="text-base">{basicInfo?.nomeProjeto || "Not set"}</p>
                    </div>
                    <div>
                      <p className="text-sm font-medium text-muted-foreground">Client</p>
                      <p className="text-base">{basicInfo?.cliente || "Not set"}</p>
                    </div>
                    <div>
                      <p className="text-sm font-medium text-muted-foreground">Project Type</p>
                      <p className="text-base">{basicInfo?.tipoProjeto || "Not set"}</p>
                    </div>
                    <div>
                      <p className="text-sm font-medium text-muted-foreground">Sector</p>
                      <p className="text-base">{basicInfo?.setor || "Not set"}</p>
                    </div>
                  </div>
                  {basicInfo?.descricao && (
                    <div>
                      <p className="text-sm font-medium text-muted-foreground">Description</p>
                      <p className="text-base">{basicInfo.descricao}</p>
                    </div>
                  )}
                </CardContent>
              </Card>

              {/* Scope & Objectives */}
              <Card className="border-border">
                <CardHeader className="flex flex-row items-center justify-between">
                  <div>
                    <h4 className="text-lg font-semibold">2. Scope & Objectives</h4>
                  </div>
                  <Button variant="outline" size="sm" onClick={() => setCurrentStep(2)}>
                    Edit
                  </Button>
                </CardHeader>
                <CardContent className="space-y-4">
                  <div>
                    <p className="text-sm font-medium text-muted-foreground mb-2">Focus Areas</p>
                    <div className="flex flex-wrap gap-2">
                      {scopeObjectives?.areasFoco?.map((area, i) => (
                        <Badge key={i} variant="secondary">{area}</Badge>
                      )) || <p className="text-sm text-muted-foreground">No areas defined</p>}
                    </div>
                  </div>
                  <div>
                    <p className="text-sm font-medium text-muted-foreground mb-2">Specific Objectives</p>
                    <ul className="list-disc list-inside space-y-1">
                      {scopeObjectives?.objetivosEspecificos?.map((obj, i) => (
                        <li key={i} className="text-base">{obj}</li>
                      )) || <p className="text-sm text-muted-foreground">No objectives defined</p>}
                    </ul>
                  </div>
                  <div>
                    <p className="text-sm font-medium text-muted-foreground mb-2">Priorities</p>
                    <div className="flex flex-wrap gap-2">
                      {scopeObjectives?.prioridades?.map((priority, i) => (
                        <Badge key={i} variant="outline">{priority}</Badge>
                      )) || <p className="text-sm text-muted-foreground">No priorities defined</p>}
                    </div>
                  </div>
                </CardContent>
              </Card>

              {/* Team */}
              <Card className="border-border">
                <CardHeader className="flex flex-row items-center justify-between">
                  <div>
                    <h4 className="text-lg font-semibold">3. Team Configuration</h4>
                  </div>
                  <Button variant="outline" size="sm" onClick={() => setCurrentStep(3)}>
                    Edit
                  </Button>
                </CardHeader>
                <CardContent>
                  {teamConfig?.membros && teamConfig.membros.length > 0 ? (
                    <div className="space-y-3">
                      {teamConfig.membros.map((member, i) => (
                        <div key={i} className="flex items-center justify-between p-3 bg-muted/50 rounded-lg">
                          <div>
                            <p className="font-medium">{member.nome}</p>
                            <p className="text-sm text-muted-foreground">{member.email}</p>
                          </div>
                          <div className="flex items-center gap-2">
                            <Badge variant={member.papel === "Owner" ? "default" : "secondary"}>
                              {member.papel}
                            </Badge>
                            <div className="text-xs text-muted-foreground">
                              {member.permissoes.length} permissions
                            </div>
                          </div>
                        </div>
                      ))}
                    </div>
                  ) : (
                    <p className="text-sm text-muted-foreground">No team members added</p>
                  )}
                </CardContent>
              </Card>

              {/* Schedule */}
              <Card className="border-border">
                <CardHeader className="flex flex-row items-center justify-between">
                  <div>
                    <h4 className="text-lg font-semibold">4. Project Schedule</h4>
                  </div>
                  <Button variant="outline" size="sm" onClick={() => setCurrentStep(4)}>
                    Edit
                  </Button>
                </CardHeader>
                <CardContent>
                  {etapas && etapas.length > 0 ? (
                    <div className="space-y-3">
                      {etapas.map((etapa, i) => (
                        <div key={i} className="p-3 bg-muted/50 rounded-lg">
                          <div className="flex items-start justify-between mb-2">
                            <div>
                              <p className="font-medium">{etapa.nome}</p>
                              {etapa.descricao && (
                                <p className="text-sm text-muted-foreground mt-1">{etapa.descricao}</p>
                              )}
                            </div>
                          </div>
                          <div className="flex items-center gap-4 text-sm text-muted-foreground">
                            <span>Start: {new Date(etapa.inicio).toLocaleDateString()}</span>
                            <span>•</span>
                            <span>End: {new Date(etapa.fimPrevisto).toLocaleDateString()}</span>
                            {etapa.responsavelEmail && (
                              <>
                                <span>•</span>
                                <span>Responsible: {etapa.responsavelEmail}</span>
                              </>
                            )}
                          </div>
                        </div>
                      ))}
                    </div>
                  ) : (
                    <p className="text-sm text-muted-foreground">No stages defined</p>
                  )}
                </CardContent>
              </Card>

              {/* Preferences */}
              <Card className="border-border">
                <CardHeader className="flex flex-row items-center justify-between">
                  <div>
                    <h4 className="text-lg font-semibold">5. Preferences</h4>
                  </div>
                  <Button variant="outline" size="sm" onClick={() => setCurrentStep(5)}>
                    Edit
                  </Button>
                </CardHeader>
                <CardContent>
                  <div>
                    <p className="text-sm font-medium text-muted-foreground">Communication Style</p>
                    <p className="text-base capitalize">{preferences?.comunicacao || "Not set"}</p>
                  </div>
                </CardContent>
              </Card>
            </div>
          </div>
        );
      
      default:
        return null;
    }
  };

  return (
    <div className="min-h-full bg-background">
      
      <div className="container mx-auto px-4 py-8">
        <div className="max-w-6xl mx-auto">
          <PageBreadcrumb 
            items={
              isEditing 
                ? [
                    { label: "Projects", href: "/projects" },
                    { label: basicInfo?.nomeProjeto || "Project", href: `/projects/${id}` },
                    { label: "Edit" }
                  ]
                : [
                    { label: "Projects", href: "/projects" },
                    { label: "New Project" }
                  ]
            }
          />
          
          {/* Header */}
          <div className="mb-8 mt-4">
            <h1 className="text-3xl font-bold text-foreground mb-2">
              {isEditing ? "Edit Project" : "Create New Project"}
            </h1>
          </div>

          {/* Progress Stepper */}
          <div className="mb-8">
            <ProjectStepper 
              currentStep={currentStep} 
              totalSteps={totalSteps}
              validatedSteps={getValidatedSteps()}
              onStepClick={handleStepClick}
              onAIGenerate={!isEditing ? handleAIGenerate : undefined}
              onAIClear={!isEditing ? handleAIClear : undefined}
            />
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

            <div className="flex items-center gap-3">
              {currentStep === totalSteps && (
                <Button
                  variant="outline"
                  onClick={handleGeneratePDF}
                  className="gap-2 border-coral text-coral hover:bg-coral/10"
                >
                  <FileText className="w-4 h-4" />
                  Generate PDF
                </Button>
              )}
              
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
    </div>
  );
};

export default ProjectSetup;