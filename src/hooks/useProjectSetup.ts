import { useState, useCallback } from 'react';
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
  
  // Form validation states
  const [basicInfoValid, setBasicInfoValid] = useState(false);
  const [scopeValid, setScopeValid] = useState(false);
  const [teamValid, setTeamValid] = useState(false);
  const [scheduleValid, setScheduleValid] = useState(false);
  const [preferencesValid, setPreferencesValid] = useState(false);

  const {
    basicInfo,
    setBasicInfo,
    scopeObjectives,
    setScopeObjectives,
    teamConfig,
    setTeamConfig,
    etapas,
    setEtapas,
    preferences,
    setPreferences,
    hasTeamMembers
  } = useProjectSetupStore();

  const totalSteps = 6;

  // Form handlers
  const handleBasicInfoSubmit = (data: BasicInfoFormData) => {
    setBasicInfo(data);
    setBasicInfoValid(true);
  };

  const handleBasicInfoValidation = useCallback((isValid: boolean, data: BasicInfoFormData | null) => {
    setBasicInfoValid(isValid);
    if (isValid && data) {
      setBasicInfo(data);
    }
  }, [setBasicInfo]);

  const handleScopeSubmit = (data: ScopeObjectivesFormData) => {
    setScopeObjectives(data);
    setScopeValid(true);
  };

  const handleScopeValidation = useCallback((isValid: boolean, data: ScopeObjectivesFormData | null) => {
    setScopeValid(isValid);
    if (isValid && data) {
      setScopeObjectives(data);
    }
  }, [setScopeObjectives]);

  const handleTeamSubmit = (data: TeamConfigFormData) => {
    setTeamConfig(data);
    setTeamValid(true);
  };

  const handleScheduleSubmit = (data: EtapaProjeto[]) => {
    setEtapas(data);
    setScheduleValid(true);
  };

  const handleScheduleValidation = useCallback((isValid: boolean, data: EtapaProjeto[] | null) => {
    setScheduleValid(isValid);
    if (isValid && data) {
      setEtapas(data);
    }
  }, [setEtapas]);

  const handlePreferencesSubmit = (data: Step5FormData) => {
    setPreferences(data);
    setPreferencesValid(true);
  };

  const handlePreferencesValidation = useCallback((isValid: boolean, data: Step5FormData | null) => {
    setPreferencesValid(isValid);
    if (isValid && data) {
      setPreferences(data);
    }
  }, [setPreferences]);

  const canProceedToNext = () => {
    switch (currentStep) {
      case 1: return basicInfoValid;
      case 2: return scopeValid;
      case 3: return teamValid && teamConfig && teamConfig.membros.length > 0;
      case 4: return scheduleValid && etapas.length > 0;
      case 5: return preferencesValid && preferences?.comunicacao;
      case 6: return true;
      default: return false;
    }
  };

  const isValidProject = basicInfo && scopeObjectives && teamConfig && preferences && etapas.length > 0;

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
    basicInfoValid,
    scopeValid,
    teamValid,
    scheduleValid,
    preferencesValid,
    
    // Store data
    basicInfo,
    scopeObjectives,
    teamConfig,
    etapas,
    preferences,
    hasTeamMembers,
    
    // Handlers
    handleBasicInfoSubmit,
    handleBasicInfoValidation,
    handleScopeSubmit,
    handleScopeValidation,
    handleTeamSubmit,
    handleScheduleSubmit,
    handleScheduleValidation,
    handlePreferencesSubmit,
    handlePreferencesValidation,
    
    // Utilities
    canProceedToNext,
    isValidProject
  };
}