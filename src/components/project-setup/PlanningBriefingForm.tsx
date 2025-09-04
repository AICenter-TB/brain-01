import { useState, useEffect } from "react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Checkbox } from "@/components/ui/checkbox";
import { Badge } from "@/components/ui/badge";
import { Progress } from "@/components/ui/progress";
import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from "@/components/ui/tooltip";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { X, Plus, HelpCircle, Save, Upload } from "lucide-react";
import { toast } from "sonner";
import { useBriefingProgress } from "@/hooks/useBriefingProgress";
import { useBriefingAutosave } from "@/hooks/useBriefingAutosave";

interface BriefingData {
  periodo: {
    inicio: string;
    fim: string;
  };
  objetivos: string[];
  personas: string[];
  canais: Array<{
    nome: string;
    frequencia: string;
    objetivo: string;
  }>;
  pilares: string[];
  temas: string[];
  tomDeVoz: string;
  ctas: string[];
  restricoes: string;
  idiomas: string[];
  metricas: string[];
  aprovador: {
    nome: string;
    email: string;
  };
  observacoes: string;
  // Novos campos
  orcamento?: string;
  concorrentes?: string[];
  materiaisExistentes?: string;
  historicoComConcorrente?: string;
  sazonalidades?: string;
}

interface Props {
  onSubmit: (briefing: BriefingData) => void;
  onCancel: () => void;
  isLoading?: boolean;
}

const OBJETIVOS_OPCOES = [
  "Awareness (Reconhecimento de marca)",
  "Geração de leads",
  "Autoridade no mercado",
  "Vendas diretas",
  "Engajamento",
  "Tráfego para website",
  "Educação do mercado"
];

const CANAIS_OPCOES = [
  "LinkedIn",
  "Instagram", 
  "Facebook",
  "Twitter/X",
  "YouTube",
  "Newsletter",
  "Blog",
  "WhatsApp"
];

const PILARES_OPCOES = [
  "Educacional",
  "Institucional",
  "Promocional",
  "Tendências do setor",
  "Cases de sucesso",
  "Thought leadership",
  "Bastidores",
  "Comunidade"
];

const TOM_DE_VOZ_OPCOES = [
  "Direto e consultivo",
  "Profissional e técnico",
  "Informal e próximo",
  "Inspiracional",
  "Educativo",
  "Conversacional"
];

const METRICAS_OPCOES = [
  "Alcance",
  "Impressões",
  "Engajamento",
  "Cliques",
  "Conversões",
  "Leads",
  "Taxa de abertura",
  "CTR",
  "Share of voice"
];

const ORCAMENTO_OPCOES = [
  "Até R$ 10.000",
  "R$ 10.000 - R$ 50.000",
  "R$ 50.000 - R$ 100.000",
  "R$ 100.000 - R$ 500.000",
  "Acima de R$ 500.000",
  "A definir"
];

const TOOLTIPS = {
  periodo: "Defina o período de execução da campanha de marketing",
  objetivos: "Selecione os principais objetivos que deseja alcançar",
  personas: "Descreva seu público-alvo ideal para segmentação",
  canais: "Escolha os canais onde será feita a divulgação e sua frequência",
  pilares: "Pilares de conteúdo ajudam a organizar temas e mensagens",
  temas: "Temas específicos do seu negócio ou setor",
  tomDeVoz: "O tom de comunicação da sua marca",
  ctas: "Ações que você quer que o público execute",
  metricas: "Como você vai medir o sucesso da campanha",
  orcamento: "Orçamento disponível para toda a campanha",
  concorrentes: "Principais concorrentes para análise e diferenciação",
  materiais: "Assets já disponíveis como logos, fotos, vídeos",
  historico: "O que já foi testado anteriormente e os resultados",
  sazonalidades: "Épocas do ano importantes para seu negócio"
};

