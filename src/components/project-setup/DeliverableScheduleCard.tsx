import { useState } from "react";
import { ChevronDown, ChevronUp, Trash2, Users, Calendar } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
  AlertDialogTrigger,
} from "@/components/ui/alert-dialog";
import type { ProjectDeliverable, ProjectTask } from "@/lib/stores/newProjectSetupStore";

interface DeliverableScheduleCardProps {
  deliverable: ProjectDeliverable;
  tasks: ProjectTask[];
  onDelete: (id: string) => void;
  onAddMember: (deliverableId: string) => void;
  onUpdateTask: (taskId: string, updates: Partial<ProjectTask>) => void;
}

const DeliverableScheduleCard = ({
  deliverable,
  tasks,
  onDelete,
  onAddMember,
  onUpdateTask,
}: DeliverableScheduleCardProps) => {
  const [expanded, setExpanded] = useState(false);

  return (
    <div className="border border-border rounded-xl bg-card overflow-hidden">
      {/* Header */}
      <div className="flex items-center gap-3 p-4">
        {/* Icon */}
        <div
          className="w-10 h-10 rounded-xl flex items-center justify-center shrink-0"
          style={{ backgroundColor: (deliverable.color || 'hsl(var(--primary))') + '20' }}
        >
          <Calendar className="w-5 h-5" style={{ color: deliverable.color || 'hsl(var(--primary))' }} />
        </div>

        {/* Name + badges */}
        <div className="flex-1 min-w-0">
          <div className="flex items-center gap-2 flex-wrap">
            <h4 className="font-semibold text-foreground text-sm">{deliverable.name}</h4>
            <Badge variant="secondary" className="text-[10px] h-5">
              {tasks.length} tasks
            </Badge>
            <Button
              variant="ghost"
              size="sm"
              className="h-6 px-2 text-xs text-primary hover:text-primary/80 gap-1"
              onClick={() => onAddMember(deliverable.id)}
            >
              <Users className="w-3 h-3" />
              Add member
            </Button>
          </div>
        </div>

        {/* Actions */}
        <div className="flex items-center gap-1">
          <AlertDialog>
            <AlertDialogTrigger asChild>
              <Button
                variant="ghost"
                size="icon"
                className="h-8 w-8 text-destructive hover:text-destructive hover:bg-destructive/10"
              >
                <Trash2 className="w-4 h-4" />
              </Button>
            </AlertDialogTrigger>
            <AlertDialogContent>
              <AlertDialogHeader>
                <AlertDialogTitle>Remove Deliverable</AlertDialogTitle>
                <AlertDialogDescription>
                  Are you sure you want to remove "{deliverable.name}" and all its tasks from this project?
                </AlertDialogDescription>
              </AlertDialogHeader>
              <AlertDialogFooter>
                <AlertDialogCancel>Cancel</AlertDialogCancel>
                <AlertDialogAction
                  className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
                  onClick={() => onDelete(deliverable.id)}
                >
                  Remove
                </AlertDialogAction>
              </AlertDialogFooter>
            </AlertDialogContent>
          </AlertDialog>

          <Button
            variant="ghost"
            size="icon"
            className="h-8 w-8"
            onClick={() => setExpanded(!expanded)}
          >
            {expanded ? <ChevronUp className="w-4 h-4" /> : <ChevronDown className="w-4 h-4" />}
          </Button>
        </div>
      </div>

      {/* Description */}
      {deliverable.description && (
        <p className="px-4 pb-3 text-xs text-muted-foreground leading-relaxed">
          {deliverable.description}
        </p>
      )}

      {/* Expanded: Tasks with date fields */}
      {expanded && tasks.length > 0 && (
        <div className="border-t border-border bg-muted/30">
          <div className="p-4 space-y-3">
            {tasks.map((task) => (
              <div
                key={task.id}
                className="bg-card border border-border rounded-lg p-3 flex flex-col sm:flex-row sm:items-center gap-3"
              >
                <div className="flex-1 min-w-0">
                  <p className="text-sm font-medium text-foreground truncate">{task.name}</p>
                  {task.description && (
                    <p className="text-xs text-muted-foreground mt-0.5 line-clamp-1">{task.description}</p>
                  )}
                </div>

                <div className="flex items-center gap-2 shrink-0">
                  <div className="flex flex-col gap-1">
                    <Label className="text-[10px] text-muted-foreground">Start</Label>
                    <Input
                      type="date"
                      value={task.startDate || ""}
                      onChange={(e) => onUpdateTask(task.id, { startDate: e.target.value || null })}
                      className="h-8 text-xs w-[130px]"
                    />
                  </div>
                  <div className="flex flex-col gap-1">
                    <Label className="text-[10px] text-muted-foreground">End</Label>
                    <Input
                      type="date"
                      value={task.endDate || ""}
                      onChange={(e) => onUpdateTask(task.id, { endDate: e.target.value || null })}
                      className="h-8 text-xs w-[130px]"
                    />
                  </div>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
};

export default DeliverableScheduleCard;
