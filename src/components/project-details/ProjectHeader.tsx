import { useState, useRef, useEffect, useCallback } from "react";
import { useNavigate } from "react-router-dom";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Progress } from "@/components/ui/progress";
import { Input } from "@/components/ui/input";
import { Separator } from "@/components/ui/separator";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";
import { cn } from "@/lib/utils";
import { secureClient } from "@/lib/secureClient";
import { useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import {
  Eye, Play, Plus, Layers, Calendar, Pencil, Check, X,
  KanbanSquare, Presentation, Brain, Loader2, ChevronDown, ChevronUp, FileDown, MessageCircle
} from "lucide-react";
import { FormattedText } from "@/components/FormattedText";
import { Sheet, SheetContent, SheetHeader, SheetTitle, SheetTrigger } from "@/components/ui/sheet";
import type { ProjectDetails, ProjectMethodology } from "@/hooks/useProjectDetails";
import { generateProjectReport } from "@/lib/utils/projectReportGenerator";
import { ProjectChat } from "@/components/pm-dashboard/ProjectChat";

interface ProjectHeaderProps {
  project: ProjectDetails;
  overallProgress: number;
  deliveryDate: Date | null;
  isReadOnly: boolean;
  canExecuteTasks?: boolean;
  onAddDeliverable?: () => void;
}

const STATUS_MAP: Record<string, { label: string; className: string }> = {
  draft: { label: "Draft", className: "bg-muted text-muted-foreground border-border" },
  active: { label: "Active", className: "bg-blue-100 text-blue-700 border-blue-200 dark:bg-blue-900/40 dark:text-blue-300 dark:border-blue-800" },
  in_progress: { label: "In Progress", className: "bg-amber-100 text-amber-700 border-amber-200 dark:bg-amber-900/40 dark:text-amber-300 dark:border-amber-800" },
  completed: { label: "Completed", className: "bg-green-100 text-green-700 border-green-200 dark:bg-green-900/40 dark:text-green-300 dark:border-green-800" },
  cancelled: { label: "Cancelled", className: "bg-red-100 text-red-700 border-red-200 dark:bg-red-900/40 dark:text-red-300 dark:border-red-800" },
};

export function ProjectHeader({ project, overallProgress, deliveryDate, isReadOnly, canExecuteTasks = true, onAddDeliverable }: ProjectHeaderProps) {
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const [isEditingTitle, setIsEditingTitle] = useState(false);
  const [editedTitle, setEditedTitle] = useState(project.nome);
  const [isSaving, setIsSaving] = useState(false);
  const [isDescExpanded, setIsDescExpanded] = useState(false);
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (isEditingTitle && inputRef.current) {
      inputRef.current.focus();
      inputRef.current.select();
    }
  }, [isEditingTitle]);

  useEffect(() => {
    setEditedTitle(project.nome);
  }, [project.nome]);

  const handleSaveTitle = async () => {
    const trimmed = editedTitle.trim();
    if (!trimmed) {
      toast.error("Project name cannot be empty");
      return;
    }
    if (trimmed === project.nome) {
      setIsEditingTitle(false);
      return;
    }

    setIsSaving(true);
    try {
      const { error } = await secureClient
        .from("projects")
        .eq("id", project.id)
        .update({ nome: trimmed });

      if (error) throw error;

      toast.success("Project name updated");
      queryClient.invalidateQueries({ queryKey: ["project-details", project.id] });
      setIsEditingTitle(false);
    } catch {
      toast.error("Failed to update project name");
    } finally {
      setIsSaving(false);
    }
  };

  const handleKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === "Enter") handleSaveTitle();
    if (e.key === "Escape") {
      setEditedTitle(project.nome);
      setIsEditingTitle(false);
    }
  };

  const statusInfo = STATUS_MAP[project.status] || STATUS_MAP.active;
  const methodologies = project.methodologies || [];
  const parsedMethodologies = methodologies
    .map((m: ProjectMethodology) => m.methodologies)
    .filter(Boolean);

  return (
    <div className="rounded-2xl border border-border bg-card shadow-sm overflow-hidden">
      {/* Top accent bar */}
      <div className="h-1.5 bg-gradient-to-r from-primary via-primary/70 to-accent" />

      <div className="p-6 space-y-5">
        {/* Row 1: Title + Status + Actions */}
        <div className="flex flex-col gap-4 md:flex-row md:items-start md:justify-between">
          <div className="space-y-2 flex-1 min-w-0">
            {/* Title */}
            <div className="flex items-center gap-2">
              <div className="flex items-center gap-2 group">
                <h1 className="text-2xl md:text-3xl font-bold text-foreground tracking-tight truncate max-w-[500px]" title={project.nome}>{project.nome}</h1>
              </div>
              <Badge className={`${statusInfo.className} border text-xs font-medium px-2.5 py-0.5 shrink-0`}>
                {statusInfo.label}
              </Badge>
            </div>

            {/* Client */}
            {project.cliente && (
              <p className="text-sm text-muted-foreground font-medium">{project.cliente}</p>
            )}

            {/* Description */}
            {project.descricao && (
              <div>
                {isDescExpanded ? (
                  <div className="max-w-2xl">
                    <FormattedText text={project.descricao} className="text-sm text-muted-foreground leading-relaxed [&_p]:mb-0.5 [&_strong]:text-foreground" />
                  </div>
                ) : (
                  <div className="max-w-2xl max-h-[3.6em] overflow-hidden">
                    <p className="text-sm text-muted-foreground leading-[1.2em] line-clamp-3">
                      {project.descricao.replace(/[*#_`~>\-\[\]()]/g, '').replace(/\n+/g, ' ').trim()}
                    </p>
                  </div>
                )}
                <button
                  onClick={() => setIsDescExpanded(!isDescExpanded)}
                  className="text-xs text-primary hover:text-primary/80 font-medium mt-1 flex items-center gap-0.5 transition-colors"
                >
                  {isDescExpanded ? (
                    <>View less <ChevronUp className="h-3 w-3" /></>
                  ) : (
                    <>View more <ChevronDown className="h-3 w-3" /></>
                  )}
                </button>
              </div>
            )}
          </div>

          {/* Action buttons */}
          <div className="flex flex-wrap items-center gap-2 shrink-0">
            <Button onClick={() => generateProjectReport(project)}
              variant="outline" size="sm" className="gap-2 h-9">
              <FileDown className="h-4 w-4" /> Report
            </Button>
            <Sheet>
              <SheetTrigger asChild>
                <Button variant="outline" size="sm" className="gap-2 h-9">
                  <MessageCircle className="h-4 w-4" /> Chat Brain
                </Button>
              </SheetTrigger>
              <SheetContent side="right" className="w-full sm:w-[700px] md:w-[55vw] lg:w-[55vw] xl:w-[50vw] !max-w-none p-0 flex flex-col">
                <SheetHeader className="px-5 py-3 border-b border-border bg-muted/30">
                  <SheetTitle className="flex items-center gap-2.5">
                    <div className="w-9 h-9 rounded-xl bg-primary/10 flex items-center justify-center">
                      <Brain className="h-5 w-5 text-primary" />
                    </div>
                    <div className="space-y-0">
                      <p className="text-base font-bold leading-tight">Chat Brain</p>
                      <p className="text-[11px] text-muted-foreground font-normal leading-tight">AI Assistant for this project</p>
                    </div>
                  </SheetTitle>
                </SheetHeader>
                <div className="flex-1 min-h-0 p-4">
                  <ProjectChat projectData={project} />
                </div>
              </SheetContent>
            </Sheet>
            <Button onClick={() => window.open(`/projects/${project.id}/preview`, "_blank")}
              variant="outline" size="sm" className="gap-2 h-9">
              <Eye className="h-4 w-4" /> Preview Project
            </Button>
            <Tooltip>
              <TooltipTrigger asChild>
                <Button variant="default" size="sm" className={cn("gap-2 h-9", !canExecuteTasks && "opacity-50 cursor-not-allowed")}
                  disabled={!canExecuteTasks}
                  onClick={() => {
                    const el = document.getElementById("run-project-section");
                    el?.scrollIntoView({ behavior: "smooth" });
                  }}>
                  <Play className="h-4 w-4" /> Run your project now
                </Button>
              </TooltipTrigger>
              {!canExecuteTasks && (
                <TooltipContent>You don't have permission to execute tasks</TooltipContent>
              )}
            </Tooltip>
          </div>
        </div>

        <Separator />

        {/* Row 2: Info Cards */}
        <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
          {/* Methodology */}
          <div className="rounded-xl border border-border bg-muted/30 p-3 space-y-1.5">
            <div className="flex items-center justify-between">
              <p className="text-[11px] text-muted-foreground uppercase tracking-wider font-medium">
                {parsedMethodologies.length > 1 ? "Methodologies" : "Methodology"}
              </p>
              {parsedMethodologies.length === 0 && !isReadOnly && (
                <Button variant="ghost" size="sm" className="h-6 text-[10px] px-2 gap-1 text-primary">
                  <Plus className="h-3 w-3" /> Add
                </Button>
              )}
            </div>
            {parsedMethodologies.length === 0 ? (
              <div className="flex items-center gap-2">
                <Layers className="h-4 w-4 text-primary" />
                <span className="text-sm font-semibold text-foreground">—</span>
              </div>
            ) : (
              <div className="flex flex-wrap items-center gap-1.5">
                {parsedMethodologies.map((m, idx) => (
                  <div key={idx} className="flex items-center gap-1.5 bg-background rounded-md px-2 py-1 border border-border">
                    {m.icon_url ? (
                      <img src={m.icon_url} alt="" className="w-4 h-4 object-contain" />
                    ) : (
                      <Layers className="h-3.5 w-3.5 text-primary" />
                    )}
                    <span className="text-xs font-semibold text-foreground">{m.name}</span>
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* Progress */}
          <div className="rounded-xl border border-border bg-muted/30 p-3 space-y-2">
            <p className="text-[11px] text-muted-foreground uppercase tracking-wider font-medium">Progress</p>
            <div className="flex items-center gap-3">
              <span className="text-2xl font-bold text-foreground">{overallProgress}%</span>
              <Progress value={overallProgress} className="h-2 flex-1" />
            </div>
          </div>

          {/* Delivery Date */}
          <InfoCard
            icon={<Calendar className="h-4 w-4 text-primary" />}
            label="Delivery Date"
            value={deliveryDate
              ? deliveryDate.toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" })
              : "Not defined"
            }
          />

          {/* Team */}
          <div className="rounded-xl border border-border bg-muted/30 p-3 space-y-2">
            <p className="text-[11px] text-muted-foreground uppercase tracking-wider font-medium">Team</p>
            <div className="flex items-center gap-2">
              <div className="flex -space-x-2">
                {project.team_members.slice(0, 4).map((m) => (
                  <Avatar key={m.id} className="h-7 w-7 border-2 border-background">
                    <AvatarImage src={m.foto_perfil || undefined} alt={m.nome} />
                    <AvatarFallback className="text-[9px] bg-primary/10 text-primary">
                      {m.nome?.split(" ").map(n => n[0]).join("").slice(0, 2).toUpperCase()}
                    </AvatarFallback>
                  </Avatar>
                ))}
                {project.team_members.length > 4 && (
                  <Avatar className="h-7 w-7 border-2 border-background">
                    <AvatarFallback className="text-[9px] bg-muted text-muted-foreground">
                      +{project.team_members.length - 4}
                    </AvatarFallback>
                  </Avatar>
                )}
              </div>
              <span className="text-xs text-muted-foreground">{project.team_members.length} members</span>
            </div>
          </div>
        </div>

        {/* Row 3: Quick nav & secondary actions */}
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-1.5">
            <Button onClick={() => navigate(`/projects/${project.id}/kanban`)} variant="outline" size="sm" className="gap-1.5 h-8 text-xs relative">
              <KanbanSquare className="h-3.5 w-3.5" /> Kanban
              <Badge className="absolute -top-2 -right-2 text-[8px] px-1 py-0 leading-tight bg-primary text-primary-foreground animate-pulse">Beta</Badge>
            </Button>
            <Button onClick={() => navigate(`/projects/${project.id}/slides`)} variant="outline" size="sm" className="gap-1.5 h-8 text-xs relative">
              <Presentation className="h-3.5 w-3.5" /> Slides
              <Badge className="absolute -top-2 -right-2 text-[8px] px-1 py-0 leading-tight bg-primary text-primary-foreground animate-pulse">Beta</Badge>
            </Button>
            <Button onClick={() => navigate(`/projects/${project.id}/mindmap`)} variant="outline" size="sm" className="gap-1.5 h-8 text-xs relative">
              <Brain className="h-3.5 w-3.5" /> Mind Map
              <Badge className="absolute -top-2 -right-2 text-[8px] px-1 py-0 leading-tight bg-primary text-primary-foreground animate-pulse">Beta</Badge>
            </Button>
          </div>

          <div className="flex items-center gap-1.5">
            {!isReadOnly && (
              <>
                <Button variant="outline" size="sm" className="gap-1.5 h-8 text-xs" onClick={onAddDeliverable}>
                  <Plus className="h-3.5 w-3.5" /> Add Deliverable
                </Button>
                {parsedMethodologies.length === 0 && (
                  <Button variant="outline" size="sm" className="gap-1.5 h-8 text-xs">
                    <Plus className="h-3.5 w-3.5" /> Add Methodology
                  </Button>
                )}
              </>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}

function InfoCard({ icon, iconUrl, label, value, action }: {
  icon: React.ReactNode; iconUrl?: string | null; label: string; value: string; action?: React.ReactNode;
}) {
  return (
    <div className="rounded-xl border border-border bg-muted/30 p-3 space-y-1.5">
      <div className="flex items-center justify-between">
        <p className="text-[11px] text-muted-foreground uppercase tracking-wider font-medium">{label}</p>
        {action}
      </div>
      <div className="flex items-center gap-2">
        {iconUrl ? <img src={iconUrl} alt="" className="w-5 h-5" /> : icon}
        <span className="text-sm font-semibold text-foreground truncate">{value}</span>
      </div>
    </div>
  );
}
