// Este é um arquivo temporário apenas para debug
import { formatBriefingAsPrompt, type BriefingData } from './briefingFormatter';

export const testBriefingData: BriefingData = {
  periodo: {
    inicio: "2024-01-15",
    fim: "2024-03-15"
  },
  objetivos: ["Awareness (Reconhecimento de marca)", "Geração de leads"],
  personas: ["CEO de startups", "Marketing Manager"],
  canais: [
    {
      nome: "LinkedIn",
      frequencia: "3x/semana",
      objetivo: "Gerar leads"
    },
    {
      nome: "Instagram",
      frequencia: "Daily",
      objetivo: "Brand awareness"
    }
  ],
  pilares: ["Educacional", "Institucional"],
  temas: ["IA no marketing", "ROI de campanhas"],
  tomDeVoz: "Direto e consultivo",
  ctas: ["Agende uma demo", "Baixe o e-book"],
  restricoes: "Não usar termos muito técnicos",
  idiomas: ["Português"],
  metricas: ["Alcance", "Leads"],
  aprovador: {
    nome: "João Silva",
    email: "joao.silva@empresa.com"
  },
  observacoes: "Foco em empresas B2B",
  orcamento: "R$ 10.000 - R$ 50.000",
  concorrentes: ["Empresa X", "Marca Y"],
  sazonalidades: "Black Friday, início do ano"
};

// Função para testar se a formatação está funcionando
export function testFormatter() {
  console.log('🧪 === TESTE DO FORMATTER ===');
  try {
    const result = formatBriefingAsPrompt(testBriefingData);
    console.log('✅ Formatter funcionou corretamente');
    console.log('📄 Resultado (primeiros 500 chars):', result.substring(0, 500));
    return result;
  } catch (error) {
    console.error('❌ Erro no formatter:', error);
    return null;
  }
}