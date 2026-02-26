import { useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { useSecureAuth } from "@/hooks/useSecureAuth";
import { useToast } from "@/hooks/use-toast";
import { secureClient } from "@/lib/secureClient";

export interface VectorSearchResult {
  id: number;
  content: string;
  metadata: any;
  project_id: string;
  document_type: string;
  similarity: number;
}

export function useProjectVectorization() {
  const [isVectorizing, setIsVectorizing] = useState(false);
  const [isSearching, setIsSearching] = useState(false);
  const { userId } = useSecureAuth();
  const { toast } = useToast();

  const vectorizeProject = async (projectId: string) => {
    if (!userId) {
      toast({
        title: "Erro",
        description: "Usuário não autenticado",
        variant: "destructive",
      });
      return { success: false, error: "Usuário não autenticado" };
    }

    setIsVectorizing(true);
    
    try {
      console.log('Iniciando vetorização do projeto:', projectId);
      
      const { data, error } = await supabase.functions.invoke('vectorize-project', {
        body: { project_id: projectId }
      });

      if (error) {
        console.error('Erro na função de vetorização:', error);
        throw error;
      }

      if (!data.success) {
        throw new Error(data.error || 'Erro desconhecido na vetorização');
      }

      console.log('Projeto vetorizado com sucesso:', data);
      
      toast({
        title: "Sucesso",
        description: "Projeto vetorizado com sucesso!",
      });

      return { success: true, document_id: data.document_id };
    } catch (error: any) {
      console.error('Erro ao vetorizar projeto:', error);
      
      toast({
        title: "Erro na Vetorização",
        description: error.message || "Erro ao vetorizar projeto",
        variant: "destructive",
      });
      
      return { success: false, error: error.message };
    } finally {
      setIsVectorizing(false);
    }
  };

  const searchSimilarProjects = async (query: string, limit: number = 5): Promise<VectorSearchResult[]> => {
    if (!userId) {
      throw new Error("Usuário não autenticado");
    }

    setIsSearching(true);
    
    try {
      console.log('Buscando projetos similares para:', query);
      
      // Usar a edge function semantic-search que já faz embedding + busca vetorial
      const { data, error } = await supabase.functions.invoke('semantic-search', {
        body: { query, matchCount: limit }
      });

      if (error) {
        console.error('Erro na busca semântica:', error);
        throw error;
      }

      console.log('Projetos similares encontrados:', data?.results?.length || 0);
      
      return data?.results || [];
    } catch (error: any) {
      console.error('Erro ao buscar projetos similares:', error);
      
      toast({
        title: "Erro na Busca",
        description: error.message || "Erro ao buscar projetos similares",
        variant: "destructive",
      });
      
      return [];
    } finally {
      setIsSearching(false);
    }
  };

  return {
    vectorizeProject,
    searchSimilarProjects,
    isVectorizing,
    isSearching
  };
}