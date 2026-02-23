import { useState, useCallback } from "react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Button } from "@/components/ui/button";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Separator } from "@/components/ui/separator";
import { useNewProjectSetupStore } from "@/lib/stores/newProjectSetupStore";
import { useClients } from "@/hooks/useClients";
import { useSectors } from "@/hooks/useSectors";
import { clientService } from "@/lib/services/clientService";
import {
  Building2, FileText, Layers, Package, Bot, Upload, Sparkles, Plus, Loader2
} from "lucide-react";
import MethodologySelector from "./MethodologySelector";
import DeliverableSelector from "./DeliverableSelector";
import TaskSelector from "./TaskSelector";
import ProjectPreviewSidebar from "./ProjectPreviewSidebar";
import { toast } from "sonner";

const Step1BasicInfo = () => {
  const store = useNewProjectSetupStore();
  const { clients, isLoading: clientsLoading, refreshClients } = useClients();
  const { sectors, isLoading: sectorsLoading } = useSectors();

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

  return (
    <div className="grid grid-cols-1 lg:grid-cols-[1fr_300px] gap-6">
      {/* Left column - Main form */}
      <div className="space-y-6">
        {/* Basic Info Card */}
        <Card>
          <CardHeader className="pb-4">
            <CardTitle className="text-lg flex items-center gap-2">
              <Building2 className="w-5 h-5 text-primary" />
              Basic Information
            </CardTitle>
          </CardHeader>
          <CardContent className="space-y-4">
            {/* Client */}
            <div className="space-y-2">
              <Label htmlFor="client">Client *</Label>
              {isCreatingClient ? (
                <div className="flex gap-2">
                  <Input
                    value={newClientName}
                    onChange={e => setNewClientName(e.target.value)}
                    placeholder="New client name..."
                    autoFocus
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
                <div className="flex gap-2">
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
                    <SelectTrigger id="client" className="flex-1">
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
                </div>
              )}
            </div>

            {/* Project Name */}
            <div className="space-y-2">
              <Label htmlFor="projectName">Project Name *</Label>
              <Input
                id="projectName"
                value={store.projectName}
                onChange={e => store.setProjectName(e.target.value)}
                placeholder="Enter the project name"
              />
            </div>

            {/* Sector/Industry */}
            <div className="space-y-2">
              <Label htmlFor="sector">Sector / Industry *</Label>
              <Select
                value={store.sectorId || ""}
                onValueChange={(val) => {
                  const sector = sectors.find(s => s.id === val);
                  store.setSectorId(val, sector?.name || null);
                }}
              >
                <SelectTrigger id="sector">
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
        <Card>
          <CardHeader className="pb-4">
            <CardTitle className="text-lg flex items-center gap-2">
              <FileText className="w-5 h-5 text-primary" />
              Project Description
            </CardTitle>
          </CardHeader>
          <CardContent className="space-y-3">
            <Textarea
              value={store.description}
              onChange={e => store.setDescription(e.target.value)}
              placeholder="Describe the project scope, objectives, and context..."
              className="min-h-[120px] resize-y"
            />
            <div className="flex flex-wrap gap-2">
              <Button variant="outline" size="sm" disabled>
                <Upload className="w-3.5 h-3.5 mr-1.5" />
                Upload Briefing
              </Button>
              <Button
                variant="outline"
                size="sm"
                disabled={!store.description.trim()}
              >
                <Sparkles className="w-3.5 h-3.5 mr-1.5" />
                Refine with AI
              </Button>
            </div>
          </CardContent>
        </Card>

        {/* Select Methodology */}
        <div className="space-y-3">
          <h3 className="text-lg font-semibold text-foreground flex items-center gap-2">
            <Layers className="w-5 h-5 text-primary" />
            Select Methodology
          </h3>
          <MethodologySelector />
        </div>

        {/* Deliverables */}
        {store.selectedMethodologyIds.length > 0 && (
          <div className="space-y-3">
            <h3 className="text-lg font-semibold text-foreground flex items-center gap-2">
              <Package className="w-5 h-5 text-primary" />
              Deliverables
            </h3>
            <DeliverableSelector />
          </div>
        )}

        {/* Tasks */}
        {store.projectDeliverables.length > 0 && (
          <div className="space-y-3">
            <h3 className="text-lg font-semibold text-foreground flex items-center gap-2">
              <Bot className="w-5 h-5 text-primary" />
              Tasks Select
            </h3>
            <TaskSelector />
          </div>
        )}
      </div>

      {/* Right column - Preview Sidebar */}
      <div className="hidden lg:block">
        <ProjectPreviewSidebar />
      </div>
    </div>
  );
};

export default Step1BasicInfo;
