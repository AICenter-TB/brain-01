import { CheckCircle } from "lucide-react";

interface Step {
  number: number;
  title: string;
  description: string;
}

interface ProjectStepperProps {
  currentStep: number;
  totalSteps: number;
}

const STEPS: Step[] = [
  {
    number: 1,
    title: "Informações Básicas",
    description: "Nome, tipo e descrição do projeto"
  },
  {
    number: 2,
    title: "Escopo & Objetivos", 
    description: "Definir foco, prioridades e timeline"
  },
  {
    number: 3,
    title: "Configuração do Time",
    description: "Definir papéis"
  },
  {
    number: 4,
    title: "Cronograma do Projeto",
    description: "Definir etapas e responsabilidades"
  },
  {
    number: 5,
    title: "Preferências",
    description: "Metodologia e configurações avançadas"
  },
  {
    number: 6,
    title: "Projetos Similares",
    description: "Selecionar projetos para incluir insights"
  },
  {
    number: 7,
    title: "Resumo",
    description: "Revisar e finalizar configuração"
  }
];

const ProjectStepper = ({ currentStep, totalSteps }: ProjectStepperProps) => {
  return (
    <div className="w-full">
      {/* Mobile stepper */}
      <div className="block md:hidden">
        <div className="flex items-center justify-between mb-4">
          <span className="text-sm font-medium text-[#110039]">
            Etapa {currentStep} de {totalSteps}
          </span>
          <span className="text-xs text-slate-500">
            {STEPS[currentStep - 1]?.title}
          </span>
        </div>
        <div className="w-full bg-slate-200 rounded-full h-2">
          <div 
            className="bg-[#E74266] h-2 rounded-full transition-all duration-300"
            style={{ width: `${(currentStep / totalSteps) * 100}%` }}
          />
        </div>
      </div>

      {/* Desktop stepper */}
      <div className="hidden md:block">
        <div className="flex items-start justify-between">
          {STEPS.map((step, index) => {
            const isActive = step.number === currentStep;
            const isCompleted = step.number < currentStep;
            const isFuture = step.number > currentStep;

            return (
              <div key={step.number} className="flex flex-col items-center relative" style={{ width: `${100 / STEPS.length}%` }}>
                {/* Step circle */}
                <div
                  className={`
                    w-10 h-10 rounded-full flex items-center justify-center text-sm font-bold mb-3 relative z-10
                    ${isActive ? 'bg-[#E74266] text-white shadow-lg' : ''}
                    ${isCompleted ? 'bg-green-500 text-white' : ''}
                    ${isFuture ? 'bg-slate-200 text-slate-600 border-2 border-slate-300' : ''}
                    transition-all duration-300 ease-in-out
                  `}
                  aria-current={isActive ? "step" : undefined}
                >
                  {isCompleted ? (
                    <CheckCircle className="w-5 h-5" />
                  ) : (
                    step.number
                  )}
                </div>
                
                {/* Step info */}
                <div className="text-center px-1">
                  <div 
                    className={`text-sm font-semibold mb-1 ${
                      isActive ? 'text-[#E74266]' : isCompleted ? 'text-green-600' : 'text-slate-700'
                    }`}
                  >
                    {step.title}
                  </div>
                  <div className="text-xs text-slate-500 leading-tight max-w-[120px]">
                    {step.description}
                  </div>
                </div>

                {/* Connector line */}
                {index < STEPS.length - 1 && (
                  <div 
                    className={`absolute top-5 left-[60%] w-[80%] h-[3px] ${
                      step.number < currentStep ? 'bg-green-500' : 'bg-slate-300'
                    } transition-colors duration-300`}
                    style={{ zIndex: 1 }}
                  />
                )}
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
};

export default ProjectStepper;