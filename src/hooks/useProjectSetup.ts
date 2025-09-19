import { useState } from 'react';
import { useProjectSetupStore } from '@/lib/stores/projectSetupStore';
import { 
  type BasicInfoFormData,
  type ScopeObjectivesFormData,
  type TeamConfigFormData,
  type Step5FormData
} from '@/lib/validation/projectSchemas';
import type { EtapaProjeto } from '@/lib/stores/projectSetupStore';

export function useProjectSetup() {
  const [currentStep, setCurrentStep] = useState(1);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [isSaving, setIsSaving] = useState(false);
  
  // Form validation states - simplified, no callbacks
  const [validationState, setValidationState] = useState({
    basicInfoValid: false,
    scopeValid: false,
    teamValid: false,
    scheduleValid: false,
    preferencesValid: false
  });

  const store = useProjectSetupStore();
  const totalSteps = 6;

  // Simple validation setters
  const setStepValid = (step: keyof typeof validationState, isValid: boolean) => {
    setValidationState(prev => ({ ...prev, [step]: isValid }));
  };

  const canProceedToNext = () => {
    switch (currentStep) {
      case 1: return validationState.basicInfoValid;
      case 2: return validationState.scopeValid;
      case 3: return validationState.teamValid && store.teamConfig && store.teamConfig.membros.length > 0;
      case 4: return validationState.scheduleValid && store.etapas.length > 0;
      case 5: return validationState.preferencesValid && store.preferences?.comunicacao;
      case 6: return true;
      default: return false;
    }
  };

  const isValidProject = () => {
    return store.basicInfo && 
           store.scopeObjectives && 
           store.teamConfig && 
           store.preferences && 
           store.etapas.length > 0;
  };

  return {
    // State
    currentStep,
    setCurrentStep,
    isSubmitting,
    setIsSubmitting,
    isSaving,
    setIsSaving,
    totalSteps,
    
    // Validation states
    ...validationState,
    setStepValid,
    
    // Store data and methods
    ...store,
    
    // Utilities
    canProceedToNext,
    isValidProject
  };
}