import { useState, useRef } from "react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";

import { useNewProjectSetupStore } from "@/lib/stores/newProjectSetupStore";
import { useClients } from "@/hooks/useClients";
import { useSectors } from "@/hooks/useSectors";
import { clientService } from "@/lib/services/clientService";
import {
  Building2, FileText, Upload, Sparkles, Plus, X, File
} from "lucide-react";
import ProjectPreviewSidebar from "./ProjectPreviewSidebar";
import { AIAutofillDialog, GeneratedProjectData } from "./AIAutofillDialog";
import { toast } from "sonner";
import { format } from "date-fns";
import { supabase } from "@/integrations/supabase/client";

const Step1BasicInfo = () => {
  const store = useNewProjectSetupStore();
  const [isRefining, setIsRefining] = useState(false);
  const { clients, isLoading: clientsLoading, refreshClients } = useClients();
  const { sectors, isLoading: sectorsLoading } = useSectors();
  const briefingInputRef = useRef<HTMLInputElement>(null);

  const [isCreatingClient, setIsCreatingClient] = useState(false);
  const [newClientName, setNewClientName] = useState("");

  const handleCreateClient = async () => {
    if (!newClientName.trim()) return;
    try {
      const created = await clientService.createClient(newClientName.trim());
      store.setClientId(created.id, created.name);
      setNewClientName("");
      setIsCreatingClient(false);
      await refreshClients();
      toast.success("Client created!");
    } catch {
      toast.error("Failed to create client");
    }
  };

  const handleFileUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = e.target.files;
    if (!files) return;

    Array.from(files).forEach(file => {
      const allowedTypes = [
        'application/pdf',
        'text/plain',
        'application/msword',
        'application/vnd.openxmlformats-officedocument.wordprocessingml.document'
      ];
      if (!allowedTypes.includes(file.type)) {
        toast.error(`File type not supported: ${file.name}`);
        return;
      }
      store.addDocument({
        id: crypto.randomUUID(),
        name: file.name,
        fileType: file.type,
        fileSize: file.size,
        filePath: '',
        uploadedAt: new Date().toISOString(),
      });
    });

    e.target.value = '';
  };

  const getFileExtension = (name: string) => {
    return name.split('.').pop()?.toUpperCase() || '';
  };

  const handleAIDataGenerated = async (data: GeneratedProjectData) => {
    if (data.basicInfo) {
      if (data.basicInfo.nomeProjeto) store.setProjectName(data.basicInfo.nomeProjeto);
      if (data.basicInfo.descricao) store.setDescription(data.basicInfo.descricao);

      // Resolve / create client by name
      if (data.basicInfo.cliente) {
        const clientName = data.basicInfo.cliente.trim();
        const matched = clients.find(c => c.name.toLowerCase() === clientName.toLowerCase());
        if (matched) {
          store.setClientId(matched.id, matched.name);
        } else {
          try {
            const created = await clientService.createClient(clientName);
            store.setClientId(created.id, created.name);
            await refreshClients();
          } catch (e) {
            console.error('Failed to auto-create client', e);
          }
        }
      }

      // Resolve sector by name
      if (data.basicInfo.setor) {
        const sectorName = data.basicInfo.setor.trim();
        const matched = sectors.find(s => s.name.toLowerCase() === sectorName.toLowerCase());
        if (matched) {
          store.setSectorId(matched.id, matched.name);
        } else if (sectors.length > 0) {
          // Fallback: use first sector to satisfy required field
          store.setSectorId(sectors[0].id, sectors[0].name);
        }
      }
    }

    // Preencher estrutura (metodologias, deliverables, tasks)
    if (data.structure) {
      // Selecionar metodologias
      if (data.structure.methodologyIds?.length > 0) {
        store.setSelectedMethodologyIds(data.structure.methodologyIds);
      }

      // Adicionar deliverables
      if (data.structure.deliverables?.length > 0) {
        const newDeliverables = data.structure.deliverables.map(d => ({
          id: crypto.randomUUID(),
          templateCategoryId: d.templateCategoryId,
          methodologyId: d.methodologyId,
          name: d.name,
          description: d.description,
          color: d.color,
          icon: d.icon,
          iconUrl: d.iconUrl,
          assigneeIds: [],
        }));
        store.setProjectDeliverables(newDeliverables);

        // Create execution blocks grouped by methodology
        const methodologyGroups = new Map<string, string[]>();
        newDeliverables.forEach(d => {
          const key = d.methodologyId || '__ungrouped__';
          const existing = methodologyGroups.get(key) || [];
          existing.push(d.id);
          methodologyGroups.set(key, existing);
        });

        const blocks = Array.from(methodologyGroups.entries()).map(([methId, delivIds], idx) => ({
          id: crypto.randomUUID(),
          name: `Execution Block ${idx + 1}`,
          order: idx,
          deliverableIds: delivIds,
        }));
        store.reorderBlocks(blocks);

        // Adicionar tasks vinculadas aos deliverables
        if (data.structure.tasks?.length > 0) {
          const newTasks = data.structure.tasks.map(t => {
            // Encontrar o deliverable local pelo templateCategoryId
            const deliv = newDeliverables.find(d => d.templateCategoryId === t.templateCategoryId);
            return {
              id: crypto.randomUUID(),
              templateStageId: t.templateStageId,
              templateAgentId: t.templateAgentId,
              deliverableId: deliv?.id || '',
              name: t.name,
              description: t.description,
              isPlus: t.isPlus,
              isExternal: false,
              order: t.orderIndex,
              assigneeIds: [],
              startDate: null,
              endDate: null,
              color: t.color,
              icon: t.icon,
            };
          }).filter(t => t.deliverableId); // Só tasks com deliverable válido
          store.setProjectTasks(newTasks);
        }
      }
    }
  };

  const handleClearAllData = () => {
    store.reset();
  };

  return (
    <div className="grid grid-cols-1 lg:grid-cols-[1fr_320px] gap-6">
      {/* Left column - Main form */}
      <div className="space-y-6">
        {/* Header with hidden AI icon */}
        <div className="flex items-start justify-between">
          <div>
            <h2 className="text-xl font-bold text-foreground">Create New Project</h2>
            <p className="text-sm text-muted-foreground mt-1">
              Define the core identity and choose the framework scope of the project.
            </p>
          </div>
          <AIAutofillDialog
            onDataGenerated={handleAIDataGenerated}
            onClearData={handleClearAllData}
          />
        </div>

        {/* ═══════════════════════════════════════════ */}
        {/* SECTION 1: Basic Info + Description */}
        {/* ═══════════════════════════════════════════ */}
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {/* Basic Info Card */}
          <Card className="border-border/60">
            <CardHeader className="pb-3">
              <CardTitle className="text-base flex items-center gap-2">
                <Building2 className="w-4 h-4 text-primary" />
                Basic Information
              </CardTitle>
            </CardHeader>
            <CardContent className="space-y-3">
              {/* Client */}
              <div className="space-y-1.5">
                <Label htmlFor="client" className="text-xs">Client *</Label>
                {isCreatingClient ? (
                  <div className="flex gap-2">
                    <Input
                      value={newClientName}
                      onChange={e => setNewClientName(e.target.value)}
                      placeholder="New client name..."
                      autoFocus
                      className="h-9 text-sm"
                      onKeyDown={e => e.key === 'Enter' && handleCreateClient()}
                    />
                    <Button size="sm" onClick={handleCreateClient} disabled={!newClientName.trim()}>
                      Save
                    </Button>
                    <Button size="sm" variant="ghost" onClick={() => setIsCreatingClient(false)}>
                      Cancel
                    </Button>
                  </div>
                ) : (
                  <Select
                    value={store.clientId || ""}
                    onValueChange={(val) => {
                      if (val === "__new__") {
                        setIsCreatingClient(true);
                        return;
                      }
                      const client = clients.find(c => c.id === val);
                      store.setClientId(val, client?.name || null);
                    }}
                  >
                    <SelectTrigger id="client" className="h-9 text-sm">
                      <SelectValue placeholder={clientsLoading ? "Loading..." : "Select a client"} />
                    </SelectTrigger>
                    <SelectContent>
                      {clients.map(c => (
                        <SelectItem key={c.id} value={c.id}>{c.name}</SelectItem>
                      ))}
                      <SelectItem value="__new__">
                        <span className="flex items-center gap-1.5 text-primary">
                          <Plus className="w-3 h-3" />
                          Create new client
                        </span>
                      </SelectItem>
                    </SelectContent>
                  </Select>
                )}
              </div>

              {/* Project Name */}
              <div className="space-y-1.5">
                <Label htmlFor="projectName" className="text-xs">Project Name *</Label>
                <Input
                  id="projectName"
                  value={store.projectName}
                  onChange={e => store.setProjectName(e.target.value)}
                  placeholder="Enter the project name"
                  maxLength={80}
                  className="h-9 text-sm"
                />
                <span className="text-[10px] text-muted-foreground text-right">
                  {store.projectName.length}/80
                </span>
              </div>

              {/* Sector/Industry */}
              <div className="space-y-1.5">
                <Label htmlFor="sector" className="text-xs">Sector / Industry *</Label>
                <Select
                  value={store.sectorId || ""}
                  onValueChange={(val) => {
                    const sector = sectors.find(s => s.id === val);
                    store.setSectorId(val, sector?.name || null);
                  }}
                >
                  <SelectTrigger id="sector" className="h-9 text-sm">
                    <SelectValue placeholder={sectorsLoading ? "Loading..." : "Select a sector"} />
                  </SelectTrigger>
                  <SelectContent>
                    {sectors.map(s => (
                      <SelectItem key={s.id} value={s.id}>{s.name}</SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
            </CardContent>
          </Card>

          {/* Project Description Card */}
          <Card className="border-border/60">
            <CardHeader className="pb-3">
              <CardTitle className="text-base flex items-center gap-2">
                <FileText className="w-4 h-4 text-primary" />
                Project Description
              </CardTitle>
            </CardHeader>
            <CardContent className="space-y-3">
              <Textarea
                value={store.description}
                onChange={e => store.setDescription(e.target.value)}
                placeholder="Describe the project scope, objectives, and context..."
                className="min-h-[100px] resize-y text-sm"
              />
              <div className="flex flex-wrap gap-2">
                <input
                  ref={briefingInputRef}
                  type="file"
                  accept=".pdf,.ppt,.pptx,.doc,.docx,.txt"
                  className="sr-only"
                  onChange={(e) => {
                    const file = e.target.files?.[0];
                    if (!file) return;
                    const reader = new FileReader();
                    reader.onload = () => {
                      const text = reader.result as string;
                      if (text) {
                        store.setDescription(text.slice(0, 5000));
                        toast.success("Briefing content loaded into description!");
                      }
                    };
                    reader.readAsText(file);
                    e.target.value = '';
                  }}
                />
                <Button
                  variant="outline"
                  size="sm"
                  className="h-8 text-xs"
                  onClick={() => briefingInputRef.current?.click()}
                >
                  <Upload className="w-3 h-3 mr-1.5" />
                  Upload Briefing
                </Button>
                <Button
                  variant="outline"
                  size="sm"
                  className="h-8 text-xs"
                  disabled={!store.description.trim() || isRefining}
                  onClick={async () => {
                    setIsRefining(true);
                    try {
                      const { data, error } = await supabase.functions.invoke('refine-project-description', {
                        body: {
                          description: store.description,
                          projectName: store.projectName || undefined,
                          clientName: store.clientName || undefined,
                          sectorName: store.sectorName || undefined,
                        },
                      });
                      if (error) throw error;
                      if (data?.refinedDescription) {
                        store.setDescription(data.refinedDescription);
                        toast.success("Description refined successfully!");
                      }
                    } catch {
                      toast.error("Failed to refine description. Please try again.");
                    } finally {
                      setIsRefining(false);
                    }
                  }}
                >
                  {isRefining ? (
                    <div className="w-3 h-3 mr-1.5 border-2 border-current border-t-transparent rounded-full animate-spin" />
                  ) : (
                    <Sparkles className="w-3 h-3 mr-1.5" />
                  )}
                  {isRefining ? "Refining..." : "Refine with AI"}
                </Button>
              </div>
            </CardContent>
          </Card>
        </div>

        {/* ═══════════════════════════════════════════ */}
        {/* SECTION 2: Upload Documents */}
        {/* ═══════════════════════════════════════════ */}
        <Card className="border-border/60">
          <CardHeader className="pb-3">
            <CardTitle className="text-base flex items-center gap-2">
              <Upload className="w-4 h-4 text-primary" />
              Upload Documents
            </CardTitle>
          </CardHeader>
          <CardContent className="space-y-3">
            <label className="flex items-center justify-center gap-2 border-2 border-dashed border-border rounded-lg py-6 cursor-pointer hover:border-primary/50 hover:bg-primary/5 transition-colors">
              <input
                type="file"
                multiple
                accept=".pdf,.txt,.doc,.docx"
                onChange={handleFileUpload}
                className="sr-only"
              />
              <Upload className="w-4 h-4 text-muted-foreground" />
              <span className="text-sm text-muted-foreground">
                Drop files here or <span className="text-primary font-medium">browse</span>
              </span>
            </label>

            {store.uploadedDocuments.length > 0 && (
              <div>
                <p className="text-xs font-medium text-muted-foreground mb-2">
                  Uploaded Documents ({store.uploadedDocuments.length})
                </p>
                <div className="space-y-1.5">
                  {store.uploadedDocuments.map(doc => (
                    <div
                      key={doc.id}
                      className="flex items-center gap-3 px-3 py-2 bg-muted/50 rounded-lg group"
                    >
                      <File className="w-4 h-4 text-muted-foreground shrink-0" />
                      <span className="text-sm text-foreground truncate flex-1">{doc.name}</span>
                      <span className="text-[10px] text-muted-foreground">
                        {format(new Date(doc.uploadedAt), 'dd/MM/yyyy')}
                      </span>
                      <Badge variant="secondary" className="text-[10px] h-5 uppercase">
                        {getFileExtension(doc.name)}
                      </Badge>
                      <button
                        type="button"
                        onClick={() => store.removeDocument(doc.id)}
                        className="opacity-0 group-hover:opacity-100 transition-opacity p-0.5 hover:text-destructive"
                        aria-label="Remove document"
                      >
                        <X className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </CardContent>
        </Card>

      </div>

      {/* Right column - Preview Sidebar */}
      <div className="hidden lg:block">
        <ProjectPreviewSidebar />
      </div>
    </div>
  );
};

export default Step1BasicInfo;