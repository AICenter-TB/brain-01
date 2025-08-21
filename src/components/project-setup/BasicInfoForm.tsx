import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { Upload, Info } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { useToast } from "@/hooks/use-toast";
import { 
  basicInfoSchema, 
  type BasicInfoFormData, 
  PROJECT_TYPES, 
  CLIENTS, 
  SECTORS 
} from "@/lib/validation/projectSchemas";
import DocumentationSupport from "./DocumentationSupport";

interface BasicInfoFormProps {
  onSubmit: (data: BasicInfoFormData) => void;
  defaultValues?: Partial<BasicInfoFormData>;
}

const BasicInfoForm = ({ onSubmit, defaultValues }: BasicInfoFormProps) => {
  const { toast } = useToast();
  
  const {
    register,
    handleSubmit,
    setValue,
    watch,
    formState: { errors, isValid },
    reset
  } = useForm<BasicInfoFormData>({
    resolver: zodResolver(basicInfoSchema),
    defaultValues,
    mode: "onChange"
  });

  const watchedValues = watch();

  const handleFileUpload = (event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    if (!file) return;

    if (file.type !== "application/json") {
      toast({
        variant: "destructive",
        title: "Arquivo inválido",
        description: "Por favor, selecione um arquivo JSON válido."
      });
      return;
    }

    const reader = new FileReader();
    reader.onload = (e) => {
      try {
        const jsonData = JSON.parse(e.target?.result as string);
        
        // Validate and populate form fields
        if (jsonData.nomeProjeto) setValue("nomeProjeto", jsonData.nomeProjeto);
        if (jsonData.tipoProjeto) setValue("tipoProjeto", jsonData.tipoProjeto);
        if (jsonData.cliente) setValue("cliente", jsonData.cliente);
        if (jsonData.setor) setValue("setor", jsonData.setor);
        if (jsonData.descricao) setValue("descricao", jsonData.descricao);

        toast({
          title: "Sucesso",
          description: "Informações carregadas com sucesso."
        });
      } catch (error) {
        toast({
          variant: "destructive", 
          title: "Erro no arquivo",
          description: "Arquivo inválido. Use um JSON no formato esperado."
        });
      }
    };
    reader.readAsText(file);

    // Reset file input
    event.target.value = "";
  };

  return (
    <div className="bg-white border border-slate-200 rounded-2xl p-8 shadow-sm">
      {/* Card Header */}
      <div className="flex items-center justify-between mb-6">
        <h2 className="text-xl font-semibold text-[#110039]">
          1 – Informações Básicas
        </h2>
        <div>
          <input
            type="file"
            accept=".json"
            onChange={handleFileUpload}
            className="hidden"
            id="upload-info"
          />
          <Button
            variant="ghost"
            size="sm"
            className="h-9 px-3 text-sm border border-slate-200 hover:bg-slate-50"
            onClick={() => document.getElementById("upload-info")?.click()}
          >
            <Upload className="w-4 h-4 mr-2" />
            Upload Informações
          </Button>
        </div>
      </div>

      {/* Form */}
      <form onSubmit={handleSubmit(onSubmit)} className="space-y-4">
        {/* First Row: Nome do Projeto e Tipo de Projeto */}
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {/* Nome do Projeto */}
          <div className="space-y-2">
            <Label htmlFor="nomeProjeto" className="text-sm font-medium text-slate-700">
              Nome do Projeto *
            </Label>
            <Input
              id="nomeProjeto"
              {...register("nomeProjeto")}
              placeholder="Ex: Diagnóstico Digital Empresa ABC"
              className={errors.nomeProjeto ? "border-red-500" : ""}
            />
            {errors.nomeProjeto && (
              <p className="text-red-500 text-sm">{errors.nomeProjeto.message}</p>
            )}
          </div>

          {/* Tipo de Projeto */}
          <div className="space-y-2">
            <Label htmlFor="tipoProjeto" className="text-sm font-medium text-slate-700">
              Tipo de Projeto *
            </Label>
            <Select value={watchedValues.tipoProjeto} onValueChange={(value) => setValue("tipoProjeto", value)}>
              <SelectTrigger className={errors.tipoProjeto ? "border-red-500" : ""}>
                <SelectValue placeholder="Selecione o tipo" />
              </SelectTrigger>
              <SelectContent>
                {PROJECT_TYPES.map((type) => (
                  <SelectItem key={type} value={type}>
                    {type}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
            {errors.tipoProjeto && (
              <p className="text-red-500 text-sm">{errors.tipoProjeto.message}</p>
            )}
          </div>
        </div>

        {/* Second Row: Cliente e Setor/Indústria */}
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {/* Cliente */}
          <div className="space-y-2">
            <Label htmlFor="cliente" className="text-sm font-medium text-slate-700">
              Cliente *
            </Label>
            <Select value={watchedValues.cliente} onValueChange={(value) => setValue("cliente", value)}>
              <SelectTrigger className={errors.cliente ? "border-red-500" : ""}>
                <SelectValue placeholder="Selecione um cliente" />
              </SelectTrigger>
              <SelectContent>
                {CLIENTS.map((client) => (
                  <SelectItem key={client} value={client}>
                    {client}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
            {errors.cliente && (
              <p className="text-red-500 text-sm">{errors.cliente.message}</p>
            )}
          </div>

          {/* Setor/Indústria */}
          <div className="space-y-2">
            <Label htmlFor="setor" className="text-sm font-medium text-slate-700">
              Setor/Indústria *
            </Label>
            <Select value={watchedValues.setor} onValueChange={(value) => setValue("setor", value)}>
              <SelectTrigger className={errors.setor ? "border-red-500" : ""}>
                <SelectValue placeholder="Selecione o setor" />
              </SelectTrigger>
              <SelectContent>
                {SECTORS.map((sector) => (
                  <SelectItem key={sector} value={sector}>
                    {sector}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
            {errors.setor && (
              <p className="text-red-500 text-sm">{errors.setor.message}</p>
            )}
          </div>
        </div>

        {/* Descrição do Projeto */}
        <div className="space-y-2">
          <Label htmlFor="descricao" className="text-sm font-medium text-slate-700">
            Descrição do Projeto *
          </Label>
          <Textarea
            id="descricao"
            {...register("descricao")}
            placeholder="Descreva os principais objetivos e contexto do projeto"
            className={`min-h-[150px] ${errors.descricao ? "border-red-500" : ""}`}
          />
          {errors.descricao && (
            <p className="text-red-500 text-sm">{errors.descricao.message}</p>
          )}
        </div>

        {/* Documentation Support */}
        <DocumentationSupport />

        {/* Hint */}
        <div className="flex items-start gap-3 p-4 bg-slate-50 rounded-lg border border-slate-200 mt-6">
          <Info className="w-5 h-5 text-slate-400 mt-0.5 flex-shrink-0" />
          <p className="text-sm text-slate-600 leading-relaxed">
            Uma descrição clara ajudará nossos agentes a fornecer recomendações mais precisas 
            e personalizadas para seu projeto.
          </p>
        </div>

        {/* Form submission is handled by parent component */}
      </form>
    </div>
  );
};

export default BasicInfoForm;