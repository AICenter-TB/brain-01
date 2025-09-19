import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { Upload, Info, Plus, X, Trash2 } from "lucide-react";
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

type PrioridadeItem = { id: string; value: string };
type ObjetivoItem = { id: string; value: string };

const ScopeObjectivesForm = ({ onSubmit, onValidationChange, defaultValues }: ScopeObjectivesFormProps) => {
  const { toast } = useToast();
  const [focusAreaInput, setFocusAreaInput] = useState("");
  
  const [prioridades, setPrioridades] = useState<PrioridadeItem[]>(
    defaultValues?.prioridades?.map((p, i) => ({ id: `prio-${i}-${Date.now()}`, value: p })) || 
    [{ id: `prio-0-${Date.now()}`, value: "" }]
  );
  
  const [objetivos, setObjetivos] = useState<ObjetivoItem[]>(
    defaultValues?.objetivosEspecificos?.map((o, i) => ({ id: `obj-${i}-${Date.now()}`, value: o })) || 
    [{ id: `obj-0-${Date.now()}`, value: "" }]
  );
  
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

  // Communicate validation state to parent using a simple trigger
  useEffect(() => {
    if (onValidationChange) {
      const timer = setTimeout(() => {
        const prioridadeValues = prioridades.map(p => p.value).filter(v => v.trim());
        const objetivoValues = objetivos.map(o => o.value).filter(v => v.trim());
        
        const hasRequiredFields = !!(watchedValues.areasFoco && 
                                    watchedValues.areasFoco.length > 0 &&
                                    watchedValues.dataInicio && 
                                    watchedValues.dataFimPrevista &&
                                    prioridadeValues.length > 0 && 
                                    objetivoValues.length > 0);
        
        const formIsValid = isValid && hasRequiredFields;
        
        onValidationChange(formIsValid, formIsValid ? { 
          ...watchedValues, 
          prioridades: prioridadeValues, 
          objetivosEspecificos: objetivoValues
        } : null);
      }, 100);

      return () => clearTimeout(timer);
    }
  }, [
    isValid,
    watchedValues.areasFoco?.length,
    watchedValues.dataInicio,
    watchedValues.dataFimPrevista,
    prioridades.length,
    objetivos.length
  ]);

  const handleFormSubmit = (data: ScopeObjectivesFormData) => {
    // Update form data with current state values
    const formDataWithArrays = {
      ...data,
      prioridades: prioridades.map(p => p.value).filter(p => p.trim() !== ""),
      objetivosEspecificos: objetivos.map(o => o.value).filter(o => o.trim() !== "")
    };
    onSubmit(formDataWithArrays);
  };

  const addPrioridade = () => {
    // Ensure first item exists and has current input value if empty
    const updatedPrioridades = [...prioridades];
    if (updatedPrioridades.length === 0) {
      updatedPrioridades.push({ id: `prio-0-${Date.now()}`, value: "" });
    }
    
    // Add new empty item
    updatedPrioridades.push({ id: `prio-${Date.now()}`, value: "" });
    setPrioridades(updatedPrioridades);
    setValue("prioridades", updatedPrioridades.map(p => p.value));
  };

  const removePrioridade = (id: string) => {
    if (prioridades.length > 1) {
      const newPrioridades = prioridades.filter(p => p.id !== id);
      setPrioridades(newPrioridades);
      setValue("prioridades", newPrioridades.map(p => p.value));
    }
  };

  const updatePrioridade = (id: string, value: string) => {
    const newPrioridades = prioridades.map(p => 
      p.id === id ? { ...p, value } : p
    );
    setPrioridades(newPrioridades);
    setValue("prioridades", newPrioridades.map(p => p.value));
  };

  const addObjetivo = () => {
    // Ensure first item exists and has current input value if empty
    const updatedObjetivos = [...objetivos];
    if (updatedObjetivos.length === 0) {
      updatedObjetivos.push({ id: `obj-0-${Date.now()}`, value: "" });
    }
    
    // Add new empty item
    updatedObjetivos.push({ id: `obj-${Date.now()}`, value: "" });
    setObjetivos(updatedObjetivos);
    setValue("objetivosEspecificos", updatedObjetivos.map(o => o.value));
  };

  const removeObjetivo = (id: string) => {
    if (objetivos.length > 1) {
      const newObjetivos = objetivos.filter(o => o.id !== id);
      setObjetivos(newObjetivos);
      setValue("objetivosEspecificos", newObjetivos.map(o => o.value));
    }
  };

  const updateObjetivo = (id: string, value: string) => {
    const newObjetivos = objetivos.map(o => 
      o.id === id ? { ...o, value } : o
    );
    setObjetivos(newObjetivos);
    setValue("objetivosEspecificos", newObjetivos.map(o => o.value));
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
          const prioridadesWithIds = jsonData.prioridades.map((p: string, i: number) => ({
            id: `prio-${i}-${Date.now()}`,
            value: p
          }));
          setPrioridades(prioridadesWithIds);
          setValue("prioridades", jsonData.prioridades);
        }
        if (jsonData.objetivosEspecificos) {
          const objetivosWithIds = jsonData.objetivosEspecificos.map((o: string, i: number) => ({
            id: `obj-${i}-${Date.now()}`,
            value: o
          }));
          setObjetivos(objetivosWithIds);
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
            <div className="space-y-2 mt-3">
              {watchedValues.areasFoco.map((area, index) => (
                <div key={`area-${index}-${area}`} className="flex gap-2">
                  <Input
                    value={area}
                    readOnly
                    className="bg-muted"
                  />
                  <Button
                    type="button"
                    variant="outline"
                    size="icon"
                    onClick={() => removeFocusArea(index)}
                    className="text-muted-foreground hover:text-destructive"
                  >
                    <Trash2 className="w-4 h-4" />
                  </Button>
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
          <div className="flex gap-2">
            <Input
              value={prioridades[0]?.value || ""}
              onChange={(e) => {
                if (prioridades.length === 0) {
                  setPrioridades([{ id: `prio-0-${Date.now()}`, value: e.target.value }]);
                } else {
                  updatePrioridade(prioridades[0].id, e.target.value);
                }
              }}
              placeholder="Ex: Reduce operational costs. Improve customer experience"
            />
            <Button
              type="button"
              onClick={addPrioridade}
              className="text-white bg-coral hover:bg-coral/90 px-4"
            >
              <Plus className="w-4 h-4" />
            </Button>
          </div>
          
          {/* Additional Priorities */}
          {prioridades.length > 1 && (
            <div className="space-y-2 mt-3">
              {prioridades.slice(1).map((prioridade) => (
                <div key={prioridade.id} className="flex gap-2">
                  <Input
                    value={prioridade.value}
                    onChange={(e) => updatePrioridade(prioridade.id, e.target.value)}
                    placeholder="Add another priority..."
                  />
                  <Button
                    type="button"
                    variant="outline"
                    size="icon"
                    onClick={() => removePrioridade(prioridade.id)}
                    className="text-muted-foreground hover:text-destructive"
                  >
                    <Trash2 className="w-4 h-4" />
                  </Button>
                </div>
              ))}
            </div>
          )}
        </div>

        {/* Objetivos Específicos */}
        <div className="space-y-2">
          <Label className="text-sm font-medium text-foreground">
            Specific Objectives *
          </Label>
          <div className="flex gap-2">
            <Input
              value={objetivos[0]?.value || ""}
              onChange={(e) => {
                if (objetivos.length === 0) {
                  setObjetivos([{ id: `obj-0-${Date.now()}`, value: e.target.value }]);
                } else {
                  updateObjetivo(objetivos[0].id, e.target.value);
                }
              }}
              placeholder="Ex: Increase efficiency by 30% implementing new technology..."
              className={errors.objetivosEspecificos ? "border-destructive" : ""}
            />
            <Button
              type="button"
              onClick={addObjetivo}
              className="text-white bg-coral hover:bg-coral/90 px-4"
            >
              <Plus className="w-4 h-4" />
            </Button>
          </div>
          
          {/* Additional Objectives */}
          {objetivos.length > 1 && (
            <div className="space-y-2 mt-3">
              {objetivos.slice(1).map((objetivo) => (
                <div key={objetivo.id} className="flex gap-2">
                  <Input
                    value={objetivo.value}
                    onChange={(e) => updateObjetivo(objetivo.id, e.target.value)}
                    placeholder="Add another objective..."
                  />
                  <Button
                    type="button"
                    variant="outline"
                    size="icon"
                    onClick={() => removeObjetivo(objetivo.id)}
                    className="text-muted-foreground hover:text-destructive"
                  >
                    <Trash2 className="w-4 h-4" />
                  </Button>
                </div>
              ))}
            </div>
          )}
          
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