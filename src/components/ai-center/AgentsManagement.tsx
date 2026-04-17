import { useMemo, useState } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import { Switch } from "@/components/ui/switch";
import {
  Plus,
  Search,
  Pencil,
  Trash2,
  MessageCircle,
  Filter,
  User,
  FolderKanban,
  Shield,
} from "lucide-react";
import { AgentFormDialog } from "./AgentFormDialog";
import { AgentTestChat } from "./AgentTestChat";
import { useToast } from "@/hooks/use-toast";
import { entityApi } from "@/lib/secureClient";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";

interface Agent {
  id: string;
  name: string;
  description: string | null;
  category: string;
  status: string;
  capabilities: string[];
  color: string | null;
  icon: string | null;
  prompt: string | null;
  icone_url: string | null;
  created_at: string;
  agent_type: string;
  created_by: string | null;
  project_id: string | null;
  creator?: { id: string; display_name: string | null; email: string | null } | null;
  project?: { id: string; name: string } | null;
}

type ScopeFilter = "admin" | "all" | "project";

export function AgentsManagement() {
  const [searchTerm, setSearchTerm] = useState("");
  const [scopeFilter, setScopeFilter] = useState<ScopeFilter>("admin");
  const [creatorFilter, setCreatorFilter] = useState<string>("all");
  const [projectFilter, setProjectFilter] = useState<string>("all");
  const [isDialogOpen, setIsDialogOpen] = useState(false);
  const [editingAgent, setEditingAgent] = useState<Agent | null>(null);
  const [isChatOpen, setIsChatOpen] = useState(false);
  const [chatAgent, setChatAgent] = useState<Agent | null>(null);
  const [deleteDialogOpen, setDeleteDialogOpen] = useState(false);
  const [agentToDelete, setAgentToDelete] = useState<Agent | null>(null);
  const { toast } = useToast();
  const queryClient = useQueryClient();

  const { data: agents, isLoading, error } = useQuery({
    queryKey: ["ai-center-agents"],
    queryFn: async () => {
      // Fetch agents directly so we get created_by/project_id (entityApi may not include them)
      const { data, error } = await supabase
        .from("agents")
        .select("id, name, description, category, status, capabilities, color, icon, prompt, icone_url, created_at, agent_type, created_by, project_id")
        .order("created_at", { ascending: false });

      if (error) throw new Error(error.message || "Failed to load agents");

      const list = (data || []) as Agent[];

      const creatorIds = Array.from(new Set(list.map(a => a.created_by).filter(Boolean) as string[]));
      const projectIds = Array.from(new Set(list.map(a => a.project_id).filter(Boolean) as string[]));

      const [profilesRes, projectsRes] = await Promise.all([
        creatorIds.length > 0
          ? supabase.from("profiles").select("id, display_name, email").in("id", creatorIds)
          : Promise.resolve({ data: [], error: null }),
        projectIds.length > 0
          ? supabase.from("projects").select("id, name").in("id", projectIds)
          : Promise.resolve({ data: [], error: null }),
      ]);

      const profileMap = new Map((profilesRes.data || []).map((p: any) => [p.id, p]));
      const projectMap = new Map((projectsRes.data || []).map((p: any) => [p.id, p]));

      return list.map(a => ({
        ...a,
        creator: a.created_by ? profileMap.get(a.created_by) || null : null,
        project: a.project_id ? projectMap.get(a.project_id) || null : null,
      }));
    },
  });

  const toggleStatusMutation = useMutation({
    mutationFn: async ({ id, newStatus }: { id: string; newStatus: string }) => {
      const { error } = await entityApi.agents.update(id, { status: newStatus });
      if (error) throw new Error(error.message || "Failed to update status");
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["ai-center-agents"] });
      toast({ title: "Status updated" });
    },
    onError: (err: any) => {
      toast({ title: "Error", description: err?.message || "Error", variant: "destructive" });
    },
  });

  const deleteAgentMutation = useMutation({
    mutationFn: async (id: string) => {
      const { error } = await entityApi.agents.delete(id);
      if (error) throw new Error(error.message || "Failed to delete agent");
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["ai-center-agents"] });
      setDeleteDialogOpen(false);
      setAgentToDelete(null);
      toast({ title: "Task deleted", description: "The task (agent) has been removed" });
    },
    onError: (err: any) => {
      setDeleteDialogOpen(false);
      setAgentToDelete(null);
      toast({ title: "Error", description: err.message || "Error deleting", variant: "destructive" });
    },
  });

  // Filter sources
  const creators = useMemo(() => {
    const map = new Map<string, { id: string; label: string }>();
    (agents || []).forEach(a => {
      if (a.creator) {
        map.set(a.creator.id, { id: a.creator.id, label: a.creator.display_name || a.creator.email || "Unknown" });
      }
    });
    return Array.from(map.values()).sort((a, b) => a.label.localeCompare(b.label));
  }, [agents]);

  const projects = useMemo(() => {
    const map = new Map<string, { id: string; label: string }>();
    (agents || []).forEach(a => {
      if (a.project) {
        map.set(a.project.id, { id: a.project.id, label: a.project.name });
      }
    });
    return Array.from(map.values()).sort((a, b) => a.label.localeCompare(b.label));
  }, [agents]);

  const filteredAgents = useMemo(() => {
    const list = agents || [];
    const q = searchTerm.trim().toLowerCase();

    return list.filter(a => {
      if (scopeFilter === "admin" && a.project_id) return false;
      if (scopeFilter === "project" && !a.project_id) return false;
      if (creatorFilter !== "all" && a.created_by !== creatorFilter) return false;
      if (projectFilter !== "all" && a.project_id !== projectFilter) return false;

      if (q && !(a.name.toLowerCase().includes(q) || a.category.toLowerCase().includes(q))) return false;

      return true;
    });
  }, [agents, searchTerm, scopeFilter, creatorFilter, projectFilter]);

  const handleToggleStatus = (agent: Agent) => {
    const newStatus = agent.status === "available" ? "disabled" : "available";
    toggleStatusMutation.mutate({ id: agent.id, newStatus });
  };

  const handleEdit = (agent: Agent) => {
    setEditingAgent(agent);
    setIsDialogOpen(true);
  };

  const handleDelete = (agent: Agent) => {
    setAgentToDelete(agent);
    setDeleteDialogOpen(true);
  };

  const confirmDelete = () => {
    if (agentToDelete) deleteAgentMutation.mutate(agentToDelete.id);
  };

  const handleCreateNew = () => {
    setEditingAgent(null);
    setIsDialogOpen(true);
  };

  const handleCloseDialog = () => {
    setIsDialogOpen(false);
    setEditingAgent(null);
  };

  const handleTestAgent = (agent: Agent) => {
    setChatAgent(agent);
    setIsChatOpen(true);
  };

  const handleCloseChatDialog = () => {
    setIsChatOpen(false);
    setChatAgent(null);
  };

  if (isLoading) return <div className="text-sm text-muted-foreground">Loading tasks...</div>;
  if (error) {
    return (
      <div className="space-y-3">
        <div className="text-sm text-destructive">Failed to load tasks.</div>
        <Button variant="outline" onClick={() => queryClient.invalidateQueries({ queryKey: ["ai-center-agents"] })}>
          Try again
        </Button>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {/* Header + create */}
      <div className="flex flex-col sm:flex-row justify-between gap-3">
        <div className="relative max-w-sm flex-1">
          <Search className="absolute left-3 top-1/2 transform -translate-y-1/2 text-muted-foreground w-4 h-4" />
          <Input
            placeholder="Search tasks..."
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
            className="pl-10"
          />
        </div>
        <Button onClick={handleCreateNew}>
          <Plus className="w-4 h-4 mr-2" />
          New Task
        </Button>
      </div>

      {/* Filters */}
      <div className="flex flex-wrap items-center gap-3 p-3 rounded-lg bg-muted/30 border border-border">
        <div className="flex items-center gap-2 text-xs text-muted-foreground">
          <Filter className="w-3.5 h-3.5" />
          Filters:
        </div>

        <Select value={scopeFilter} onValueChange={(v) => setScopeFilter(v as ScopeFilter)}>
          <SelectTrigger className="w-[180px] h-9">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="admin">
              <span className="flex items-center gap-2"><Shield className="w-3.5 h-3.5" /> Admin templates</span>
            </SelectItem>
            <SelectItem value="project">
              <span className="flex items-center gap-2"><FolderKanban className="w-3.5 h-3.5" /> Project-created</span>
            </SelectItem>
            <SelectItem value="all">All tasks</SelectItem>
          </SelectContent>
        </Select>

        <Select value={creatorFilter} onValueChange={setCreatorFilter}>
          <SelectTrigger className="w-[200px] h-9">
            <SelectValue placeholder="Creator" />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="all">All creators</SelectItem>
            {creators.map(c => (
              <SelectItem key={c.id} value={c.id}>{c.label}</SelectItem>
            ))}
          </SelectContent>
        </Select>

        <Select value={projectFilter} onValueChange={setProjectFilter}>
          <SelectTrigger className="w-[220px] h-9">
            <SelectValue placeholder="Project" />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="all">All projects</SelectItem>
            {projects.map(p => (
              <SelectItem key={p.id} value={p.id}>{p.label}</SelectItem>
            ))}
          </SelectContent>
        </Select>

        <div className="text-xs text-muted-foreground ml-auto">
          {filteredAgents.length} {filteredAgents.length === 1 ? "task" : "tasks"}
        </div>
      </div>

      {/* List */}
      <div className="grid gap-4">
        {filteredAgents.length === 0 && (
          <div className="text-center py-12 text-sm text-muted-foreground border border-dashed border-border rounded-lg">
            No tasks match these filters.
          </div>
        )}

        {filteredAgents.map((agent) => (
          <div key={agent.id} className="border rounded-lg p-4 space-y-4">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-3 min-w-0">
                <div className="w-10 h-10 rounded-full flex items-center justify-center overflow-hidden bg-primary text-primary-foreground shrink-0">
                  {agent.icone_url ? (
                    <img src={agent.icone_url} alt={agent.name} className="w-full h-full object-cover" loading="lazy" />
                  ) : (
                    <span className="font-medium">{agent.name.charAt(0).toUpperCase()}</span>
                  )}
                </div>
                <div className="min-w-0">
                  <h3 className="font-semibold truncate">{agent.name}</h3>
                  <div className="flex items-center gap-2 flex-wrap mt-0.5">
                    <span className="text-sm text-muted-foreground">{agent.category}</span>
                    {!agent.project_id ? (
                      <Badge variant="outline" className="text-xs">
                        <Shield className="w-3 h-3 mr-1" /> Admin
                      </Badge>
                    ) : (
                      <Badge variant="outline" className="text-xs">
                        <FolderKanban className="w-3 h-3 mr-1" />
                        {agent.project?.name || "Project"}
                      </Badge>
                    )}
                  </div>
                </div>
              </div>
              <div className="flex items-center gap-2">
                <Badge variant={agent.status === "available" ? "default" : "secondary"}>
                  {agent.status === "available" ? "Active" : "Inactive"}
                </Badge>
                <Switch
                  checked={agent.status === "available"}
                  onCheckedChange={() => handleToggleStatus(agent)}
                />
              </div>
            </div>

            {agent.description && <p className="text-sm text-muted-foreground">{agent.description}</p>}

            {agent.capabilities && agent.capabilities.length > 0 && (
              <div className="flex flex-wrap gap-1">
                {agent.capabilities.map((cap, i) => (
                  <Badge key={i} variant="outline" className="text-xs">{cap}</Badge>
                ))}
              </div>
            )}

            <div className="flex items-center justify-between">
              <span className="flex items-center gap-1.5 text-xs text-muted-foreground">
                <User className="w-3 h-3" />
                {agent.creator?.display_name || agent.creator?.email || "Admin / System"}
              </span>
              <div className="flex gap-2">
                <Button variant="outline" size="sm" onClick={() => handleTestAgent(agent)}>
                  <MessageCircle className="w-3 h-3 mr-1" />
                  Test Chat
                </Button>
                <Button variant="outline" size="sm" onClick={() => handleEdit(agent)}>
                  <Pencil className="w-3 h-3 mr-1" />
                  Edit
                </Button>
                <Button variant="destructive" size="sm" onClick={() => handleDelete(agent)}>
                  <Trash2 className="w-3 h-3 mr-1" />
                  Delete
                </Button>
              </div>
            </div>
          </div>
        ))}
      </div>

      <AgentFormDialog isOpen={isDialogOpen} onClose={handleCloseDialog} agent={editingAgent} />

      {chatAgent && (
        <AgentTestChat agent={chatAgent} isOpen={isChatOpen} onClose={handleCloseChatDialog} />
      )}

      <AlertDialog open={deleteDialogOpen} onOpenChange={setDeleteDialogOpen}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Confirm deletion</AlertDialogTitle>
            <AlertDialogDescription>
              Delete the task "{agentToDelete?.name}"? This action cannot be undone.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancel</AlertDialogCancel>
            <AlertDialogAction
              onClick={confirmDelete}
              className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
            >
              Delete
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}
