import { type EtapaProjeto } from "@/lib/stores/projectSetupStore";
import { type BasicInfoFormData, type ScopeObjectivesFormData, type TeamMemberFormData, type Step5FormData } from "@/lib/validation/projectSchemas";

interface StoreState {
  basicInfo: BasicInfoFormData | null;
  scopeObjectives: ScopeObjectivesFormData | null; 
  etapas: EtapaProjeto[];
  preferences: Step5FormData | null;
  getTeamMembers: () => TeamMemberFormData[];
}

export interface ProjectPayload {
  basic: {
    nome: string;
    tipo: string;
    cliente: string;
    setor: string;
    descricao: string;
  };
  scope: {
    areasFoco: string[];
    prioridades: string[];
    objetivosEspecificos: string[];
  };
  team: {
    membros: Array<{
      nome: string;
      email: string;
      papel: string;
      permissoes: string[];
    }>;
  };
  schedule: {
    etapas: Array<{
      id: string;
      nome: string;
      descricao?: string;
      inicio: string;
      fimPrevisto: string;
      responsavelEmail?: string;
      agentesIA: string[];
      duracaoDias: number;
    }>;
  };
  preferences: {
    comunicacao: "formal" | "informal" | "mista";
    agentesIA: string[];
  };
  similarProjects?: Array<{
    id: string;
    nome: string;
  }>;
  status: "draft" | "active";
  createdAt: string;
}

export interface ValidationResult {
  isValid: boolean;
  errors: string[];
}

export function buildProjectPayload(
  store: StoreState, 
  status: "draft" | "active" = "draft"
): ProjectPayload {
  // Calculate duration for each etapa
  const etapasWithDuration = store.etapas.map(etapa => {
    const inicio = new Date(etapa.inicio);
    const fim = new Date(etapa.fimPrevisto);
    const duracaoDias = Math.ceil((fim.getTime() - inicio.getTime()) / (1000 * 60 * 60 * 24));
    
    return {
      ...etapa,
      duracaoDias
    };
  });

  return {
    basic: {
      nome: store.basicInfo?.nomeProjeto || "",
      tipo: store.basicInfo?.tipoProjeto || "",
      cliente: store.basicInfo?.cliente || "",
      setor: store.basicInfo?.setor || "",
      descricao: store.basicInfo?.descricao || "",
    },
    scope: {
      areasFoco: store.scopeObjectives?.areasFoco || [],
      prioridades: store.scopeObjectives?.prioridades || [],
      objetivosEspecificos: store.scopeObjectives?.objetivosEspecificos || [],
    },
    team: {
      membros: store.getTeamMembers().map(membro => ({
        nome: membro.nome,
        email: membro.email,
        papel: membro.papel,
        permissoes: membro.permissoes || [],
      })),
    },
    schedule: {
      etapas: etapasWithDuration,
    },
    preferences: {
      comunicacao: store.preferences?.comunicacao || "formal",
      agentesIA: store.preferences?.agentesIA || [],
    },
    status,
    createdAt: new Date().toISOString(),
  };
}

export function validateProject(store: StoreState): ValidationResult {
  const errors: string[] = [];

  // Validate basic info
  if (!store.basicInfo || 
      !store.basicInfo.nomeProjeto || 
      !store.basicInfo.tipoProjeto || 
      !store.basicInfo.cliente || 
      !store.basicInfo.setor || 
      !store.basicInfo.descricao) {
    errors.push("Informações Básicas");
  }

  // Validate team - at least 1 member and 1 Owner
  const teamMembers = store.getTeamMembers();
  if (teamMembers.length === 0 || !teamMembers.some(m => m.papel === "Owner")) {
    errors.push("Time");
  }

  // Validate schedule - at least 1 etapa with valid dates
  if (store.etapas.length === 0) {
    errors.push("Cronograma");
  } else {
    // Check for valid date ranges
    const hasInvalidDates = store.etapas.some(etapa => {
      const inicio = new Date(etapa.inicio);
      const fim = new Date(etapa.fimPrevisto);
      return inicio >= fim;
    });
    
    if (hasInvalidDates) {
      errors.push("Cronograma");
    }
  }

  return {
    isValid: errors.length === 0,
    errors
  };
}

export function downloadJson(payload: ProjectPayload, filename: string = "projeto.json") {
  const jsonString = JSON.stringify(payload, null, 2);
  const blob = new Blob([jsonString], { type: "application/json" });
  const url = URL.createObjectURL(blob);
  
  const link = document.createElement("a");
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  
  URL.revokeObjectURL(url);
}