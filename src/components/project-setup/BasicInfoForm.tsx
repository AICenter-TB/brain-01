import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { Upload, Info } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { useToast } from "@/hooks/use-toast";
import { useEffect, useRef } from "react";
import { basicInfoSchema, type BasicInfoFormData } from "@/lib/validation/projectSchemas";

import { useClients } from "@/hooks/useClients";
import { useProjectTypes } from "@/hooks/useProjectTypes";
import { useSectors } from "@/hooks/useSectors";
import { useSecureAuth } from "@/hooks/useSecureAuth";

interface BasicInfoFormProps {
  onSubmit: (data: BasicInfoFormData) => void;
  defaultValues?: Partial<BasicInfoFormData>;
  onValidationChange?: (isValid: boolean, data?: BasicInfoFormData | null) => void;
}

const BasicInfoForm = ({
  onSubmit,
  defaultValues,
  onValidationChange
}: BasicInfoFormProps) => {
  const { toast } = useToast();
  const { userId } = useSecureAuth();
  const { clients, isLoading: clientsLoading } = useClients();
  const { projectTypes, isLoading: projectTypesLoading } = useProjectTypes();
  const { sectors, isLoading: sectorsLoading } = useSectors();
  
  const {
    register,
    handleSubmit,
    setValue,
    watch,
    formState: {
      errors,
      isValid
    },
    reset
  } = useForm<BasicInfoFormData>({
    resolver: zodResolver(basicInfoSchema),
    defaultValues,
    mode: "onChange"
  });

  // Reset form when defaultValues change (e.g., from AI generation)
  useEffect(() => {
    if (defaultValues) {
      reset(defaultValues);
    }
  }, [defaultValues, reset]);

  const watchedValues = watch();

  // Auto-set current user as PM/PO (hidden field - creator is always the PM/PO)
  useEffect(() => {
    if (userId && !watchedValues.pmpoId) {
      // Ensure form validity updates immediately (prevents intermittent "can't proceed" issues)
      setValue('pmpoId', userId, { shouldValidate: true, shouldDirty: true, shouldTouch: true });
    }
  }, [userId, watchedValues.pmpoId, setValue]);

  // Communicate validation state and form data to parent
  // Use primitive values to avoid infinite re-render loop
  const nomeProjeto = watchedValues.nomeProjeto;
  const tipoProjeto = watchedValues.tipoProjeto;
  const cliente = watchedValues.cliente;
  const setor = watchedValues.setor;
  const pmpoId = watchedValues.pmpoId;
  const descricao = watchedValues.descricao;

  // Use ref to prevent infinite loops with callback
  const validationCallbackRef = useRef(onValidationChange);
  validationCallbackRef.current = onValidationChange;

  useEffect(() => {
    const callback = validationCallbackRef.current;
    if (callback) {
      // Check if all required fields have values - don't depend solely on isValid which can lag
      const hasAllRequiredFields = !!(
        nomeProjeto?.trim() && 
        tipoProjeto?.trim() && 
        cliente?.trim() && 
        setor?.trim() && 
        pmpoId?.trim() && 
        descricao?.trim()
      );
      
      // If all fields are filled, consider the form valid (Zod will catch actual errors on submit)
      const formIsValid = hasAllRequiredFields;
      const currentData = formIsValid ? { nomeProjeto, tipoProjeto, cliente, setor, pmpoId, descricao } : null;
      callback(formIsValid, currentData);
    }
  }, [nomeProjeto, tipoProjeto, cliente, setor, pmpoId, descricao]);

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
    reader.onload = e => {
      try {
        const jsonData = JSON.parse(e.target?.result as string);

        // Validate and populate form fields
        if (jsonData.nomeProjeto) setValue("nomeProjeto", jsonData.nomeProjeto);
        if (jsonData.tipoProjeto) setValue("tipoProjeto", jsonData.tipoProjeto);
        if (jsonData.cliente) setValue("cliente", jsonData.cliente);
        if (jsonData.setor) setValue("setor", jsonData.setor);
        if (jsonData.descricao) setValue("descricao", jsonData.descricao);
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

    // Reset file input
    event.target.value = "";
  };

  return (
    <div className="bg-card border border-border rounded-2xl p-8 shadow-sm">
      {/* Card Header */}
      <div className="flex items-center justify-between mb-6">
        <h2 className="text-xl font-semibold text-foreground">
          1 – Basic Information
        </h2>
      </div>

      {/* Form */}
      <form onSubmit={handleSubmit(onSubmit)} className="space-y-4">
        {/* First Row: Nome do Projeto e Tipo de Projeto */}
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {/* Nome do Projeto */}
          <div className="space-y-2">
            <Label htmlFor="nomeProjeto" className="text-sm font-medium text-foreground">
              Project Name *
            </Label>
            <Input 
              id="nomeProjeto" 
              {...register("nomeProjeto")} 
              placeholder="Ex: Digital Diagnosis Company ABC" 
              className={errors.nomeProjeto ? "border-destructive" : ""} 
            />
            {errors.nomeProjeto && <p className="text-destructive text-sm">{errors.nomeProjeto.message}</p>}
          </div>

          {/* Tipo de Projeto - Select only, no creation */}
          <div className="space-y-2">
            <Label htmlFor="tipoProjeto" className="text-sm font-medium text-foreground">
              Project Type *
            </Label>
            <Select 
              onValueChange={(value) => setValue("tipoProjeto", value, { shouldValidate: true })} 
              value={watchedValues.tipoProjeto || ""}
              disabled={projectTypesLoading}
            >
              <SelectTrigger className={errors.tipoProjeto ? "border-destructive" : ""}>
                <SelectValue placeholder={projectTypesLoading ? "Loading..." : "Select type"} />
              </SelectTrigger>
              <SelectContent>
                {projectTypes.map(type => (
                  <SelectItem key={type.id} value={type.name}>
                    {type.name}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
            {errors.tipoProjeto && <p className="text-destructive text-sm">{errors.tipoProjeto.message}</p>}
          </div>
        </div>

        {/* Second Row: Cliente e Setor/Indústria */}
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {/* Cliente - Select only, no creation */}
          <div className="space-y-2">
            <Label htmlFor="cliente" className="text-sm font-medium text-foreground">
              Client *
            </Label>
            <Select 
              onValueChange={(value) => setValue("cliente", value, { shouldValidate: true })} 
              value={watchedValues.cliente || ""}
              disabled={clientsLoading}
            >
              <SelectTrigger className={errors.cliente ? "border-destructive" : ""}>
                <SelectValue placeholder={clientsLoading ? "Loading clients..." : "Select client"} />
              </SelectTrigger>
              <SelectContent>
                {clients.map(client => (
                  <SelectItem key={`client-${client.id}`} value={client.name}>
                    {client.name}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
            {errors.cliente && <p className="text-destructive text-sm">{errors.cliente.message}</p>}
          </div>

          {/* Setor/Indústria - Select only, no creation */}
          <div className="space-y-2">
            <Label htmlFor="setor" className="text-sm font-medium text-foreground">
              Sector/Industry *
            </Label>
            <Select 
              onValueChange={(value) => setValue("setor", value, { shouldValidate: true })} 
              value={watchedValues.setor || ""}
              disabled={sectorsLoading}
            >
              <SelectTrigger className={errors.setor ? "border-destructive" : ""}>
                <SelectValue placeholder={sectorsLoading ? "Loading sectors..." : "Select sector"} />
              </SelectTrigger>
              <SelectContent>
                {sectors.map(sector => (
                  <SelectItem key={`sector-${sector.id}`} value={sector.name}>
                    {sector.name}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
            {errors.setor && <p className="text-destructive text-sm">{errors.setor.message}</p>}
          </div>
        </div>

        {/* Descrição do Projeto */}
        <div className="space-y-2">
          <Label htmlFor="descricao" className="text-sm font-medium text-foreground">
            Project Description *
          </Label>
          <Textarea 
            id="descricao" 
            {...register("descricao")} 
            placeholder="Describe the main objectives and context of the project" 
            className={`min-h-[150px] ${errors.descricao ? "border-destructive" : ""}`} 
          />
          {errors.descricao && <p className="text-destructive text-sm">{errors.descricao.message}</p>}
        </div>

        {/* Hidden PM/PO ID field - creator is always the PM/PO */}
        <input type="hidden" {...register("pmpoId")} />

        {/* Informational Alert */}
        <div className="flex items-start gap-3 p-4 bg-muted/50 rounded-lg border border-border/50">
          <Info className="w-5 h-5 text-primary mt-0.5 flex-shrink-0" />
          <div className="text-sm text-muted-foreground">
            <p className="font-medium text-foreground mb-1">
              You will be assigned as the Project Manager/PO
            </p>
            <p>
              As the project creator, you will automatically be set as the Project Manager. 
              You can add team members in the next steps.
            </p>
          </div>
        </div>

        {/* Import JSON */}
        <div className="pt-4 border-t border-border">
          <div className="flex items-center gap-4">
            <input
              type="file"
              accept=".json"
              onChange={handleFileUpload}
              className="hidden"
              id="json-upload"
            />
            <Button
              type="button"
              variant="outline"
              onClick={() => document.getElementById('json-upload')?.click()}
              className="gap-2"
            >
              <Upload className="w-4 h-4" />
              Import JSON
            </Button>
            <span className="text-sm text-muted-foreground">
              Optional: import project data from a JSON file
            </span>
          </div>
        </div>
      </form>
    </div>
  );
};

export default BasicInfoForm;
