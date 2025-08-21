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