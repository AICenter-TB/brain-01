export interface BriefingData {
  periodo: {
    inicio: string;
    fim: string;
  };
  objetivos: string[];
  personas: string[];
  canais: Array<{
    nome: string;
    frequencia: string;
    objetivo: string;
  }>;
  pilares: string[];
  temas: string[];
  tomDeVoz: string;
  ctas: string[];
  restricoes: string;
  idiomas: string[];
  metricas: string[];
  aprovador: {
    nome: string;
    email: string;
  };
  observacoes: string;
  orcamento?: string;
  concorrentes?: string[];
  sazonalidades?: string;
}

export function formatBriefingAsPrompt(briefingData: BriefingData): string {
  return `
BRIEFING COMPLETO PARA PLANNING DE MARKETING

PERÍODO: ${briefingData.periodo.inicio} a ${briefingData.periodo.fim}

OBJETIVOS:
${briefingData.objetivos.map((obj: string) => `- ${obj}`).join('\n')}

PERSONAS:
${briefingData.personas.map((persona: string) => `- ${persona}`).join('\n')}

CANAIS E CADÊNCIA:
${briefingData.canais.map((canal: any) => `- ${canal.nome}: ${canal.frequencia} (Objetivo: ${canal.objetivo})`).join('\n')}

PILARES DE CONTEÚDO:
${briefingData.pilares.map((pilar: string) => `- ${pilar}`).join('\n')}

TEMAS ESPECÍFICOS:
${briefingData.temas.map((tema: string) => `- ${tema}`).join('\n')}

TOM DE VOZ: ${briefingData.tomDeVoz}

CTAS PRINCIPAIS:
${briefingData.ctas.map((cta: string) => `- ${cta}`).join('\n')}

MÉTRICAS DE SUCESSO:
${briefingData.metricas.map((metrica: string) => `- ${metrica}`).join('\n')}

APROVADOR: ${briefingData.aprovador.nome} (${briefingData.aprovador.email})

${briefingData.orcamento ? `ORÇAMENTO: ${briefingData.orcamento}` : ''}

${briefingData.concorrentes && briefingData.concorrentes.length > 0 ? `CONCORRENTES:
${briefingData.concorrentes.map((concorrente: string) => `- ${concorrente}`).join('\n')}` : ''}

${briefingData.sazonalidades ? `SAZONALIDADES: ${briefingData.sazonalidades}` : ''}

RESTRIÇÕES: ${briefingData.restricoes}

OBSERVAÇÕES: ${briefingData.observacoes}

Por favor, analise este briefing e crie um planning estratégico completo de marketing com recomendações detalhadas.
  `.trim();
}