import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Separator } from "@/components/ui/separator";
import { useNewProjectSetupStore } from "@/lib/stores/newProjectSetupStore";
import {
  CheckCircle, AlertTriangle, Rocket, Building2, Layers, Package, Bot, Users, FileText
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
  projectTasks: Array<{ id: string; deliverableId: string; isPlus: boolean }>;
  teamMembers: Array<{ id: string }>;
  similarProjects: Array<{ id: string; selected: boolean }>;
  uploadedDocuments: Array<{ id: string; name: string }>;
  clientName: string | null;
  sectorName: string | null;
  description: string;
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

  return warnings;
}

interface Step3DefinitionProps {
  onStartProject: () => void;
  isSubmitting: boolean;
}

const Step3Definition = ({ onStartProject, isSubmitting }: Step3DefinitionProps) => {
  const store = useNewProjectSetupStore();
  const warnings = getProjectSetupWarnings(store);
  const errors = warnings.filter(w => w.severity === 'error');
  const canStart = errors.length === 0;

  const selectedSimilar = store.similarProjects.filter(p => p.selected);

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
                Congratulations! Your Project is almost ready to launch
              </h2>
              <p className="text-sm text-muted-foreground">
                Review the summary below and click Start Project to begin.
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

      {/* Preview */}
      <Card>
        <CardHeader>
          <CardTitle className="text-lg">Project Summary</CardTitle>
        </CardHeader>
        <CardContent className="space-y-4">
          {/* Identity */}
          <div className="space-y-1">
            <h3 className="font-semibold text-foreground">{store.projectName || "—"}</h3>
            <div className="flex flex-wrap gap-2 text-sm text-muted-foreground">
              {store.clientName && (
                <span className="flex items-center gap-1">
                  <Building2 className="w-3.5 h-3.5" /> {store.clientName}
                </span>
              )}
              {store.sectorName && (
                <Badge variant="secondary" className="text-xs">{store.sectorName}</Badge>
              )}
            </div>
            {store.description && (
              <p className="text-sm text-muted-foreground mt-2 whitespace-pre-wrap">
                {store.description}
              </p>
            )}
          </div>

          <Separator />

          {/* Structure */}
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <div>
              <p className="text-xs font-medium text-muted-foreground uppercase tracking-wider mb-1 flex items-center gap-1">
                <Layers className="w-3 h-3" /> Methodologies
              </p>
              <p className="text-lg font-bold text-foreground">{store.selectedMethodologyIds.length}</p>
            </div>
            <div>
              <p className="text-xs font-medium text-muted-foreground uppercase tracking-wider mb-1 flex items-center gap-1">
                <Package className="w-3 h-3" /> Deliverables
              </p>
              <p className="text-lg font-bold text-foreground">{store.projectDeliverables.length}</p>
            </div>
            <div>
              <p className="text-xs font-medium text-muted-foreground uppercase tracking-wider mb-1 flex items-center gap-1">
                <Bot className="w-3 h-3" /> Tasks
              </p>
              <p className="text-lg font-bold text-foreground">{store.projectTasks.length}</p>
            </div>
          </div>

          {/* Deliverables list */}
          {store.projectDeliverables.length > 0 && (
            <>
              <Separator />
              <div>
                <p className="text-xs font-medium text-muted-foreground uppercase tracking-wider mb-2">
                  Deliverables & Tasks
                </p>
                <div className="space-y-2">
                  {store.projectDeliverables.map(d => {
                    const tasks = store.projectTasks.filter(t => t.deliverableId === d.id);
                    return (
                      <div key={d.id} className="flex items-start gap-2">
                        <div
                          className="w-2.5 h-2.5 rounded-full mt-1.5 shrink-0"
                          style={{ backgroundColor: d.color || 'hsl(var(--primary))' }}
                        />
                        <div>
                          <p className="text-sm font-medium text-foreground">{d.name}</p>
                          <p className="text-xs text-muted-foreground">
                            {tasks.length} task{tasks.length !== 1 ? 's' : ''}
                          </p>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            </>
          )}

          {/* Team */}
          {store.teamMembers.length > 0 && (
            <>
              <Separator />
              <div>
                <p className="text-xs font-medium text-muted-foreground uppercase tracking-wider mb-2 flex items-center gap-1">
                  <Users className="w-3 h-3" /> Team ({store.teamMembers.length})
                </p>
                <div className="space-y-1">
                  {store.teamMembers.map(m => (
                    <p key={m.id} className="text-sm text-foreground">
                      {m.name} — <span className="text-muted-foreground">{m.role}</span>
                    </p>
                  ))}
                </div>
              </div>
            </>
          )}

          {/* Documents */}
          {store.uploadedDocuments.length > 0 && (
            <>
              <Separator />
              <div>
                <p className="text-xs font-medium text-muted-foreground uppercase tracking-wider mb-2 flex items-center gap-1">
                  <FileText className="w-3 h-3" /> Documents ({store.uploadedDocuments.length})
                </p>
                <div className="space-y-1">
                  {store.uploadedDocuments.map(doc => (
                    <p key={doc.id} className="text-sm text-muted-foreground">{doc.name}</p>
                  ))}
                </div>
              </div>
            </>
          )}
        </CardContent>
      </Card>

      {/* Start Project Button */}
      <div className="flex justify-center pt-2">
        <Button
          size="lg"
          disabled={!canStart || isSubmitting}
          onClick={onStartProject}
          className="px-8 h-12 text-base font-semibold gap-2"
        >
          {isSubmitting ? (
            <>
              <div className="w-4 h-4 border-2 border-current border-t-transparent rounded-full animate-spin" />
              Creating Project...
            </>
          ) : (
            <>
              <Rocket className="w-5 h-5" />
              Start Project
            </>
          )}
        </Button>
      </div>
    </div>
  );
};

export default Step3Definition;
