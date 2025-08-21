import { z } from "zod";

export const basicInfoSchema = z.object({
  nomeProjeto: z
    .string()
    .min(3, "Nome deve ter pelo menos 3 caracteres")
    .max(120, "Nome deve ter no máximo 120 caracteres"),
  tipoProjeto: z
    .string()
    .min(1, "Tipo de projeto é obrigatório"),
  cliente: z
    .string()
    .min(1, "Cliente é obrigatório"),
  setor: z
    .string()
    .min(1, "Setor é obrigatório"),
  descricao: z
    .string()
    .min(20, "Descrição deve ter pelo menos 20 caracteres")
    .max(1000, "Descrição deve ter no máximo 1000 caracteres"),
});

export type BasicInfoFormData = z.infer<typeof basicInfoSchema>;

// Step 2 - Scope & Objectives Schema
export const scopeObjectivesSchema = z.object({
  areasFoco: z
    .array(z.string().min(2, "Each focus area must have at least 2 characters"))
    .min(1, "Inform at least 1 focus area"),
  prioridades: z
    .array(z.string())
    .default([]),
  objetivosEspecificos: z
    .array(z.string().min(5, "Each objective must have at least 5 characters"))
    .min(1, "Inform at least 1 specific objective"),
  dataInicio: z
    .string()
    .min(1, "Start date is required"),
  dataFimPrevista: z
    .string()
    .min(1, "Expected end date is required"),
}).refine((data) => {
  if (data.dataInicio && data.dataFimPrevista) {
    return new Date(data.dataInicio) < new Date(data.dataFimPrevista);
  }
  return true;
}, {
  message: "Start date must be earlier than end date",
  path: ["dataFimPrevista"]
});

export type ScopeObjectivesFormData = z.infer<typeof scopeObjectivesSchema>;

// Mock data for selects
export const PROJECT_TYPES = [
  "Strategy & Foresight",
  "Open Innovation", 
  "Digital Transformation"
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
  "R&D"
];

// Step 3 - Team Configuration Schema
export const teamMemberSchema = z.object({
  nome: z.string().min(3, "Informe o nome completo"),
  email: z.string().email("E-mail inválido"),
  papel: z.string().min(2, "Selecione o papel"),
  permissoes: z.array(z.enum([
    "Visualizar","Editar","Comentar","Aprovar","Gerenciar Time","Configurar Projeto"
  ])).min(1, "Selecione ao menos 1 permissão")
});

export const teamConfigSchema = z.object({
  membros: z.array(teamMemberSchema).min(1, "Adicione ao menos 1 membro")
}).refine((data) => {
  // Check if there's at least one Owner
  const owners = data.membros.filter(m => m.papel === "Owner");
  return owners.length >= 1;
}, {
  message: "Deve existir pelo menos 1 membro com papel de Owner",
  path: ["membros"]
});

export type TeamMemberFormData = z.infer<typeof teamMemberSchema>;
export type TeamConfigFormData = z.infer<typeof teamConfigSchema>;

// ============= Project Schedule Schema (Step 4) =============
export const etapaSchema = z.object({
  nome: z.string().min(3, "Informe o nome da etapa"),
  descricao: z.string().max(1000).optional().default(""),
  inicio: z.string().min(1, "Informe a data de início"),
  fimPrevisto: z.string().min(1, "Informe a data de conclusão"),
  responsavelEmail: z.string().email().optional(),
  agentesIA: z.array(z.string()).optional().default([])
}).refine(data => {
  if (data.inicio && data.fimPrevisto) {
    return new Date(data.inicio) < new Date(data.fimPrevisto);
  }
  return true;
}, {
  message: "A data de início deve ser anterior à data de conclusão",
  path: ["fimPrevisto"]
});

export const step4Schema = z.object({
  etapas: z.array(etapaSchema).min(1, "Adicione ao menos 1 etapa")
});

export type EtapaFormData = z.infer<typeof etapaSchema>;
export type Step4FormData = z.infer<typeof step4Schema>;

// ============= Preferences Schema (Step 5) =============
export const step5Schema = z.object({
  comunicacao: z.enum(["formal","informal","mista"], { 
    required_error: "Selecione o estilo de comunicação" 
  }),
  agentesIA: z.array(z.string()).optional().default([])
});

export type Step5FormData = z.infer<typeof step5Schema>;