import React, { useState, useCallback, useMemo } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Slider } from "@/components/ui/slider";
import { Badge } from "@/components/ui/badge";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
} from "@/components/ui/dialog";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Loader2, Sparkles, Target } from "lucide-react";
import { secureClient } from "@/lib/secureClient";
import { toast } from "sonner";
import type { ProjectDeliverable } from "@/hooks/useProjectDetails";

interface CreateTaskPlusDialogProps {
  open: boolean;
  onOpenChange: (o: boolean) => void;
  projectId: string;
  deliverables: ProjectDeliverable[];
  onCreated: () => void;
}

export function CreateTaskPlusDialog({
  open,
  onOpenChange,
  projectId,
  deliverables,
  onCreated,
}: CreateTaskPlusDialogProps) {
  const [name, setName] = useState("");
  const [description, setDescription] = useState("");
  const [deliverableId, setDeliverableId] = useState("");
  const [scoringValue, setScoringValue] = useState<number>(50);
  const [scoringCriteria, setScoringCriteria] = useState("");
  const [scoringWeight, setScoringWeight] = useState<number>(1);
  const [isSubmitting, setIsSubmitting] = useState(false);

  const resetForm = useCallback(() => {
    setName("");
    setDescription("");
    setDeliverableId("");
    setScoringValue(50);
    setScoringCriteria("");
    setScoringWeight(1);
  }, []);

  const handleSubmit = useCallback(async () => {
    if (!name.trim() || !deliverableId) {
      toast.error("Name and deliverable are required.");
      return;
    }
    setIsSubmitting(true);
    try {
      // Get max order for this deliverable
      const selectedDeliverable = deliverables.find(d => d.id === deliverableId);
      const maxOrder = selectedDeliverable?.project_tasks
        ? Math.max(0, ...selectedDeliverable.project_tasks.map(t => t.order))
        : 0;

      const { error } = await secureClient
        .from("project_tasks")
        .insert({
          project_id: projectId,
          deliverable_id: deliverableId,
          name: name.trim(),
          description: description.trim() || null,
          is_plus: true,
          status: "not_started" as const,
          order: maxOrder + 1,
          scoring_value: scoringValue,
          scoring_criteria: scoringCriteria.trim() || null,
          scoring_weight: scoringWeight,
        });

      if (error) throw error;

      toast.success("Task Plus created successfully!");
      resetForm();
      onOpenChange(false);
      onCreated();
    } catch (err: any) {
      console.error("Error creating Task Plus:", err);
      toast.error("Failed to create Task Plus");
    }
    setIsSubmitting(false);
  }, [name, description, deliverableId, scoringValue, scoringCriteria, scoringWeight, projectId, deliverables, resetForm, onOpenChange, onCreated]);

  const scoreColor = useMemo(() => {
    if (scoringValue >= 75) return "text-green-600 dark:text-green-400";
    if (scoringValue >= 40) return "text-yellow-600 dark:text-yellow-400";
    return "text-red-600 dark:text-red-400";
  }, [scoringValue]);

  const scoreLabel = useMemo(() => {
    if (scoringValue >= 75) return "High Impact";
    if (scoringValue >= 40) return "Medium Impact";
    return "Low Impact";
  }, [scoringValue]);

  return (
    <Dialog open={open} onOpenChange={(o) => { if (!o) resetForm(); onOpenChange(o); }}>
      <DialogContent className="max-w-lg max-h-[85vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <Sparkles className="h-5 w-5 text-primary" />
            Create Task Plus
          </DialogTitle>
          <DialogDescription>
            Advanced task with scoring engine metrics linked to a deliverable.
          </DialogDescription>
        </DialogHeader>

        <div className="space-y-4 mt-2">
          {/* Name */}
          <div className="space-y-1.5">
            <Label htmlFor="task-name">Task Name *</Label>
            <Input
              id="task-name"
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="Enter task name..."
            />
          </div>

          {/* Description */}
          <div className="space-y-1.5">
            <Label htmlFor="task-desc">Description</Label>
            <Textarea
              id="task-desc"
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="Describe the task objectives..."
              rows={3}
              className="resize-none"
            />
          </div>

          {/* Deliverable */}
          <div className="space-y-1.5">
            <Label>Link to Deliverable *</Label>
            <Select value={deliverableId} onValueChange={setDeliverableId}>
              <SelectTrigger>
                <SelectValue placeholder="Select a deliverable..." />
              </SelectTrigger>
              <SelectContent>
                {deliverables.map((d) => (
                  <SelectItem key={d.id} value={d.id}>
                    <div className="flex items-center gap-2">
                      <div
                        className="w-2.5 h-2.5 rounded-full shrink-0"
                        style={{ backgroundColor: d.color || "hsl(var(--primary))" }}
                      />
                      {d.name}
                    </div>
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>

          {/* Scoring Engine Section */}
          <div className="rounded-lg border border-border bg-muted/30 p-4 space-y-4">
            <div className="flex items-center gap-2">
              <Target className="h-4 w-4 text-primary" />
              <span className="text-sm font-semibold">Scoring Engine</span>
              <Badge variant="secondary" className="text-[9px] ml-auto">PLUS</Badge>
            </div>

            {/* Score Value */}
            <div className="space-y-2">
              <div className="flex items-center justify-between">
                <Label className="text-xs">Impact Score</Label>
                <div className="flex items-center gap-1.5">
                  <span className={`text-lg font-bold tabular-nums ${scoreColor}`}>{scoringValue}</span>
                  <span className="text-[10px] text-muted-foreground">/100</span>
                </div>
              </div>
              <Slider
                value={[scoringValue]}
                onValueChange={([v]) => setScoringValue(v)}
                max={100}
                min={0}
                step={5}
                className="w-full"
              />
              <p className={`text-[10px] font-medium ${scoreColor}`}>{scoreLabel}</p>
            </div>

            {/* Score Weight */}
            <div className="space-y-1.5">
              <div className="flex items-center justify-between">
                <Label className="text-xs">Weight Multiplier</Label>
                <span className="text-xs font-mono text-muted-foreground">×{scoringWeight}</span>
              </div>
              <Slider
                value={[scoringWeight]}
                onValueChange={([v]) => setScoringWeight(v)}
                max={5}
                min={0.5}
                step={0.5}
                className="w-full"
              />
            </div>

            {/* Scoring Criteria */}
            <div className="space-y-1.5">
              <Label className="text-xs">Scoring Criteria</Label>
              <Input
                value={scoringCriteria}
                onChange={(e) => setScoringCriteria(e.target.value)}
                placeholder="e.g. Business impact, technical complexity..."
                className="text-xs"
              />
            </div>
          </div>

          {/* Actions */}
          <div className="flex justify-end gap-2 pt-2">
            <Button
              variant="outline"
              onClick={() => { resetForm(); onOpenChange(false); }}
              disabled={isSubmitting}
            >
              Cancel
            </Button>
            <Button
              onClick={handleSubmit}
              disabled={isSubmitting || !name.trim() || !deliverableId}
              className="gap-2"
            >
              {isSubmitting ? (
                <Loader2 className="h-4 w-4 animate-spin" />
              ) : (
                <Sparkles className="h-4 w-4" />
              )}
              Create Task Plus
            </Button>
          </div>
        </div>
      </DialogContent>
    </Dialog>
  );
}
