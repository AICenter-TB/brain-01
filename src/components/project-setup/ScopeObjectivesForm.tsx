import { useForm, useFieldArray } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { Upload, Info, Plus, X, Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { useToast } from "@/hooks/use-toast";
import { useState } from "react";
import { 
  scopeObjectivesSchema, 
  type ScopeObjectivesFormData
} from "@/lib/validation/projectSchemas";

interface ScopeObjectivesFormProps {
  onSubmit: (data: ScopeObjectivesFormData) => void;
  defaultValues?: Partial<ScopeObjectivesFormData>;
}

const ScopeObjectivesForm = ({ onSubmit, defaultValues }: ScopeObjectivesFormProps) => {
  const { toast } = useToast();
  const [focusAreaInput, setFocusAreaInput] = useState("");
  
  const {
    register,
    handleSubmit,
    setValue,
    watch,
    control,
    formState: { errors }
  } = useForm<ScopeObjectivesFormData>({
    resolver: zodResolver(scopeObjectivesSchema),
    defaultValues: {
      areasFoco: defaultValues?.areasFoco || [],
      prioridades: defaultValues?.prioridades?.length ? defaultValues.prioridades : [""],
      objetivosEspecificos: defaultValues?.objetivosEspecificos?.length ? defaultValues.objetivosEspecificos : [""],
      dataInicio: defaultValues?.dataInicio || "",
      dataFimPrevista: defaultValues?.dataFimPrevista || "",
    },
    mode: "onChange"
  });

  const { fields: prioridadesFields, append: appendPrioridade, remove: removePrioridade } = useFieldArray({
    control,
    name: "prioridades" as const
  });

  const { fields: objetivosFields, append: appendObjetivo, remove: removeObjetivo } = useFieldArray({
    control,
    name: "objetivosEspecificos" as const
  });

  const watchedValues = watch();

  const addFocusArea = () => {
    if (focusAreaInput.trim()) {
      const currentAreas = watchedValues.areasFoco || [];
      setValue("areasFoco", [...currentAreas, focusAreaInput.trim()]);
      setFocusAreaInput("");
    }
  };

  const removeFocusArea = (index: number) => {
    const currentAreas = watchedValues.areasFoco || [];
    setValue("areasFoco", currentAreas.filter((_, i) => i !== index));
  };

  const handleFileUpload = (event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    if (!file) return;

    if (file.type !== "application/json") {
      toast({
        variant: "destructive",
        title: "Invalid file",
        description: "Please select a valid JSON file."
      });
      return;
    }

    const reader = new FileReader();
    reader.onload = (e) => {
      try {
        const jsonData = JSON.parse(e.target?.result as string);
        
        if (jsonData.areasDeFoco) setValue("areasFoco", jsonData.areasDeFoco);
        if (jsonData.prioridades) setValue("prioridades", jsonData.prioridades);
        if (jsonData.objetivosEspecificos) setValue("objetivosEspecificos", jsonData.objetivosEspecificos);
        if (jsonData.inicio) setValue("dataInicio", jsonData.inicio);
        if (jsonData.fimPrevisto) setValue("dataFimPrevista", jsonData.fimPrevisto);

        toast({
          title: "Success",
          description: "Information loaded successfully."
        });
      } catch (error) {
        toast({
          variant: "destructive", 
          title: "File error",
          description: "Invalid file. Use a JSON in the expected format."
        });
      }
    };
    reader.readAsText(file);

    event.target.value = "";
  };

  return (
    <div className="bg-white border border-slate-200 rounded-2xl p-8 shadow-sm">
      {/* Card Header */}
      <div className="flex items-center justify-between mb-6">
        <h2 className="text-xl font-semibold text-[#110039]">
          2 – Scope & Objectives
        </h2>
        <div>
          <input
            type="file"
            accept=".json"
            onChange={handleFileUpload}
            className="hidden"
            id="upload-scope-info"
          />
          <Button
            variant="ghost"
            size="sm"
            className="h-9 px-3 text-sm border border-slate-200 hover:bg-slate-50"
            onClick={() => document.getElementById("upload-scope-info")?.click()}
          >
            <Upload className="w-4 h-4 mr-2" />
            Upload Information
          </Button>
        </div>
      </div>

      {/* Form */}
      <form onSubmit={handleSubmit(onSubmit)} className="space-y-6">
        {/* Áreas de Foco */}
        <div className="space-y-2">
          <Label className="text-sm font-medium text-slate-700">
            Focus Areas *
          </Label>
          <div className="flex gap-2">
            <Input
              value={focusAreaInput}
              onChange={(e) => setFocusAreaInput(e.target.value)}
              placeholder="Ex: Digital Transformation, Process Optimization..."
              className={errors.areasFoco ? "border-red-500" : ""}
              onKeyDown={(e) => {
                if (e.key === "Enter") {
                  e.preventDefault();
                  addFocusArea();
                }
              }}
            />
            <Button
              type="button"
              onClick={addFocusArea}
              disabled={!focusAreaInput.trim()}
              className="text-white bg-[#E74266] hover:bg-[#cf3c5c] px-4"
            >
              <Plus className="w-4 h-4" />
            </Button>
          </div>
          
          {/* Focus Areas Tags */}
          {watchedValues.areasFoco && watchedValues.areasFoco.length > 0 && (
            <div className="flex flex-wrap gap-2 mt-3">
              {watchedValues.areasFoco.map((area, index) => (
                <div
                  key={index}
                  className="flex items-center gap-2 bg-slate-100 text-slate-700 px-3 py-2 rounded-lg text-sm border"
                >
                  <span>{area}</span>
                  <button
                    type="button"
                    onClick={() => removeFocusArea(index)}
                    className="text-slate-500 hover:text-red-500 transition-colors"
                  >
                    <X className="w-4 h-4" />
                  </button>
                </div>
              ))}
            </div>
          )}
          
          {errors.areasFoco && (
            <p className="text-red-500 text-sm">{errors.areasFoco.message}</p>
          )}
        </div>

        {/* Prioridades Principais */}
        <div className="space-y-2">
          <Label className="text-sm font-medium text-slate-700">
            Main Priorities
          </Label>
          <div className="space-y-2">
            {prioridadesFields.map((field, index) => (
              <div key={field.id} className="flex gap-2">
                <Input
                  {...register(`prioridades.${index}` as const)}
                  placeholder={index === 0 ? "Ex: Reduce operational costs. Improve customer experience" : "Add another priority..."}
                />
                {prioridadesFields.length > 1 && (
                  <Button
                    type="button"
                    variant="outline"
                    size="icon"
                    onClick={() => removePrioridade(index)}
                    className="text-slate-500 hover:text-red-500"
                  >
                    <Trash2 className="w-4 h-4" />
                  </Button>
                )}
                {index === prioridadesFields.length - 1 && (
                  <Button
                    type="button"
                    onClick={() => appendPrioridade("")}
                    className="text-white bg-[#E74266] hover:bg-[#cf3c5c] px-4"
                  >
                    <Plus className="w-4 h-4" />
                  </Button>
                )}
              </div>
            ))}
          </div>
        </div>

        {/* Objetivos Específicos */}
        <div className="space-y-2">
          <Label className="text-sm font-medium text-slate-700">
            Specific Objectives *
          </Label>
          <div className="space-y-2">
            {objetivosFields.map((field, index) => (
              <div key={field.id} className="flex gap-2">
                <Input
                  {...register(`objetivosEspecificos.${index}` as const)}
                  placeholder={index === 0 ? "Ex: Increase efficiency by 30% implementing new technology..." : "Add another objective..."}
                  className={errors.objetivosEspecificos?.[index] ? "border-red-500" : ""}
                />
                {objetivosFields.length > 1 && (
                  <Button
                    type="button"
                    variant="outline"
                    size="icon"
                    onClick={() => removeObjetivo(index)}
                    className="text-slate-500 hover:text-red-500"
                  >
                    <Trash2 className="w-4 h-4" />
                  </Button>
                )}
                {index === objetivosFields.length - 1 && (
                  <Button
                    type="button"
                    onClick={() => appendObjetivo("")}
                    className="text-white bg-[#E74266] hover:bg-[#cf3c5c] px-4"
                  >
                    <Plus className="w-4 h-4" />
                  </Button>
                )}
              </div>
            ))}
          </div>
          {errors.objetivosEspecificos && (
            <p className="text-red-500 text-sm">{errors.objetivosEspecificos.message}</p>
          )}
        </div>

        {/* Timeline do Projeto */}
        <div className="space-y-4">
          <h3 className="text-lg font-medium text-slate-800">Project Timeline</h3>
          
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {/* Data de Início */}
            <div className="space-y-2">
              <Label htmlFor="dataInicio" className="text-sm font-medium text-slate-700">
                Start Date *
              </Label>
              <Input
                id="dataInicio"
                type="date"
                {...register("dataInicio")}
                className={errors.dataInicio ? "border-red-500" : ""}
              />
              {errors.dataInicio && (
                <p className="text-red-500 text-sm">{errors.dataInicio.message}</p>
              )}
            </div>

            {/* Data Prevista para conclusão */}
            <div className="space-y-2">
              <Label htmlFor="dataFimPrevista" className="text-sm font-medium text-slate-700">
                Expected End Date *
              </Label>
              <Input
                id="dataFimPrevista"
                type="date"
                {...register("dataFimPrevista")}
                className={errors.dataFimPrevista ? "border-red-500" : ""}
              />
              {errors.dataFimPrevista && (
                <p className="text-red-500 text-sm">{errors.dataFimPrevista.message}</p>
              )}
            </div>
          </div>
        </div>

        {/* Documentation Support */}
        <div className="bg-blue-50 border border-blue-200 rounded-xl p-4">
          <h3 className="text-lg font-semibold text-slate-800 mb-2">Support Documentation</h3>
          <p className="text-sm text-slate-600 mb-4">
            To help define scope and objectives, download our reference materials
          </p>
          
          <div className="flex flex-col sm:flex-row gap-3">
            <Button
              variant="outline"
              size="sm"
              className="justify-start"
              asChild
            >
              <a href="/docs/template-escopo.pdf" target="_blank" rel="noopener noreferrer">
                <Upload className="w-4 h-4 mr-2" />
                Scope Template
                <span className="text-xs text-slate-500 ml-2">Basic structure for definition</span>
              </a>
            </Button>
            
            <Button
              variant="outline"
              size="sm"
              className="justify-start"
              asChild
            >
              <a href="/docs/guia-escopo.pdf" target="_blank" rel="noopener noreferrer">
                <Info className="w-4 h-4 mr-2" />
                Scope Guide
                <span className="text-xs text-slate-500 ml-2">How to define basic project information</span>
              </a>
            </Button>
          </div>
        </div>

        {/* Hint */}
        <div className="flex items-start gap-3 p-4 bg-slate-50 rounded-lg border border-slate-200">
          <Info className="w-5 h-5 text-slate-400 mt-0.5 flex-shrink-0" />
          <p className="text-sm text-slate-600 leading-relaxed">
            Define specific and measurable objectives to facilitate tracking and evaluation of results.
          </p>
        </div>
      </form>
    </div>
  );
};

export default ScopeObjectivesForm;