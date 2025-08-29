import { useState } from "react";
import { useNavigate } from "react-router-dom";
import { ChevronLeft, Download, CheckCircle, AlertTriangle, FileText, Target, Users, Calendar, Settings } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import Header from "@/components/Header";
import ProjectStepper from "@/components/project-setup/ProjectStepper";
import SummaryCard from "@/components/project-setup/SummaryCard";
import { useToast } from "@/hooks/use-toast";
import { useProjectSetupStore } from "@/lib/stores/projectSetupStore";
import { buildProjectPayload, validateProject, downloadJson } from "@/lib/project/buildPayload";
import { useProjectSave } from "@/hooks/useProjectSave";

const ProjectSetupStep6 = () => {
  const navigate = useNavigate();
  const { toast } = useToast();
  const store = useProjectSetupStore();
  const { saveActive, isLoading: isSaving, error: saveError } = useProjectSave();
  
  const totalSteps = 6;
  const currentStep = 6;
  const progress = Math.round((currentStep / totalSteps) * 100);

  const [isSubmitting, setIsSubmitting] = useState(false);

  const validation = validateProject(store);
  const canFinalize = validation.isValid;

  const handlePrevious = () => {
    navigate("/projects/new/step-5");
  };


  const handleFinalize = async () => {
    if (!canFinalize) {
      const errors = validation.errors.join(" / ");
      toast({
        variant: "destructive",
        title: "Incomplete forms",
        description: `Please fill out: ${errors}`
      });
      return;
    }

    setIsSubmitting(true);
    
    try {
      const payload = buildProjectPayload(store, "active");
      const result = await saveActive(payload);
      
      if (result.success) {
        // Clear store after successful creation
        store.reset();
        
        toast({
          title: "Project created successfully!",
          description: "Your project has been saved and is now active."
        });
        
        // Redirect to home page
        setTimeout(() => {
          navigate("/");
        }, 1500);
      } else {
        toast({
          variant: "destructive",
          title: "Error creating project",
          description: result.error || "Please try again in a few moments."
        });
      }
      
    } catch (error) {
      toast({
        variant: "destructive",
        title: "Error creating project",
        description: "An unexpected error occurred. Please try again."
      });
    } finally {
      setIsSubmitting(false);
    }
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

        {/* Completion Banner */}
        <div className="bg-white rounded-2xl border border-slate-200 p-8 mb-8 text-center">
          <div className="flex justify-center mb-4">
            <div className="w-16 h-16 bg-green-100 rounded-full flex items-center justify-center">
              <CheckCircle className="w-8 h-8 text-green-600" />
            </div>
          </div>
          <h2 className="text-2xl font-semibold text-[#110039] mb-2">
            Setup Complete!
          </h2>
          <p className="text-slate-600">
            Review your project information before finalizing
          </p>
        </div>

        {/* Summary Sections */}
        <div className="space-y-6">
          {/* Basic Information */}
          <SummaryCard
            title="Basic Information"
            icon={FileText}
            editLink="/projects/new/step-1"
            hasError={validation.errors.includes("Basic Information")}
          >
            <div className="space-y-4">
              <div>
                <span className="font-medium text-slate-700">Name:</span>
                <div className="text-slate-600 mt-1">
                  {store.basicInfo?.nomeProjeto || "Not informed"}
                </div>
              </div>
              <div>
                <span className="font-medium text-slate-700">Type:</span>
                <div className="text-slate-600 mt-1">
                  {store.basicInfo?.tipoProjeto || "Not informed"}
                </div>
              </div>
              <div>
                <span className="font-medium text-slate-700">Description:</span>
                <div className="text-slate-600 mt-1">
                  {store.basicInfo?.descricao || "Not informed"}
                </div>
              </div>
            </div>
          </SummaryCard>

          {/* Scope & Objectives */}
          <SummaryCard
            title="Scope & Objectives"
            icon={Target}
            editLink="/projects/new/step-2"
            hasError={validation.errors.includes("Scope & Objectives")}
          >
            <div className="space-y-4">
              <div>
                <span className="font-medium text-slate-700">Focus Areas:</span>
                <div className="text-slate-600 mt-1">
                  {store.scopeObjectives?.areasFoco?.length ? 
                    store.scopeObjectives.areasFoco.join(", ") : 
                    "Not defined"
                  }
                </div>
              </div>
              <div>
                <span className="font-medium text-slate-700">Specific Objectives:</span>
                <div className="text-slate-600 mt-1">
                  {store.scopeObjectives?.objetivosEspecificos?.length ? 
                    store.scopeObjectives.objetivosEspecificos.join(", ") : 
                    "Not defined"
                  }
                </div>
              </div>
              <div>
                <span className="font-medium text-slate-700">Priorities:</span>
                <div className="text-slate-600 mt-1">
                  {store.scopeObjectives?.prioridades?.length ? 
                    store.scopeObjectives.prioridades.join(", ") : 
                    "Not defined"
                  }
                </div>
              </div>
            </div>
          </SummaryCard>

          {/* Team */}
          <SummaryCard
            title={`Team (${store.getTeamMembers().length} members)`}
            icon={Users}
            editLink="/projects/new/step-3"
            hasError={validation.errors.includes("Team")}
          >
            <div className="space-y-3">
              {store.hasTeamMembers() ? (
                store.getTeamMembers().map((member, index) => (
                  <div key={index} className="border-l-2 border-slate-200 pl-3">
                    <div className="font-medium text-slate-700">{member.nome}</div>
                    <div className="text-sm text-slate-500">{member.email}</div>
                    <div className="text-sm text-slate-600">{member.papel}</div>
                  </div>
                ))
              ) : (
                <div className="text-slate-500">No team members added</div>
              )}
            </div>
          </SummaryCard>

          {/* Schedule */}
          <SummaryCard
            title="Schedule"
            icon={Calendar}
            editLink="/projects/new/step-4"
            hasError={validation.errors.includes("Schedule")}
          >
            <div className="space-y-3">
              {store.etapas?.length ? (
                store.etapas.map((etapa, index) => (
                  <div key={index} className="border-l-2 border-slate-200 pl-3">
                    <div className="font-medium text-slate-700">{etapa.nome}</div>
                    <div className="text-sm text-slate-500">{etapa.descricao}</div>
                    <div className="text-sm text-slate-600">
                      {etapa.inicio} - {etapa.fimPrevisto}
                    </div>
                    {etapa.responsavelEmail && (
                      <div className="text-sm text-slate-500">Responsible: {etapa.responsavelEmail}</div>
                    )}
                  </div>
                ))
              ) : (
                <div className="text-slate-500">No stages defined</div>
              )}
            </div>
          </SummaryCard>

          {/* Preferences */}
          <SummaryCard
            title="Preferences"
            icon={Settings}
            editLink="/projects/new/step-5"
          >
            <div className="space-y-4">
              <div>
                <span className="font-medium text-slate-700">Communication Style:</span>
                <div className="text-slate-600 mt-1">
                  {store.preferences?.comunicacao || "Not defined"}
                </div>
              </div>
              <div>
                <span className="font-medium text-slate-700">AI Agents:</span>
                <div className="text-slate-600 mt-1">
                  {store.preferences?.agentesIA?.length ? 
                    store.preferences.agentesIA.join(", ") : 
                    "Not defined"
                  }
                </div>
              </div>
            </div>
          </SummaryCard>
        </div>

        {/* Navigation */}
        <div className="flex flex-col sm:flex-row items-center justify-between mt-8 pt-6 border-t border-slate-200 gap-4">
          <Button
            variant="secondary"
            onClick={handlePrevious}
            className="flex items-center gap-2 w-full sm:w-auto"
          >
            <ChevronLeft className="w-4 h-4" />
            Previous
          </Button>

          <Button
            onClick={handleFinalize}
            disabled={!canFinalize || isSubmitting || isSaving}
            className="flex items-center gap-2 bg-[#E74266] text-white border border-[#E74266] hover:bg-[#cf3c5c] hover:border-[#cf3c5c] focus-visible:ring-2 focus-visible:ring-[#E74266]/40 w-full sm:w-auto"
          >
            {(isSubmitting || isSaving) ? "Creating..." : "Finalize & Create Project"}
          </Button>
        </div>
      </main>
    </div>
  );
};

export default ProjectSetupStep6;