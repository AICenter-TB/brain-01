import { useState } from "react";
import { useAuth } from "@/hooks/useAuth";
import { saveProject, type SaveProjectResult } from "@/lib/services/projectService";
import { type ProjectPayload } from "@/lib/project/buildPayload";

export function useProjectSave() {
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const { user } = useAuth();

  const save = async (payload: ProjectPayload): Promise<SaveProjectResult> => {
    if (!user) {
      const result = { success: false, error: "User not authenticated" };
      setError(result.error!);
      return result;
    }

    setIsLoading(true);
    setError(null);

    try {
      const result = await saveProject(payload, user.id);
      
      if (!result.success) {
        setError(result.error || "Failed to save project");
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

  const saveDraft = async (payload: ProjectPayload) => {
    return save({ ...payload, status: "draft" });
  };

  const saveActive = async (payload: ProjectPayload) => {
    return save({ ...payload, status: "active" });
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