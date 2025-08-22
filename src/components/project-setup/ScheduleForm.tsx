import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { Upload, Plus, Calendar, Clock, Info, FileText, BookOpen, User, Brain } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Badge } from "@/components/ui/badge";
import { useToast } from "@/hooks/use-toast";
import { useState, useEffect } from "react";
import { 
  etapaSchema, 
  type EtapaFormData
} from "@/lib/validation/projectSchemas";
import { useProjectSetupStore, type EtapaProjeto } from "@/lib/stores/projectSetupStore";
import EtapasList from "./EtapasList";

interface ScheduleFormProps {
  onSubmit: (data: EtapaProjeto[]) => void;
  defaultValues?: EtapaProjeto[];
  hasTeamMembers: boolean;
}

// AI Agents data structure
const AI_AGENTS_GROUPS = {
  "Internal Diagnosis": [
    "Interview Co-creator",
    "Interview Analysis", 
    "Skills Mapping",
    "Strategic Challenges",
    "Innovation Readiness",
    "Final Diagnosis"
  ],
  "Benchmark": [
    "Competitor Benchmark",
    "Market Research",
    "Trends",
    "Ecosystem Mapping",
    "Benchmark Diagnosis"
  ],
  "Inspiration Session": [
    "Ideation",
    "Workshop / Dynamic Creator"
  ],
  "Business": [
    "Business Models"
  ],
  "Digital Transformation": [
    "Maturity Level",
    "UX/UI Design"
  ]
};

