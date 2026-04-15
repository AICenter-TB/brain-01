import { useState } from "react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import { Separator } from "@/components/ui/separator";
import { useNewProjectSetupStore, type ExecutionBlock } from "@/lib/stores/newProjectSetupStore";
import {
  Plus, Trash2, Copy, GripVertical, Bot, Package, Layers, Unlink
} from "lucide-react";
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
import {
  DndContext,
  closestCenter,
  KeyboardSensor,
  PointerSensor,
  useSensor,
  useSensors,
  DragEndEvent,
} from "@dnd-kit/core";
import {
  SortableContext,
  sortableKeyboardCoordinates,
  useSortable,
  verticalListSortingStrategy,
} from "@dnd-kit/sortable";
import { CSS } from "@dnd-kit/utilities";
import MethodologySelector from "./MethodologySelector";
import DeliverableSelector from "./DeliverableSelector";
import TaskSelector from "./TaskSelector";
import StandaloneDeliverablesSection from "./StandaloneDeliverablesSection";
import FreeTasksSection from "./FreeTasksSection";
import SimilarProjectsSection from "./SimilarProjectsSection";
import ProjectPreviewSidebar from "./ProjectPreviewSidebar";
import CreateTaskModal from "./CreateTaskModal";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";

const Step2ExecutionBlocks = () => {
  const store = useNewProjectSetupStore();
  const [showCreateTask, setShowCreateTask] = useState(false);
  const [activeBlockId, setActiveBlockId] = useState<string | null>(null);

  const sensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 5 } }),
    useSensor(KeyboardSensor, { coordinateGetter: sortableKeyboardCoordinates })
  );

  const handleDragEnd = (event: DragEndEvent) => {
    const { active, over } = event;
    if (!over || active.id === over.id) return;

    const sorted = [...store.executionBlocks].sort((a, b) => a.order - b.order);
    const oldIndex = sorted.findIndex(b => b.id === active.id);
    const newIndex = sorted.findIndex(b => b.id === over.id);
    if (oldIndex === -1 || newIndex === -1) return;

    const reordered = [...sorted];
    const [moved] = reordered.splice(oldIndex, 1);
    reordered.splice(newIndex, 0, moved);
    store.reorderBlocks(reordered.map((b, i) => ({ ...b, order: i })));
  };

  const handleCreateTask = (taskData: {
    name: string;
    description: string;
    hasAgent: boolean;
    dataScope: ("internal" | "external")[];
  }) => {
    const block = store.executionBlocks.find(b => b.id === activeBlockId);
    const deliverableId = block?.deliverableIds[0] || "__free__";

    store.addTask({
      id: crypto.randomUUID(),
      templateAgentId: "",
      deliverableId,
      name: taskData.name,
      description: taskData.description,
      isPlus: false,
      isExternal: taskData.dataScope.includes("external"),
      order: store.projectTasks.filter(t => t.deliverableId === deliverableId).length,
      assigneeIds: [],
      startDate: null,
      endDate: null,
      hasAgent: taskData.hasAgent,
      dataScope: taskData.dataScope,
    });

    toast.success(`Task "${taskData.name}" created!`);
  };

  const handleAddDefaultTasks = async (blockId: string) => {
    const block = store.executionBlocks.find(b => b.id === blockId);
    if (!block || block.deliverableIds.length === 0) {
      toast.error("Add deliverables to this block first.");
      return;
    }

    for (const dId of block.deliverableIds) {
      const deliv = store.projectDeliverables.find(d => d.id === dId);
      if (!deliv?.templateCategoryId) continue;

      const existingTasks = store.projectTasks.filter(t => t.deliverableId === dId);
      if (existingTasks.length > 0) continue;

      try {
        const { data: stages } = await supabase
          .from("stages")
          .select("id, name, description, category_id, order_index")
          .eq("category_id", deliv.templateCategoryId)
          .order("order_index", { ascending: true });

        if (stages && stages.length > 0) {
          const stageIds = stages.map(s => s.id);
          const { data: stageAgents } = await supabase
            .from("stage_agents")
            .select("stage_id, agent_id, agents(id, name, icon, is_plus, agent_type)")
            .in("stage_id", stageIds);

          let order = 0;
          stageAgents?.forEach((sa: any) => {
            const agent = sa.agents;
            if (agent) {
              store.addTask({
                id: crypto.randomUUID(),
                templateStageId: sa.stage_id,
                templateAgentId: agent.id,
                deliverableId: dId,
                name: agent.name,
                isPlus: agent.is_plus || false,
                isExternal: agent.agent_type === "external",
                order: order++,
                assigneeIds: [],
                startDate: null,
                endDate: null,
              });
            }
          });
        }
      } catch (err) {
        console.error("Error loading default tasks:", err);
      }
    }

    toast.success("Default tasks added!");
  };

  const sortedBlocks = [...store.executionBlocks].sort((a, b) => a.order - b.order);

  return (
    <div className="grid grid-cols-1 lg:grid-cols-[1fr_320px] gap-6">
      {/* Left column */}
      <div className="space-y-6">
        {/* Header */}
        <div>
          <h2 className="text-xl font-bold text-foreground">Project Structure</h2>
          <p className="text-sm text-muted-foreground mt-1">
            Select methodologies, deliverables, and tasks to define the project scope.
          </p>
        </div>

        {/* Methodologies */}
        <Card className="border-border/60">
          <CardHeader className="pb-3">
            <CardTitle className="text-base flex items-center gap-2">
              <Layers className="w-4 h-4 text-primary" />
              Methodologies
            </CardTitle>
            <p className="text-xs text-muted-foreground mt-1">
              Select the strategic frameworks that will guide your project execution.
            </p>
          </CardHeader>
          <CardContent>
            <MethodologySelector />
          </CardContent>
        </Card>

        {/* Execution Blocks */}
        <div className="space-y-4">
          <div className="flex items-center justify-between">
            <div>
              <h3 className="text-lg font-bold text-foreground">Execution Blocks</h3>
              <p className="text-xs text-muted-foreground">
                Organize deliverables and tasks into logical blocks. Drag to reorder.
              </p>
            </div>
            <Button
              onClick={() => store.addBlock()}
              size="sm"
              className="gap-1.5"
            >
              <Plus className="w-4 h-4" />
              Add Block
            </Button>
          </div>

          {sortedBlocks.length === 0 ? (
            <Card className="border-dashed border-2 border-border">
              <CardContent className="py-10 text-center">
                <Package className="w-10 h-10 text-muted-foreground mx-auto mb-3" />
                <p className="text-sm text-muted-foreground">
                  No execution blocks yet. Click "Add Block" to create one.
                </p>
              </CardContent>
            </Card>
          ) : (
            <DndContext
              sensors={sensors}
              collisionDetection={closestCenter}
              onDragEnd={handleDragEnd}
            >
              <SortableContext
                items={sortedBlocks.map(b => b.id)}
                strategy={verticalListSortingStrategy}
              >
                <div className="space-y-4">
                  {sortedBlocks.map((block, index) => (
                    <SortableExecutionBlockCard
                      key={block.id}
                      block={block}
                      index={index}
                      onCreateTask={() => {
                        setActiveBlockId(block.id);
                        setShowCreateTask(true);
                      }}
                      onAddDefaultTasks={() => handleAddDefaultTasks(block.id)}
                      onDuplicate={() => store.duplicateBlock(block.id)}
                      onRemove={() => store.removeBlock(block.id)}
                      onUpdateName={(name) => store.updateBlock(block.id, { name })}
                    />
                  ))}
                </div>
              </SortableContext>
            </DndContext>
          )}
        </div>

        {/* Deliverables */}
        <Card className="border-border/60">
          <CardHeader className="pb-3">
            <CardTitle className="text-base flex items-center gap-2">
              <Package className="w-4 h-4 text-primary" />
              Deliverables
              {store.selectedMethodologyIds.length === 0 && (
                <span className="text-xs font-normal text-muted-foreground ml-1">
                  (select a methodology first)
                </span>
              )}
            </CardTitle>
            <p className="text-xs text-muted-foreground mt-1">
              Choose the deliverables to include — each one groups related tasks and outputs.
            </p>
          </CardHeader>
          <CardContent>
            <DeliverableSelector />
          </CardContent>
        </Card>

        {/* Tasks */}
        <Card className="border-border/60">
          <CardHeader className="pb-3">
            <CardTitle className="text-base flex items-center gap-2">
              <Bot className="w-4 h-4 text-primary" />
              Tasks
              {store.projectDeliverables.length === 0 && (
                <span className="text-xs font-normal text-muted-foreground ml-1">
                  (select deliverables first)
                </span>
              )}
            </CardTitle>
            <p className="text-xs text-muted-foreground mt-1">
              Select the AI-powered tasks (agents) that will execute within each deliverable.
            </p>
          </CardHeader>
          <CardContent>
            <TaskSelector />
          </CardContent>
        </Card>

        {/* Similar Projects */}
        <Separator />
        <SimilarProjectsSection />

        {/* Independent Items */}
        <Separator />
        <div className="space-y-1">
          <h3 className="text-lg font-bold text-foreground flex items-center gap-2">
            <Unlink className="w-4 h-4 text-muted-foreground" />
            Independent Items
          </h3>
          <p className="text-xs text-muted-foreground">
            Deliverables and tasks not attached to any methodology — add them independently.
          </p>
        </div>
        <div className="grid grid-cols-1 gap-6">
          <StandaloneDeliverablesSection />
          <FreeTasksSection />
        </div>
      </div>

      {/* Right column - Preview */}
      <div className="hidden lg:block">
        <ProjectPreviewSidebar />
      </div>

      {/* Create Task Modal */}
      <CreateTaskModal
        open={showCreateTask}
        onClose={() => setShowCreateTask(false)}
        onSave={handleCreateTask}
      />
    </div>
  );
};

