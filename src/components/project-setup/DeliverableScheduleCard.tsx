import { useState, useCallback } from "react";
import { ChevronDown, ChevronUp, Trash2, Users, Calendar, Plus, Bot, Pencil, Check, X, UserCheck } from "lucide-react";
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

/** Date input that only commits to store on blur, avoiding re-renders on every keystroke */
const DebouncedDateInput = ({
  value,
  onChange,
  label,
}: {
  value: string | null;
  onChange: (val: string | null) => void;
  label: string;
}) => {
  const [localValue, setLocalValue] = useState(value || "");

  // Sync from parent when value changes externally (e.g. AI autofill)
  const [prevValue, setPrevValue] = useState(value);
  if (value !== prevValue) {
    setPrevValue(value);
    setLocalValue(value || "");
  }

  const handleBlur = useCallback(() => {
    onChange(localValue || null);
  }, [localValue, onChange]);

  return (
    <div className="flex flex-col gap-0.5">
      <Label className="text-[10px] text-muted-foreground">{label}</Label>
      <Input
        type="date"
        value={localValue}
        onChange={(e) => setLocalValue(e.target.value)}
        onBlur={handleBlur}
        className="h-8 text-xs w-[140px] px-2"
      />
    </div>
  );
};

interface DeliverableScheduleCardProps {
  deliverable: ProjectDeliverable;
  tasks: ProjectTask[];
  onDelete: (id: string) => void;
  onAddMember: (deliverableId: string) => void;
  onAddTaskMember: (taskId: string) => void;
  onUpdateTask: (taskId: string, updates: Partial<ProjectTask>) => void;
  onDeleteTask: (taskId: string) => void;
  onAddTask: (deliverableId: string) => void;
  onUpdateDeliverable: (id: string, updates: Partial<ProjectDeliverable>) => void;
  responsibles?: Array<{ name: string; avatarUrl?: string }>;
  taskResponsibles?: Record<string, Array<{ name: string; avatarUrl?: string }>>;
}

