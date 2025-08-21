import { create } from 'zustand';
import { persist } from 'zustand/middleware';
import { 
  BasicInfoFormData, 
  ScopeObjectivesFormData, 
  TeamConfigFormData, 
  TeamMemberFormData,
  Step5FormData 
} from '@/lib/validation/projectSchemas';

export interface EtapaProjeto {
  id: string;
  nome: string;
  descricao?: string;
  inicio: string; // ISO date
  fimPrevisto: string; // ISO date
  responsavelEmail?: string;
  agentesIA: string[];
}

interface ProjectSetupStore {
  // Step 1 - Basic Info
  basicInfo: BasicInfoFormData | null;
  setBasicInfo: (data: BasicInfoFormData) => void;
  
  // Step 2 - Scope & Objectives
  scopeObjectives: ScopeObjectivesFormData | null;
  setScopeObjectives: (data: ScopeObjectivesFormData) => void;
  
  // Step 3 - Team Configuration
  teamConfig: TeamConfigFormData | null;
  setTeamConfig: (data: TeamConfigFormData) => void;
  
  // Step 4 - Project Schedule
  etapas: EtapaProjeto[];
  setEtapas: (etapas: EtapaProjeto[]) => void;
  addEtapa: (etapa: EtapaProjeto) => void;
  updateEtapa: (id: string, etapa: Partial<EtapaProjeto>) => void;
  removeEtapa: (id: string) => void;
  
  // Step 5 - Preferences
  preferences: Step5FormData | null;
  setPreferences: (data: Step5FormData) => void;
  
  // Helpers
  getTeamMembers: () => TeamMemberFormData[];
  hasTeamMembers: () => boolean;
  
  // Reset store
  reset: () => void;
}

export const useProjectSetupStore = create<ProjectSetupStore>()(
  persist(
    (set, get) => ({
      basicInfo: null,
      scopeObjectives: null,
      teamConfig: null,
      etapas: [],
      preferences: null,
      
      setBasicInfo: (data) => set({ basicInfo: data }),
      setScopeObjectives: (data) => set({ scopeObjectives: data }),
      setTeamConfig: (data) => set({ teamConfig: data }),
      setPreferences: (data) => set({ preferences: data }),
      
      setEtapas: (etapas) => set({ etapas }),
      addEtapa: (etapa) => set((state) => ({ etapas: [...state.etapas, etapa] })),
      updateEtapa: (id, updatedEtapa) => set((state) => ({
        etapas: state.etapas.map(etapa => 
          etapa.id === id ? { ...etapa, ...updatedEtapa } : etapa
        )
      })),
      removeEtapa: (id) => set((state) => ({
        etapas: state.etapas.filter(etapa => etapa.id !== id)
      })),
      
      getTeamMembers: () => {
        const teamConfig = get().teamConfig;
        return teamConfig?.membros || [];
      },
      
      hasTeamMembers: () => {
        const members = get().getTeamMembers();
        return members.length > 0;
      },
      
      reset: () => set({
        basicInfo: null,
        scopeObjectives: null,
        teamConfig: null,
        etapas: [],
        preferences: null
      })
    }),
    {
      name: 'project-setup-store',
      version: 1
    }
  )
);