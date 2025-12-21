import { z } from "zod";

export const basicInfoSchema = z.object({
  nomeProjeto: z
    .string()
    .min(3, "Name must have at least 3 characters")
    .max(120, "Name must have at most 120 characters"),
  tipoProjeto: z
    .string()
    .min(1, "Project type is required"),
  cliente: z
    .string()
    .min(1, "Client is required"),
  setor: z
    .string()
    .min(1, "Sector is required"),
  pmpoId: z
    .string()
    .min(1, "PM/PO is required"),
  descricao: z
    .string()
    .min(20, "Description must have at least 20 characters")
    .max(1000, "Description must have at most 1000 characters"),
});

export type BasicInfoFormData = z.infer<typeof basicInfoSchema>;

// Step 2 - Scope & Objectives Schema
export const scopeObjectivesSchema = z.object({
  areasFoco: z
    .array(z.string().min(2, "Each focus area must have at least 2 characters"))
    .min(1, "Add at least 1 focus area"),
  prioridades: z
    .array(z.string())
    .default([]),
  objetivosEspecificos: z
    .array(z.string().min(5, "Each objective must have at least 5 characters"))
    .min(1, "Add at least 1 specific objective"),
  dataInicio: z
    .string()
    .min(1, "Start date is required"),
  dataFimPrevista: z
    .string()
    .min(1, "Expected end date is required"),
}).superRefine((data, ctx) => {
  // Validate start date is not in the past
  if (data.dataInicio) {
    const today = new Date();
    const todayString = today.getFullYear() + '-' + 
      String(today.getMonth() + 1).padStart(2, '0') + '-' + 
      String(today.getDate()).padStart(2, '0');
    
    if (data.dataInicio < todayString) {
      ctx.addIssue({
        code: "custom",
        message: "Start date cannot be in the past",
        path: ["dataInicio"]
      });
    }
  }
  
  // Validate end date is after start date
  if (data.dataInicio && data.dataFimPrevista) {
    if (new Date(data.dataInicio) >= new Date(data.dataFimPrevista)) {
      ctx.addIssue({
        code: "custom",
        message: "End date must be later than start date",
        path: ["dataFimPrevista"]
      });
    }
  }
});

export type ScopeObjectivesFormData = z.infer<typeof scopeObjectivesSchema>;

// Mock data for selects
export const PROJECT_TYPES = [
  "Strategy & Foresight",
  "Open Innovation", 
  "Digital Transformation",
  "Others"
];

export const CLIENTS = [
  "Company ABC",
  "Company XYZ",
  "Create new client"
];

export const SECTORS = [
  "Industry",
  "Manufacture", 
  "Services",
  "Finances",
  "Tech",
  "Health",
  "Logistic",
  "R&D",
  "Others"
];

// Step 3 - Team Configuration Schema
export const teamMemberSchema = z.object({
  nome: z.string().min(3, "Enter the full name"),
  email: z.string().email("Invalid email"),
  papel: z.string().min(2, "Select a role"),
  permissoes: z.array(z.enum([
    "View","Edit","Comment","Approve","Manage Team","Configure Project"
  ])).min(1, "Select at least 1 permission")
});

export const teamConfigSchema = z.object({
  membros: z.array(teamMemberSchema).min(1, "Add at least 1 member")
}).refine((data) => {
  // Check if there's at least one Owner
  const owners = data.membros.filter(m => m.papel === "Owner");
  return owners.length >= 1;
}, {
  message: "There must be at least 1 member with Owner role",
  path: ["membros"]
});

export type TeamMemberFormData = z.infer<typeof teamMemberSchema>;
export type TeamConfigFormData = z.infer<typeof teamConfigSchema>;

// ============= Project Schedule Schema (Step 4) =============
export const etapaSchema = z.object({
  nome: z.string().min(3, "Enter the stage name"),
  descricao: z.string().max(1000).optional().default(""),
  inicio: z.string().min(1, "Enter the start date"),
  fimPrevisto: z.string().min(1, "Enter the completion date"),
  responsavelEmail: z.string().email().optional(),
  agentesIA: z.array(z.string()).optional().default([])
}).refine(data => {
  if (data.inicio && data.fimPrevisto) {
    return new Date(data.inicio) < new Date(data.fimPrevisto);
  }
  return true;
}, {
  message: "Start date must be earlier than completion date",
  path: ["fimPrevisto"]
});

export const step4Schema = z.object({
  etapas: z.array(etapaSchema).min(1, "Add at least 1 stage")
});

export type EtapaFormData = z.infer<typeof etapaSchema>;
export type Step4FormData = z.infer<typeof step4Schema>;

// ============= Preferences Schema (Step 5) =============
export const step5Schema = z.object({
  comunicacao: z.enum(["formal","informal","mista"], { 
    required_error: "Select the communication style" 
  }),
  agentesIA: z.array(z.string()).optional().default([])
});

export type Step5FormData = z.infer<typeof step5Schema>;