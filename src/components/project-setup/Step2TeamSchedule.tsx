import { useState } from "react";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { useToast } from "@/hooks/use-toast";
import { useNewProjectSetupStore, type ProjectTask } from "@/lib/stores/newProjectSetupStore";
import {
  Users, UserPlus, Trash2, Mail, Sparkles, CalendarClock, Loader2, Bot, BarChart3, X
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
  Popover,
  PopoverContent,
  PopoverTrigger,
} from "@/components/ui/popover";
import ProjectPreviewSidebar from "./ProjectPreviewSidebar";
import TeamMemberModal from "./TeamMemberModal";
import GanttChart from "./GanttChart";
import { supabase } from "@/integrations/supabase/client";

const Step2TeamSchedule = () => {
  const store = useNewProjectSetupStore();
  const { toast } = useToast();
  const [showMemberModal, setShowMemberModal] = useState(false);
  const [isGeneratingDates, setIsGeneratingDates] = useState(false);

  // === AI Auto-fill dates ===
  const handleAutoFillDates = async () => {
    if (store.projectTasks.length === 0) {
      toast({ variant: "destructive", title: "No tasks", description: "Add tasks first." });
      return;
    }

    setIsGeneratingDates(true);
    try {
      const { data, error } = await supabase.functions.invoke("generate-schedule-dates", {
        body: {
          projectName: store.projectName,
          projectDescription: store.description,
          // Pass a single virtual deliverable so the function still works.
          deliverables: [{ id: "__flat__", name: "Project Tasks", description: "" }],
          tasks: store.projectTasks.map(t => ({
            id: t.id,
            deliverableId: "__flat__",
            name: t.name,
            description: t.description,
          })),
        },
      });

      if (error) throw error;
      if (!data?.success || !data?.taskDates) throw new Error("Invalid response");

      const taskDates: { taskId: string; startDate: string; endDate: string }[] = data.taskDates;
      taskDates.forEach(({ taskId, startDate, endDate }) => {
        store.updateTask(taskId, { startDate, endDate });
      });

      toast({ title: "Dates generated!", description: `${taskDates.length} tasks scheduled automatically by AI.` });
    } catch (err: any) {
      console.error("Auto-fill dates error:", err);
      toast({ variant: "destructive", title: "Error", description: err?.message || "Failed to generate dates." });
    } finally {
      setIsGeneratingDates(false);
    }
  };

  // === Team handlers ===
  const handleAddTeamMember = async (member: { nome: string; email: string; cargo: string }) => {
    const normalizedEmail = member.email.toLowerCase().trim();
    const isDuplicate = store.teamMembers.some(m => m.email.toLowerCase() === normalizedEmail);

    if (isDuplicate) {
      toast({ variant: "destructive", title: "Duplicate member", description: "This member is already in the team." });
      return;
    }

    let avatarUrl: string | undefined;
    let profileId: string | undefined;
    try {
      const { data: profiles } = await supabase
        .from("profiles")
        .select("id, foto_perfil")
        .eq("email", normalizedEmail)
        .limit(1);
      if (profiles && profiles.length > 0) {
        avatarUrl = profiles[0].foto_perfil || undefined;
        profileId = profiles[0].id;
      }
    } catch { /* ignore */ }

    store.addTeamMember({
      id: crypto.randomUUID(),
      profileId,
      name: member.nome,
      email: normalizedEmail,
      role: "Especialista",
      avatarUrl,
    });

    toast({ title: "Member added", description: `${member.nome} was added to the team.` });
  };

  const handleRemoveTeamMember = (id: string) => {
    store.removeTeamMember(id);
    toast({ title: "Member removed", description: "Member was removed from the team." });
  };

  const allEndDates = store.projectTasks
    .filter(t => t.endDate)
    .map(t => new Date(t.endDate!).getTime());
  const projectCompletionDate = allEndDates.length > 0 ? new Date(Math.max(...allEndDates)) : null;

  // Toggle assignee on a task
  const toggleTaskAssignee = (taskId: string, memberId: string) => {
    const task = store.projectTasks.find(t => t.id === taskId);
    if (!task) return;
    const exists = task.assigneeIds.includes(memberId);
    const newIds = exists
      ? task.assigneeIds.filter(id => id !== memberId)
      : [...task.assigneeIds, memberId];
    store.updateTask(taskId, { assigneeIds: newIds });
  };

  return (
    <div className="grid grid-cols-1 lg:grid-cols-[1fr_300px] gap-6">
      {/* Left column */}
      <div className="space-y-6">
        {/* Team Configuration */}
        <Card>
          <CardHeader className="pb-4">
            <CardTitle className="text-lg flex items-center gap-2">
              <Users className="w-5 h-5 text-primary" />
              Team Configuration
            </CardTitle>
            <p className="text-sm text-muted-foreground">
              Select members from the directory and define their roles
            </p>
          </CardHeader>
          <CardContent className="space-y-4">
            <Button onClick={() => setShowMemberModal(true)} className="gap-2">
              <UserPlus className="w-4 h-4" />
              Select from Directory
            </Button>

            <div className="pt-2">
              <h3 className="text-sm font-semibold text-foreground flex items-center gap-2 mb-3">
                <Users className="w-4 h-4 text-primary" />
                Team Members ({store.teamMembers.length})
              </h3>

              {store.teamMembers.length === 0 ? (
                <div className="text-center py-10 px-6 bg-muted/50 rounded-lg border-2 border-dashed border-border">
                  <Users className="w-10 h-10 text-muted-foreground mx-auto mb-3" />
                  <h4 className="text-base font-medium text-foreground mb-1">
                    No members added
                  </h4>
                  <p className="text-sm text-muted-foreground">
                    Add at least one member to continue
                  </p>
                </div>
              ) : (
                <div className="space-y-2">
                  {/* Desktop Table */}
                  <div className="hidden md:block">
                    <div className="bg-muted/50 rounded-lg p-3 grid grid-cols-12 gap-4 text-xs font-medium text-muted-foreground border border-border">
                      <div className="col-span-4">Name</div>
                      <div className="col-span-4">Email</div>
                      <div className="col-span-3">Role</div>
                      <div className="col-span-1 text-center">Actions</div>
                    </div>
                    <div className="space-y-1.5 mt-1.5">
                      {store.teamMembers.map((member) => (
                        <div
                          key={member.id}
                          className="bg-card border border-border rounded-lg p-3 grid grid-cols-12 gap-4 items-center hover:bg-muted/50 transition-colors"
                        >
                          <div className="col-span-4 flex items-center gap-2.5">
                            <Avatar className="h-8 w-8 border border-border shrink-0">
                              <AvatarImage src={member.avatarUrl || undefined} />
                              <AvatarFallback className="text-[10px] font-bold bg-muted text-muted-foreground">
                                {member.name.split(" ").map(n => n[0]).join("").toUpperCase().slice(0, 2)}
                              </AvatarFallback>
                            </Avatar>
                            <span className="font-medium text-foreground text-sm truncate">{member.name}</span>
                          </div>
                          <div className="col-span-4 flex items-center gap-2">
                            <Mail className="w-4 h-4 text-muted-foreground shrink-0" />
                            <span className="text-muted-foreground text-sm truncate">{member.email}</span>
                          </div>
                          <div className="col-span-3">
                            <Select
                              value={member.role}
                              onValueChange={(val) => store.updateTeamMember(member.id, { role: val })}
                            >
                              <SelectTrigger className="h-8 text-xs">
                                <SelectValue />
                              </SelectTrigger>
                              <SelectContent>
                                {["Especialista", "Project Manager / PO", "Designer", "C-Level", "Admin"].map(role => (
                                  <SelectItem key={role} value={role}>{role}</SelectItem>
                                ))}
                              </SelectContent>
                            </Select>
                          </div>
                          <div className="col-span-1 flex justify-center">
                            <AlertDialog>
                              <AlertDialogTrigger asChild>
                                <Button
                                  variant="ghost"
                                  size="sm"
                                  className="h-8 w-8 p-0 hover:bg-destructive/10 hover:text-destructive"
                                  aria-label={`Remove ${member.name}`}
                                >
                                  <Trash2 className="w-4 h-4" />
                                </Button>
                              </AlertDialogTrigger>
                              <AlertDialogContent>
                                <AlertDialogHeader>
                                  <AlertDialogTitle>Remove Member</AlertDialogTitle>
                                  <AlertDialogDescription>
                                    Are you sure you want to remove {member.name} from the team?
                                  </AlertDialogDescription>
                                </AlertDialogHeader>
                                <AlertDialogFooter>
                                  <AlertDialogCancel>Cancel</AlertDialogCancel>
                                  <AlertDialogAction
                                    className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
                                    onClick={() => handleRemoveTeamMember(member.id)}
                                  >
                                    Remove
                                  </AlertDialogAction>
                                </AlertDialogFooter>
                              </AlertDialogContent>
                            </AlertDialog>
                          </div>
                        </div>
                      ))}
                    </div>
                  </div>

                  {/* Mobile Cards */}
                  <div className="md:hidden space-y-3">
                    {store.teamMembers.map((member) => (
                      <div key={member.id} className="bg-card border border-border rounded-lg p-3 space-y-2">
                        <div className="flex items-start justify-between">
                          <div className="space-y-1 flex-1 min-w-0">
                            <div className="flex items-center gap-2">
                              <Avatar className="h-8 w-8 border border-border shrink-0">
                                <AvatarImage src={member.avatarUrl || undefined} />
                                <AvatarFallback className="text-[10px] font-bold bg-muted text-muted-foreground">
                                  {member.name.split(" ").map(n => n[0]).join("").toUpperCase().slice(0, 2)}
                                </AvatarFallback>
                              </Avatar>
                              <span className="font-medium text-foreground text-sm truncate">{member.name}</span>
                            </div>
                            <div className="flex items-center gap-2">
                              <Mail className="w-4 h-4 text-muted-foreground shrink-0" />
                              <span className="text-muted-foreground text-xs truncate">{member.email}</span>
                            </div>
                          </div>
                          <AlertDialog>
                            <AlertDialogTrigger asChild>
                              <Button variant="ghost" size="sm" className="h-8 w-8 p-0 hover:bg-destructive/10 hover:text-destructive">
                                <Trash2 className="w-4 h-4" />
                              </Button>
                            </AlertDialogTrigger>
                            <AlertDialogContent>
                              <AlertDialogHeader>
                                <AlertDialogTitle>Remove Member</AlertDialogTitle>
                                <AlertDialogDescription>Remove {member.name} from the team?</AlertDialogDescription>
                              </AlertDialogHeader>
                              <AlertDialogFooter>
                                <AlertDialogCancel>Cancel</AlertDialogCancel>
                                <AlertDialogAction
                                  className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
                                  onClick={() => handleRemoveTeamMember(member.id)}
                                >
                                  Remove
                                </AlertDialogAction>
                              </AlertDialogFooter>
                            </AlertDialogContent>
                          </AlertDialog>
                        </div>
                        <Select
                          value={member.role}
                          onValueChange={(val) => store.updateTeamMember(member.id, { role: val })}
                        >
                          <SelectTrigger className="h-8 text-xs w-44">
                            <SelectValue />
                          </SelectTrigger>
                          <SelectContent>
                            {["Especialista", "Project Manager / PO", "Designer", "C-Level", "Admin"].map(role => (
                              <SelectItem key={role} value={role}>{role}</SelectItem>
                            ))}
                          </SelectContent>
                        </Select>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {store.teamMembers.length === 0 && (
                <div className="mt-3 p-2 bg-destructive/10 border border-destructive/20 rounded-lg">
                  <p className="text-destructive text-xs">Add at least 1 member</p>
                </div>
              )}
            </div>
          </CardContent>
        </Card>

        {/* Schedule Tasks */}
        <Card>
          <CardHeader className="pb-4">
            <div className="flex items-center justify-between flex-wrap gap-3">
              <div>
                <CardTitle className="text-lg flex items-center gap-2">
                  <Bot className="w-5 h-5 text-primary" />
                  Schedule Tasks
                </CardTitle>
                <p className="text-sm text-muted-foreground mt-1">
                  Set start/end dates and assignees for each task
                </p>
              </div>

              {store.projectTasks.length > 0 && (
                <Button
                  variant="outline"
                  size="sm"
                  className="gap-2 border-primary/30 text-primary hover:bg-primary/10 hover:text-primary"
                  onClick={handleAutoFillDates}
                  disabled={isGeneratingDates}
                >
                  {isGeneratingDates ? (
                    <>
                      <Loader2 className="w-4 h-4 animate-spin" />
                      Generating...
                    </>
                  ) : (
                    <>
                      <Sparkles className="w-4 h-4" />
                      <CalendarClock className="w-4 h-4" />
                      Auto-fill Dates with AI
                    </>
                  )}
                </Button>
              )}
            </div>
          </CardHeader>
          <CardContent className="space-y-3">
            {store.projectTasks.length === 0 ? (
              <div className="text-center py-8 text-sm text-muted-foreground italic">
                No tasks selected. Go back to Step 2 to pick tasks for the project.
              </div>
            ) : (
              <div className="space-y-2">
                {store.projectTasks.map((task) => (
                  <TaskScheduleRow
                    key={task.id}
                    task={task}
                    teamMembers={store.teamMembers}
                    onUpdate={(updates) => store.updateTask(task.id, updates)}
                    onToggleAssignee={(memberId) => toggleTaskAssignee(task.id, memberId)}
                    onRemove={() => store.removeTask(task.id)}
                  />
                ))}
              </div>
            )}
          </CardContent>
        </Card>

        {/* Gantt Chart */}
        {store.projectTasks.some(t => t.startDate && t.endDate) && (
          <Card>
            <CardHeader className="pb-4">
              <CardTitle className="text-lg flex items-center gap-2">
                <BarChart3 className="w-5 h-5 text-primary" />
                Timeline
              </CardTitle>
              <p className="text-sm text-muted-foreground">
                Graphic representation of project tasks
              </p>
            </CardHeader>
            <CardContent>
              <div className="bg-muted/30 border border-border rounded-xl p-4 overflow-x-auto">
                <GanttChart
                  deliverables={[]}
                  tasks={store.projectTasks}
                  teamMembers={store.teamMembers}
                />
              </div>

              {projectCompletionDate && (
                <p className="mt-4 text-sm text-muted-foreground">
                  Project completion date:{" "}
                  <span className="font-medium text-foreground">
                    {projectCompletionDate.toLocaleDateString("en-US", {
                      month: "long",
                      day: "numeric",
                      year: "numeric",
                    })}
                  </span>
                </p>
              )}
            </CardContent>
          </Card>
        )}
      </div>

      {/* Right column - Preview Sidebar */}
      <div className="hidden lg:block">
        <ProjectPreviewSidebar />
      </div>

      {/* Team Member Modal */}
      <TeamMemberModal
        open={showMemberModal}
        onOpenChange={setShowMemberModal}
        onSelect={handleAddTeamMember}
        selectedEmails={store.teamMembers.map(m => m.email.toLowerCase())}
      />
    </div>
  );
};

// =================== Task Schedule Row ===================

interface TaskScheduleRowProps {
  task: ProjectTask;
  teamMembers: ReturnType<typeof useNewProjectSetupStore>["teamMembers"];
  onUpdate: (updates: Partial<ProjectTask>) => void;
  onToggleAssignee: (memberId: string) => void;
  onRemove: () => void;
}

const TaskScheduleRow = ({ task, teamMembers, onUpdate, onToggleAssignee, onRemove }: TaskScheduleRowProps) => {
  const assignees = teamMembers.filter(m => task.assigneeIds.includes(m.id));

  return (
    <div className="border border-border rounded-lg p-3 bg-card hover:bg-muted/30 transition-colors">
      <div className="grid grid-cols-1 md:grid-cols-[1fr_auto_auto_auto_auto] gap-3 items-center">
        {/* Task name */}
        <div className="min-w-0 flex items-center gap-2">
          <Bot
            className="w-4 h-4 shrink-0"
            style={{ color: task.color || "hsl(var(--primary))" }}
          />
          <div className="min-w-0">
            <p className="text-sm font-medium text-foreground truncate">{task.name}</p>
            {task.description && (
              <p className="text-[11px] text-muted-foreground truncate">{task.description}</p>
            )}
          </div>
        </div>

        {/* Start date */}
        <div className="flex flex-col">
          <label className="text-[10px] text-muted-foreground mb-0.5">Start</label>
          <Input
            type="date"
            value={task.startDate || ""}
            onChange={(e) => onUpdate({ startDate: e.target.value || null })}
            className="h-8 text-xs w-36"
          />
        </div>

        {/* End date */}
        <div className="flex flex-col">
          <label className="text-[10px] text-muted-foreground mb-0.5">End</label>
          <Input
            type="date"
            value={task.endDate || ""}
            onChange={(e) => onUpdate({ endDate: e.target.value || null })}
            className="h-8 text-xs w-36"
          />
        </div>

        {/* Assignees */}
        <div className="flex flex-col">
          <label className="text-[10px] text-muted-foreground mb-0.5">Assignees</label>
          <Popover>
            <PopoverTrigger asChild>
              <Button
                variant="outline"
                size="sm"
                className="h-8 text-xs gap-1.5 min-w-[100px] justify-start"
                disabled={teamMembers.length === 0}
              >
                {assignees.length === 0 ? (
                  <>
                    <UserPlus className="w-3.5 h-3.5" />
                    <span>Assign</span>
                  </>
                ) : (
                  <div className="flex -space-x-1.5">
                    {assignees.slice(0, 3).map(m => (
                      <Avatar key={m.id} className="h-5 w-5 border border-background">
                        <AvatarImage src={m.avatarUrl || undefined} />
                        <AvatarFallback className="text-[8px] bg-muted">
                          {m.name.split(" ").map(n => n[0]).join("").slice(0, 2)}
                        </AvatarFallback>
                      </Avatar>
                    ))}
                    {assignees.length > 3 && (
                      <span className="text-[10px] text-muted-foreground ml-1">
                        +{assignees.length - 3}
                      </span>
                    )}
                  </div>
                )}
              </Button>
            </PopoverTrigger>
            <PopoverContent className="w-56 p-2" align="end">
              <p className="text-[10px] text-muted-foreground uppercase tracking-wider mb-2 px-1">
                Team Members
              </p>
              <div className="space-y-0.5">
                {teamMembers.map(m => {
                  const isAssigned = task.assigneeIds.includes(m.id);
                  return (
                    <button
                      key={m.id}
                      type="button"
                      onClick={() => onToggleAssignee(m.id)}
                      className={`w-full flex items-center gap-2 px-2 py-1.5 rounded-md text-xs transition-colors text-left ${
                        isAssigned ? "bg-primary/10" : "hover:bg-muted"
                      }`}
                    >
                      <Avatar className="h-6 w-6 border border-border">
                        <AvatarImage src={m.avatarUrl || undefined} />
                        <AvatarFallback className="text-[9px] bg-muted">
                          {m.name.split(" ").map(n => n[0]).join("").slice(0, 2)}
                        </AvatarFallback>
                      </Avatar>
                      <div className="flex-1 min-w-0">
                        <p className="font-medium text-foreground truncate">{m.name}</p>
                        <p className="text-[10px] text-muted-foreground truncate">{m.role}</p>
                      </div>
                      {isAssigned && <X className="w-3 h-3 text-muted-foreground shrink-0" />}
                    </button>
                  );
                })}
                {teamMembers.length === 0 && (
                  <p className="text-xs text-muted-foreground text-center py-2">
                    Add team members first.
                  </p>
                )}
              </div>
            </PopoverContent>
          </Popover>
        </div>

        {/* Remove */}
        <Button
          variant="ghost"
          size="sm"
          className="h-8 w-8 p-0 hover:bg-destructive/10 hover:text-destructive shrink-0"
          onClick={onRemove}
          aria-label="Remove task"
        >
          <Trash2 className="w-4 h-4" />
        </Button>
      </div>
    </div>
  );
};

export default Step2TeamSchedule;
