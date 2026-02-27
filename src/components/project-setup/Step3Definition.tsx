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
  FileText, FolderOpen, Calendar, Network, BarChart3, Download, Loader2, ArrowLeft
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
  projectTasks: Array<{ id: string; deliverableId: string; assigneeIds: string[]; startDate: string | null; endDate: string | null }>;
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
  const unassigned = store.projectTasks.filter(t => t.assigneeIds.length === 0);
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
  onPrevious?: () => void;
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

const Step3Definition = ({ onStartProject, isSubmitting, onPrevious }: Step3DefinitionProps) => {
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
      const pageHeight = doc.internal.pageSize.getHeight();
      const margin = 18;
      const contentWidth = pageWidth - margin * 2;
      let y = 0;

      const s = sanitizeForPdf;

      // Colors (RGB)
      const PRIMARY = [79, 70, 229] as const;     // Indigo
      const PRIMARY_LIGHT = [238, 235, 255] as const;
      const DARK = [30, 30, 46] as const;
      const GRAY = [107, 114, 128] as const;
      const WHITE = [255, 255, 255] as const;
      const SUCCESS = [16, 185, 129] as const;
      const WARNING_COLOR = [245, 158, 11] as const;
      const ERROR_COLOR = [239, 68, 68] as const;

      const addFooter = () => {
        doc.setFontSize(8);
        doc.setTextColor(...GRAY);
        doc.text(`Generated by Brain - ${new Date().toLocaleDateString('en-US', { year: 'numeric', month: 'long', day: 'numeric' })}`, margin, pageHeight - 10);
        const pageNum = `${doc.getNumberOfPages()}`;
        doc.text(pageNum, pageWidth - margin - doc.getTextWidth(pageNum), pageHeight - 10);
      };

      const checkPage = (needed: number) => {
        if (y + needed > pageHeight - 20) {
          addFooter();
          doc.addPage();
          y = 20;
        }
      };

      const drawSectionHeader = (title: string, icon?: string) => {
        checkPage(16);
        // Colored bar
        doc.setFillColor(...PRIMARY);
        doc.roundedRect(margin, y - 1, 3, 8, 1.5, 1.5, 'F');
        doc.setFontSize(13);
        doc.setFont('helvetica', 'bold');
        doc.setTextColor(...DARK);
        doc.text(s(title), margin + 7, y + 5);
        y += 12;
      };

      // === COVER / HEADER ===
      // Top accent bar
      doc.setFillColor(...PRIMARY);
      doc.rect(0, 0, pageWidth, 45, 'F');

      // Title
      doc.setFontSize(26);
      doc.setFont('helvetica', 'bold');
      doc.setTextColor(...WHITE);
      doc.text(s(store.projectName || 'Project Summary'), margin, 22);

      // Subtitle
      doc.setFontSize(11);
      doc.setFont('helvetica', 'normal');
      doc.setTextColor(220, 220, 255);
      const subtitle = `${s(store.clientName || 'No Client')} | ${s(store.sectorName || 'No Sector')}`;
      doc.text(subtitle, margin, 32);

      // Date badge
      doc.setFontSize(9);
      const dateStr = new Date().toLocaleDateString('en-US', { year: 'numeric', month: 'long', day: 'numeric' });
      doc.text(dateStr, pageWidth - margin - doc.getTextWidth(dateStr), 32);

      y = 55;

      // === IDENTITY CARD ===
      doc.setFillColor(248, 248, 252);
      doc.roundedRect(margin, y, contentWidth, 28, 3, 3, 'F');
      doc.setDrawColor(230, 230, 240);
      doc.roundedRect(margin, y, contentWidth, 28, 3, 3, 'S');

      doc.setFontSize(9);
      doc.setFont('helvetica', 'bold');
      doc.setTextColor(...GRAY);
      doc.text('CLIENT', margin + 6, y + 8);
      doc.text('SECTOR', margin + 60, y + 8);
      doc.text('STATUS', margin + 120, y + 8);

      doc.setFontSize(11);
      doc.setFont('helvetica', 'normal');
      doc.setTextColor(...DARK);
      doc.text(s(store.clientName || '-'), margin + 6, y + 18);
      doc.text(s(store.sectorName || '-'), margin + 60, y + 18);

      // Status badge
      const statusText = (store.status || 'draft').toUpperCase();
      const badgeColor = store.status === 'active' ? SUCCESS : WARNING_COLOR;
      const badgeX = margin + 120;
      const badgeW = doc.getTextWidth(statusText) + 8;
      doc.setFillColor(badgeColor[0], badgeColor[1], badgeColor[2]);
      doc.roundedRect(badgeX - 2, y + 11, badgeW, 7, 2, 2, 'F');
      doc.setFontSize(8);
      doc.setFont('helvetica', 'bold');
      doc.setTextColor(...WHITE);
      doc.text(statusText, badgeX + 2, y + 16.5);

      y += 36;

      // === DESCRIPTION ===
      if (store.description) {
        drawSectionHeader('Project Description');
        doc.setFontSize(10);
        doc.setFont('helvetica', 'normal');
        doc.setTextColor(...DARK);
        const descLines = doc.splitTextToSize(s(store.description), contentWidth);
        descLines.forEach((line: string) => {
          checkPage(6);
          doc.text(line, margin, y); y += 5;
        });
        y += 6;
      }

      // === DOCUMENTS ===
      if (store.uploadedDocuments.length > 0) {
        drawSectionHeader('Uploaded Documents');
        doc.setFontSize(10);
        doc.setFont('helvetica', 'normal');
        store.uploadedDocuments.forEach(d => {
          checkPage(8);
          doc.setFillColor(248, 248, 252);
          doc.roundedRect(margin, y - 3, contentWidth, 7, 1.5, 1.5, 'F');
          doc.setTextColor(...DARK);
          doc.text(`  ${s(d.name)}`, margin + 2, y + 1);
          y += 8;
        });
        y += 4;
      }

      // === METHODOLOGIES ===
      if (store.selectedMethodologyIds.length > 0) {
        drawSectionHeader('Methodologies');
        let methX = margin;
        store.selectedMethodologyIds.forEach(id => {
          checkPage(10);
          const name = s(methodologyNames[id] || id);
          const badgeW = doc.getTextWidth(name) + 10;
          if (methX + badgeW > pageWidth - margin) {
            methX = margin;
            y += 10;
          }
          doc.setFillColor(...PRIMARY_LIGHT);
          doc.roundedRect(methX, y - 3, badgeW, 8, 3, 3, 'F');
          doc.setFontSize(9);
          doc.setFont('helvetica', 'bold');
          doc.setTextColor(...PRIMARY);
          doc.text(name, methX + 5, y + 2.5);
          methX += badgeW + 4;
        });
        y += 12;
      }

      // === DELIVERABLES & TASKS ===
      if (store.projectDeliverables.length > 0) {
        drawSectionHeader('Deliverables & Tasks');

        tasksByDeliverable.forEach(group => {
          if (group.tasks.length === 0 && group.plusTasks.length === 0) return;
          checkPage(14);

          // Deliverable header with color dot
          const color = group.deliverable.color || '#6366f1';
          const r = parseInt(color.slice(1, 3), 16);
          const g = parseInt(color.slice(3, 5), 16);
          const b = parseInt(color.slice(5, 7), 16);

          doc.setFillColor(r, g, b);
          doc.circle(margin + 3, y + 1.5, 2, 'F');
          doc.setFontSize(11);
          doc.setFont('helvetica', 'bold');
          doc.setTextColor(...DARK);
          doc.text(s(group.deliverable.name), margin + 8, y + 3);
          y += 8;

          doc.setFontSize(9);
          doc.setFont('helvetica', 'normal');
          group.tasks.forEach((t, idx) => {
            checkPage(7);
            // Alternating row bg
            if (idx % 2 === 0) {
              doc.setFillColor(250, 250, 252);
              doc.rect(margin + 6, y - 3, contentWidth - 6, 6, 'F');
            }
            doc.setTextColor(...DARK);
            doc.text(`${s(t.name)}`, margin + 10, y);

            // Date range if available
            if (t.startDate && t.endDate) {
              const dateRange = `${new Date(t.startDate).toLocaleDateString('pt-BR', { day: '2-digit', month: '2-digit' })} - ${new Date(t.endDate).toLocaleDateString('pt-BR', { day: '2-digit', month: '2-digit' })}`;
              doc.setTextColor(...GRAY);
              doc.setFontSize(8);
              const drWidth = doc.getTextWidth(dateRange);
              doc.text(dateRange, pageWidth - margin - drWidth, y);
              doc.setFontSize(9);
            }
            y += 6;
          });

          // Plus tasks
          group.plusTasks.forEach(t => {
            checkPage(7);
            doc.setTextColor(...PRIMARY);
            doc.setFont('helvetica', 'italic');
            doc.text(`+ ${s(t.name)}`, margin + 10, y);
            y += 6;
          });
          doc.setFont('helvetica', 'normal');
          y += 3;
        });
        y += 3;
      }

      // === TEAM MEMBERS ===
      if (store.teamMembers.length > 0) {
        drawSectionHeader(`Team Members (${store.teamMembers.length})`);

        // Table header
        checkPage(12);
        doc.setFillColor(...PRIMARY);
        doc.roundedRect(margin, y - 3, contentWidth, 8, 2, 2, 'F');
        doc.setFontSize(9);
        doc.setFont('helvetica', 'bold');
        doc.setTextColor(...WHITE);
        doc.text('Name', margin + 4, y + 2);
        doc.text('Email', margin + 55, y + 2);
        doc.text('Role', margin + 120, y + 2);
        y += 9;

        doc.setFont('helvetica', 'normal');
        store.teamMembers.forEach((m, idx) => {
          checkPage(8);
          if (idx % 2 === 0) {
            doc.setFillColor(248, 248, 252);
            doc.rect(margin, y - 3.5, contentWidth, 7, 'F');
          }
          doc.setTextColor(...DARK);
          doc.setFontSize(9);
          doc.text(s(m.name), margin + 4, y);
          doc.setTextColor(...GRAY);
          doc.text(s(m.email), margin + 55, y);
          
          // Role badge
          const roleText = s(m.role);
          const roleBadgeW = doc.getTextWidth(roleText) + 6;
          const isPM = m.role.includes('Manager') || m.role.includes('PO');
          const fillC = isPM ? PRIMARY_LIGHT : [240, 240, 240] as const;
          doc.setFillColor(fillC[0], fillC[1], fillC[2]);
          doc.roundedRect(margin + 119, y - 3, roleBadgeW, 6, 1.5, 1.5, 'F');
          const textC = isPM ? PRIMARY : GRAY;
          doc.setTextColor(textC[0], textC[1], textC[2]);
          doc.setFontSize(8);
          doc.text(roleText, margin + 122, y);
          doc.setFontSize(9);
          y += 7;
        });
        y += 5;
      }

      // === WARNINGS ===
      if (warnings.length > 0) {
        drawSectionHeader('Setup Warnings');
        warnings.forEach(w => {
          checkPage(9);
          const isErr = w.severity === 'error';
          const color = isErr ? ERROR_COLOR : WARNING_COLOR;
          doc.setFillColor(color[0], color[1], color[2], 0.1);
          doc.setFillColor(isErr ? 254 : 255, isErr ? 242 : 251, isErr ? 242 : 235);
          doc.roundedRect(margin, y - 3, contentWidth, 7, 1.5, 1.5, 'F');
          doc.setFontSize(9);
          doc.setFont('helvetica', 'bold');
          doc.setTextColor(color[0], color[1], color[2]);
          const prefix = isErr ? 'ERROR' : 'WARNING';
          doc.text(prefix, margin + 3, y + 1);
          doc.setFont('helvetica', 'normal');
          doc.setTextColor(...DARK);
          doc.text(s(w.message), margin + 3 + doc.getTextWidth(prefix) + 4, y + 1);
          y += 9;
        });
      }

      // Footer on last page
      addFooter();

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

      {onPrevious && (
        <div className="flex justify-center">
          <Button variant="outline" onClick={onPrevious} className="gap-2">
            <ArrowLeft className="w-4 h-4" />
            Return to edit
          </Button>
        </div>
      )}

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