// ========== Sortable Execution Block Card ==========

interface SortableExecutionBlockCardProps {
  block: ExecutionBlock;
  index: number;
  onCreateTask: () => void;
  onAddDefaultTasks: () => void;
  onDuplicate: () => void;
  onRemove: () => void;
  onUpdateName: (name: string) => void;
}

const SortableExecutionBlockCard = (props: SortableExecutionBlockCardProps) => {
  const { block, index, onCreateTask, onAddDefaultTasks, onDuplicate, onRemove, onUpdateName } = props;
  const store = useNewProjectSetupStore();

  const {
    attributes,
    listeners,
    setNodeRef,
    transform,
    transition,
    isDragging,
  } = useSortable({ id: block.id });

  const style = {
    transform: CSS.Transform.toString(transform),
    transition,
    opacity: isDragging ? 0.5 : 1,
    zIndex: isDragging ? 9999 : undefined,
  };

  const deliverables = store.projectDeliverables.filter(d =>
    block.deliverableIds.includes(d.id)
  );
  const tasks = store.projectTasks.filter(t =>
    deliverables.some(d => d.id === t.deliverableId)
  );

  return (
    <div ref={setNodeRef} style={style}>
      <Card className="border-border/60">
        <CardHeader className="pb-3">
          <div className="flex items-center gap-3">
            <div
              className="flex items-center gap-2 cursor-grab active:cursor-grabbing"
              {...attributes}
              {...listeners}
            >
              <GripVertical className="w-4 h-4 text-muted-foreground" />
              <Badge variant="secondary" className="text-xs font-bold">
                {index + 1}
              </Badge>
            </div>
            <Input
              value={block.name}
              onChange={(e) => onUpdateName(e.target.value)}
              className="h-8 text-sm font-semibold border-none bg-transparent px-1 focus-visible:ring-1"
              placeholder="Block Name"
            />
            <div className="flex items-center gap-1 ml-auto shrink-0">
              <Button
                variant="ghost"
                size="sm"
                className="h-7 w-7 p-0"
                onClick={onDuplicate}
                title="Duplicate block"
              >
                <Copy className="w-3.5 h-3.5" />
              </Button>
              <AlertDialog>
                <AlertDialogTrigger asChild>
                  <Button
                    variant="ghost"
                    size="sm"
                    className="h-7 w-7 p-0 hover:text-destructive"
                    title="Remove block"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </Button>
                </AlertDialogTrigger>
                <AlertDialogContent>
                  <AlertDialogHeader>
                    <AlertDialogTitle>Remove Block</AlertDialogTitle>
                    <AlertDialogDescription>
                      Are you sure you want to remove "{block.name}" and all its contents?
                    </AlertDialogDescription>
                  </AlertDialogHeader>
                  <AlertDialogFooter>
                    <AlertDialogCancel>Cancel</AlertDialogCancel>
                    <AlertDialogAction
                      className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
                      onClick={onRemove}
                    >
                      Remove
                    </AlertDialogAction>
                  </AlertDialogFooter>
                </AlertDialogContent>
              </AlertDialog>
            </div>
          </div>
        </CardHeader>
        <CardContent className="space-y-3">
          {deliverables.length > 0 ? (
            <div className="space-y-1.5">
              {deliverables.map(d => (
                <div key={d.id} className="flex items-center gap-2 px-3 py-2 bg-muted/50 rounded-lg">
                  <div
                    className="w-2.5 h-2.5 rounded-full shrink-0"
                    style={{ backgroundColor: d.color || 'hsl(var(--primary))' }}
                  />
                  <span className="text-sm text-foreground truncate flex-1">{d.name}</span>
                  <Badge variant="outline" className="text-[10px]">
                    {tasks.filter(t => t.deliverableId === d.id).length} tasks
                  </Badge>
                </div>
              ))}
            </div>
          ) : (
            <p className="text-xs text-muted-foreground text-center py-4">
              No deliverables in this block yet. Add deliverables from the section below.
            </p>
          )}

          <div className="flex flex-wrap gap-2 pt-1">
            <Button
              variant="outline"
              size="sm"
              className="h-8 text-xs gap-1.5"
              onClick={onAddDefaultTasks}
            >
              <Bot className="w-3 h-3" />
              Add Default Tasks
            </Button>
            <Button
              variant="outline"
              size="sm"
              className="h-8 text-xs gap-1.5"
              onClick={onCreateTask}
            >
              <Plus className="w-3 h-3" />
              Create Task
            </Button>
          </div>
        </CardContent>
      </Card>
    </div>
  );
};

export default Step2ExecutionBlocks;