const DeliverableScheduleCard = ({
  deliverable,
  tasks,
  onDelete,
  onAddMember,
  onAddTaskMember,
  onUpdateTask,
  onDeleteTask,
  onAddTask,
  onUpdateDeliverable,
  responsibles = [],
  taskResponsibles = {},
}: DeliverableScheduleCardProps) => {
  const [expanded, setExpanded] = useState(false);
  const [isEditingName, setIsEditingName] = useState(false);
  const [editedName, setEditedName] = useState(deliverable.name);

  const handleSaveName = () => {
    if (editedName.trim()) {
      onUpdateDeliverable(deliverable.id, { name: editedName.trim() });
      setIsEditingName(false);
    }
  };

  return (
    <div className="border border-border rounded-xl bg-card overflow-hidden transition-shadow hover:shadow-sm">
      {/* Header */}
      <div className="flex items-center gap-3 p-4">
        {/* Icon */}
        <div
          className="w-10 h-10 rounded-xl flex items-center justify-center shrink-0"
          style={{ backgroundColor: (deliverable.color || 'hsl(var(--primary))') + '20' }}
        >
          {deliverable.iconUrl ? (
            <img src={deliverable.iconUrl} alt="" className="w-5 h-5 object-contain" />
          ) : (
            <Calendar className="w-5 h-5" style={{ color: deliverable.color || 'hsl(var(--primary))' }} />
          )}
        </div>

        {/* Name + badges */}
        <div className="flex-1 min-w-0">
          <div className="flex items-center gap-2 flex-wrap">
            {isEditingName ? (
              <div className="flex items-center gap-1">
                <Input
                  value={editedName}
                  onChange={(e) => setEditedName(e.target.value)}
                  className="h-7 text-sm font-semibold w-48"
                  autoFocus
                  onKeyDown={(e) => {
                    if (e.key === "Enter") handleSaveName();
                    if (e.key === "Escape") { setIsEditingName(false); setEditedName(deliverable.name); }
                  }}
                />
                <Button variant="ghost" size="icon" className="h-6 w-6" onClick={handleSaveName}>
                  <Check className="w-3 h-3 text-green-600" />
                </Button>
                <Button variant="ghost" size="icon" className="h-6 w-6" onClick={() => { setIsEditingName(false); setEditedName(deliverable.name); }}>
                  <X className="w-3 h-3 text-destructive" />
                </Button>
              </div>
            ) : (
              <h4
                className="font-semibold text-foreground text-sm cursor-pointer hover:text-primary transition-colors group flex items-center gap-1"
                onClick={() => { setIsEditingName(true); setEditedName(deliverable.name); }}
              >
                {deliverable.name}
                <Pencil className="w-3 h-3 opacity-0 group-hover:opacity-60 transition-opacity" />
              </h4>
            )}
            <Badge variant="secondary" className="text-[10px] h-5">
              {tasks.length} tasks
            </Badge>
            {responsibles.length > 0 ? (
              <Button
                variant="ghost"
                size="sm"
                className="h-6 px-2 text-xs text-emerald-600 dark:text-emerald-400 hover:text-emerald-700 gap-1.5"
                onClick={() => onAddMember(deliverable.id)}
              >
                <div className="flex -space-x-1.5">
                  {responsibles.slice(0, 3).map((r, i) => (
                    r.avatarUrl ? (
                      <img key={i} src={r.avatarUrl} alt={r.name} className="w-5 h-5 rounded-full object-cover ring-1 ring-emerald-300 dark:ring-emerald-600" />
                    ) : (
                      <span key={i} className="w-5 h-5 rounded-full bg-emerald-100 dark:bg-emerald-900 text-emerald-700 dark:text-emerald-300 flex items-center justify-center text-[10px] font-semibold ring-1 ring-emerald-300 dark:ring-emerald-600">
                        {r.name.charAt(0).toUpperCase()}
                      </span>
                    )
                  ))}
                  {responsibles.length > 3 && (
                    <span className="w-5 h-5 rounded-full bg-emerald-100 dark:bg-emerald-900 text-emerald-700 dark:text-emerald-300 flex items-center justify-center text-[10px] font-semibold ring-1 ring-emerald-300 dark:ring-emerald-600">
                      +{responsibles.length - 3}
                    </span>
                  )}
                </div>
                {responsibles.length === 1 ? responsibles[0].name : `${responsibles.length} members`}
              </Button>
            ) : (
              <Button
                variant="ghost"
                size="sm"
                className="h-6 px-2 text-xs text-primary hover:text-primary/80 gap-1"
                onClick={() => onAddMember(deliverable.id)}
              >
                <Users className="w-3 h-3" />
                + Add responsible
              </Button>
            )}
          </div>
          {deliverable.description && (
            <p className="text-xs text-muted-foreground leading-relaxed mt-1 line-clamp-2">
              {deliverable.description}
            </p>
          )}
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

      {/* Expanded: Tasks with date fields */}
      {expanded && (
        <div className="border-t border-border bg-muted/30">
          <div className="p-4 space-y-2">
            {tasks.map((task) => (
              <div
                key={task.id}
                className="bg-card border border-border rounded-lg p-3 flex flex-col sm:flex-row sm:items-center gap-3 group"
              >
                <div className="flex-1 min-w-0 flex items-start gap-2">
                  <Bot className="w-4 h-4 text-muted-foreground shrink-0 mt-0.5" />
                  <div className="min-w-0 flex-1">
                    <p className="text-sm font-medium text-foreground truncate">{task.name}</p>
                    {task.description && (
                      <p className="text-xs text-muted-foreground mt-0.5 line-clamp-1">{task.description}</p>
                    )}
                    {/* Task responsibles */}
                    <div className="mt-1.5">
                      {(taskResponsibles[task.id] || []).length > 0 ? (
                        <button
                          type="button"
                          onClick={() => onAddTaskMember(task.id)}
                          className="inline-flex items-center gap-1.5 text-xs text-emerald-600 dark:text-emerald-400 hover:text-emerald-700 dark:hover:text-emerald-300 transition-colors"
                        >
                          <div className="flex -space-x-1">
                            {taskResponsibles[task.id].slice(0, 3).map((r, i) => (
                              r.avatarUrl ? (
                                <img key={i} src={r.avatarUrl} alt={r.name} className="w-5 h-5 rounded-full object-cover ring-1 ring-background" />
                              ) : (
                                <span key={i} className="w-5 h-5 rounded-full bg-emerald-100 dark:bg-emerald-900 text-emerald-700 dark:text-emerald-300 flex items-center justify-center text-[9px] font-semibold ring-1 ring-background">
                                  {r.name.charAt(0).toUpperCase()}
                                </span>
                              )
                            ))}
                            {taskResponsibles[task.id].length > 3 && (
                              <span className="w-5 h-5 rounded-full bg-emerald-100 dark:bg-emerald-900 text-emerald-700 dark:text-emerald-300 flex items-center justify-center text-[9px] font-semibold ring-1 ring-background">
                                +{taskResponsibles[task.id].length - 3}
                              </span>
                            )}
                          </div>
                          {taskResponsibles[task.id].length === 1
                            ? taskResponsibles[task.id][0].name
                            : `${taskResponsibles[task.id].length} members`}
                        </button>
                      ) : (
                        <button
                          type="button"
                          onClick={() => onAddTaskMember(task.id)}
                          className="inline-flex items-center gap-1 text-[11px] text-primary hover:text-primary/80 transition-colors"
                        >
                          <UserCheck className="w-3 h-3" />
                          + Add responsible
                        </button>
                      )}
                    </div>
                  </div>
                </div>

                <div className="flex items-center gap-1.5 shrink-0">
                  <DebouncedDateInput
                    value={task.startDate}
                    onChange={(val) => onUpdateTask(task.id, { startDate: val })}
                    label="Start"
                  />
                  <DebouncedDateInput
                    value={task.endDate}
                    onChange={(val) => onUpdateTask(task.id, { endDate: val })}
                    label="End"
                  />
                  <AlertDialog>
                    <AlertDialogTrigger asChild>
                      <Button
                        variant="ghost"
                        size="icon"
                        className="h-8 w-8 text-destructive/60 hover:text-destructive hover:bg-destructive/10 opacity-0 group-hover:opacity-100 transition-opacity"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </Button>
                    </AlertDialogTrigger>
                    <AlertDialogContent>
                      <AlertDialogHeader>
                        <AlertDialogTitle>Remove Task</AlertDialogTitle>
                        <AlertDialogDescription>
                          Remove "{task.name}" from this deliverable?
                        </AlertDialogDescription>
                      </AlertDialogHeader>
                      <AlertDialogFooter>
                        <AlertDialogCancel>Cancel</AlertDialogCancel>
                        <AlertDialogAction
                          className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
                          onClick={() => onDeleteTask(task.id)}
                        >
                          Remove
                        </AlertDialogAction>
                      </AlertDialogFooter>
                    </AlertDialogContent>
                  </AlertDialog>
                </div>
              </div>
            ))}

            {/* Add new task - opens agent modal */}
            <Button
              variant="ghost"
              size="sm"
              className="w-full h-8 text-xs text-primary hover:text-primary/80 gap-1 border border-dashed border-border hover:border-primary/40"
              onClick={() => onAddTask(deliverable.id)}
            >
              <Plus className="w-3 h-3" />
              Add Task (Agent)
            </Button>
          </div>
        </div>
      )}
    </div>
  );
};

export default DeliverableScheduleCard;
