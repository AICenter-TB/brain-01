import { ArrowLeft, CheckCircle, ChevronRight } from "lucide-react";
import { cn } from "@/lib/utils";
import { Button } from "@/components/ui/button";

interface NewProjectStepperProps {
  currentStep: number;
  completedSteps: number[];
  onStepClick: (step: number) => void;
  canProceedToNext?: boolean;
  onPrevious?: () => void;
}

const STEPS = [
  { number: 1, title: "Basic Info", description: "Identity, structure & documents" },
  { number: 2, title: "Team & Schedule", description: "Members, dates & timeline" },
  { number: 3, title: "Definition", description: "Review & launch" },
];

const NewProjectStepper = ({ currentStep, completedSteps, onStepClick, canProceedToNext = false, onPrevious }: NewProjectStepperProps) => {
  return (
    <div className="w-full space-y-3">
      {/* Mobile stepper */}
      <div className="block md:hidden">
        <div className="flex items-center justify-between mb-3">
          <span className="text-sm font-medium text-foreground">
            Step {currentStep} of {STEPS.length}
          </span>
          <span className="text-xs text-muted-foreground">
            {STEPS[currentStep - 1]?.title}
          </span>
        </div>
        <div className="w-full bg-muted rounded-full h-2">
          <div
            className="bg-primary h-2 rounded-full transition-all duration-500 ease-out"
            style={{ width: `${(currentStep / STEPS.length) * 100}%` }}
          />
        </div>
      </div>

      {/* Desktop stepper */}
      <div className="hidden md:flex items-center justify-start gap-0">
        {STEPS.map((step, index) => {
          const isActive = step.number === currentStep;
          const isCompleted = completedSteps.includes(step.number);
          const isNextStep = step.number === currentStep + 1;
          const canClick = isCompleted || step.number < currentStep || (isNextStep && canProceedToNext);
          const isFuture = step.number > currentStep && !isCompleted && !canClick;

          return (
            <div key={step.number} className="flex items-center">
              <button
                type="button"
                disabled={!canClick && !isActive}
                onClick={() => canClick && onStepClick(step.number)}
                className={cn(
                  "flex items-center gap-3 px-5 py-3 rounded-xl transition-all duration-300 border",
                  isActive && "bg-primary text-primary-foreground border-primary shadow-lg shadow-primary/20",
                  isCompleted && !isActive && "bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 border-emerald-500/30 hover:bg-emerald-500/20 cursor-pointer",
                  canClick && !isActive && !isCompleted && "bg-muted/80 text-foreground border-border hover:bg-muted cursor-pointer",
                  isFuture && "bg-muted/50 text-muted-foreground border-border cursor-not-allowed opacity-60",
                )}
              >
                <div className={cn(
                  "w-8 h-8 rounded-lg flex items-center justify-center text-sm font-bold shrink-0",
                  isActive && "bg-primary-foreground/20",
                  isCompleted && !isActive && "bg-emerald-500/20",
                  isFuture && "bg-muted",
                )}>
                  {isCompleted && !isActive ? (
                    <CheckCircle className="w-5 h-5" />
                  ) : (
                    step.number
                  )}
                </div>
                <div className="text-left">
                  <div className="text-sm font-semibold leading-tight">{step.title}</div>
                  <div className={cn(
                    "text-[11px] leading-tight mt-0.5",
                    isActive ? "text-primary-foreground/70" : "text-muted-foreground"
                  )}>
                    {step.description}
                  </div>
                </div>
              </button>

              {index < STEPS.length - 1 && (
                <ChevronRight className={cn(
                  "w-5 h-5 mx-2 shrink-0",
                  isCompleted ? "text-emerald-500" : "text-muted-foreground/40"
                )} />
              )}
            </div>
          );
        })}
      </div>

      {/* Previous button below stepper */}
      {currentStep > 1 && onPrevious && (
        <div>
          <Button
            variant="ghost"
            size="sm"
            onClick={onPrevious}
            className="text-muted-foreground hover:text-foreground gap-1.5"
          >
            <ArrowLeft className="w-4 h-4" />
            Previous
          </Button>
        </div>
      )}
    </div>
  );
};

export default NewProjectStepper;
