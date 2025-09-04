import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Checkbox } from "@/components/ui/checkbox";
import { Badge } from "@/components/ui/badge";
import { X, Plus } from "lucide-react";
import { toast } from "sonner";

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
    observacoes: ""
  });

  const [newPersona, setNewPersona] = useState("");
  const [newTema, setNewTema] = useState("");
  const [newCta, setNewCta] = useState("");
  const [newCanal, setNewCanal] = useState({ nome: "", frequencia: "", objetivo: "" });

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

  const handleSubmit = () => {
    // Validação básica
    if (!briefing.periodo.inicio || !briefing.periodo.fim) {
      toast.error("Período é obrigatório");
      return;
    }
    if (briefing.objetivos.length === 0) {
      toast.error("Selecione ao menos um objetivo");
      return;
    }
    if (briefing.canais.length === 0) {
      toast.error("Adicione ao menos um canal");
      return;
    }
    if (!briefing.aprovador.nome || !briefing.aprovador.email) {
      toast.error("Dados do aprovador são obrigatórios");
      return;
    }

    onSubmit(briefing);
  };

  return (
    <Card className="w-full max-w-4xl mx-auto">
      <CardHeader>
        <CardTitle>Briefing para Planning de Marketing</CardTitle>
      </CardHeader>
      <CardContent className="space-y-6">
        {/* Período */}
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

        {/* Objetivos */}
        <div className="space-y-2">
          <Label>Objetivos da Campanha</Label>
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
        </div>

        {/* Personas */}
        <div className="space-y-2">
          <Label>Personas</Label>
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

        {/* Canais */}
        <div className="space-y-2">
          <Label>Canais e Cadência</Label>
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
        <div className="space-y-2">
          <Label>Pilares de Conteúdo</Label>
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
        <div className="space-y-2">
          <Label>Temas Específicos</Label>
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
        <div className="space-y-2">
          <Label>Tom de Voz</Label>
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
        <div className="space-y-2">
          <Label>CTAs Principais</Label>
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
        <div className="space-y-2">
          <Label>Métricas de Sucesso</Label>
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

        {/* Restrições */}
        <div className="space-y-2">
          <Label htmlFor="restricoes">Restrições e Observações</Label>
          <Textarea
            id="restricoes"
            placeholder="Ex: Não usar certas palavras, evitar concorrentes específicos, compliance..."
            value={briefing.restricoes}
            onChange={(e) => setBriefing(prev => ({...prev, restricoes: e.target.value}))}
          />
        </div>

        {/* Aprovador */}
        <div className="grid grid-cols-2 gap-4">
          <div className="space-y-2">
            <Label htmlFor="aprovador-nome">Nome do Aprovador</Label>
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
            <Label htmlFor="aprovador-email">Email do Aprovador</Label>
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

        {/* Observações Adicionais */}
        <div className="space-y-2">
          <Label htmlFor="observacoes">Observações Adicionais</Label>
          <Textarea
            id="observacoes"
            placeholder="Informações extras, contexto adicional..."
            value={briefing.observacoes}
            onChange={(e) => setBriefing(prev => ({...prev, observacoes: e.target.value}))}
          />
        </div>

        {/* Botões */}
        <div className="flex gap-2 justify-end">
          <Button variant="outline" onClick={onCancel}>
            Cancelar
          </Button>
          <Button onClick={handleSubmit} disabled={isLoading}>
            {isLoading ? "Gerando Planning..." : "Gerar Planning"}
          </Button>
        </div>
      </CardContent>
    </Card>
  );
}