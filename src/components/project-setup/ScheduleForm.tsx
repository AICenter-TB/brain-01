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
  "Diagnóstico Interno": [
    "Interview Co-creator",
    "Interview Analysis", 
    "Mapeamento de Competências",
    "Desafios Estratégicos",
    "Prontidão para Inovação",
    "Diagnóstico final"
  ],
  "Benchmark": [
    "Benchmark de Concorrentes",
    "Pesquisa de Mercado",
    "Tendências",
    "Mapeamento de Ecossistema",
    "Diagnóstico de Benchmark"
  ],
  "Sessão de Inspiração": [
    "Ideação",
    "Workshop / Dynamic Creator"
  ],
  "Business": [
    "Modelos de Negócios"
  ],
  "Transformação Digital": [
    "Nível de maturidade",
    "Design UX/UI"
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
        title: "Dados inválidos",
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
        title: "Etapa atualizada",
        description: "As informações foram salvas com sucesso."
      });
    } else {
      // Add new etapa
      setEtapas([...etapas, newEtapa]);
      
      toast({
        title: "Etapa adicionada",
        description: `${newEtapa.nome} foi adicionada ao cronograma.`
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
      title: "Etapa removida",
      description: `${etapa.nome} foi removida do cronograma.`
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
        title: "Arquivo inválido",
        description: "Selecione um arquivo JSON válido."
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
          title: "Cronograma carregado",
          description: "Informações carregadas com sucesso."
        });
      } catch (error) {
        toast({
          variant: "destructive",
          title: "Arquivo inválido",
          description: "Use o JSON no formato esperado."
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
              Cronograma do Projeto
            </h2>
          </div>
          <p className="text-slate-500 ml-11">
            Definir etapas e responsabilidades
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
            Upload Informações
          </Button>
        </div>
      </div>

      {/* Add Etapa Section */}
      <div className="mb-8">
        <h3 className="text-lg font-semibold text-slate-800 mb-4 flex items-center gap-2">
          <Plus className="w-5 h-5 text-[#E74266]" />
          {editingIndex !== null ? "Editar Etapa" : "Adicionar Etapa"}
        </h3>
        
        <div className="space-y-4">
          {/* First Row: Nome da Etapa */}
          <div className="space-y-2">
            <Label className="text-sm font-medium text-slate-700">
              Nome da Etapa *
            </Label>
            <Input
              value={nome}
              onChange={(e) => setNome(e.target.value)}
              placeholder="Ex: Pesquisa e Análise"
              className="focus-visible:ring-2 focus-visible:ring-[#E74266]/40"
            />
          </div>

          {/* Second Row: Descrição */}
          <div className="space-y-2">
            <Label className="text-sm font-medium text-slate-700">
              Descrição
            </Label>
            <Textarea
              value={descricao}
              onChange={(e) => setDescricao(e.target.value)}
              placeholder="Descreva os objetivos e atividades desta etapa"
              className="focus-visible:ring-2 focus-visible:ring-[#E74266]/40"
              rows={3}
            />
          </div>

          {/* Third Row: Dates */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div className="space-y-2">
              <Label className="text-sm font-medium text-slate-700">
                Data de Início *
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
                Data Prevista para conclusão *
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
              Responsável pela Etapa
            </Label>
            
            {!hasTeamMembers ? (
              <>
                <Select disabled>
                  <SelectTrigger className="bg-slate-50 border-slate-200 text-slate-400">
                    <SelectValue placeholder="Selecione um responsável" />
                  </SelectTrigger>
                </Select>
                
                {/* Warning Banner */}
                <div className="bg-blue-50 border border-blue-200 rounded-lg p-4 mt-2">
                  <p className="text-blue-800 text-sm">
                    Nenhum membro do time foi definido ainda. Volte para a etapa "Time" para adicionar membros antes de definir responsáveis pelas etapas.
                  </p>
                </div>
              </>
            ) : (
              <Select value={responsavelEmail} onValueChange={setResponsavelEmail}>
                <SelectTrigger className="focus-visible:ring-2 focus-visible:ring-[#E74266]/40">
                  <SelectValue placeholder="Selecione um responsável" />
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
              Agentes de IA para Apoio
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
            {editingIndex !== null ? "Salvar Alterações" : "+ Adicionar Etapa"}
          </Button>

          {editingIndex !== null && (
            <Button
              variant="outline"
              onClick={resetEtapaForm}
              className="w-full"
            >
              Cancelar Edição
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
          Documentação de Apoio
        </h3>
        <p className="text-slate-600 text-sm mb-4">
          Para auxiliar na definição do escopo e objetivos, baixe nossos materiais de referência:
        </p>
        <div className="flex gap-3 flex-wrap">
          <Button
            variant="outline"
            size="sm"
            className="border-blue-300 text-blue-700 hover:bg-blue-100"
            onClick={() => window.open("/docs/template-escopo.pdf", "_blank")}
          >
            <FileText className="w-4 h-4 mr-2" />
            Template de Escopo
          </Button>
          <Button
            variant="outline"
            size="sm"
            className="border-blue-300 text-blue-700 hover:bg-blue-100"
            onClick={() => window.open("/docs/guia-escopo.pdf", "_blank")}
          >
            <BookOpen className="w-4 h-4 mr-2" />
            Guia de Escopo
          </Button>
        </div>
      </div>

      {/* Dica */}
      <div className="flex items-start gap-3 p-4 bg-slate-50 rounded-lg border border-slate-200">
        <Info className="w-5 h-5 text-slate-500 mt-0.5 flex-shrink-0" />
        <p className="text-sm text-slate-600">
          <strong>Dica:</strong> Defina objetivos específicos e mensuráveis para facilitar o acompanhamento e avaliação dos resultados.
        </p>
      </div>
    </div>
  );
};

export default ScheduleForm;