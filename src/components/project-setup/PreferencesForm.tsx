import { useState, useRef } from "react";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { Upload, Info, Download, BookOpen, FileText } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader } from "@/components/ui/card";
import { RadioGroup, RadioGroupItem } from "@/components/ui/radio-group";
import { Label } from "@/components/ui/label";
import { Badge } from "@/components/ui/badge";
import { Form, FormControl, FormField, FormItem, FormLabel, FormMessage } from "@/components/ui/form";
import { useToast } from "@/hooks/use-toast";
import { step5Schema, type Step5FormData } from "@/lib/validation/projectSchemas";

interface PreferencesFormProps {
  onSubmit: (data: Step5FormData) => void;
  defaultValues?: Step5FormData;
}

// AI Agents grouped by category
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

const COMMUNICATION_STYLES = [
  {
    value: "formal",
    title: "Formal",
    description: "Comunicação estruturada e documentada"
  },
  {
    value: "informal", 
    title: "Informal",
    description: "Comunicação casual e direta"
  },
  {
    value: "mista",
    title: "Mista", 
    description: "Formal quando necessário, informal no dia a dia"
  }
];

const PreferencesForm = ({ onSubmit, defaultValues }: PreferencesFormProps) => {
  const { toast } = useToast();
  const fileInputRef = useRef<HTMLInputElement>(null);
  const [selectedAgents, setSelectedAgents] = useState<string[]>(defaultValues?.agentesIA || []);

  const form = useForm<Step5FormData>({
    resolver: zodResolver(step5Schema),
    defaultValues: {
      comunicacao: defaultValues?.comunicacao,
      agentesIA: defaultValues?.agentesIA || []
    }
  });

  const handleFormSubmit = (data: Step5FormData) => {
    const finalData = {
      ...data,
      agentesIA: selectedAgents
    };
    onSubmit(finalData);
  };

  const toggleAgent = (agent: string) => {
    setSelectedAgents(prev => 
      prev.includes(agent) 
        ? prev.filter(a => a !== agent)
        : [...prev, agent]
    );
  };

  const handleUploadClick = () => {
    fileInputRef.current?.click();
  };

  const handleFileUpload = (event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    if (!file) return;

    if (file.type !== "application/json") {
      toast({
        variant: "destructive",
        title: "Arquivo inválido",
        description: "Selecione um arquivo JSON."
      });
      return;
    }

    const reader = new FileReader();
    reader.onload = (e) => {
      try {
        const data = JSON.parse(e.target?.result as string);
        
        if (data.preferencias) {
          const { comunicacao, agentesIA } = data.preferencias;
          
          if (comunicacao) {
            form.setValue("comunicacao", comunicacao);
          }
          
          if (agentesIA && Array.isArray(agentesIA)) {
            setSelectedAgents(agentesIA);
            form.setValue("agentesIA", agentesIA);
          }
          
          toast({
            title: "Arquivo carregado",
            description: "Preferências importadas com sucesso!"
          });
        } else {
          throw new Error("Formato inválido");
        }
      } catch (error) {
        toast({
          variant: "destructive",
          title: "Arquivo inválido",
          description: "Use o JSON no formato esperado."
        });
      }
    };
    reader.readAsText(file);
  };

  const handleDownloadTemplate = () => {
    const template = {
      preferencias: {
        comunicacao: "mista",
        agentesIA: ["Tendências", "Ideação", "Design UX/UI"]
      }
    };
    
    const blob = new Blob([JSON.stringify(template, null, 2)], { type: "application/json" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = "template-preferencias.json";
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
  };

  return (
    <Card className="w-full rounded-2xl border-slate-200">
      <CardHeader className="pb-4">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-3">
            <div className="w-8 h-8 bg-[#E74266] text-white rounded-full flex items-center justify-center text-sm font-medium">
              5
            </div>
            <div>
              <h2 className="text-xl font-semibold text-[#110039]">Preferências</h2>
              <p className="text-sm text-slate-500">Configurações avançadas</p>
            </div>
          </div>
          <div className="flex gap-2">
            <Button
              type="button"
              variant="ghost"
              size="sm"
              onClick={handleDownloadTemplate}
              className="flex items-center gap-2"
            >
              <Download className="w-4 h-4" />
              Template
            </Button>
            <Button
              type="button"
              variant="ghost"
              size="sm"
              onClick={handleUploadClick}
              className="flex items-center gap-2"
            >
              <Upload className="w-4 h-4" />
              Upload Informações
            </Button>
          </div>
        </div>
      </CardHeader>

      <CardContent className="space-y-8">
        <Form {...form}>
          <form onSubmit={form.handleSubmit(handleFormSubmit)} className="space-y-8">
            
            {/* Communication Style */}
            <div className="space-y-4">
              <FormField
                control={form.control}
                name="comunicacao"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel className="text-base font-medium text-[#110039]">
                      Estilo de Comunicação *
                    </FormLabel>
                    <FormControl>
                      <RadioGroup
                        value={field.value}
                        onValueChange={field.onChange}
                        className="grid gap-3"
                        role="radiogroup"
                      >
                        {COMMUNICATION_STYLES.map((style) => (
                          <div key={style.value} className="flex items-center space-x-3">
                            <RadioGroupItem 
                              value={style.value} 
                              id={style.value}
                              aria-checked={field.value === style.value}
                            />
                            <Label
                              htmlFor={style.value}
                              className={`flex-1 cursor-pointer p-4 rounded-xl border-2 transition-all ${
                                field.value === style.value
                                  ? 'border-[#E74266] bg-[#E74266]/5 text-[#110039]'
                                  : 'border-slate-200 hover:border-slate-300'
                              }`}
                            >
                              <div className="font-medium">{style.title}</div>
                              <div className="text-sm text-slate-500 mt-1">{style.description}</div>
                            </Label>
                          </div>
                        ))}
                      </RadioGroup>
                    </FormControl>
                    <FormMessage />
                  </FormItem>
                )}
              />
            </div>

            {/* AI Agents */}
            <div className="space-y-4">
              <div>
                <h3 className="text-base font-medium text-[#110039] mb-2">
                  Agentes de IA para Apoio
                </h3>
                <p className="text-sm text-slate-500 mb-4">
                  Selecione os agentes de IA que farão sentido para apoiar o projeto
                </p>
              </div>

              <div className="space-y-6">
                {Object.entries(AI_AGENTS_GROUPS).map(([category, agents]) => (
                  <div key={category}>
                    <h4 className="text-sm font-medium text-slate-700 mb-3">{category}</h4>
                    <div className="flex flex-wrap gap-2">
                      {agents.map((agent) => (
                        <Badge
                          key={agent}
                          variant="secondary"
                          className={`cursor-pointer px-3 py-1 text-xs transition-all ${
                            selectedAgents.includes(agent)
                              ? 'border-[#E74266] text-[#E74266] bg-[#E74266]/10'
                              : 'hover:bg-slate-100'
                          }`}
                          onClick={() => toggleAgent(agent)}
                          role="checkbox"
                          aria-checked={selectedAgents.includes(agent)}
                        >
                          {agent}
                        </Badge>
                      ))}
                    </div>
                  </div>
                ))}
              </div>
            </div>

            {/* Documentation Support */}
            <div className="bg-blue-50 border border-blue-200 rounded-xl p-4 mb-6">
              <h3 className="text-lg font-semibold text-slate-800 mb-2 flex items-center gap-2">
                <BookOpen className="w-5 h-5 text-blue-600" />
                Documentação de Apoio
              </h3>
              <p className="text-slate-600 text-sm mb-4">
                Para auxiliar na definição de preferências, baixe nossos materiais de referência:
              </p>
              <div className="flex gap-3 flex-wrap">
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  className="border-blue-300 text-blue-700 hover:bg-blue-100"
                  onClick={() => window.open("/docs/template-preferencias.pdf", "_blank")}
                >
                  <FileText className="w-4 h-4 mr-2" />
                  Template de Preferências
                </Button>
                <Button
                  type="button"
                  variant="outline" 
                  size="sm"
                  className="border-blue-300 text-blue-700 hover:bg-blue-100"
                  onClick={() => window.open("/docs/guia-preferencias.pdf", "_blank")}
                >
                  <BookOpen className="w-4 h-4 mr-2" />
                  Guia de Preferências
                </Button>
              </div>
            </div>

            {/* Tip */}
            <div className="flex items-start gap-3 p-4 bg-slate-50 rounded-xl">
              <Info className="w-5 h-5 text-slate-400 mt-0.5 flex-shrink-0" />
              <p className="text-sm text-slate-600">
                Defina um estilo de comunicação coerente com a cultura do cliente e selecione os agentes de IA que farão sentido para apoiar o projeto.
              </p>
            </div>

          </form>
        </Form>

        {/* Hidden file input */}
        <input
          ref={fileInputRef}
          type="file"
          accept=".json"
          onChange={handleFileUpload}
          className="hidden"
        />
      </CardContent>
    </Card>
  );
};

export default PreferencesForm;