import { useState } from "react";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { useToast } from "@/hooks/use-toast";
import { useNewProjectSetupStore } from "@/lib/stores/newProjectSetupStore";
import { Users, UserPlus, BarChart3, Package, Trash2, User, Mail, Sparkles, CalendarClock, Loader2, Plus } from "lucide-react";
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
import ProjectPreviewSidebar from "./ProjectPreviewSidebar";
import TeamMemberModal from "./TeamMemberModal";
import DeliverableScheduleCard from "./DeliverableScheduleCard";
import GanttChart from "./GanttChart";
import AddDeliverableModal from "./AddDeliverableModal";
import AddAgentTaskModal from "./AddAgentTaskModal";
import AssignMemberModal from "./AssignMemberModal";
import { supabase } from "@/integrations/supabase/client";

const Step2TeamSchedule = () => {
  const store = useNewProjectSetupStore();
  const { toast } = useToast();
  const [showMemberModal, setShowMemberModal] = useState(false);
  const [showDeliverableModal, setShowDeliverableModal] = useState(false);
  const [showAgentModal, setShowAgentModal] = useState(false);
  const [showAssignModal, setShowAssignModal] = useState(false);
  const [activeDeliverableId, setActiveDeliverableId] = useState<string | null>(null);
  const [activeTaskId, setActiveTaskId] = useState<string | null>(null);
  const [showTaskAssignModal, setShowTaskAssignModal] = useState(false);
  const [isGeneratingDates, setIsGeneratingDates] = useState(false);

  // === AI Auto-fill dates ===
  const handleAutoFillDates = async () => {
    if (store.projectDeliverables.length === 0 || store.projectTasks.length === 0) {
      toast({ variant: "destructive", title: "No tasks", description: "Add deliverables and tasks first." });
      return;
    }

    setIsGeneratingDates(true);
    try {
      const { data, error } = await supabase.functions.invoke("generate-schedule-dates", {
        body: {
          projectName: store.projectName,
          projectDescription: store.description,
          deliverables: store.projectDeliverables.map(d => ({
            id: d.id,
            name: d.name,
            description: d.description,
          })),
          tasks: store.projectTasks.map(t => ({
            id: t.id,
            deliverableId: t.deliverableId,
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

  // === Deliverable handlers ===
  const handleDeleteDeliverable = (deliverableId: string) => {
    store.removeDeliverable(deliverableId);
    toast({ title: "Deliverable removed", description: "Deliverable and its tasks were removed." });
  };

  // Opens the assign member modal (only project team members)
  const handleAddMemberToDeliverable = (deliverableId: string) => {
    setActiveDeliverableId(deliverableId);
    setShowAssignModal(true);
  };

  const handleDeleteTask = (taskId: string) => {
    store.removeTask(taskId);
    toast({ title: "Task removed" });
  };

  // Opens agent selection modal for adding a task
  const handleAddTask = (deliverableId: string) => {
    setActiveDeliverableId(deliverableId);
    setShowAgentModal(true);
  };

  const handleAgentSelected = (agent: { id: string; name: string; description: string | null; is_plus: boolean }) => {
    if (!activeDeliverableId) return;
    store.addTask({
      id: crypto.randomUUID(),
      templateAgentId: agent.id,
      deliverableId: activeDeliverableId,
      name: agent.name,
      description: agent.description || undefined,
      isPlus: agent.is_plus,
      isExternal: false,
      order: store.projectTasks.filter(t => t.deliverableId === activeDeliverableId).length,
      assigneeIds: [],
      startDate: null,
      endDate: null,
    });
    toast({ title: "Task added", description: `Agent "${agent.name}" added as task.` });
  };

  const handleUpdateDeliverable = (id: string, updates: Partial<typeof store.projectDeliverables[0]>) => {
    store.setProjectDeliverables(
      store.projectDeliverables.map(d => d.id === id ? { ...d, ...updates } : d)
    );
  };

  const handleAddNewDeliverable = () => {
    setShowDeliverableModal(true);
  };

  // Palette of distinct colors for deliverables
  const DELIVERABLE_COLORS = [
    "#7c3aed", "#2563eb", "#059669", "#d97706", "#dc2626",
    "#0891b2", "#c026d3", "#4f46e5", "#ea580c", "#16a34a",
    "#6d28d9", "#0284c7", "#b91c1c", "#ca8a04", "#9333ea",
  ];

  const getNextDeliverableColor = () => {
    const usedColors = store.projectDeliverables.map(d => d.color).filter(Boolean);
    const available = DELIVERABLE_COLORS.find(c => !usedColors.includes(c));
    return available || DELIVERABLE_COLORS[store.projectDeliverables.length % DELIVERABLE_COLORS.length];
  };

  const handleDeliverableSelected = async (cat: { id: string; name: string; description: string | null; color: string | null; icon: string | null; icon_url: string | null; methodology_id: string | null; taskCount: number }) => {
    const newDelivId = crypto.randomUUID();
    const assignedColor = cat.color || getNextDeliverableColor();
    store.addDeliverable({
      id: newDelivId,
      templateCategoryId: cat.id,
      methodologyId: cat.methodology_id || store.selectedMethodologyIds[0] || "",
      name: cat.name,
      description: cat.description || undefined,
      color: assignedColor,
      icon: cat.icon || undefined,
      iconUrl: cat.icon_url || undefined,
      assigneeIds: [],
    });

    try {
      const { data: stages } = await supabase
        .from("stages")
        .select("id, name, description, category_id, order_index")
        .eq("category_id", cat.id)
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
              deliverableId: newDelivId,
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
      console.error("Error loading tasks for deliverable:", err);
    }

    toast({ title: "Deliverable added", description: `"${cat.name}" was added with its tasks.` });
  };

  // Assign member from project team as responsible for the deliverable
  const handleAssignMember = (member: typeof store.teamMembers[0]) => {
    if (!activeDeliverableId) return;
    // Toggle member in deliverable's assigneeIds
    const deliv = store.projectDeliverables.find(d => d.id === activeDeliverableId);
    const currentIds = deliv?.assigneeIds || [];
    const isAlreadyAssigned = currentIds.includes(member.id);
    
    const newIds = isAlreadyAssigned
      ? currentIds.filter(id => id !== member.id)
      : [...currentIds, member.id];

    store.setProjectDeliverables(
      store.projectDeliverables.map(d =>
        d.id === activeDeliverableId ? { ...d, assigneeIds: newIds } : d
      )
    );

    // If adding (not removing), also assign to all unassigned tasks in this deliverable
    if (!isAlreadyAssigned) {
      const delivTasks = store.projectTasks.filter(t => t.deliverableId === activeDeliverableId);
      delivTasks.forEach(t => {
        if (t.assigneeIds.length === 0) {
          store.updateTask(t.id, { assigneeIds: [member.id] });
        }
      });
    }
    
    toast({ title: isAlreadyAssigned ? "Responsible removed" : "Responsible assigned", description: `${member.name} ${isAlreadyAssigned ? 'removed from' : 'assigned as'} responsible.` });
  };

  // Assign member to a specific task
  const handleAssignTaskMember = (member: typeof store.teamMembers[0]) => {
    if (!activeTaskId) return;
    const task = store.projectTasks.find(t => t.id === activeTaskId);
    const currentIds = task?.assigneeIds || [];
    const isAlreadyAssigned = currentIds.includes(member.id);
    
    const newIds = isAlreadyAssigned
      ? currentIds.filter(id => id !== member.id)
      : [...currentIds, member.id];

    store.updateTask(activeTaskId, { assigneeIds: newIds });
    toast({ title: isAlreadyAssigned ? "Responsible removed" : "Responsible assigned", description: `${member.name} ${isAlreadyAssigned ? 'removed from' : 'assigned to'} task.` });
  };

  const allEndDates = store.projectTasks
    .filter(t => t.endDate)
    .map(t => new Date(t.endDate!).getTime());
  const projectCompletionDate = allEndDates.length > 0 ? new Date(Math.max(...allEndDates)) : null;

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
            <Button
              onClick={() => setShowMemberModal(true)}
              className="gap-2"
            >
              <UserPlus className="w-4 h-4" />
              Select from Directory
            </Button>

            {/* Team Members Header */}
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

              {/* Validation hint */}
              {store.teamMembers.length === 0 && (
                <div className="mt-3 p-2 bg-destructive/10 border border-destructive/20 rounded-lg">
                  <p className="text-destructive text-xs">Add at least 1 member</p>
                </div>
              )}
            </div>
          </CardContent>
        </Card>

        {/* Schedule Deliverables & Tasks */}
        <Card>
          <CardHeader className="pb-4">
            <div className="flex items-center justify-between flex-wrap gap-3">
              <div>
                <CardTitle className="text-lg flex items-center gap-2">
                  <Package className="w-5 h-5 text-primary" />
                  Schedule Deliverables & Tasks
                </CardTitle>
                <p className="text-sm text-muted-foreground mt-1">
                  Create the cronogram for the Project Deliverables & Tasks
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
          <CardContent className="space-y-4">
            {store.projectDeliverables.length === 0 ? (
              <div className="text-center py-8 text-sm text-muted-foreground italic">
                No deliverables selected. Go back to Step 1 to choose a methodology and deliverables.
              </div>
            ) : (
              <div className="space-y-3">
                {store.projectDeliverables.map((deliverable) => {
                  const tasks = store.projectTasks.filter(
                    (t) => t.deliverableId === deliverable.id
                  );
                  const responsibles = deliverable.assigneeIds?.length
                    ? deliverable.assigneeIds.map(id => store.teamMembers.find(m => m.id === id)).filter(Boolean)
                    : [];
                  return (
                    <DeliverableScheduleCard
                      key={deliverable.id}
                      deliverable={deliverable}
                      tasks={tasks}
                      onDelete={handleDeleteDeliverable}
                      onAddMember={handleAddMemberToDeliverable}
                      onAddTaskMember={(taskId) => {
                        setActiveTaskId(taskId);
                        setShowTaskAssignModal(true);
                      }}
                      onUpdateTask={(taskId, updates) => store.updateTask(taskId, updates)}
                      onDeleteTask={handleDeleteTask}
                      onAddTask={handleAddTask}
                      onUpdateDeliverable={handleUpdateDeliverable}
                      responsibles={responsibles.map(r => ({ name: r!.name, avatarUrl: r!.avatarUrl }))}
                      taskResponsibles={
                        tasks.reduce((acc, t) => {
                          const members = t.assigneeIds
                            .map(id => store.teamMembers.find(m => m.id === id))
                            .filter(Boolean);
                          if (members.length > 0) {
                            acc[t.id] = members.map(m => ({ name: m!.name, avatarUrl: m!.avatarUrl }));
                          }
                          return acc;
                        }, {} as Record<string, Array<{ name: string; avatarUrl?: string }>>)
                      }
                    />
                  );
                })}

                {/* Add new deliverable */}
                <Button
                  variant="ghost"
                  className="w-full h-10 text-sm text-primary hover:text-primary/80 gap-2 border border-dashed border-border hover:border-primary/40 mt-2"
                  onClick={handleAddNewDeliverable}
                >
                  <Plus className="w-4 h-4" />
                  Add Deliverables
                </Button>
              </div>
            )}
          </CardContent>
        </Card>

        {/* Gantt Chart */}
        {store.projectDeliverables.length > 0 && (
          <Card>
            <CardHeader className="pb-4">
              <CardTitle className="text-lg flex items-center gap-2">
                <BarChart3 className="w-5 h-5 text-primary" />
                Graphic Representation of Deliverables & Tasks
              </CardTitle>
              <p className="text-sm text-muted-foreground">
                Graphic representation of project stages
              </p>
            </CardHeader>
            <CardContent>
              <div className="bg-muted/30 border border-border rounded-xl p-4 overflow-x-auto">
                <GanttChart
                  deliverables={store.projectDeliverables}
                  tasks={store.projectTasks}
                  teamMembers={store.teamMembers}
                />
              </div>

              {/* Project completion */}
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

      {/* Team Member Modal (full directory - for top-level team) */}
      <TeamMemberModal
        open={showMemberModal}
        onOpenChange={setShowMemberModal}
        onSelect={handleAddTeamMember}
        selectedEmails={store.teamMembers.map(m => m.email.toLowerCase())}
      />

      {/* Assign Member Modal (only project team members) */}
      <AssignMemberModal
        open={showAssignModal}
        onOpenChange={setShowAssignModal}
        teamMembers={store.teamMembers}
        onSelect={handleAssignMember}
        alreadyAssignedIds={
          activeDeliverableId
            ? store.projectDeliverables.find(d => d.id === activeDeliverableId)?.assigneeIds || []
            : []
        }
      />

      {/* Assign Member to Task Modal */}
      <AssignMemberModal
        open={showTaskAssignModal}
        onOpenChange={setShowTaskAssignModal}
        teamMembers={store.teamMembers}
        onSelect={handleAssignTaskMember}
        alreadyAssignedIds={
          activeTaskId
            ? store.projectTasks.find(t => t.id === activeTaskId)?.assigneeIds || []
            : []
        }
      />

      <AddDeliverableModal
        open={showDeliverableModal}
        onOpenChange={setShowDeliverableModal}
        methodologyIds={store.selectedMethodologyIds}
        alreadySelectedCategoryIds={store.projectDeliverables.map(d => d.templateCategoryId).filter(Boolean)}
        onSelect={handleDeliverableSelected}
      />

      {/* Add Agent Task Modal */}
      <AddAgentTaskModal
        open={showAgentModal}
        onOpenChange={setShowAgentModal}
        onSelect={handleAgentSelected}
      />
    </div>
  );
};

export default Step2TeamSchedule;
