import * as React from "react";
import { cva, type VariantProps } from "class-variance-authority";
import { AlertCircle, CheckCircle, Info, AlertTriangle, X } from "lucide-react";
import { cn } from "@/lib/utils";

const inlineMessageVariants = cva(
  "flex items-start gap-3 p-3 rounded-lg text-sm animate-in fade-in-0 slide-in-from-top-1 duration-200",
  {
    variants: {
      variant: {
        default: "bg-muted/50 text-muted-foreground border border-border/50",
        destructive: "bg-destructive/10 text-destructive border border-destructive/20",
        success: "bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 border border-emerald-500/20",
        warning: "bg-amber-500/10 text-amber-600 dark:text-amber-400 border border-amber-500/20",
        info: "bg-primary/10 text-primary border border-primary/20",
      },
    },
    defaultVariants: {
      variant: "default",
    },
  }
);

const iconMap = {
  default: Info,
  destructive: AlertCircle,
  success: CheckCircle,
  warning: AlertTriangle,
  info: Info,
};

export interface InlineMessageProps
  extends React.HTMLAttributes<HTMLDivElement>,
    VariantProps<typeof inlineMessageVariants> {
  title?: string;
  message: string;
  onDismiss?: () => void;
  showIcon?: boolean;
}

const InlineMessage = React.forwardRef<HTMLDivElement, InlineMessageProps>(
  ({ className, variant = "default", title, message, onDismiss, showIcon = true, ...props }, ref) => {
    const Icon = iconMap[variant || "default"];

    return (
      <div
        ref={ref}
        role="alert"
        className={cn(inlineMessageVariants({ variant }), className)}
        {...props}
      >
        {showIcon && (
          <Icon className="h-4 w-4 shrink-0 mt-0.5" />
        )}
        <div className="flex-1 space-y-1">
          {title && (
            <p className="font-medium leading-none">{title}</p>
          )}
          <p className="leading-relaxed">{message}</p>
        </div>
        {onDismiss && (
          <button
            onClick={onDismiss}
            className="shrink-0 rounded-md p-1 opacity-70 hover:opacity-100 transition-opacity focus:outline-none focus:ring-2 focus:ring-ring"
          >
            <X className="h-3.5 w-3.5" />
            <span className="sr-only">Dismiss</span>
          </button>
        )}
      </div>
    );
  }
);

InlineMessage.displayName = "InlineMessage";

export { InlineMessage, inlineMessageVariants };
