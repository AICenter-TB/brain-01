import { ReactNode } from "react";
import { ExternalLink, AlertTriangle, LucideIcon } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardHeader } from "@/components/ui/card";

interface SummaryCardProps {
  title: string;
  icon?: LucideIcon;
  editLink: string;
  hasError?: boolean;
  children: ReactNode;
}

const SummaryCard = ({ title, icon: Icon, editLink, hasError = false, children }: SummaryCardProps) => {
  const handleEdit = () => {
    // Use hash-based navigation to avoid page reload
    window.location.hash = editLink;
  };

  return (
    <Card className="bg-white border-slate-200 rounded-2xl">
      <CardHeader className="pb-4">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-3">
            {Icon && <Icon className="w-5 h-5 text-coral" />}
            <h3 className="text-lg font-semibold text-[#110039]">{title}</h3>
            {hasError && (
              <div className="flex items-center gap-2">
                <Badge variant="destructive" className="bg-amber-100 text-amber-800 border-amber-300">
                  <AlertTriangle className="w-3 h-3 mr-1" />
                  Incomplete
                </Badge>
              </div>
            )}
          </div>
          <Button
            variant="outline"
            size="sm"
            onClick={handleEdit}
            className="flex items-center gap-2 border-primary/30 text-primary hover:bg-primary/10"
            aria-label={`Edit ${title}`}
          >
            <ExternalLink className="w-4 h-4" />
            {hasError ? "Go to step" : "Edit"}
          </Button>
        </div>
      </CardHeader>
      <CardContent className="pt-0">
        {children}
      </CardContent>
    </Card>
  );
};

export default SummaryCard;