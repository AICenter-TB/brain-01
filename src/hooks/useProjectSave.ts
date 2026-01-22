import { useState } from "react";
import { useSecureAuth } from "@/hooks/useSecureAuth";
import { saveProject, type SaveProjectResult } from "@/lib/services/projectService";
import { type ProjectPayload } from "@/lib/project/buildPayload";
import { useProjectVectorization } from "@/hooks/useProjectVectorization";

export function useProjectSave() {
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const { userId } = useSecureAuth();
  const { vectorizeProject } = useProjectVectorization();

  const save = async (payload: ProjectPayload, pmpoId?: string): Promise<SaveProjectResult> => {
    if (!userId) {
      const result = { success: false, error: "User not authenticated" };
      setError(result.error!);
      return result;
    }

    // PM/PO is always the creator when not explicitly provided
    const pmpoIdToUse = pmpoId || userId;

    setIsLoading(true);
    setError(null);

    try {
      const result = await saveProject(payload, userId, pmpoIdToUse);
      
      if (!result.success) {
        setError(result.error || "Failed to save project");
      } else if (result.projectId && payload.status === "active") {
        // Vetorizar projeto automaticamente quando salvo como ativo
        console.log('Auto-vectorizing project:', result.projectId);
        vectorizeProject(result.projectId).catch(err => {
          console.warn('Falha na vetorização automática:', err);
          // Não falha o salvamento se a vetorização falhar
        });
      }
      
      return result;
    } catch (err) {
      const errorMessage = "An unexpected error occurred while saving the project";
      setError(errorMessage);
      return { success: false, error: errorMessage };
    } finally {
      setIsLoading(false);
    }
  };

  const saveDraft = async (payload: ProjectPayload, pmpoId?: string) => {
    return save({ ...payload, status: "draft" }, pmpoId);
  };

  const saveActive = async (payload: ProjectPayload, pmpoId?: string) => {
    return save({ ...payload, status: "active" }, pmpoId);
  };

  return {
    save,
    saveDraft,
    saveActive,
    isLoading,
    error,
    clearError: () => setError(null)
  };
}