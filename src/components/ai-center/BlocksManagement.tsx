import { useMemo, useState } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import { Plus, Search, Pencil, Trash2, Filter, User, FolderKanban, Shield } from "lucide-react";
import { useToast } from "@/hooks/use-toast";
import { useSecureAuth } from "@/hooks/useSecureAuth";
import { BlockFormDialog } from "./BlockFormDialog";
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

interface Block {
  id: string;
  name: string;
  description: string | null;
  order_index: number | null;
  estimated_duration: string | null;
  status: string;
  created_at: string;
  created_by: string | null;
  project_id: string | null;
  creator?: { id: string; display_name: string | null; email: string | null } | null;
  project?: { id: string; name: string } | null;
}

type ScopeFilter = "admin" | "all" | "project";

export function BlocksManagement() {
  const { user } = useSecureAuth();
  const [searchTerm, setSearchTerm] = useState("");
  const [scopeFilter, setScopeFilter] = useState<ScopeFilter>("admin");
  const [creatorFilter, setCreatorFilter] = useState<string>("all");
  const [projectFilter, setProjectFilter] = useState<string>("all");
  const [isDialogOpen, setIsDialogOpen] = useState(false);
  const [editingBlock, setEditingBlock] = useState<Block | null>(null);
  const [blockToDelete, setBlockToDelete] = useState<Block | null>(null);
  const { toast } = useToast();
  const queryClient = useQueryClient();

  // Fetch blocks (stages) with creator + project context
  const { data: blocks, isLoading } = useQuery({
    queryKey: ["ai-center-blocks"],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("stages")
        .select("id, name, description, order_index, estimated_duration, status, created_at, created_by, project_id")
        .order("created_at", { ascending: false });

      if (error) throw error;

      const list = (data || []) as Block[];

      // Hydrate creator + project
      const creatorIds = Array.from(new Set(list.map(b => b.created_by).filter(Boolean) as string[]));
      const projectIds = Array.from(new Set(list.map(b => b.project_id).filter(Boolean) as string[]));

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

      return list.map(b => ({
        ...b,
        creator: b.created_by ? profileMap.get(b.created_by) || null : null,
        project: b.project_id ? projectMap.get(b.project_id) || null : null,
      }));
    },
  });

  // Available filter options
  const creators = useMemo(() => {
    const map = new Map<string, { id: string; label: string }>();
    (blocks || []).forEach(b => {
      if (b.creator) {
        map.set(b.creator.id, { id: b.creator.id, label: b.creator.display_name || b.creator.email || "Unknown" });
      }
    });
    return Array.from(map.values()).sort((a, b) => a.label.localeCompare(b.label));
  }, [blocks]);

  const projects = useMemo(() => {
    const map = new Map<string, { id: string; label: string }>();
    (blocks || []).forEach(b => {
      if (b.project) {
        map.set(b.project.id, { id: b.project.id, label: b.project.name });
      }
    });
    return Array.from(map.values()).sort((a, b) => a.label.localeCompare(b.label));
  }, [blocks]);

  // Filtered list
  const filtered = useMemo(() => {
    const list = blocks || [];
    const q = searchTerm.trim().toLowerCase();

    return list.filter(b => {
      // Scope: admin = no project_id, project = has project_id, all = both
      if (scopeFilter === "admin" && b.project_id) return false;
      if (scopeFilter === "project" && !b.project_id) return false;

      if (creatorFilter !== "all" && b.created_by !== creatorFilter) return false;
      if (projectFilter !== "all" && b.project_id !== projectFilter) return false;

      if (q && !b.name.toLowerCase().includes(q)) return false;

      return true;
    });
  }, [blocks, searchTerm, scopeFilter, creatorFilter, projectFilter]);

  const deleteMutation = useMutation({
    mutationFn: async (id: string) => {
      const { error } = await supabase.from("stages").delete().eq("id", id);
      if (error) throw error;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["ai-center-blocks"] });
      setBlockToDelete(null);
      toast({ title: "Block deleted" });
    },
    onError: (err: any) => {
      toast({ title: "Error", description: err?.message || "Failed to delete", variant: "destructive" });
    },
  });

  const handleEdit = (b: Block) => {
    setEditingBlock(b);
    setIsDialogOpen(true);
  };

  const handleCreateNew = () => {
    setEditingBlock(null);
    setIsDialogOpen(true);
  };

  const handleCloseDialog = () => {
    setIsDialogOpen(false);
    setEditingBlock(null);
  };

  if (isLoading) {
    return <div className="text-sm text-muted-foreground">Loading blocks...</div>;
  }

  return (
    <div className="space-y-6">
      {/* Header + create */}
      <div className="flex flex-col sm:flex-row justify-between gap-3">
        <div className="relative max-w-sm flex-1">
          <Search className="absolute left-3 top-1/2 transform -translate-y-1/2 text-muted-foreground w-4 h-4" />
          <Input
            placeholder="Search blocks..."
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
            className="pl-10"
          />
        </div>
        <Button onClick={handleCreateNew}>
          <Plus className="w-4 h-4 mr-2" />
          New Block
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
            <SelectItem value="all">All blocks</SelectItem>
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
          {filtered.length} {filtered.length === 1 ? "block" : "blocks"}
        </div>
      </div>

      {/* List */}
      <div className="grid gap-3">
        {filtered.length === 0 && (
          <div className="text-center py-12 text-sm text-muted-foreground border border-dashed border-border rounded-lg">
            No blocks match these filters.
          </div>
        )}

        {filtered.map(block => (
          <div key={block.id} className="border border-border rounded-lg p-4 space-y-3 bg-card">
            <div className="flex items-start justify-between gap-3">
              <div className="flex-1 min-w-0">
                <div className="flex items-center gap-2 flex-wrap mb-1">
                  <h3 className="font-semibold truncate">{block.name}</h3>
                  <Badge
                    variant="secondary"
                    className={block.status === "active" ? "bg-emerald-500/15 text-emerald-700 dark:text-emerald-400 border-emerald-500/30" : "bg-muted text-muted-foreground"}
                  >
                    {block.status}
                  </Badge>
                  {!block.project_id ? (
                    <Badge variant="outline" className="text-xs">
                      <Shield className="w-3 h-3 mr-1" /> Admin
                    </Badge>
                  ) : (
                    <Badge variant="outline" className="text-xs">
                      <FolderKanban className="w-3 h-3 mr-1" />
                      {block.project?.name || "Project"}
                    </Badge>
                  )}
                </div>

                {block.description && (
                  <p className="text-sm text-muted-foreground line-clamp-2">{block.description}</p>
                )}

                <div className="flex items-center gap-4 mt-2 text-xs text-muted-foreground">
                  <span className="flex items-center gap-1.5">
                    <User className="w-3 h-3" />
                    {block.creator?.display_name || block.creator?.email || "Admin / System"}
                  </span>
                  {block.estimated_duration && (
                    <span>Duration: {block.estimated_duration}</span>
                  )}
                </div>
              </div>

              <div className="flex gap-1.5 shrink-0">
                <Button variant="outline" size="sm" onClick={() => handleEdit(block)}>
                  <Pencil className="w-3 h-3 mr-1" />
                  Edit
                </Button>
                <Button
                  variant="outline"
                  size="sm"
                  onClick={() => setBlockToDelete(block)}
                  className="text-destructive hover:text-destructive"
                >
                  <Trash2 className="w-3 h-3 mr-1" />
                  Delete
                </Button>
              </div>
            </div>
          </div>
        ))}
      </div>

      <BlockFormDialog
        isOpen={isDialogOpen}
        onClose={handleCloseDialog}
        block={editingBlock}
      />

      <AlertDialog open={!!blockToDelete} onOpenChange={(open) => !open && setBlockToDelete(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Delete this block?</AlertDialogTitle>
            <AlertDialogDescription>
              You are about to delete the block "{blockToDelete?.name}". This action cannot be undone.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancel</AlertDialogCancel>
            <AlertDialogAction
              onClick={() => blockToDelete && deleteMutation.mutate(blockToDelete.id)}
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
