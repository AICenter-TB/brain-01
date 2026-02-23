import { useState, useEffect, useCallback } from "react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Separator } from "@/components/ui/separator";
import { useNewProjectSetupStore } from "@/lib/stores/newProjectSetupStore";
import { supabase } from "@/integrations/supabase/client";
import GanttChart from "./GanttChart";
import { jsPDF } from "jspdf";
import {
  CheckCircle, AlertTriangle, Rocket, Building2, Layers, Package, Bot, Users,
  FileText, FolderOpen, Calendar, Network, BarChart3, Download, Loader2
} from "lucide-react";
import { cn } from "@/lib/utils";

interface Warning {
  message: string;
  severity: 'error' | 'warning';
}

function getProjectSetupWarnings(store: {
  clientId: string | null;
  projectName: string;
  sectorId: string | null;
  selectedMethodologyIds: string[];
  projectDeliverables: Array<{ id: string; name: string; color?: string }>;
  projectTasks: Array<{ id: string; deliverableId: string; assigneeId: string | null; startDate: string | null; endDate: string | null }>;
  teamMembers: Array<{ id: string; role: string }>;
}): Warning[] {
  const warnings: Warning[] = [];

  if (!store.clientId) warnings.push({ message: "No client selected", severity: 'error' });
  if (!store.projectName.trim()) warnings.push({ message: "Project name is empty", severity: 'error' });
  if (!store.sectorId) warnings.push({ message: "No sector selected", severity: 'error' });
  if (store.selectedMethodologyIds.length === 0) warnings.push({ message: "No methodology selected", severity: 'warning' });
  if (store.projectDeliverables.length === 0) warnings.push({ message: "No deliverables selected", severity: 'warning' });
  if (store.projectTasks.length === 0) warnings.push({ message: "No tasks selected", severity: 'warning' });

  // Check deliverables without tasks
  store.projectDeliverables.forEach(d => {
    const hasTasks = store.projectTasks.some(t => t.deliverableId === d.id);
    if (!hasTasks) {
      warnings.push({ message: `Deliverable "${d.name}" has no tasks`, severity: 'warning' });
    }
  });

  // Check for tasks without assignee
  const unassigned = store.projectTasks.filter(t => !t.assigneeId);
  if (unassigned.length > 0) {
    warnings.push({ message: `${unassigned.length} task(s) without assignee`, severity: 'warning' });
  }

  // Check for tasks without dates
  const noDates = store.projectTasks.filter(t => !t.startDate || !t.endDate);
  if (noDates.length > 0) {
    warnings.push({ message: `${noDates.length} task(s) without schedule dates`, severity: 'warning' });
  }

  // Check for invalid date ranges
  store.projectTasks.forEach(t => {
    if (t.startDate && t.endDate && new Date(t.endDate) < new Date(t.startDate)) {
      warnings.push({ message: `Task has end date before start date`, severity: 'error' });
    }
  });

  // Check PM/PO
  const hasPMPO = store.teamMembers.some(m => m.role === 'Project Manager / PO');
  if (!hasPMPO && store.teamMembers.length > 0) {
    warnings.push({ message: "No Project Manager / PO assigned", severity: 'warning' });
  }

  return warnings;
}

interface Step3DefinitionProps {
  onStartProject: () => void;
  isSubmitting: boolean;
}

// Sanitize text for PDF (Helvetica doesn't support special chars)
function sanitizeForPdf(text: string): string {
  return text
    .replace(/[\u2018\u2019]/g, "'")
    .replace(/[\u201C\u201D]/g, '"')
    .replace(/\u2013/g, '-')
    .replace(/\u2014/g, '--')
    .replace(/\u2026/g, '...')
    .replace(/\u00A0/g, ' ')
    .replace(/[^\x00-\x7F]/g, (ch) => {
      // Keep common Latin chars
      const map: Record<string, string> = {
        'á': 'a', 'à': 'a', 'ã': 'a', 'â': 'a', 'é': 'e', 'ê': 'e', 'í': 'i',
        'ó': 'o', 'ô': 'o', 'õ': 'o', 'ú': 'u', 'ü': 'u', 'ç': 'c',
        'Á': 'A', 'À': 'A', 'Ã': 'A', 'Â': 'A', 'É': 'E', 'Ê': 'E', 'Í': 'I',
        'Ó': 'O', 'Ô': 'O', 'Õ': 'O', 'Ú': 'U', 'Ü': 'U', 'Ç': 'C',
      };
      return map[ch] || '?';
    });
}

