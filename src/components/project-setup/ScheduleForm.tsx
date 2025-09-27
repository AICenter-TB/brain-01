import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { Upload, Plus, Calendar, Clock, Info, FileText, BookOpen, User } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";

import { useToast } from "@/hooks/use-toast";
import { useState, useEffect } from "react";
import { 
  etapaSchema, 
  type EtapaFormData
} from "@/lib/validation/projectSchemas";
import { useProjectSetupStore, type EtapaProjeto } from "@/lib/stores/projectSetupStore";
import EtapasList from "./EtapasList";
import { StageSelector } from "./StageSelector";

interface ScheduleFormProps {
  onSubmit: (data: EtapaProjeto[]) => void;
  onValidationChange?: (isValid: boolean, data: EtapaProjeto[] | null) => void;
  defaultValues?: EtapaProjeto[];
  hasTeamMembers: boolean;
}

interface Stage {
  id: string;
  name: string;
  description: string | null;
  category_id: string | null;
  order_index: number;
  estimated_duration: string | null;
  required_agents: string[];
  deliverables: string[] | null;
  status: string;
}

const ScheduleForm = ({ onSubmit, onValidationChange, defaultValues = [], hasTeamMembers }: ScheduleFormProps) => {
  const { toast } = useToast();
  const { getTeamMembers } = useProjectSetupStore();
  const teamMembers = getTeamMembers();
  
  const [etapas, setEtapas] = useState<EtapaProjeto[]>(defaultValues);
  const [editingIndex, setEditingIndex] = useState<number | null>(null);
  const [selectedStages, setSelectedStages] = useState<Stage[]>([]);
  const [showManualForm, setShowManualForm] = useState(false);
  
  // Form for adding individual etapas
  const [nome, setNome] = useState("");
  const [descricao, setDescricao] = useState("");
  const [inicio, setInicio] = useState("");
  const [fimPrevisto, setFimPrevisto] = useState("");
  const [responsavelEmail, setResponsavelEmail] = useState("");

  // Form validation is handled per etapa, not at the collection level
  // Since we're managing etapas individually in the form

  // Sync with parent component when etapas change
  useEffect(() => {
    onSubmit(etapas);
  }, [etapas, onSubmit]);

  // Convert selected stages to etapas when stages change
  useEffect(() => {
    if (selectedStages.length > 0) {
      const stageEtapas = selectedStages.map(stage => ({
        id: crypto.randomUUID(),
        nome: stage.name,
        descricao: stage.description || '',
        inicio: new Date().toISOString().split('T')[0],
        fimPrevisto: new Date(Date.now() + 30 * 24 * 60 * 60 * 1000).toISOString().split('T')[0], // 30 days from now
        responsavelEmail: undefined,
        agentesIA: stage.required_agents || []
      }));
      
      // Merge with existing manual etapas
      const manualEtapas = etapas.filter(etapa => 
        !selectedStages.some(stage => stage.name === etapa.nome)
      );
      
      setEtapas([...stageEtapas, ...manualEtapas]);
    }
  }, [selectedStages]);

  // Communicate validation state to parent
  useEffect(() => {
    if (onValidationChange) {
      const hasValidEtapas = (etapas.length > 0 || selectedStages.length > 0) && 
        etapas.every(etapa => 
          etapa.nome && 
          etapa.inicio && 
          etapa.fimPrevisto && 
          new Date(etapa.inicio) <= new Date(etapa.fimPrevisto)
        );
      
      onValidationChange(hasValidEtapas, hasValidEtapas ? etapas : null);
    }
  }, [etapas, selectedStages, onValidationChange]);

  const resetEtapaForm = () => {
    setNome("");
    setDescricao("");
    setInicio("");
    setFimPrevisto("");
    setResponsavelEmail("");
    setEditingIndex(null);
  };

  const validateEtapaData = () => {
    const etapaData: EtapaFormData = {
      nome: nome.trim(),
      descricao: descricao.trim(),
      inicio,
      fimPrevisto,
      responsavelEmail: responsavelEmail || undefined,
      agentesIA: []
    };

    const validation = etapaSchema.safeParse(etapaData);
    if (!validation.success) {
      const firstError = validation.error.errors[0];
      toast({
        variant: "destructive",
        title: "Invalid data",
        description: firstError.message
      });
      return null;
    }

    return validation.data;
  };

  const handleAddEtapa = () => {
    const validatedData = validateEtapaData();
    if (!validatedData) return;

    const newEtapa: EtapaProjeto = {
      id: editingIndex !== null ? etapas[editingIndex].id : crypto.randomUUID(),
      nome: validatedData.nome,
      descricao: validatedData.descricao,
      inicio: validatedData.inicio,
      fimPrevisto: validatedData.fimPrevisto,
      responsavelEmail: validatedData.responsavelEmail,
      agentesIA: []
    };

    if (editingIndex !== null) {
      // Update existing etapa
      const updatedEtapas = [...etapas];
      updatedEtapas[editingIndex] = newEtapa;
      setEtapas(updatedEtapas);
      
      toast({
        title: "Stage updated",
        description: "Information saved successfully."
      });
    } else {
      // Add new etapa
      setEtapas([...etapas, newEtapa]);
      
      toast({
        title: "Stage added",
        description: `${newEtapa.nome} was added to the schedule.`
      });
    }

    resetEtapaForm();
  };

  const handleEditEtapa = (index: number) => {
    const etapa = etapas[index];
    setNome(etapa.nome);
    setDescricao(etapa.descricao || "");
    setInicio(etapa.inicio);
    setFimPrevisto(etapa.fimPrevisto);
    setResponsavelEmail(etapa.responsavelEmail || "");
    setEditingIndex(index);
  };

  const handleRemoveEtapa = (index: number) => {
    const etapa = etapas[index];
    const updatedEtapas = etapas.filter((_, i) => i !== index);
    setEtapas(updatedEtapas);
    
    // If editing this etapa, reset form
    if (editingIndex === index) {
      resetEtapaForm();
    } else if (editingIndex !== null && editingIndex > index) {
      setEditingIndex(editingIndex - 1);
    }

    toast({
      title: "Stage removed",
      description: `${etapa.nome} was removed from the schedule.`
    });
  };


  const handleFileUpload = (event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    if (!file) return;

    if (file.type !== "application/json") {
      toast({
        variant: "destructive",
        title: "Invalid file",
        description: "Select a valid JSON file."
      });
      return;
    }

    const reader = new FileReader();
    reader.onload = (e) => {
      try {
        const jsonData = JSON.parse(e.target?.result as string);
        
        // Validate structure
        if (!jsonData.etapas || !Array.isArray(jsonData.etapas)) {
          throw new Error("Invalid format");
        }

        // Convert etapas to include IDs
        const etapasWithIds = jsonData.etapas.map((etapa: any) => ({
          id: crypto.randomUUID(),
          ...etapa
        }));

        setEtapas(etapasWithIds);
        resetEtapaForm();
        
        toast({
          title: "Schedule loaded",
          description: "Information loaded successfully."
        });
      } catch (error) {
        toast({
          variant: "destructive",
          title: "Invalid file",
          description: "Use JSON in the expected format."
        });
      }
    };
    reader.readAsText(file);

    // Reset file input
    event.target.value = "";
  };

  // Format date for display (ISO to dd/mm/yyyy)
  const formatDateForDisplay = (isoDate: string) => {
    if (!isoDate) return "";
    const date = new Date(isoDate);
    return date.toLocaleDateString("pt-BR");
  };

  // Convert date from display format (dd/mm/yyyy) to ISO
  const convertDateToISO = (displayDate: string) => {
    if (!displayDate) return "";
    const [day, month, year] = displayDate.split("/");
    return `${year}-${month.padStart(2, "0")}-${day.padStart(2, "0")}`;
  };

  return (
    <div className="bg-card border border-border rounded-2xl p-8 shadow-sm">
      {/* Card Header */}
      <div className="flex items-center justify-between mb-6">
        <div>
          <div className="flex items-center gap-3 mb-2">
            <div className="w-8 h-8 rounded-full bg-coral text-coral-foreground flex items-center justify-center text-sm font-semibold">
              4
            </div>
            <h2 className="text-xl font-semibold text-foreground">
              Project Schedule
            </h2>
          </div>
          <p className="text-muted-foreground ml-11">
            Define stages and responsibilities
          </p>
        </div>
        <div>
          <input
            type="file"
            accept=".json"
            onChange={handleFileUpload}
            className="hidden"
            id="upload-schedule"
          />
          <Button
            variant="ghost"
            size="sm"
            className="h-9 px-3 text-sm border border-border hover:bg-accent hover:text-accent-foreground"
            onClick={() => document.getElementById("upload-schedule")?.click()}
          >
            <Upload className="w-4 h-4 mr-2" />
            Upload Information
          </Button>
        </div>
      </div>

      {/* Stage Selection Section */}
      <div className="mb-8">
        <div className="flex items-center justify-between mb-4">
          <h3 className="text-lg font-semibold text-foreground flex items-center gap-2">
            <Plus className="w-5 h-5 text-coral" />
            Project Stages
          </h3>
          <Button
            variant="outline"
            onClick={() => setShowManualForm(!showManualForm)}
            size="sm"
          >
            {showManualForm ? "Use Stage Selector" : "Add Custom Stage"}
          </Button>
        </div>

        {!showManualForm ? (
          <StageSelector 
            onStagesChange={setSelectedStages}
            selectedStages={selectedStages}
          />
        ) : (
          <div>
            <h4 className="text-md font-semibold text-foreground mb-4 flex items-center gap-2">
              <Plus className="w-4 h-4 text-coral" />
              {editingIndex !== null ? "Edit Stage" : "Add Custom Stage"}
            </h4>
            
            <div className="space-y-4">
              {/* First Row: Nome da Etapa */}
              <div className="space-y-2">
                <Label className="text-sm font-medium text-foreground">
                  Stage Name *
                </Label>
                <Input
                  value={nome}
                  onChange={(e) => setNome(e.target.value)}
                  placeholder="Enter custom stage name"
                  className="focus-visible:ring-2 focus-visible:ring-coral/40"
                />
              </div>

          {/* Second Row: Descrição */}
          <div className="space-y-2">
            <Label className="text-sm font-medium text-foreground">
              Description
            </Label>
            <Textarea
              value={descricao}
              onChange={(e) => setDescricao(e.target.value)}
              placeholder="Describe the objectives and activities of this stage"
              className="focus-visible:ring-2 focus-visible:ring-coral/40"
              rows={3}
            />
          </div>

          {/* Third Row: Dates */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div className="space-y-2">
              <Label className="text-sm font-medium text-foreground">
                Start Date *
              </Label>
              <Input
                type="date"
                value={inicio}
                onChange={(e) => setInicio(e.target.value)}
                className="focus-visible:ring-2 focus-visible:ring-coral/40"
              />
            </div>
            
            <div className="space-y-2">
              <Label className="text-sm font-medium text-foreground">
                Expected Completion Date *
              </Label>
              <Input
                type="date"
                value={fimPrevisto}
                onChange={(e) => setFimPrevisto(e.target.value)}
                className="focus-visible:ring-2 focus-visible:ring-coral/40"
              />
            </div>
          </div>

          {/* Fourth Row: Responsável */}
          <div className="space-y-2">
            <Label className="text-sm font-medium text-foreground flex items-center gap-2">
              <User className="w-4 h-4" />
              Stage Responsible
            </Label>
            
            {!hasTeamMembers ? (
              <>
                <Select disabled>
                  <SelectTrigger className="bg-muted border-border text-muted-foreground">
                    <SelectValue placeholder="Select a responsible person" />
                  </SelectTrigger>
                </Select>
                
                {/* Warning Banner */}
                <div className="bg-primary/10 border border-primary/20 rounded-lg p-4 mt-2">
                  <p className="text-primary text-sm">
                    No team members have been defined yet. Go back to the "Team" step to add members before defining stage responsibilities.
                  </p>
                </div>
              </>
            ) : (
              <Select value={responsavelEmail} onValueChange={setResponsavelEmail}>
                <SelectTrigger className="focus-visible:ring-2 focus-visible:ring-coral/40">
                  <SelectValue placeholder="Select a responsible person" />
                </SelectTrigger>
                <SelectContent>
                  {teamMembers.map((member) => (
                    <SelectItem key={`member-${member.email}`} value={member.email}>
                      {member.nome} ({member.papel})
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            )}
          </div>


          {/* Add Etapa Button */}
          <Button
            onClick={handleAddEtapa}
            className="w-full bg-coral hover:bg-coral/90 text-coral-foreground border border-coral focus-visible:ring-2 focus-visible:ring-coral/40"
            size="lg"
          >
            <Plus className="w-4 h-4 mr-2" />
            {editingIndex !== null ? "Save Changes" : "+ Add Stage"}
          </Button>

              {editingIndex !== null && (
                <Button
                  variant="outline"
                  onClick={resetEtapaForm}
                  className="w-full"
                >
                  Cancel Edit
                </Button>
              )}
            </div>
          </div>
        )}
      </div>

      {/* Etapas List */}
      {etapas.length > 0 && (
        <div className="border-t border-border pt-6 mb-8">
          <EtapasList 
            etapas={etapas}
            onEdit={handleEditEtapa}
            onRemove={handleRemoveEtapa}
          />
        </div>
      )}

      {/* Documentação de Apoio */}
      <div className="bg-primary/10 border border-primary/20 rounded-xl p-4 mb-6">
        <h3 className="text-lg font-semibold text-foreground mb-2 flex items-center gap-2">
          <BookOpen className="w-5 h-5 text-primary" />
          Support Documentation
        </h3>
        <p className="text-muted-foreground text-sm mb-4">
          To help define scope and objectives, download our reference materials:
        </p>
        <div className="flex gap-3 flex-wrap">
          <Button
            variant="outline"
            size="sm"
            className="border-primary/30 text-primary hover:bg-primary/10"
            onClick={() => window.open("/docs/template-escopo.pdf", "_blank")}
          >
            <FileText className="w-4 h-4 mr-2" />
            Scope Template
          </Button>
          <Button
            variant="outline"
            size="sm"
            className="border-primary/30 text-primary hover:bg-primary/10"
            onClick={() => window.open("/docs/guia-escopo.pdf", "_blank")}
          >
            <BookOpen className="w-4 h-4 mr-2" />
            Scope Guide
          </Button>
        </div>
      </div>

      {/* Dica */}
      <div className="flex items-start gap-3 p-4 bg-muted/50 rounded-lg border border-border">
        <Info className="w-5 h-5 text-muted-foreground mt-0.5 flex-shrink-0" />
        <p className="text-sm text-muted-foreground">
          <strong>Tip:</strong> Define specific and measurable objectives to facilitate tracking and evaluation of results.
        </p>
      </div>
    </div>
  );
};

export default ScheduleForm;