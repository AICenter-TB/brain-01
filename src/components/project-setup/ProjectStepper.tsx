import { CheckCircle } from "lucide-react";
import { AIAutofillDialog, type GeneratedProjectData } from "./AIAutofillDialog";

interface Step {
  number: number;
  title: string;
  description: string;
}

interface ProjectStepperProps {
  currentStep: number;
  totalSteps: number;
  validatedSteps?: number[];
  onStepClick?: (step: number) => void;
  onAIGenerate?: (data: GeneratedProjectData) => void;
  onAIClear?: () => void;
}

const STEPS: Step[] = [
  {
    number: 1,
    title: "Basic Information",
    description: "Project name, type and description"
  },
  {
    number: 2,
    title: "Scope & Objectives", 
    description: "Define focus, priorities and timeline"
  },
  {
    number: 3,
    title: "Team Setup",
    description: "Define roles"
  },
  {
    number: 4,
    title: "Project Schedule",
    description: "Define phases and responsibilities"
  },
  {
    number: 5,
    title: "Preferences",
    description: "Methodology and advanced settings"
  },
  {
    number: 6,
    title: "Summary",
    description: "Review and finalize configuration"
  }
];

const ProjectStepper = ({ currentStep, totalSteps, validatedSteps = [], onStepClick, onAIGenerate, onAIClear }: ProjectStepperProps) => {
  return (
    <div className="w-full">
      {/* Mobile stepper */}
      <div className="block md:hidden">
        <div className="flex items-center justify-between mb-4">
          <div className="flex items-center gap-2">
            <span className="text-sm font-medium text-foreground">
              Step {currentStep} of {totalSteps}
            </span>
            {onAIGenerate && (
              <AIAutofillDialog onDataGenerated={onAIGenerate} onClearData={onAIClear} />
            )}
          </div>
          <span className="text-xs text-muted-foreground">
            {STEPS[currentStep - 1]?.title}
          </span>
        </div>
        <div className="w-full bg-muted rounded-full h-2">
          <div 
            className="bg-primary h-2 rounded-full transition-all duration-300"
            style={{ width: `${(currentStep / totalSteps) * 100}%` }}
          />
        </div>
      </div>

      {/* Desktop stepper */}
      <div className="hidden md:block">
        <div className="flex items-center gap-2 mb-4">
          <span className="text-sm text-muted-foreground">
            Step {currentStep} of {totalSteps}
          </span>
          {onAIGenerate && (
            <AIAutofillDialog onDataGenerated={onAIGenerate} onClearData={onAIClear} />
          )}
        </div>
        <div className="flex items-start justify-between">
          {STEPS.map((step, index) => {
            const isActive = step.number === currentStep;
            const isCompleted = step.number < currentStep;
            const isFuture = step.number > currentStep;

            const isValidated = validatedSteps.includes(step.number);
            const canNavigate = isCompleted || isValidated;

            return (
              <div key={step.number} className="flex flex-col items-center relative" style={{ width: `${100 / STEPS.length}%` }}>
                {/* Step circle */}
                <div
                  className={`
                    w-10 h-10 rounded-full flex items-center justify-center text-sm font-bold mb-3 relative z-10
                    ${isActive ? 'bg-primary text-primary-foreground shadow-lg' : ''}
                    ${isCompleted ? 'bg-emerald-500 text-white dark:bg-emerald-600' : ''}
                    ${isFuture ? 'bg-muted text-muted-foreground border-2 border-border' : ''}
                    ${canNavigate && !isActive ? 'cursor-pointer hover:scale-110' : ''}
                    transition-all duration-300 ease-in-out
                  `}
                  aria-current={isActive ? "step" : undefined}
                  onClick={() => canNavigate && onStepClick?.(step.number)}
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
                      isActive ? 'text-primary' : isCompleted ? 'text-emerald-600 dark:text-emerald-400' : 'text-foreground'
                    }`}
                  >
                    {step.title}
                  </div>
                  <div className="text-xs text-muted-foreground leading-tight max-w-[120px]">
                    {step.description}
                  </div>
                </div>

                {/* Connector line */}
                {index < STEPS.length - 1 && (
                  <div 
                    className={`absolute top-5 left-[60%] w-[80%] h-[3px] ${
                      step.number < currentStep ? 'bg-emerald-500 dark:bg-emerald-600' : 'bg-muted'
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