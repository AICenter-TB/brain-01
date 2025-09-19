import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { Upload, Info, Plus, X, Trash2 } from "lucide-react";
import DocumentationSupport from "./DocumentationSupport";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { useToast } from "@/hooks/use-toast";
import { useState, useEffect } from "react";
import { 
  scopeObjectivesSchema, 
  type ScopeObjectivesFormData
} from "@/lib/validation/projectSchemas";

interface ScopeObjectivesFormProps {
  onSubmit: (data: ScopeObjectivesFormData) => void;
  onValidationChange?: (isValid: boolean, data: ScopeObjectivesFormData | null) => void;
  defaultValues?: ScopeObjectivesFormData;
}

const ScopeObjectivesForm = ({ onSubmit, onValidationChange, defaultValues }: ScopeObjectivesFormProps) => {
  const { toast } = useToast();
  const [focusAreaInput, setFocusAreaInput] = useState("");
  const [prioridades, setPrioridades] = useState<string[]>(defaultValues?.prioridades || [""]);
  const [objetivos, setObjetivos] = useState<string[]>(defaultValues?.objetivosEspecificos || [""]);
  
  const {
    register,
    handleSubmit,
    formState: { errors, isValid },
    setValue,
    watch
  } = useForm<ScopeObjectivesFormData>({
    resolver: zodResolver(scopeObjectivesSchema),
    defaultValues: {
      ...defaultValues,
      // Ensure arrays are initialized
      prioridades: defaultValues?.prioridades || [],
      objetivosEspecificos: defaultValues?.objetivosEspecificos || []
    },
    mode: "onChange"
  });

  // Watch form values for validation
  const watchedValues = watch();

  // Communicate validation state to parent
  useEffect(() => {
    if (onValidationChange) {
      const hasRequiredFields = !!(watchedValues.areasFoco && 
                                  watchedValues.areasFoco.length > 0 &&
                                  watchedValues.dataInicio && 
                                  watchedValues.dataFimPrevista &&
                                  prioridades.filter(p => p.trim()).length > 0 && 
                                  objetivos.filter(o => o.trim()).length > 0);
      
      const formIsValid = isValid && hasRequiredFields;
      const currentData = formIsValid ? { 
        ...watchedValues, 
        prioridades: prioridades.filter(p => p.trim()), 
        objetivosEspecificos: objetivos.filter(o => o.trim())
      } : null;
      
      onValidationChange(formIsValid, currentData);
    }
  }, [isValid, watchedValues, prioridades, objetivos, onValidationChange]);

  const handleFormSubmit = (data: ScopeObjectivesFormData) => {
    // Update form data with current state values
    const formDataWithArrays = {
      ...data,
      prioridades: prioridades.filter(p => p.trim() !== ""),
      objetivosEspecificos: objetivos.filter(o => o.trim() !== "")
    };
    onSubmit(formDataWithArrays);
  };

  const addPrioridade = () => {
    setPrioridades([...prioridades, ""]);
  };

  const removePrioridade = (index: number) => {
    if (prioridades.length > 1) {
      const newPrioridades = prioridades.filter((_, i) => i !== index);
      setPrioridades(newPrioridades);
      setValue("prioridades", newPrioridades);
    }
  };

  const updatePrioridade = (index: number, value: string) => {
    const newPrioridades = [...prioridades];
    newPrioridades[index] = value;
    setPrioridades(newPrioridades);
    setValue("prioridades", newPrioridades);
  };

  const addObjetivo = () => {
    setObjetivos([...objetivos, ""]);
  };

  const removeObjetivo = (index: number) => {
    if (objetivos.length > 1) {
      const newObjetivos = objetivos.filter((_, i) => i !== index);
      setObjetivos(newObjetivos);
      setValue("objetivosEspecificos", newObjetivos);
    }
  };

  const updateObjetivo = (index: number, value: string) => {
    const newObjetivos = [...objetivos];
    newObjetivos[index] = value;
    setObjetivos(newObjetivos);
    setValue("objetivosEspecificos", newObjetivos);
  };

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
        if (jsonData.prioridades) {
          setPrioridades(jsonData.prioridades);
          setValue("prioridades", jsonData.prioridades);
        }
        if (jsonData.objetivosEspecificos) {
          setObjetivos(jsonData.objetivosEspecificos);
          setValue("objetivosEspecificos", jsonData.objetivosEspecificos);
        }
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
    <div className="bg-card border border-border rounded-2xl p-8 shadow-sm">
      {/* Card Header */}
      <div className="flex items-center justify-between mb-6">
        <h2 className="text-xl font-semibold text-foreground">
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
            className="h-9 px-3 text-sm border border-border hover:bg-accent hover:text-accent-foreground"
            onClick={() => document.getElementById("upload-scope-info")?.click()}
          >
            <Upload className="w-4 h-4 mr-2" />
            Upload Information
          </Button>
        </div>
      </div>

      {/* Form */}
      <form onSubmit={handleSubmit(handleFormSubmit)} className="space-y-6">
        {/* Áreas de Foco */}
        <div className="space-y-2">
          <Label className="text-sm font-medium text-foreground">
            Focus Areas *
          </Label>
          <div className="flex gap-2">
            <Input
              value={focusAreaInput}
              onChange={(e) => setFocusAreaInput(e.target.value)}
              placeholder="Ex: Digital Transformation, Process Optimization..."
              className={errors.areasFoco ? "border-destructive" : ""}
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
              className="text-white bg-coral hover:bg-coral/90 px-4"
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
                  className="flex items-center gap-2 bg-muted text-foreground px-3 py-2 rounded-lg text-sm border border-border"
                >
                  <span>{area}</span>
                  <button
                    type="button"
                    onClick={() => removeFocusArea(index)}
                    className="text-muted-foreground hover:text-destructive transition-colors"
                  >
                    <X className="w-4 h-4" />
                  </button>
                </div>
              ))}
            </div>
          )}
          
          {errors.areasFoco && (
            <p className="text-destructive text-sm">{errors.areasFoco.message}</p>
          )}
        </div>

        {/* Prioridades Principais */}
        <div className="space-y-2">
          <Label className="text-sm font-medium text-foreground">
            Main Priorities
          </Label>
          <div className="space-y-2">
            {prioridades.map((prioridade, index) => (
              <div key={index} className="flex gap-2">
                <Input
                  value={prioridade}
                  onChange={(e) => updatePrioridade(index, e.target.value)}
                  placeholder={index === 0 ? "Ex: Reduce operational costs. Improve customer experience" : "Add another priority..."}
                />
                {prioridades.length > 1 && (
                  <Button
                    type="button"
                    variant="outline"
                    size="icon"
                    onClick={() => removePrioridade(index)}
                    className="text-muted-foreground hover:text-destructive"
                  >
                    <Trash2 className="w-4 h-4" />
                  </Button>
                )}
                {index === prioridades.length - 1 && (
                  <Button
                    type="button"
                    onClick={addPrioridade}
                    className="text-white bg-coral hover:bg-coral/90 px-4"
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
          <Label className="text-sm font-medium text-foreground">
            Specific Objectives *
          </Label>
          <div className="space-y-2">
            {objetivos.map((objetivo, index) => (
              <div key={index} className="flex gap-2">
                <Input
                  value={objetivo}
                  onChange={(e) => updateObjetivo(index, e.target.value)}
                  placeholder={index === 0 ? "Ex: Increase efficiency by 30% implementing new technology..." : "Add another objective..."}
                />
                {objetivos.length > 1 && (
                  <Button
                    type="button"
                    variant="outline"
                    size="icon"
                    onClick={() => removeObjetivo(index)}
                    className="text-muted-foreground hover:text-destructive"
                  >
                    <Trash2 className="w-4 h-4" />
                  </Button>
                )}
                {index === objetivos.length - 1 && (
                  <Button
                    type="button"
                    onClick={addObjetivo}
                    className="text-white bg-coral hover:bg-coral/90 px-4"
                  >
                    <Plus className="w-4 h-4" />
                  </Button>
                )}
              </div>
            ))}
          </div>
          {errors.objetivosEspecificos && (
            <p className="text-destructive text-sm">{errors.objetivosEspecificos.message}</p>
          )}
        </div>

        {/* Timeline do Projeto */}
        <div className="space-y-4">
          <h3 className="text-lg font-medium text-foreground">Project Timeline</h3>
          
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {/* Data de Início */}
            <div className="space-y-2">
              <Label htmlFor="dataInicio" className="text-sm font-medium text-foreground">
                Start Date *
              </Label>
              <Input
                id="dataInicio"
                type="date"
                {...register("dataInicio")}
                className={errors.dataInicio ? "border-destructive" : ""}
              />
              {errors.dataInicio && (
                <p className="text-destructive text-sm">{errors.dataInicio.message}</p>
              )}
            </div>

            {/* Data Prevista para conclusão */}
            <div className="space-y-2">
              <Label htmlFor="dataFimPrevista" className="text-sm font-medium text-foreground">
                Expected End Date *
              </Label>
              <Input
                id="dataFimPrevista"
                type="date"
                {...register("dataFimPrevista")}
                className={errors.dataFimPrevista ? "border-destructive" : ""}
              />
              {errors.dataFimPrevista && (
                <p className="text-destructive text-sm">{errors.dataFimPrevista.message}</p>
              )}
            </div>
          </div>
        </div>

        {/* Documentation Support */}
        <DocumentationSupport />

        {/* Hint */}
        <div className="flex items-start gap-3 p-4 bg-muted/50 rounded-lg border border-border">
          <Info className="w-5 h-5 text-muted-foreground mt-0.5 flex-shrink-0" />
          <p className="text-sm text-muted-foreground leading-relaxed">
            Define specific and measurable objectives to facilitate tracking and evaluation of results.
          </p>
        </div>
      </form>
    </div>
  );
};

export default ScopeObjectivesForm;