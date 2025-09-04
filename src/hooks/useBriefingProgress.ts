import { useState, useEffect } from 'react';

interface BriefingData {
  periodo: { inicio: string; fim: string };
  objetivos: string[];
  personas: string[];
  canais: Array<{ nome: string; frequencia: string; objetivo: string }>;
  pilares: string[];
  temas: string[];
  tomDeVoz: string;
  ctas: string[];
  restricoes: string;
  idiomas: string[];
  metricas: string[];
  aprovador: { nome: string; email: string };
  observacoes: string;
  orcamento?: string;
  concorrentes?: string[];
  materiaisExistentes?: string;
  historicoComConcorrente?: string;
  sazonalidades?: string;
}

export function useBriefingProgress(briefing: BriefingData) {
  const [progress, setProgress] = useState(0);
  const [completedSections, setCompletedSections] = useState<string[]>([]);

  useEffect(() => {
    const sections = [
      { name: 'Período', isComplete: briefing.periodo.inicio && briefing.periodo.fim },
      { name: 'Objetivos', isComplete: briefing.objetivos.length > 0 },
      { name: 'Personas', isComplete: briefing.personas.length > 0 },
      { name: 'Canais', isComplete: briefing.canais.length > 0 },
      { name: 'Pilares', isComplete: briefing.pilares.length > 0 },
      { name: 'Tom de Voz', isComplete: briefing.tomDeVoz !== '' },
      { name: 'CTAs', isComplete: briefing.ctas.length > 0 },
      { name: 'Métricas', isComplete: briefing.metricas.length > 0 },
      { name: 'Aprovador', isComplete: briefing.aprovador.nome && briefing.aprovador.email },
      { name: 'Orçamento', isComplete: briefing.orcamento !== undefined && briefing.orcamento !== '' },
    ];

    const completed = sections.filter(section => section.isComplete);
    const completedNames = completed.map(section => section.name);
    
    setCompletedSections(completedNames);
    setProgress(Math.round((completed.length / sections.length) * 100));
  }, [briefing]);

  return { progress, completedSections };
}