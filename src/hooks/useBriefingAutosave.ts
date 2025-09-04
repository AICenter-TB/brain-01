import { useEffect, useRef } from 'react';
import { toast } from 'sonner';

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

const AUTOSAVE_KEY = 'briefing_draft';
const AUTOSAVE_DELAY = 2000; // 2 segundos

export function useBriefingAutosave(briefing: BriefingData) {
  const timeoutRef = useRef<NodeJS.Timeout>();
  const lastSaveRef = useRef<string>('');

  useEffect(() => {
    const currentData = JSON.stringify(briefing);
    
    // Só salva se os dados mudaram
    if (currentData === lastSaveRef.current) return;

    // Limpa timeout anterior
    if (timeoutRef.current) {
      clearTimeout(timeoutRef.current);
    }

    // Agenda novo salvamento
    timeoutRef.current = setTimeout(() => {
      localStorage.setItem(AUTOSAVE_KEY, currentData);
      lastSaveRef.current = currentData;
      
      // Mostra toast discreto apenas se há conteúdo significativo
      const hasContent = Object.values(briefing).some(value => 
        Array.isArray(value) ? value.length > 0 : 
        typeof value === 'object' ? Object.values(value).some(v => v) :
        value !== ''
      );
      
      if (hasContent) {
        toast.success('Rascunho salvo automaticamente', { duration: 1500 });
      }
    }, AUTOSAVE_DELAY);

    return () => {
      if (timeoutRef.current) {
        clearTimeout(timeoutRef.current);
      }
    };
  }, [briefing]);

  const loadDraft = (): BriefingData | null => {
    try {
      const savedData = localStorage.getItem(AUTOSAVE_KEY);
      return savedData ? JSON.parse(savedData) : null;
    } catch {
      return null;
    }
  };

  const clearDraft = () => {
    localStorage.removeItem(AUTOSAVE_KEY);
    lastSaveRef.current = '';
  };

  return { loadDraft, clearDraft };
}