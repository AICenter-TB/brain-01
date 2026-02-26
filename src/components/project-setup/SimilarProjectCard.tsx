import { Card, CardContent } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Progress } from "@/components/ui/progress";
import { Eye, Building2 } from "lucide-react";
import { cn } from "@/lib/utils";
import type { SimilarProject } from "@/lib/stores/newProjectSetupStore";

interface SimilarProjectCardProps {
  project: SimilarProject;
  onToggle: (id: string) => void;
  onView: (id: string) => void;
}

const SimilarProjectCard = ({ project, onToggle, onView }: SimilarProjectCardProps) => {
  const progress = Math.round(Math.random() * 100); // placeholder until real data

  return (
    <Card
      className={cn(
        "relative border transition-all duration-200 cursor-pointer group",
        "backdrop-blur-sm bg-card/80",
        project.selected
          ? "border-primary/60 ring-1 ring-primary/30 shadow-md shadow-primary/10"
          : "border-border/60 hover:border-primary/30 hover:shadow-sm"
      )}
      onClick={() => onToggle(project.id)}
    >
      {project.selected && (
        <Badge
          className="absolute -top-2 -right-2 z-10 text-[10px] h-5 bg-primary text-primary-foreground"
        >
          Selected
        </Badge>
      )}

      <CardContent className="p-4 space-y-3">
        {/* Header */}
        <div className="flex items-start justify-between gap-2">
          <div className="flex items-start gap-2 min-w-0 flex-1">
            <Checkbox
              checked={project.selected}
              onCheckedChange={() => onToggle(project.id)}
              onClick={(e) => e.stopPropagation()}
              className="mt-0.5 shrink-0"
            />
            <div className="min-w-0">
              <h4 className="text-sm font-semibold text-foreground truncate">
                {project.name}
              </h4>
              {project.client && (
                <p className="text-xs text-muted-foreground flex items-center gap-1 mt-0.5">
                  <Building2 className="w-3 h-3 shrink-0" />
                  {project.client}
                </p>
              )}
            </div>
          </div>
        </div>

        {/* Description */}
        {project.description && (
          <p className="text-xs text-muted-foreground line-clamp-2 leading-relaxed">
            {project.description}
          </p>
        )}

        {/* Sector badge */}
        {project.sector && (
          <Badge variant="secondary" className="text-[10px] h-5">
            {project.sector}
          </Badge>
        )}

        {/* View button */}
        <Button
          variant="outline"
          size="sm"
          className="w-full h-8 text-xs gap-1.5"
          onClick={(e) => {
            e.stopPropagation();
            onView(project.id);
          }}
        >
          <Eye className="w-3 h-3" />
          View Details
        </Button>
      </CardContent>
    </Card>
  );
};

export default SimilarProjectCard;