export default function PlanningBriefingForm({ onSubmit, onCancel, isLoading = false }: Props) {
  const [briefing, setBriefing] = useState<BriefingData>({
    periodo: { inicio: "", fim: "" },
    objetivos: [],
    personas: [],
    canais: [],
    pilares: [],
    temas: [],
    tomDeVoz: "",
    ctas: [],
    restricoes: "",
    idiomas: ["Português"],
    metricas: [],
    aprovador: { nome: "", email: "" },
    observacoes: "",
    orcamento: "",
    concorrentes: [],
    materiaisExistentes: "",
    historicoComConcorrente: "",
    sazonalidades: ""
  });

  const [newPersona, setNewPersona] = useState("");
  const [newTema, setNewTema] = useState("");
  const [newCta, setNewCta] = useState("");
  const [newCanal, setNewCanal] = useState({ nome: "", frequencia: "", objetivo: "" });
  const [newConcorrente, setNewConcorrente] = useState("");
  const [showDraftAlert, setShowDraftAlert] = useState(false);

  const { progress, completedSections } = useBriefingProgress(briefing);
  const { loadDraft, clearDraft } = useBriefingAutosave(briefing);

  // Carregar rascunho ao montar o componente
  useEffect(() => {
    const draft = loadDraft();
    if (draft && Object.keys(draft).length > 0) {
      setShowDraftAlert(true);
    }
  }, []);

  const loadDraftData = () => {
    const draft = loadDraft();
    if (draft) {
      setBriefing(draft);
      setShowDraftAlert(false);
      toast.success("Rascunho carregado com sucesso");
    }
  };

  const dismissDraft = () => {
    clearDraft();
    setShowDraftAlert(false);
  };

  const addPersona = () => {
    if (newPersona.trim()) {
      setBriefing(prev => ({
        ...prev,
        personas: [...prev.personas, newPersona.trim()]
      }));
      setNewPersona("");
    }
  };

  const addTema = () => {
    if (newTema.trim()) {
      setBriefing(prev => ({
        ...prev,
        temas: [...prev.temas, newTema.trim()]
      }));
      setNewTema("");
    }
  };

  const addCta = () => {
    if (newCta.trim()) {
      setBriefing(prev => ({
        ...prev,
        ctas: [...prev.ctas, newCta.trim()]
      }));
      setNewCta("");
    }
  };

  const addConcorrente = () => {
    if (newConcorrente.trim()) {
      setBriefing(prev => ({
        ...prev,
        concorrentes: [...(prev.concorrentes || []), newConcorrente.trim()]
      }));
      setNewConcorrente("");
    }
  };

  const addCanal = () => {
    if (newCanal.nome && newCanal.frequencia && newCanal.objetivo) {
      setBriefing(prev => ({
        ...prev,
        canais: [...prev.canais, newCanal]
      }));
      setNewCanal({ nome: "", frequencia: "", objetivo: "" });
    }
  };

  const removeItem = (array: string[], index: number, field: keyof BriefingData) => {
    setBriefing(prev => ({
      ...prev,
      [field]: array.filter((_, i) => i !== index)
    }));
  };

  const removeCanal = (index: number) => {
    setBriefing(prev => ({
      ...prev,
      canais: prev.canais.filter((_, i) => i !== index)
    }));
  };

  const toggleObjetivo = (objetivo: string) => {
    setBriefing(prev => ({
      ...prev,
      objetivos: prev.objetivos.includes(objetivo)
        ? prev.objetivos.filter(o => o !== objetivo)
        : [...prev.objetivos, objetivo]
    }));
  };

  const togglePilar = (pilar: string) => {
    setBriefing(prev => ({
      ...prev,
      pilares: prev.pilares.includes(pilar)
        ? prev.pilares.filter(p => p !== pilar)
        : [...prev.pilares, pilar]
    }));
  };

  const toggleMetrica = (metrica: string) => {
    setBriefing(prev => ({
      ...prev,
      metricas: prev.metricas.includes(metrica)
        ? prev.metricas.filter(m => m !== metrica)
        : [...prev.metricas, metrica]
    }));
  };

  const validateEmail = (email: string) => {
    const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
    return emailRegex.test(email);
  };

  const handleSubmit = () => {
    // Validação robusta
    const errors: string[] = [];

    if (!briefing.periodo.inicio || !briefing.periodo.fim) {
      errors.push("Período de campanha é obrigatório");
    }

    if (new Date(briefing.periodo.inicio) >= new Date(briefing.periodo.fim)) {
      errors.push("Data de fim deve ser posterior à data de início");
    }

    if (briefing.objetivos.length === 0) {
      errors.push("Selecione ao menos um objetivo");
    }

    if (briefing.personas.length === 0) {
      errors.push("Adicione ao menos uma persona");
    }

    if (briefing.canais.length === 0) {
      errors.push("Adicione ao menos um canal");
    }

    if (briefing.pilares.length === 0) {
      errors.push("Selecione ao menos um pilar de conteúdo");
    }

    if (!briefing.tomDeVoz) {
      errors.push("Selecione o tom de voz");
    }

    if (briefing.metricas.length === 0) {
      errors.push("Selecione ao menos uma métrica de sucesso");
    }

    if (!briefing.aprovador.nome.trim()) {
      errors.push("Nome do aprovador é obrigatório");
    }

    if (!briefing.aprovador.email.trim()) {
      errors.push("Email do aprovador é obrigatório");
    } else if (!validateEmail(briefing.aprovador.email)) {
      errors.push("Email do aprovador deve ser válido");
    }

    if (!briefing.orcamento) {
      errors.push("Informe o orçamento disponível");
    }

    if (errors.length > 0) {
      toast.error(`Corrija os seguintes campos: ${errors.join(", ")}`);
      return;
    }

    // Limpar rascunho ao enviar com sucesso
    clearDraft();
    onSubmit(briefing);
  };

  return (
    <TooltipProvider>
      <Card className="w-full max-w-4xl mx-auto">
        <CardHeader>
          <div className="flex justify-between items-start">
            <div>
              <CardTitle>Briefing para Planning de Marketing</CardTitle>
              <p className="text-sm text-muted-foreground mt-1">
                Preencha as informações para gerar seu planning personalizado
              </p>
            </div>
            <div className="text-right">
              <div className="text-sm text-muted-foreground mb-1">
                Progresso: {progress}%
              </div>
              <Progress value={progress} className="w-32" />
            </div>
          </div>
        </CardHeader>
        <CardContent className="space-y-6">
          {/* Alert de rascunho */}
          {showDraftAlert && (
            <Alert>
              <Save className="h-4 w-4" />
              <AlertDescription className="flex items-center justify-between">
                <span>Encontramos um rascunho salvo. Deseja carregá-lo?</span>
                <div className="flex gap-2">
                  <Button size="sm" variant="outline" onClick={loadDraftData}>
                    <Upload className="h-4 w-4 mr-1" />
                    Carregar
                  </Button>
                  <Button size="sm" variant="ghost" onClick={dismissDraft}>
                    Descartar
                  </Button>
                </div>
              </AlertDescription>
            </Alert>
          )}

          {/* Período */}
          <div className="space-y-4">
            <div className="flex items-center gap-2">
              <Label className="text-base font-medium">Período da Campanha</Label>
              <Tooltip>
                <TooltipTrigger>
                  <HelpCircle className="h-4 w-4 text-muted-foreground" />
                </TooltipTrigger>
                <TooltipContent>
                  <p>{TOOLTIPS.periodo}</p>
                </TooltipContent>
              </Tooltip>
            </div>
            <div className="grid grid-cols-2 gap-4">
              <div className="space-y-2">
                <Label htmlFor="inicio">Data de Início</Label>
                <Input
                  id="inicio"
                  type="date"
                  value={briefing.periodo.inicio}
                  onChange={(e) => setBriefing(prev => ({
                    ...prev,
                    periodo: { ...prev.periodo, inicio: e.target.value }
                  }))}
                />
              </div>
              <div className="space-y-2">
                <Label htmlFor="fim">Data de Fim</Label>
                <Input
                  id="fim"
                  type="date"
                  value={briefing.periodo.fim}
                  onChange={(e) => setBriefing(prev => ({
                    ...prev,
                    periodo: { ...prev.periodo, fim: e.target.value }
                  }))}
                />
              </div>
            </div>
          </div>

          {/* Orçamento */}
          <div className="space-y-4">
            <div className="flex items-center gap-2">
              <Label className="text-base font-medium">Orçamento Disponível</Label>
              <Tooltip>
                <TooltipTrigger>
                  <HelpCircle className="h-4 w-4 text-muted-foreground" />
                </TooltipTrigger>
                <TooltipContent>
                  <p>{TOOLTIPS.orcamento}</p>
                </TooltipContent>
              </Tooltip>
            </div>
            <Select value={briefing.orcamento} onValueChange={(value) => setBriefing(prev => ({...prev, orcamento: value}))}>
              <SelectTrigger>
                <SelectValue placeholder="Selecione a faixa de orçamento" />
              </SelectTrigger>
              <SelectContent>
                {ORCAMENTO_OPCOES.map(opcao => (
                  <SelectItem key={opcao} value={opcao}>{opcao}</SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>

          {/* Objetivos */}
          <div className="space-y-4">
            <div className="flex items-center gap-2">
              <Label className="text-base font-medium">Objetivos da Campanha</Label>
              <Tooltip>
                <TooltipTrigger>
                  <HelpCircle className="h-4 w-4 text-muted-foreground" />
                </TooltipTrigger>
                <TooltipContent>
                  <p>{TOOLTIPS.objetivos}</p>
                </TooltipContent>
              </Tooltip>
            </div>
            <div className="grid grid-cols-2 gap-2">
              {OBJETIVOS_OPCOES.map(objetivo => (
                <div key={objetivo} className="flex items-center space-x-2">
                  <Checkbox
                    id={objetivo}
                    checked={briefing.objetivos.includes(objetivo)}
                    onCheckedChange={() => toggleObjetivo(objetivo)}
                  />
                  <Label htmlFor={objetivo} className="text-sm">{objetivo}</Label>
                </div>
              ))}
            </div>
            {briefing.objetivos.length > 0 && (
              <div className="text-sm text-green-600">
                ✓ {briefing.objetivos.length} objetivo(s) selecionado(s)
              </div>
            )}
          </div>

          {/* Personas */}
          <div className="space-y-4">
            <div className="flex items-center gap-2">
              <Label className="text-base font-medium">Personas/Público-Alvo</Label>
              <Tooltip>
                <TooltipTrigger>
                  <HelpCircle className="h-4 w-4 text-muted-foreground" />
                </TooltipTrigger>
                <TooltipContent>
                  <p>{TOOLTIPS.personas}</p>
                </TooltipContent>
              </Tooltip>
            </div>
            <div className="flex gap-2">
              <Input
                placeholder="Ex: CEO de startups, Marketing Manager..."
                value={newPersona}
                onChange={(e) => setNewPersona(e.target.value)}
                onKeyDown={(e) => e.key === 'Enter' && addPersona()}
              />
              <Button onClick={addPersona} variant="outline" size="sm">
                <Plus className="h-4 w-4" />
              </Button>
            </div>
            <div className="flex flex-wrap gap-2">
              {briefing.personas.map((persona, index) => (
                <Badge key={index} variant="secondary" className="flex items-center gap-1">
                  {persona}
                  <X
                    className="h-3 w-3 cursor-pointer"
                    onClick={() => removeItem(briefing.personas, index, 'personas')}
                  />
                </Badge>
              ))}
            </div>
          </div>

          {/* Concorrentes */}
          <div className="space-y-4">
            <div className="flex items-center gap-2">
              <Label className="text-base font-medium">Principais Concorrentes</Label>
              <Tooltip>
                <TooltipTrigger>
                  <HelpCircle className="h-4 w-4 text-muted-foreground" />
                </TooltipTrigger>
                <TooltipContent>
                  <p>{TOOLTIPS.concorrentes}</p>
                </TooltipContent>
              </Tooltip>
            </div>
            <div className="flex gap-2">
              <Input
                placeholder="Ex: Empresa X, Marca Y..."
                value={newConcorrente}
                onChange={(e) => setNewConcorrente(e.target.value)}
                onKeyDown={(e) => e.key === 'Enter' && addConcorrente()}
              />
              <Button onClick={addConcorrente} variant="outline" size="sm">
                <Plus className="h-4 w-4" />
              </Button>
            </div>
            <div className="flex flex-wrap gap-2">
              {briefing.concorrentes?.map((concorrente, index) => (
                <Badge key={index} variant="secondary" className="flex items-center gap-1">
                  {concorrente}
                  <X
                    className="h-3 w-3 cursor-pointer"
                    onClick={() => removeItem(briefing.concorrentes || [], index, 'concorrentes')}
                  />
                </Badge>
              ))}
            </div>
          </div>

          {/* Canais */}
          <div className="space-y-4">
            <div className="flex items-center gap-2">
              <Label className="text-base font-medium">Canais e Cadência</Label>
              <Tooltip>
                <TooltipTrigger>
                  <HelpCircle className="h-4 w-4 text-muted-foreground" />
                </TooltipTrigger>
                <TooltipContent>
                  <p>{TOOLTIPS.canais}</p>
                </TooltipContent>
              </Tooltip>
            </div>
            <div className="grid grid-cols-4 gap-2">
              <Select value={newCanal.nome} onValueChange={(value) => setNewCanal(prev => ({...prev, nome: value}))}>
                <SelectTrigger>
                  <SelectValue placeholder="Canal" />
                </SelectTrigger>
                <SelectContent>
                  {CANAIS_OPCOES.map(canal => (
                    <SelectItem key={canal} value={canal}>{canal}</SelectItem>
                  ))}
                </SelectContent>
              </Select>
              <Input
                placeholder="Ex: 3x/semana"
                value={newCanal.frequencia}
                onChange={(e) => setNewCanal(prev => ({...prev, frequencia: e.target.value}))}
              />
              <Input
                placeholder="Objetivo do canal"
                value={newCanal.objetivo}
                onChange={(e) => setNewCanal(prev => ({...prev, objetivo: e.target.value}))}
              />
              <Button onClick={addCanal} variant="outline" size="sm">
                <Plus className="h-4 w-4" />
              </Button>
            </div>
            <div className="space-y-2">
              {briefing.canais.map((canal, index) => (
                <div key={index} className="flex items-center justify-between bg-muted p-2 rounded">
                  <span className="text-sm">
                    <strong>{canal.nome}</strong> - {canal.frequencia} - {canal.objetivo}
                  </span>
                  <X className="h-4 w-4 cursor-pointer" onClick={() => removeCanal(index)} />
                </div>
              ))}
            </div>
          </div>

          {/* Pilares */}
          <div className="space-y-4">
            <div className="flex items-center gap-2">
              <Label className="text-base font-medium">Pilares de Conteúdo</Label>
              <Tooltip>
                <TooltipTrigger>
                  <HelpCircle className="h-4 w-4 text-muted-foreground" />
                </TooltipTrigger>
                <TooltipContent>
                  <p>{TOOLTIPS.pilares}</p>
                </TooltipContent>
              </Tooltip>
            </div>
            <div className="grid grid-cols-2 gap-2">
              {PILARES_OPCOES.map(pilar => (
                <div key={pilar} className="flex items-center space-x-2">
                  <Checkbox
                    id={pilar}
                    checked={briefing.pilares.includes(pilar)}
                    onCheckedChange={() => togglePilar(pilar)}
                  />
                  <Label htmlFor={pilar} className="text-sm">{pilar}</Label>
                </div>
              ))}
            </div>
          </div>

          {/* Temas */}
          <div className="space-y-4">
            <div className="flex items-center gap-2">
              <Label className="text-base font-medium">Temas Específicos</Label>
              <Tooltip>
                <TooltipTrigger>
                  <HelpCircle className="h-4 w-4 text-muted-foreground" />
                </TooltipTrigger>
                <TooltipContent>
                  <p>{TOOLTIPS.temas}</p>
                </TooltipContent>
              </Tooltip>
            </div>
            <div className="flex gap-2">
              <Input
                placeholder="Ex: IA no marketing, ROI de campanhas..."
                value={newTema}
                onChange={(e) => setNewTema(e.target.value)}
                onKeyDown={(e) => e.key === 'Enter' && addTema()}
              />
              <Button onClick={addTema} variant="outline" size="sm">
                <Plus className="h-4 w-4" />
              </Button>
            </div>
            <div className="flex flex-wrap gap-2">
              {briefing.temas.map((tema, index) => (
                <Badge key={index} variant="secondary" className="flex items-center gap-1">
                  {tema}
                  <X
                    className="h-3 w-3 cursor-pointer"
                    onClick={() => removeItem(briefing.temas, index, 'temas')}
                  />
                </Badge>
              ))}
            </div>
          </div>

          {/* Tom de Voz */}
          <div className="space-y-4">
            <div className="flex items-center gap-2">
              <Label className="text-base font-medium">Tom de Voz</Label>
              <Tooltip>
                <TooltipTrigger>
                  <HelpCircle className="h-4 w-4 text-muted-foreground" />
                </TooltipTrigger>
                <TooltipContent>
                  <p>{TOOLTIPS.tomDeVoz}</p>
                </TooltipContent>
              </Tooltip>
            </div>
            <Select value={briefing.tomDeVoz} onValueChange={(value) => setBriefing(prev => ({...prev, tomDeVoz: value}))}>
              <SelectTrigger>
                <SelectValue placeholder="Selecione o tom de voz" />
              </SelectTrigger>
              <SelectContent>
                {TOM_DE_VOZ_OPCOES.map(tom => (
                  <SelectItem key={tom} value={tom}>{tom}</SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>

          {/* CTAs */}
          <div className="space-y-4">
            <div className="flex items-center gap-2">
              <Label className="text-base font-medium">CTAs Principais</Label>
              <Tooltip>
                <TooltipTrigger>
                  <HelpCircle className="h-4 w-4 text-muted-foreground" />
                </TooltipTrigger>
                <TooltipContent>
                  <p>{TOOLTIPS.ctas}</p>
                </TooltipContent>
              </Tooltip>
            </div>
            <div className="flex gap-2">
              <Input
                placeholder="Ex: Agende uma demo, Baixe o e-book..."
                value={newCta}
                onChange={(e) => setNewCta(e.target.value)}
                onKeyDown={(e) => e.key === 'Enter' && addCta()}
              />
              <Button onClick={addCta} variant="outline" size="sm">
                <Plus className="h-4 w-4" />
              </Button>
            </div>
            <div className="flex flex-wrap gap-2">
              {briefing.ctas.map((cta, index) => (
                <Badge key={index} variant="secondary" className="flex items-center gap-1">
                  {cta}
                  <X
                    className="h-3 w-3 cursor-pointer"
                    onClick={() => removeItem(briefing.ctas, index, 'ctas')}
                  />
                </Badge>
              ))}
            </div>
          </div>

          {/* Métricas */}
          <div className="space-y-4">
            <div className="flex items-center gap-2">
              <Label className="text-base font-medium">Métricas de Sucesso</Label>
              <Tooltip>
                <TooltipTrigger>
                  <HelpCircle className="h-4 w-4 text-muted-foreground" />
                </TooltipTrigger>
                <TooltipContent>
                  <p>{TOOLTIPS.metricas}</p>
                </TooltipContent>
              </Tooltip>
            </div>
            <div className="grid grid-cols-3 gap-2">
              {METRICAS_OPCOES.map(metrica => (
                <div key={metrica} className="flex items-center space-x-2">
                  <Checkbox
                    id={metrica}
                    checked={briefing.metricas.includes(metrica)}
                    onCheckedChange={() => toggleMetrica(metrica)}
                  />
                  <Label htmlFor={metrica} className="text-sm">{metrica}</Label>
                </div>
              ))}
            </div>
          </div>

          {/* Materiais Existentes */}
          <div className="space-y-4">
            <div className="flex items-center gap-2">
              <Label className="text-base font-medium">Materiais/Assets Existentes</Label>
              <Tooltip>
                <TooltipTrigger>
                  <HelpCircle className="h-4 w-4 text-muted-foreground" />
                </TooltipTrigger>
                <TooltipContent>
                  <p>{TOOLTIPS.materiais}</p>
                </TooltipContent>
              </Tooltip>
            </div>
            <Textarea
              placeholder="Descreva que tipo de materiais já possui: logos, fotos, vídeos, templates, etc."
              value={briefing.materiaisExistentes}
              onChange={(e) => setBriefing(prev => ({...prev, materiaisExistentes: e.target.value}))}
            />
          </div>

          {/* Histórico */}
          <div className="space-y-4">
            <div className="flex items-center gap-2">
              <Label className="text-base font-medium">Histórico de Campanhas</Label>
              <Tooltip>
                <TooltipTrigger>
                  <HelpCircle className="h-4 w-4 text-muted-foreground" />
                </TooltipTrigger>
                <TooltipContent>
                  <p>{TOOLTIPS.historico}</p>
                </TooltipContent>
              </Tooltip>
            </div>
            <Textarea
              placeholder="Conte sobre campanhas anteriores: o que funcionou, o que não funcionou, aprendizados..."
              value={briefing.historicoComConcorrente}
              onChange={(e) => setBriefing(prev => ({...prev, historicoComConcorrente: e.target.value}))}
            />
          </div>

          {/* Sazonalidades */}
          <div className="space-y-4">
            <div className="flex items-center gap-2">
              <Label className="text-base font-medium">Sazonalidades e Datas Importantes</Label>
              <Tooltip>
                <TooltipTrigger>
                  <HelpCircle className="h-4 w-4 text-muted-foreground" />
                </TooltipTrigger>
                <TooltipContent>
                  <p>{TOOLTIPS.sazonalidades}</p>
                </TooltipContent>
              </Tooltip>
            </div>
            <Textarea
              placeholder="Ex: Black Friday, Natal, início do ano letivo, eventos do setor..."
              value={briefing.sazonalidades}
              onChange={(e) => setBriefing(prev => ({...prev, sazonalidades: e.target.value}))}
            />
          </div>

          {/* Restrições */}
          <div className="space-y-4">
            <Label htmlFor="restricoes" className="text-base font-medium">Restrições e Observações</Label>
            <Textarea
              id="restricoes"
              placeholder="Ex: Não usar certas palavras, evitar concorrentes específicos, compliance..."
              value={briefing.restricoes}
              onChange={(e) => setBriefing(prev => ({...prev, restricoes: e.target.value}))}
            />
          </div>

          {/* Aprovador */}
          <div className="space-y-4">
            <Label className="text-base font-medium">Dados do Aprovador</Label>
            <div className="grid grid-cols-2 gap-4">
              <div className="space-y-2">
                <Label htmlFor="aprovador-nome">Nome do Aprovador *</Label>
                <Input
                  id="aprovador-nome"
                  value={briefing.aprovador.nome}
                  onChange={(e) => setBriefing(prev => ({
                    ...prev,
                    aprovador: { ...prev.aprovador, nome: e.target.value }
                  }))}
                />
              </div>
              <div className="space-y-2">
                <Label htmlFor="aprovador-email">Email do Aprovador *</Label>
                <Input
                  id="aprovador-email"
                  type="email"
                  value={briefing.aprovador.email}
                  onChange={(e) => setBriefing(prev => ({
                    ...prev,
                    aprovador: { ...prev.aprovador, email: e.target.value }
                  }))}
                />
              </div>
            </div>
          </div>

          {/* Observações Adicionais */}
          <div className="space-y-4">
            <Label htmlFor="observacoes" className="text-base font-medium">Observações Adicionais</Label>
            <Textarea
              id="observacoes"
              placeholder="Informações extras, contexto adicional..."
              value={briefing.observacoes}
              onChange={(e) => setBriefing(prev => ({...prev, observacoes: e.target.value}))}
            />
          </div>

          {/* Resumo do Progresso */}
          <div className="bg-muted/50 p-4 rounded-lg">
            <h4 className="font-medium mb-2">Resumo do Progresso</h4>
            <div className="text-sm text-muted-foreground">
              <p>Seções completas: {completedSections.join(", ") || "Nenhuma"}</p>
              <p className="mt-1">
                {progress < 60 && "Continue preenchendo para ter um briefing mais completo"}
                {progress >= 60 && progress < 80 && "Ótimo progresso! Algumas informações adicionais podem ajudar"}
                {progress >= 80 && "Briefing quase completo! Excelente!"}
              </p>
            </div>
          </div>

          {/* Botões */}
          <div className="flex gap-2 justify-end">
            <Button variant="outline" onClick={onCancel}>
              Cancelar
            </Button>
            <Button onClick={handleSubmit} disabled={isLoading || progress < 40}>
              {isLoading ? "Gerando Planning..." : "Gerar Planning"}
            </Button>
          </div>
        </CardContent>
      </Card>
    </TooltipProvider>
  );
}