const Step3Definition = ({ onStartProject, isSubmitting }: Step3DefinitionProps) => {
  const store = useNewProjectSetupStore();
  const warnings = getProjectSetupWarnings(store);
  const errors = warnings.filter(w => w.severity === 'error');
  const canStart = errors.length === 0;

  const selectedSimilar = store.similarProjects.filter(p => p.selected);

  // Fetch methodology names
  const [methodologyNames, setMethodologyNames] = useState<Record<string, string>>({});
  useEffect(() => {
    if (store.selectedMethodologyIds.length === 0) return;
    const fetchNames = async () => {
      const { data } = await supabase
        .from('methodologies')
        .select('id, name')
        .in('id', store.selectedMethodologyIds);
      if (data) {
        const map: Record<string, string> = {};
        data.forEach(m => { map[m.id] = m.name; });
        setMethodologyNames(map);
      }
    };
    fetchNames();
  }, [store.selectedMethodologyIds]);

  // Compute completion date
  const allEndDates = store.projectTasks
    .filter(t => t.endDate)
    .map(t => new Date(t.endDate!).getTime());
  const projectCompletionDate = allEndDates.length > 0 ? new Date(Math.max(...allEndDates)) : null;

  // Group tasks by deliverable for display
  const tasksByDeliverable = store.projectDeliverables.map(d => ({
    deliverable: d,
    tasks: store.projectTasks.filter(t => t.deliverableId === d.id && !t.isPlus),
    plusTasks: store.projectTasks.filter(t => t.deliverableId === d.id && t.isPlus),
  }));

  const [isExportingPdf, setIsExportingPdf] = useState(false);

  const handleExportPdf = useCallback(async () => {
    setIsExportingPdf(true);
    try {
      const doc = new jsPDF({ orientation: 'portrait', unit: 'mm', format: 'a4' });
      const pageWidth = doc.internal.pageSize.getWidth();
      const margin = 20;
      const contentWidth = pageWidth - margin * 2;
      let y = 20;

      const checkPage = (needed: number) => {
        if (y + needed > 270) {
          doc.addPage();
          y = 20;
        }
      };

      const s = sanitizeForPdf;

      // Title
      doc.setFontSize(22);
      doc.setFont('helvetica', 'bold');
      doc.text(s(store.projectName || 'Project Summary'), margin, y);
      y += 10;

      doc.setFontSize(10);
      doc.setFont('helvetica', 'normal');
      doc.setTextColor(120);
      doc.text(`Generated on ${new Date().toLocaleDateString('en-US', { year: 'numeric', month: 'long', day: 'numeric' })}`, margin, y);
      doc.setTextColor(0);
      y += 10;

      // Line separator
      doc.setDrawColor(200);
      doc.line(margin, y, pageWidth - margin, y);
      y += 8;

      // Identity
      doc.setFontSize(14);
      doc.setFont('helvetica', 'bold');
      doc.text('Project Identity', margin, y);
      y += 7;
      doc.setFontSize(10);
      doc.setFont('helvetica', 'normal');
      doc.text(`Client: ${s(store.clientName || '-')}`, margin, y); y += 5;
      doc.text(`Sector: ${s(store.sectorName || '-')}`, margin, y); y += 5;
      doc.text(`Status: ${store.status}`, margin, y); y += 8;

      // Description
      if (store.description) {
        checkPage(30);
        doc.setFontSize(14);
        doc.setFont('helvetica', 'bold');
        doc.text('Description', margin, y); y += 7;
        doc.setFontSize(10);
        doc.setFont('helvetica', 'normal');
        const descLines = doc.splitTextToSize(s(store.description), contentWidth);
        descLines.forEach((line: string) => {
          checkPage(6);
          doc.text(line, margin, y); y += 5;
        });
        y += 5;
      }

      // Documents
      if (store.uploadedDocuments.length > 0) {
        checkPage(20);
        doc.setFontSize(14);
        doc.setFont('helvetica', 'bold');
        doc.text('Uploaded Documents', margin, y); y += 7;
        doc.setFontSize(10);
        doc.setFont('helvetica', 'normal');
        store.uploadedDocuments.forEach(d => {
          checkPage(6);
          doc.text(`- ${s(d.name)}`, margin, y); y += 5;
        });
        y += 5;
      }

      // Methodologies
      if (store.selectedMethodologyIds.length > 0) {
        checkPage(20);
        doc.setFontSize(14);
        doc.setFont('helvetica', 'bold');
        doc.text('Methodologies', margin, y); y += 7;
        doc.setFontSize(10);
        doc.setFont('helvetica', 'normal');
        store.selectedMethodologyIds.forEach(id => {
          checkPage(6);
          doc.text(`- ${s(methodologyNames[id] || id)}`, margin, y); y += 5;
        });
        y += 5;
      }

      // Deliverables & Tasks
      if (store.projectDeliverables.length > 0) {
        checkPage(20);
        doc.setFontSize(14);
        doc.setFont('helvetica', 'bold');
        doc.text('Deliverables & Tasks', margin, y); y += 7;

        tasksByDeliverable.forEach(group => {
          if (group.tasks.length === 0 && group.plusTasks.length === 0) return;
          checkPage(12);
          doc.setFontSize(11);
          doc.setFont('helvetica', 'bold');
          doc.text(s(group.deliverable.name), margin, y); y += 6;

          doc.setFontSize(10);
          doc.setFont('helvetica', 'normal');
          group.tasks.forEach(t => {
            checkPage(6);
            doc.text(`  - ${s(t.name)}`, margin, y); y += 5;
          });
          group.plusTasks.forEach(t => {
            checkPage(6);
            doc.text(`  + [Plus] ${s(t.name)}`, margin, y); y += 5;
          });
          y += 3;
        });
        y += 3;
      }

      // Team Members
      if (store.teamMembers.length > 0) {
        checkPage(20);
        doc.setFontSize(14);
        doc.setFont('helvetica', 'bold');
        doc.text(`Team Members (${store.teamMembers.length})`, margin, y); y += 7;

        // Table header
        doc.setFontSize(9);
        doc.setFont('helvetica', 'bold');
        doc.setFillColor(240, 240, 240);
        doc.rect(margin, y - 4, contentWidth, 7, 'F');
        doc.text('Name', margin + 2, y);
        doc.text('Email', margin + 55, y);
        doc.text('Role', margin + 120, y);
        y += 6;

        doc.setFont('helvetica', 'normal');
        store.teamMembers.forEach(m => {
          checkPage(6);
          doc.text(s(m.name), margin + 2, y);
          doc.text(s(m.email), margin + 55, y);
          doc.text(s(m.role), margin + 120, y);
          y += 5;
        });
        y += 5;
      }

      // Warnings
      if (warnings.length > 0) {
        checkPage(20);
        doc.setFontSize(14);
        doc.setFont('helvetica', 'bold');
        doc.text('Setup Warnings', margin, y); y += 7;
        doc.setFontSize(10);
        doc.setFont('helvetica', 'normal');
        warnings.forEach(w => {
          checkPage(6);
          const prefix = w.severity === 'error' ? '[ERROR]' : '[WARNING]';
          doc.text(`${prefix} ${s(w.message)}`, margin, y); y += 5;
        });
      }

      // Save
      const fileName = `${(store.projectName || 'project').replace(/[^a-zA-Z0-9]/g, '_')}_summary.pdf`;
      doc.save(fileName);
    } catch (err) {
      console.error('Error exporting PDF:', err);
    } finally {
      setIsExportingPdf(false);
    }
  }, [store, methodologyNames, tasksByDeliverable, warnings]);

  return (
    <div className="max-w-4xl mx-auto space-y-6">
      {/* Status Banner */}
      <Card className={cn(
        "border-2",
        canStart
          ? "border-emerald-500/30 bg-emerald-500/5"
          : "border-amber-500/30 bg-amber-500/5"
      )}>
        <CardContent className="py-6 text-center">
          {canStart ? (
            <>
              <CheckCircle className="w-12 h-12 text-emerald-500 mx-auto mb-3" />
              <h2 className="text-xl font-bold text-foreground mb-1">
                Congratulations!
              </h2>
              <p className="text-sm text-muted-foreground">
                Your Project is almost ready to launch.
              </p>
              <p className="text-xs text-muted-foreground mt-1">
                Review your setup, resolve any warnings, and confirm it's good to go.
              </p>
            </>
          ) : (
            <>
              <AlertTriangle className="w-12 h-12 text-amber-500 mx-auto mb-3" />
              <h2 className="text-xl font-bold text-foreground mb-1">
                Almost there! Fix the issues below
              </h2>
              <div className="mt-3 space-y-1.5 max-w-md mx-auto">
                {warnings.map((w, i) => (
                  <div
                    key={i}
                    className={cn(
                      "flex items-center gap-2 text-sm px-3 py-1.5 rounded-lg",
                      w.severity === 'error'
                        ? "bg-destructive/10 text-destructive"
                        : "bg-amber-500/10 text-amber-600 dark:text-amber-400"
                    )}
                  >
                    <AlertTriangle className="w-3.5 h-3.5 shrink-0" />
                    {w.message}
                  </div>
                ))}
              </div>
            </>
          )}
        </CardContent>
      </Card>

      {/* Full Preview */}
      <Card>
        <CardHeader>
          <CardTitle className="text-lg flex items-center gap-2">
            <FileText className="w-5 h-5 text-primary" />
            Preview Project
          </CardTitle>
        </CardHeader>
        <CardContent className="space-y-5">
          {/* Identity */}
          <div className="space-y-2">
            <p className="text-xs font-medium text-muted-foreground uppercase tracking-wider">Project</p>
            <h3 className="text-lg font-bold text-foreground">{store.projectName || "—"}</h3>

            <div className="flex flex-wrap gap-4 text-sm">
              <div>
                <p className="text-xs text-muted-foreground">Client</p>
                <p className="font-medium text-foreground flex items-center gap-1">
                  <Building2 className="w-3.5 h-3.5" /> {store.clientName || "—"}
                </p>
              </div>
              <div>
                <p className="text-xs text-muted-foreground">Sector / Industry</p>
                <p className="font-medium text-foreground">{store.sectorName || "—"}</p>
              </div>
            </div>
          </div>

          {/* Description */}
          {store.description && (
            <>
              <Separator />
              <div>
                <p className="text-xs font-medium text-muted-foreground uppercase tracking-wider mb-2">Project Description</p>
                <p className="text-sm text-muted-foreground whitespace-pre-wrap leading-relaxed">
                  {store.description}
                </p>
              </div>
            </>
          )}

          {/* Upload Documents */}
          {store.uploadedDocuments.length > 0 && (
            <>
              <Separator />
              <div>
                <p className="text-xs font-medium text-muted-foreground uppercase tracking-wider mb-2 flex items-center gap-1">
                  <FolderOpen className="w-3 h-3" /> Upload Documents
                </p>
                <div className="space-y-1.5">
                  {store.uploadedDocuments.map(doc => (
                    <div key={doc.id} className="flex items-center justify-between bg-muted/50 rounded-lg px-3 py-2 text-sm">
                      <div className="flex items-center gap-2">
                        <FileText className="w-4 h-4 text-muted-foreground" />
                        <span className="text-foreground">{doc.name}</span>
                      </div>
                      <div className="flex items-center gap-3 text-xs text-muted-foreground">
                        <span>{new Date(doc.uploadedAt).toLocaleDateString('pt-BR')}</span>
                        <Badge variant="outline" className="text-[10px] h-5">
                          {doc.fileType?.toUpperCase() || 'FILE'}
                        </Badge>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            </>
          )}

          {/* Methodology */}
          {store.selectedMethodologyIds.length > 0 && (
            <>
              <Separator />
              <div>
                <p className="text-xs font-medium text-muted-foreground uppercase tracking-wider mb-2 flex items-center gap-1">
                  <Layers className="w-3 h-3" /> Methodology
                </p>
                <div className="flex flex-wrap gap-2">
                  {store.selectedMethodologyIds.map(id => (
                    <span key={id} className="text-sm font-semibold text-primary flex items-center gap-1">
                      <Layers className="w-4 h-4" />
                      {methodologyNames[id] || 'Loading...'}
                    </span>
                  ))}
                </div>
              </div>
            </>
          )}

          {/* Deliverables */}
          {store.projectDeliverables.length > 0 && (
            <>
              <Separator />
              <div>
                <p className="text-xs font-medium text-muted-foreground uppercase tracking-wider mb-2 flex items-center gap-1">
                  <Package className="w-3 h-3" /> Deliverables
                </p>
                <div className="space-y-1">
                  {store.projectDeliverables.map(d => (
                    <div key={d.id} className="flex items-center gap-2">
                      <div
                        className="w-2.5 h-2.5 rounded-full shrink-0"
                        style={{ backgroundColor: d.color || 'hsl(var(--primary))' }}
                      />
                      <span className="text-sm font-medium text-foreground">{d.name}</span>
                    </div>
                  ))}
                </div>
              </div>
            </>
          )}

          {/* Tasks grouped by Deliverable */}
          {tasksByDeliverable.some(g => g.tasks.length > 0) && (
            <>
              <Separator />
              <div>
                <p className="text-xs font-medium text-muted-foreground uppercase tracking-wider mb-2 flex items-center gap-1">
                  <Bot className="w-3 h-3" /> Tasks
                </p>
                <div className="space-y-2">
                  {tasksByDeliverable.map(group => {
                    if (group.tasks.length === 0 && group.plusTasks.length === 0) return null;
                    return (
                      <div key={group.deliverable.id}>
                        <p className="text-xs font-semibold text-foreground mb-1 flex items-center gap-1">
                          <div
                            className="w-2 h-2 rounded-full shrink-0"
                            style={{ backgroundColor: group.deliverable.color || 'hsl(var(--primary))' }}
                          />
                          {group.deliverable.name}
                        </p>
                        <div className="ml-4 space-y-0.5">
                          {group.tasks.map(t => (
                            <p key={t.id} className="text-sm text-muted-foreground">{t.name}</p>
                          ))}
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            </>
          )}

          {/* Tasks Plus */}
          {tasksByDeliverable.some(g => g.plusTasks.length > 0) && (
            <>
              <Separator />
              <div>
                <p className="text-xs font-medium text-muted-foreground uppercase tracking-wider mb-2">
                  Tasks Plus
                </p>
                <div className="space-y-0.5">
                  {tasksByDeliverable.flatMap(g => g.plusTasks).map(t => (
                    <p key={t.id} className="text-sm text-muted-foreground">• {t.name}</p>
                  ))}
                </div>
              </div>
            </>
          )}

          {/* Similar Projects */}
          {selectedSimilar.length > 0 && (
            <>
              <Separator />
              <div>
                <p className="text-xs font-medium text-muted-foreground uppercase tracking-wider mb-2">
                  Similar Projects
                </p>
                <div className="space-y-1">
                  {selectedSimilar.map(p => (
                    <div key={p.id}>
                      <p className="text-sm font-medium text-foreground">• {p.name}</p>
                      {p.description && (
                        <p className="text-xs text-muted-foreground ml-3">{p.description}</p>
                      )}
                    </div>
                  ))}
                </div>
              </div>
            </>
          )}

          {/* Team Members */}
          {store.teamMembers.length > 0 && (
            <>
              <Separator />
              <div>
                <p className="text-xs font-medium text-muted-foreground uppercase tracking-wider mb-3 flex items-center gap-1">
                  <Users className="w-3 h-3" /> Team Members ({store.teamMembers.length})
                </p>
                {/* Table */}
                <div className="hidden md:block">
                  <div className="bg-muted/50 rounded-lg p-3 grid grid-cols-12 gap-4 text-xs font-medium text-muted-foreground border border-border">
                    <div className="col-span-4">Name</div>
                    <div className="col-span-4">E-mail</div>
                    <div className="col-span-4">Role</div>
                  </div>
                  <div className="space-y-1 mt-1">
                    {store.teamMembers.map(m => (
                      <div key={m.id} className="bg-card border border-border rounded-lg p-3 grid grid-cols-12 gap-4 items-center text-sm">
                        <div className="col-span-4 font-medium text-foreground truncate">{m.name}</div>
                        <div className="col-span-4 text-muted-foreground truncate">{m.email}</div>
                        <div className="col-span-4">
                          <Badge variant="secondary" className="text-xs">{m.role}</Badge>
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
                {/* Mobile cards */}
                <div className="md:hidden space-y-2">
                  {store.teamMembers.map(m => (
                    <div key={m.id} className="bg-card border border-border rounded-lg p-3 space-y-1">
                      <p className="font-medium text-foreground text-sm">{m.name}</p>
                      <p className="text-xs text-muted-foreground">{m.email}</p>
                      <Badge variant="secondary" className="text-xs">{m.role}</Badge>
                    </div>
                  ))}
                </div>
              </div>
            </>
          )}
        </CardContent>
      </Card>

      {/* Cronograma */}
      {store.projectDeliverables.length > 0 && store.projectTasks.some(t => t.startDate && t.endDate) && (
        <Card>
          <CardHeader className="pb-4">
            <CardTitle className="text-lg flex items-center gap-2">
              <BarChart3 className="w-5 h-5 text-primary" />
              Cronograma Project Framework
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

            {/* Stages legend */}
            {store.projectDeliverables.length > 0 && (
              <div className="mt-4 flex items-center gap-1">
                <Calendar className="w-4 h-4 text-muted-foreground mr-1" />
                <span className="text-xs font-medium text-muted-foreground mr-2">Stages project</span>
                <div className="flex flex-wrap gap-3">
                  {store.projectDeliverables.map(d => {
                    const dTasks = store.projectTasks.filter(t => t.deliverableId === d.id);
                    const starts = dTasks.filter(t => t.startDate).map(t => new Date(t.startDate!));
                    const ends = dTasks.filter(t => t.endDate).map(t => new Date(t.endDate!));
                    const minStart = starts.length > 0 ? new Date(Math.min(...starts.map(d => d.getTime()))) : null;
                    const maxEnd = ends.length > 0 ? new Date(Math.max(...ends.map(d => d.getTime()))) : null;

                    return (
                      <span key={d.id} className="flex items-center gap-1 text-[11px] text-muted-foreground">
                        <div
                          className="w-2 h-2 rounded-full"
                          style={{ backgroundColor: d.color || 'hsl(var(--primary))' }}
                        />
                        {d.name}
                        {minStart && maxEnd && (
                          <span>
                            : {minStart.toLocaleDateString('pt-BR', { day: '2-digit', month: '2-digit' })} a {maxEnd.toLocaleDateString('pt-BR', { day: '2-digit', month: '2-digit' })}
                          </span>
                        )}
                      </span>
                    );
                  })}
                </div>
              </div>
            )}

            {/* Completion date */}
            {projectCompletionDate && (
              <p className="mt-3 text-sm text-muted-foreground">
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

      {/* Network People Projects */}
      {selectedSimilar.length > 0 && (
        <Card>
          <CardHeader className="pb-4">
            <CardTitle className="text-lg flex items-center gap-2">
              <Network className="w-5 h-5 text-primary" />
              Network People Projects
            </CardTitle>
            <p className="text-sm text-muted-foreground">
              List of bakers involved in similar projects
            </p>
          </CardHeader>
          <CardContent>
            <p className="text-sm text-muted-foreground flex items-center gap-1 mb-3">
              <Users className="w-4 h-4" />
              Network ({selectedSimilar.length})
            </p>
            <div className="text-center py-4 text-xs text-muted-foreground italic">
              Network people will be loaded from similar projects data
            </div>
          </CardContent>
        </Card>
      )}

      {/* Action Buttons */}
      <div className="flex flex-col sm:flex-row items-center justify-center gap-3 pt-2 pb-4">
        <Button
          variant="outline"
          size="lg"
          onClick={handleExportPdf}
          disabled={isExportingPdf}
          className="h-14 px-8 text-base font-semibold gap-2 w-full max-w-md sm:w-auto"
        >
          {isExportingPdf ? (
            <>
              <Loader2 className="w-5 h-5 animate-spin" />
              Exporting...
            </>
          ) : (
            <>
              <Download className="w-5 h-5" />
              Export PDF
            </>
          )}
        </Button>
        <Button
          size="lg"
          disabled={!canStart || isSubmitting}
          onClick={onStartProject}
          className="px-12 h-14 text-base font-semibold gap-2 w-full max-w-md sm:w-auto"
        >
          {isSubmitting ? (
            <>
              <div className="w-5 h-5 border-2 border-current border-t-transparent rounded-full animate-spin" />
              Creating Project...
            </>
          ) : (
            <>
              Start Project
              <Rocket className="w-5 h-5" />
            </>
          )}
        </Button>
      </div>
    </div>
  );
};

export default Step3Definition;
