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
        <div className="flex items-center gap-6 sm:gap-8">
          {STEPS.map((step, index) => {
            const isActive = step.number === currentStep;
            const isCompleted = step.number < currentStep;
            const isFuture = step.number > currentStep;

            return (
              <div key={step.number} className="flex items-center">
                {/* Step circle */}
                <div className="flex flex-col items-center min-w-0 flex-1">
                  <div
                    className={`
                      w-9 h-9 rounded-full flex items-center justify-center text-sm font-semibold
                      ${isActive ? 'bg-[#E74266] text-white' : ''}
                      ${isCompleted ? 'bg-green-500 text-white' : ''}
                      ${isFuture ? 'bg-slate-100 text-slate-500 cursor-not-allowed' : ''}
                      transition-all duration-200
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
                  <div className="mt-2 text-center max-w-32">
                    <div 
                      className={`text-sm font-medium ${
                        isActive ? 'text-[#110039]' : 'text-[#110039]'
                      }`}
                    >
                      {step.title}
                    </div>
                    <div className="text-xs text-slate-500 mt-1 leading-tight">
                      {step.description}
                    </div>
                  </div>
                </div>

                {/* Connector line */}
                {index < STEPS.length - 1 && (
                  <div className="flex-1 mx-4">
                    <div 
                      className={`h-[2px] bg-slate-200/80 ${
                        step.number < currentStep ? 'bg-green-500' : 'bg-slate-200/80'
                      }`}
                    />
                  </div>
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