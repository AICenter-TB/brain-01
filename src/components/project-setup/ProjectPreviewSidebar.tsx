import { useState, useEffect } from "react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { ScrollArea } from "@/components/ui/scroll-area";
import { Separator } from "@/components/ui/separator";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { useNewProjectSetupStore } from "@/lib/stores/newProjectSetupStore";
import { supabase } from "@/integrations/supabase/client";
import {
  Building2, FileText, Layers, Package, Bot, Users, FolderOpen, Sparkles, Network, CalendarClock
} from "lucide-react";
import GanttChart from "./GanttChart";

const ProjectPreviewSidebar = () => {
  const store = useNewProjectSetupStore();
  const [methodologyNames, setMethodologyNames] = useState<Record<string, string>>({});

  const selectedSimilar = store.similarProjects.filter(p => p.selected);
  const taskCount = store.projectTasks.length;
  const plusTasks = store.projectTasks.filter(t => t.isPlus);

  // Fetch methodology names for display
  useEffect(() => {
    if (store.selectedMethodologyIds.length === 0) {
      setMethodologyNames({});
      return;
    }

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

  return (
    <Card className="border border-border/60 bg-card/80 backdrop-blur-sm sticky top-6">
      <CardHeader className="pb-3">
        <div className="flex items-center justify-between">
          <CardTitle className="text-base flex items-center gap-2">
            <Sparkles className="w-4 h-4 text-primary" />
            Preview Project
          </CardTitle>
          {/* Network badge - shows count of bakers from similar projects */}
          {selectedSimilar.length > 0 && (
            <Badge variant="secondary" className="text-[10px] h-5 gap-1">
              <Network className="w-3 h-3" />
              Network ({selectedSimilar.length})
            </Badge>
          )}
        </div>
      </CardHeader>
      <CardContent className="p-0">
        <ScrollArea className="max-h-[calc(100vh-200px)]">
          <div className="px-4 pb-4 space-y-4">
            {/* Identity */}
            <div className="space-y-2">
              {store.projectName ? (
                <h3 className="font-semibold text-foreground text-sm">{store.projectName}</h3>
              ) : (
                <p className="text-xs text-muted-foreground italic">No project name yet</p>
              )}

              {store.clientName && (
                <div className="flex items-center gap-1.5 text-xs text-muted-foreground">
                  <Building2 className="w-3 h-3" />
                  {store.clientName}
                </div>
              )}

              {store.sectorName && (
                <Badge variant="secondary" className="text-[10px] h-5">
                  {store.sectorName}
                </Badge>
              )}
            </div>

            {/* Methodologies */}
            {store.selectedMethodologyIds.length > 0 && (
              <>
                <Separator />
                <div>
                  <p className="text-[11px] font-medium text-muted-foreground uppercase tracking-wider mb-2 flex items-center gap-1.5">
                    <Layers className="w-3 h-3" />
                    Methodologies ({store.selectedMethodologyIds.length})
                  </p>
                  <div className="flex flex-wrap gap-1">
                    {store.selectedMethodologyIds.map(id => (
                      <Badge key={id} variant="outline" className="text-[10px] h-5">
                        {methodologyNames[id] || 'Loading...'}
                      </Badge>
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
                  <p className="text-[11px] font-medium text-muted-foreground uppercase tracking-wider mb-2 flex items-center gap-1.5">
                    <Package className="w-3 h-3" />
                    Deliverables ({store.projectDeliverables.length})
                  </p>
                  <div className="space-y-1">
                    {store.projectDeliverables.map(d => (
                      <div key={d.id} className="flex items-center gap-1.5">
                        <div
                          className="w-2 h-2 rounded-full shrink-0"
                          style={{ backgroundColor: d.color || 'hsl(var(--primary))' }}
                        />
                        <span className="text-xs text-foreground truncate">{d.name}</span>
                      </div>
                    ))}
                  </div>
                </div>
              </>
            )}

            {/* Tasks */}
            {taskCount > 0 && (
              <>
                <Separator />
                <div>
                  <p className="text-[11px] font-medium text-muted-foreground uppercase tracking-wider mb-1 flex items-center gap-1.5">
                    <Bot className="w-3 h-3" />
                    Tasks ({taskCount})
                  </p>
                  {plusTasks.length > 0 && (
                    <p className="text-[10px] text-muted-foreground">
                      Including {plusTasks.length} Tasks Plus
                    </p>
                  )}
                </div>
              </>
            )}

            {/* Documents */}
            {store.uploadedDocuments.length > 0 && (
              <>
                <Separator />
                <div>
                  <p className="text-[11px] font-medium text-muted-foreground uppercase tracking-wider mb-1 flex items-center gap-1.5">
                    <FolderOpen className="w-3 h-3" />
                    Documents ({store.uploadedDocuments.length})
                  </p>
                  <div className="space-y-0.5">
                    {store.uploadedDocuments.map(doc => (
                      <p key={doc.id} className="text-[10px] text-muted-foreground truncate">
                        {doc.name}
                      </p>
                    ))}
                  </div>
                </div>
              </>
            )}

            {/* Team */}
            {store.teamMembers.length > 0 && (
              <>
                <Separator />
                <div>
                  <p className="text-[11px] font-medium text-muted-foreground uppercase tracking-wider mb-2 flex items-center gap-1.5">
                    <Users className="w-3 h-3" />
                    Team ({store.teamMembers.length})
                  </p>
                  <div className="flex flex-wrap gap-1">
                    {store.teamMembers.map(m => (
                      <Avatar key={m.id} className="h-7 w-7 border border-border" title={`${m.name} — ${m.role}`}>
                        <AvatarImage src={m.avatarUrl || undefined} />
                        <AvatarFallback className="text-[9px] font-bold bg-muted text-muted-foreground">
                          {m.name.split(" ").map(n => n[0]).join("").toUpperCase().slice(0, 2)}
                        </AvatarFallback>
                      </Avatar>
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
                  <p className="text-[11px] font-medium text-muted-foreground uppercase tracking-wider mb-1 flex items-center gap-1.5">
                    <FileText className="w-3 h-3" />
                    Similar Projects ({selectedSimilar.length})
                  </p>
                  <div className="space-y-0.5">
                    {selectedSimilar.map(p => (
                      <p key={p.id} className="text-[10px] text-muted-foreground truncate">
                        {p.name}
                      </p>
                    ))}
                  </div>
                </div>
              </>
            )}

            {/* Gantt Timeline */}
            {store.projectTasks.some(t => t.startDate && t.endDate) && (
              <>
                <Separator />
                <div>
                  <p className="text-[11px] font-medium text-muted-foreground uppercase tracking-wider mb-2 flex items-center gap-1.5">
                    <CalendarClock className="w-3 h-3" />
                    Timeline
                  </p>
                  <div className="rounded-lg border border-border overflow-hidden">
                    <GanttChart
                      deliverables={store.projectDeliverables}
                      tasks={store.projectTasks}
                      teamMembers={store.teamMembers}
                    />
                  </div>
                </div>
              </>
            )}
          </div>
        </ScrollArea>
      </CardContent>
    </Card>
  );
};

export default ProjectPreviewSidebar;
