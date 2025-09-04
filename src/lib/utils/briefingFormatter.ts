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
  console.log('🔍 Formatando briefing:', briefingData);
  
  // Validação e fallbacks para dados obrigatórios
  const periodo = briefingData.periodo || { inicio: 'Não informado', fim: 'Não informado' };
  const objetivos = Array.isArray(briefingData.objetivos) ? briefingData.objetivos : [];
  const personas = Array.isArray(briefingData.personas) ? briefingData.personas : [];
  const canais = Array.isArray(briefingData.canais) ? briefingData.canais : [];
  const pilares = Array.isArray(briefingData.pilares) ? briefingData.pilares : [];
  const temas = Array.isArray(briefingData.temas) ? briefingData.temas : [];
  const ctas = Array.isArray(briefingData.ctas) ? briefingData.ctas : [];
  const metricas = Array.isArray(briefingData.metricas) ? briefingData.metricas : [];
  const concorrentes = Array.isArray(briefingData.concorrentes) ? briefingData.concorrentes : [];
  
  const tomDeVoz = briefingData.tomDeVoz || 'Não informado';
  const aprovador = briefingData.aprovador || { nome: 'Não informado', email: 'Não informado' };
  const restricoes = briefingData.restricoes || 'Nenhuma restrição informada';
  const observacoes = briefingData.observacoes || 'Nenhuma observação adicional';
  
  console.log('✅ Dados validados:', {
    objetivos: objetivos.length,
    personas: personas.length,
    canais: canais.length,
    pilares: pilares.length
  });

  const prompt = `
BRIEFING COMPLETO PARA PLANNING DE MARKETING

PERÍODO: ${periodo.inicio} a ${periodo.fim}

OBJETIVOS:
${objetivos.length > 0 ? objetivos.map((obj: string) => `- ${obj}`).join('\n') : '- Nenhum objetivo definido'}

PERSONAS:
${personas.length > 0 ? personas.map((persona: string) => `- ${persona}`).join('\n') : '- Nenhuma persona definida'}

CANAIS E CADÊNCIA:
${canais.length > 0 ? canais.map((canal: any) => `- ${canal.nome || 'Canal não informado'}: ${canal.frequencia || 'Frequência não informada'} (Objetivo: ${canal.objetivo || 'Objetivo não informado'})`).join('\n') : '- Nenhum canal definido'}

PILARES DE CONTEÚDO:
${pilares.length > 0 ? pilares.map((pilar: string) => `- ${pilar}`).join('\n') : '- Nenhum pilar definido'}

TEMAS ESPECÍFICOS:
${temas.length > 0 ? temas.map((tema: string) => `- ${tema}`).join('\n') : '- Nenhum tema específico definido'}

TOM DE VOZ: ${tomDeVoz}

CTAS PRINCIPAIS:
${ctas.length > 0 ? ctas.map((cta: string) => `- ${cta}`).join('\n') : '- Nenhuma CTA definida'}

MÉTRICAS DE SUCESSO:
${metricas.length > 0 ? metricas.map((metrica: string) => `- ${metrica}`).join('\n') : '- Nenhuma métrica definida'}

APROVADOR: ${aprovador.nome} (${aprovador.email})

${briefingData.orcamento ? `ORÇAMENTO: ${briefingData.orcamento}` : ''}

${concorrentes.length > 0 ? `CONCORRENTES:
${concorrentes.map((concorrente: string) => `- ${concorrente}`).join('\n')}` : ''}

${briefingData.sazonalidades ? `SAZONALIDADES: ${briefingData.sazonalidades}` : ''}

RESTRIÇÕES: ${restricoes}

OBSERVAÇÕES: ${observacoes}

Por favor, analise este briefing e crie um planning estratégico completo de marketing com recomendações detalhadas.
  `.trim();
  
  console.log('📝 Prompt gerado (primeiros 200 chars):', prompt.substring(0, 200));
  return prompt;
}