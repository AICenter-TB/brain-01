import { Loader2 } from "lucide-react";
import { cn } from "@/lib/utils";

interface AILoadingOverlayProps {
  isVisible: boolean;
  statusMessage?: string;
  progress?: 'waiting' | 'processing' | 'done' | 'error' | null;
}

export function AILoadingOverlay({ 
  isVisible, 
  statusMessage = "Processing...",
  progress 
}: AILoadingOverlayProps) {
  if (!isVisible) return null;

  const getProgressIndicator = () => {
    switch (progress) {
      case 'waiting':
        return (
          <div className="flex items-center gap-2">
            <div className="flex gap-1">
              <span className="h-2 w-2 bg-primary rounded-full animate-bounce [animation-delay:-0.3s]" />
              <span className="h-2 w-2 bg-primary rounded-full animate-bounce [animation-delay:-0.15s]" />
              <span className="h-2 w-2 bg-primary rounded-full animate-bounce" />
            </div>
          </div>
        );
      case 'processing':
        return <Loader2 className="h-8 w-8 animate-spin text-primary" />;
      case 'done':
        return (
          <div className="h-8 w-8 rounded-full bg-green-500/20 flex items-center justify-center">
            <svg className="h-5 w-5 text-green-500" fill="none" viewBox="0 0 24 24" stroke="currentColor">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M5 13l4 4L19 7" />
            </svg>
          </div>
        );
      case 'error':
        return (
          <div className="h-8 w-8 rounded-full bg-destructive/20 flex items-center justify-center">
            <svg className="h-5 w-5 text-destructive" fill="none" viewBox="0 0 24 24" stroke="currentColor">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
            </svg>
          </div>
        );
      default:
        return <Loader2 className="h-8 w-8 animate-spin text-primary" />;
    }
  };

  return (
    <div className="fixed inset-0 z-50 bg-background/80 backdrop-blur-sm flex items-center justify-center">
      <div className="bg-card border border-border rounded-lg shadow-lg p-8 flex flex-col items-center gap-4 max-w-sm mx-4">
        {getProgressIndicator()}
        <p className={cn(
          "text-sm font-medium text-center",
          progress === 'error' ? "text-destructive" : "text-muted-foreground"
        )}>
          {statusMessage}
        </p>
        {progress === 'waiting' && (
          <p className="text-xs text-muted-foreground/70 text-center">
            This may take a few moments
          </p>
        )}
      </div>
    </div>
  );
}
