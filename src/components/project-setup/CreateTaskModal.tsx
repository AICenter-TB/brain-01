import { useState } from "react";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
  DialogFooter,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Label } from "@/components/ui/label";
import { Checkbox } from "@/components/ui/checkbox";
import { Bot, UserX, Database, Globe, Info } from "lucide-react";
import { cn } from "@/lib/utils";

interface CreateTaskModalProps {
  open: boolean;
  onClose: () => void;
  onSave: (task: {
    name: string;
    description: string;
    hasAgent: boolean;
    dataScope: ("internal" | "external")[];
  }) => void;
}

const CreateTaskModal = ({ open, onClose, onSave }: CreateTaskModalProps) => {
  const [name, setName] = useState("");
  const [description, setDescription] = useState("");
  const [hasAgent, setHasAgent] = useState(true);
  const [dataScope, setDataScope] = useState<("internal" | "external")[]>(["internal"]);

  const toggleScope = (scope: "internal" | "external") => {
    setDataScope((prev) =>
      prev.includes(scope) ? prev.filter((s) => s !== scope) : [...prev, scope]
    );
  };

  const handleSave = () => {
    if (!name.trim()) return;
    onSave({ name: name.trim(), description: description.trim(), hasAgent, dataScope });
    setName("");
    setDescription("");
    setHasAgent(true);
    setDataScope(["internal"]);
    onClose();
  };

  const handleClose = () => {
    setName("");
    setDescription("");
    setHasAgent(true);
    setDataScope(["internal"]);
    onClose();
  };

  return (
    <Dialog open={open} onOpenChange={(v) => !v && handleClose()}>
      <DialogContent className="sm:max-w-lg">
        <DialogHeader>
          <DialogTitle>New Task</DialogTitle>
          <DialogDescription>
            Configure the task that will be executed by the system
          </DialogDescription>
        </DialogHeader>

        <div className="space-y-5 py-2">
          {/* Task Title */}
          <div className="space-y-1.5">
            <Label htmlFor="taskTitle" className="text-sm">
              Task title <span className="text-destructive">*</span>
            </Label>
            <Input
              id="taskTitle"
              value={name}
              onChange={(e) => setName(e.target.value.slice(0, 80))}
              placeholder="Example: Analysis of macroeconomic trends..."
              className="text-sm"
            />
            <p className="text-[11px] text-muted-foreground text-right">
              {name.length}/80
            </p>
          </div>

          {/* Description */}
          <div className="space-y-1.5">
            <Label htmlFor="taskDesc" className="text-sm">
              Description
            </Label>
            <Textarea
              id="taskDesc"
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="Describe what this task should produce, what inputs it consumes, and what the completion criteria are..."
              className="min-h-[80px] text-sm resize-y"
            />
          </div>

          {/* Type of execution */}
          <div className="space-y-2">
            <Label className="text-sm">Type of execution</Label>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <button
                type="button"
                onClick={() => setHasAgent(true)}
                className={cn(
                  "flex flex-col items-start gap-1.5 p-3 rounded-lg border-2 transition-all text-left",
                  hasAgent
                    ? "border-primary bg-primary/5"
                    : "border-border hover:border-muted-foreground/30"
                )}
              >
                <div className="flex items-center gap-2">
                  <Bot className="w-4 h-4 text-primary" />
                  <span className="text-sm font-medium text-foreground">Add AI agent</span>
                </div>
                <p className="text-[11px] text-muted-foreground leading-tight">
                  A conversational agent will automatically execute this task based on the prompt configured in the description.
                </p>
              </button>
              <button
                type="button"
                onClick={() => setHasAgent(false)}
                className={cn(
                  "flex flex-col items-start gap-1.5 p-3 rounded-lg border-2 transition-all text-left",
                  !hasAgent
                    ? "border-primary bg-primary/5"
                    : "border-border hover:border-muted-foreground/30"
                )}
              >
                <div className="flex items-center gap-2">
                  <UserX className="w-4 h-4 text-muted-foreground" />
                  <span className="text-sm font-medium text-foreground">No AI agent</span>
                </div>
                <p className="text-[11px] text-muted-foreground leading-tight">
                  Task performed manually by the consultant. No agent will be associated.
                </p>
              </button>
            </div>
          </div>

          {/* Data Scope */}
          {hasAgent && (
            <div className="space-y-2">
              <Label className="text-sm">Data Scope</Label>
              <div className="space-y-2">
                <label className={cn(
                  "flex items-start gap-3 p-3 rounded-lg border transition-all cursor-pointer",
                  dataScope.includes("internal")
                    ? "border-primary/50 bg-primary/5"
                    : "border-border"
                )}>
                  <Checkbox
                    checked={dataScope.includes("internal")}
                    onCheckedChange={() => toggleScope("internal")}
                    className="mt-0.5"
                  />
                  <div>
                    <div className="flex items-center gap-1.5">
                      <Database className="w-3.5 h-3.5 text-primary" />
                      <span className="text-sm font-medium text-foreground">Internal Analysis</span>
                    </div>
                    <p className="text-[11px] text-muted-foreground mt-0.5">
                      Uses documents, data, and briefings uploaded to the project to support the analysis.
                    </p>
                  </div>
                </label>

                <label className={cn(
                  "flex items-start gap-3 p-3 rounded-lg border transition-all cursor-pointer",
                  dataScope.includes("external")
                    ? "border-primary/50 bg-primary/5"
                    : "border-border"
                )}>
                  <Checkbox
                    checked={dataScope.includes("external")}
                    onCheckedChange={() => toggleScope("external")}
                    className="mt-0.5"
                  />
                  <div>
                    <div className="flex items-center gap-1.5">
                      <Globe className="w-3.5 h-3.5 text-primary" />
                      <span className="text-sm font-medium text-foreground">External Search</span>
                    </div>
                    <p className="text-[11px] text-muted-foreground mt-0.5">
                      The agent can search for information in public sources, databases, and the internet in real time.
                    </p>
                  </div>
                </label>
              </div>
            </div>
          )}
        </div>

        <div className="flex items-center gap-1.5 text-[11px] text-muted-foreground">
          <Info className="w-3 h-3" />
          Tasks can be edited later.
        </div>

        <DialogFooter>
          <Button variant="outline" onClick={handleClose}>
            Cancel
          </Button>
          <Button onClick={handleSave} disabled={!name.trim()}>
            Save Task
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
};

export default CreateTaskModal;