const ScheduleForm = ({ onSubmit, defaultValues = [], hasTeamMembers }: ScheduleFormProps) => {
  const { toast } = useToast();
  const { getTeamMembers } = useProjectSetupStore();
  const teamMembers = getTeamMembers();
  
  const [etapas, setEtapas] = useState<EtapaProjeto[]>(defaultValues);
  const [editingIndex, setEditingIndex] = useState<number | null>(null);
  
  // Form for adding individual etapas
  const [nome, setNome] = useState("");
  const [descricao, setDescricao] = useState("");
  const [inicio, setInicio] = useState("");
  const [fimPrevisto, setFimPrevisto] = useState("");
  const [responsavelEmail, setResponsavelEmail] = useState("");
  const [agentesIA, setAgentesIA] = useState<string[]>([]);

  // Form validation is handled per etapa, not at the collection level
  // Since we're managing etapas individually in the form

  // Sync with parent component when etapas change
  useEffect(() => {
    onSubmit(etapas);
  }, [etapas, onSubmit]);

  const resetEtapaForm = () => {
    setNome("");
    setDescricao("");
    setInicio("");
    setFimPrevisto("");
    setResponsavelEmail("");
    setAgentesIA([]);
    setEditingIndex(null);
  };

  const validateEtapaData = () => {
    const etapaData: EtapaFormData = {
      nome: nome.trim(),
      descricao: descricao.trim(),
      inicio,
      fimPrevisto,
      responsavelEmail: responsavelEmail || undefined,
      agentesIA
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
      agentesIA: validatedData.agentesIA || []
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
    setAgentesIA([...etapa.agentesIA]);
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

  const toggleAgenteIA = (agente: string) => {
    if (agentesIA.includes(agente)) {
      setAgentesIA(agentesIA.filter(a => a !== agente));
    } else {
      setAgentesIA([...agentesIA, agente]);
    }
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
    <div className="bg-white border border-slate-200 rounded-2xl p-8 shadow-sm">
      {/* Card Header */}
      <div className="flex items-center justify-between mb-6">
        <div>
          <div className="flex items-center gap-3 mb-2">
            <div className="w-8 h-8 rounded-full bg-[#E74266] text-white flex items-center justify-center text-sm font-semibold">
              4
            </div>
            <h2 className="text-xl font-semibold text-[#110039]">
              Project Schedule
            </h2>
          </div>
          <p className="text-slate-500 ml-11">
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
            className="h-9 px-3 text-sm border border-slate-200 hover:bg-slate-50"
            onClick={() => document.getElementById("upload-schedule")?.click()}
          >
            <Upload className="w-4 h-4 mr-2" />
            Upload Information
          </Button>
        </div>
      </div>

      {/* Add Etapa Section */}
      <div className="mb-8">
        <h3 className="text-lg font-semibold text-slate-800 mb-4 flex items-center gap-2">
          <Plus className="w-5 h-5 text-[#E74266]" />
          {editingIndex !== null ? "Edit Stage" : "Add Stage"}
        </h3>
        
        <div className="space-y-4">
          {/* First Row: Nome da Etapa */}
          <div className="space-y-2">
            <Label className="text-sm font-medium text-slate-700">
              Stage Name *
            </Label>
            <Input
              value={nome}
              onChange={(e) => setNome(e.target.value)}
              placeholder="Ex: Research and Analysis"
              className="focus-visible:ring-2 focus-visible:ring-[#E74266]/40"
            />
          </div>

          {/* Second Row: Descrição */}
          <div className="space-y-2">
            <Label className="text-sm font-medium text-slate-700">
              Description
            </Label>
            <Textarea
              value={descricao}
              onChange={(e) => setDescricao(e.target.value)}
              placeholder="Describe the objectives and activities of this stage"
              className="focus-visible:ring-2 focus-visible:ring-[#E74266]/40"
              rows={3}
            />
          </div>

          {/* Third Row: Dates */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div className="space-y-2">
              <Label className="text-sm font-medium text-slate-700">
                Start Date *
              </Label>
              <Input
                type="date"
                value={inicio}
                onChange={(e) => setInicio(e.target.value)}
                className="focus-visible:ring-2 focus-visible:ring-[#E74266]/40"
              />
            </div>
            
            <div className="space-y-2">
              <Label className="text-sm font-medium text-slate-700">
                Expected Completion Date *
              </Label>
              <Input
                type="date"
                value={fimPrevisto}
                onChange={(e) => setFimPrevisto(e.target.value)}
                className="focus-visible:ring-2 focus-visible:ring-[#E74266]/40"
              />
            </div>
          </div>

          {/* Fourth Row: Responsável */}
          <div className="space-y-2">
            <Label className="text-sm font-medium text-slate-700 flex items-center gap-2">
              <User className="w-4 h-4" />
              Stage Responsible
            </Label>
            
            {!hasTeamMembers ? (
              <>
                <Select disabled>
                  <SelectTrigger className="bg-slate-50 border-slate-200 text-slate-400">
                    <SelectValue placeholder="Select a responsible person" />
                  </SelectTrigger>
                </Select>
                
                {/* Warning Banner */}
                <div className="bg-blue-50 border border-blue-200 rounded-lg p-4 mt-2">
                  <p className="text-blue-800 text-sm">
                    No team members have been defined yet. Go back to the "Team" step to add members before defining stage responsibilities.
                  </p>
                </div>
              </>
            ) : (
              <Select value={responsavelEmail} onValueChange={setResponsavelEmail}>
                <SelectTrigger className="focus-visible:ring-2 focus-visible:ring-[#E74266]/40">
                  <SelectValue placeholder="Select a responsible person" />
                </SelectTrigger>
                <SelectContent>
                  {teamMembers.map((member) => (
                    <SelectItem key={member.email} value={member.email}>
                      {member.nome} ({member.papel})
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            )}
          </div>

          {/* Fifth Row: Agentes de IA */}
          <div className="space-y-4">
            <Label className="text-sm font-medium text-slate-700 flex items-center gap-2">
              <Brain className="w-4 h-4" />
              AI Agents for Support
            </Label>
            
            {Object.entries(AI_AGENTS_GROUPS).map(([groupName, agents]) => (
              <div key={groupName} className="space-y-2">
                <div className="flex items-center gap-2">
                  <div className="w-3 h-3 rounded-full bg-slate-300"></div>
                  <h4 className="text-sm font-medium text-slate-700">{groupName}</h4>
                </div>
                <div className="flex flex-wrap gap-2 ml-5">
                  {agents.map((agent) => (
                    <Badge
                      key={agent}
                      variant="secondary"
                      className={`cursor-pointer transition-colors ${
                        agentesIA.includes(agent)
                          ? "bg-[#E74266]/10 border-[#E74266] text-[#E74266]"
                          : "hover:bg-slate-50"
                      }`}
                      onClick={() => toggleAgenteIA(agent)}
                      role="checkbox"
                      aria-checked={agentesIA.includes(agent)}
                    >
                      {agent}
                    </Badge>
                  ))}
                </div>
              </div>
            ))}
          </div>

          {/* Add Etapa Button */}
          <Button
            onClick={handleAddEtapa}
            className="w-full bg-[#E74266] hover:bg-[#cf3c5c] text-white border border-[#E74266] focus-visible:ring-2 focus-visible:ring-[#E74266]/40"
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

      {/* Etapas List */}
      {etapas.length > 0 && (
        <div className="border-t border-slate-200 pt-6 mb-8">
          <EtapasList 
            etapas={etapas}
            onEdit={handleEditEtapa}
            onRemove={handleRemoveEtapa}
          />
        </div>
      )}

      {/* Documentação de Apoio */}
      <div className="bg-blue-50 border border-blue-200 rounded-xl p-4 mb-6">
        <h3 className="text-lg font-semibold text-slate-800 mb-2 flex items-center gap-2">
          <BookOpen className="w-5 h-5 text-blue-600" />
          Support Documentation
        </h3>
        <p className="text-slate-600 text-sm mb-4">
          To help define scope and objectives, download our reference materials:
        </p>
        <div className="flex gap-3 flex-wrap">
          <Button
            variant="outline"
            size="sm"
            className="border-blue-300 text-blue-700 hover:bg-blue-100"
            onClick={() => window.open("/docs/template-escopo.pdf", "_blank")}
          >
            <FileText className="w-4 h-4 mr-2" />
            Scope Template
          </Button>
          <Button
            variant="outline"
            size="sm"
            className="border-blue-300 text-blue-700 hover:bg-blue-100"
            onClick={() => window.open("/docs/guia-escopo.pdf", "_blank")}
          >
            <BookOpen className="w-4 h-4 mr-2" />
            Scope Guide
          </Button>
        </div>
      </div>

      {/* Dica */}
      <div className="flex items-start gap-3 p-4 bg-slate-50 rounded-lg border border-slate-200">
        <Info className="w-5 h-5 text-slate-500 mt-0.5 flex-shrink-0" />
        <p className="text-sm text-slate-600">
          <strong>Tip:</strong> Define specific and measurable objectives to facilitate tracking and evaluation of results.
        </p>
      </div>
    </div>
  );
};

export default ScheduleForm;