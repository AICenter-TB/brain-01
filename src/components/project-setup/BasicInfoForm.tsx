import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { Upload, Info, Plus, UserCircle2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { useToast } from "@/hooks/use-toast";
import { useState, useEffect } from "react";
import { basicInfoSchema, type BasicInfoFormData } from "@/lib/validation/projectSchemas";

import { useClients } from "@/hooks/useClients";
import { useProjectTypes } from "@/hooks/useProjectTypes";
import { useSectors } from "@/hooks/useSectors";
import { useSecureAuth } from "@/hooks/useSecureAuth";
import { supabase } from "@/integrations/supabase/client";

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
  const {
    toast
  } = useToast();
  const { userId, userProfile } = useSecureAuth();
  const { clients, isLoading: clientsLoading, createClient } = useClients();
  const { projectTypes, isLoading: projectTypesLoading, createProjectType } = useProjectTypes();
  const { sectors, isLoading: sectorsLoading, createSector } = useSectors();
  
  const [isCreatingNewClient, setIsCreatingNewClient] = useState(false);
  const [newClientName, setNewClientName] = useState("");
  const [isCreatingNewSector, setIsCreatingNewSector] = useState(false);
  const [newSectorName, setNewSectorName] = useState("");
  const [isCreatingNewProjectType, setIsCreatingNewProjectType] = useState(false);
  const [newProjectTypeName, setNewProjectTypeName] = useState("");
  const [pmpoUsers, setPmpoUsers] = useState<Array<{ id: string; display_name: string | null; email: string | null; cargo: string | null }>>([]);
  const [pmpoLoading, setPmpoLoading] = useState(true);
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

  // Load PM/PO users - users with roles that can manage projects (admin, c_level, pm_po)
  // Auto-select current user if they are in the list
  useEffect(() => {
    const loadPMPOUsers = async () => {
      try {
        const { data, error } = await supabase
          .from('profiles')
          .select('id, display_name, email, cargo, user_role')
          .in('user_role', ['admin', 'c_level', 'pm_po'])
          .order('display_name');

        if (error) throw error;
        setPmpoUsers(data || []);
        
        // Auto-select current user as PM/PO if they are in the list and no value is set
        if (!watchedValues.pmpoId && userId && data) {
          const currentUserInList = data.find(u => u.id === userId);
          if (currentUserInList) {
            setValue('pmpoId', userId);
          }
        }
      } catch (error) {
        console.error('Error loading PM/PO users:', error);
        toast({
          variant: "destructive",
          title: "Error",
          description: "Failed to load PM/PO users"
        });
      } finally {
        setPmpoLoading(false);
      }
    };

    loadPMPOUsers();
  }, [userId]);

  // Communicate validation state and form data to parent
  useEffect(() => {
    if (onValidationChange) {
      // Consider new client name when creating a new client
      const clientValue = isCreatingNewClient ? newClientName.trim() : watchedValues.cliente;
      const hasAllRequiredFields = !!(watchedValues.nomeProjeto && watchedValues.tipoProjeto && clientValue && watchedValues.setor && watchedValues.pmpoId && watchedValues.descricao);
      const formIsValid = isValid && hasAllRequiredFields;

      // Create form data with current client value for validation
      const currentFormData = isCreatingNewClient && newClientName.trim() ? {
        ...watchedValues,
        cliente: newClientName.trim()
      } : watchedValues;
      onValidationChange(formIsValid, formIsValid ? currentFormData : null);
    }
  }, [onValidationChange, isValid, watchedValues.nomeProjeto, watchedValues.tipoProjeto, watchedValues.cliente, watchedValues.setor, watchedValues.pmpoId, watchedValues.descricao, isCreatingNewClient, newClientName]);
  const handleCreateNewClient = async () => {
    if (newClientName.trim()) {
      const newClient = await createClient(newClientName.trim());
      if (newClient) {
        setValue("cliente", newClient.name);
        setNewClientName("");
        setIsCreatingNewClient(false);
      }
    }
  };
  
  const handleCreateNewSector = async () => {
    if (newSectorName.trim()) {
      const newSector = await createSector(newSectorName.trim());
      if (newSector) {
        setValue("setor", newSector.name);
        setNewSectorName("");
        setIsCreatingNewSector(false);
      }
    }
  };

  const handleCreateNewProjectType = async () => {
    if (newProjectTypeName.trim()) {
      const newType = await createProjectType(newProjectTypeName.trim());
      if (newType) {
        setValue("tipoProjeto", newType.name);
        setNewProjectTypeName("");
        setIsCreatingNewProjectType(false);
      }
    }
  };

  const handleProjectTypeChange = (value: string) => {
    if (value === "create-new") {
      setIsCreatingNewProjectType(true);
      setValue("tipoProjeto", "");
    } else {
      setValue("tipoProjeto", value);
      setIsCreatingNewProjectType(false);
    }
  };

  const handleSectorChange = (value: string) => {
    if (value === "create-new") {
      setIsCreatingNewSector(true);
      setValue("setor", "");
    } else {
      setValue("setor", value);
      setIsCreatingNewSector(false);
    }
  };

  const handleClientChange = (value: string) => {
    if (value === "create-new") {
      setIsCreatingNewClient(true);
      setValue("cliente", "");
    } else {
      setValue("cliente", value);
      setIsCreatingNewClient(false);
    }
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
  return <div className="bg-card border border-border rounded-2xl p-8 shadow-sm">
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
            <Input id="nomeProjeto" {...register("nomeProjeto")} placeholder="Ex: Digital Diagnosis Company ABC" className={errors.nomeProjeto ? "border-destructive" : ""} />
            {errors.nomeProjeto && <p className="text-destructive text-sm">{errors.nomeProjeto.message}</p>}
          </div>

          {/* Tipo de Projeto */}
          <div className="space-y-2">
            <Label htmlFor="tipoProjeto" className="text-sm font-medium text-foreground">
              Project Type *
            </Label>
            {!isCreatingNewProjectType ? (
              <Select onValueChange={handleProjectTypeChange} value={watchedValues.tipoProjeto || ""} disabled={projectTypesLoading}>
                <SelectTrigger className={errors.tipoProjeto ? "border-destructive" : ""}>
                  <SelectValue placeholder={projectTypesLoading ? "Loading..." : "Select type"} />
                </SelectTrigger>
                <SelectContent>
                  {projectTypes.map(type => (
                    <SelectItem key={type.id} value={type.name}>
                      {type.name}
                    </SelectItem>
                  ))}
                  <SelectItem value="create-new">
                    + Create new type
                  </SelectItem>
                </SelectContent>
              </Select>
            ) : (
              <div className="flex gap-2">
                <Input
                  value={newProjectTypeName}
                  onChange={e => setNewProjectTypeName(e.target.value)}
                  placeholder="Enter new project type"
                  className={errors.tipoProjeto ? "border-destructive" : ""}
                  onKeyDown={e => {
                    if (e.key === "Enter") {
                      e.preventDefault();
                      handleCreateNewProjectType();
                    }
                  }}
                />
                <Button type="button" variant="outline" size="icon" onClick={handleCreateNewProjectType} disabled={!newProjectTypeName.trim()}>
                  <Plus className="w-4 h-4" />
                </Button>
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  onClick={() => {
                    setIsCreatingNewProjectType(false);
                    setNewProjectTypeName("");
                  }}
                >
                  Cancel
                </Button>
              </div>
            )}
            {errors.tipoProjeto && <p className="text-destructive text-sm">{errors.tipoProjeto.message}</p>}
          </div>
        </div>

        {/* Second Row: Cliente e Setor/Indústria */}
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {/* Cliente */}
          <div className="space-y-2">
            <Label htmlFor="cliente" className="text-sm font-medium text-foreground">
              Client *
            </Label>
            {!isCreatingNewClient ? <Select onValueChange={handleClientChange} value={watchedValues.cliente || ""} disabled={clientsLoading}>
                <SelectTrigger className={errors.cliente ? "border-destructive" : ""}>
                  <SelectValue placeholder={clientsLoading ? "Loading clients..." : "Select client"} />
                </SelectTrigger>
                <SelectContent>
                  {clients.map(client => <SelectItem key={`client-${client.id}`} value={client.name}>
                      {client.name}
                    </SelectItem>)}
                  <SelectItem value="create-new">
                    + Create new client
                  </SelectItem>
                </SelectContent>
              </Select> : <div className="flex gap-2">
                <Input value={newClientName} onChange={e => setNewClientName(e.target.value)} placeholder="Enter new client name" className={errors.cliente ? "border-destructive" : ""} onKeyDown={e => {
              if (e.key === "Enter") {
                e.preventDefault();
                handleCreateNewClient();
              }
            }} />
                <Button type="button" variant="outline" size="icon" onClick={handleCreateNewClient} disabled={!newClientName.trim()}>
                  <Plus className="w-4 h-4" />
                </Button>
                <Button type="button" variant="ghost" size="sm" onClick={() => {
              setIsCreatingNewClient(false);
              setNewClientName("");
            }}>
                  Cancel
                </Button>
              </div>}
            {errors.cliente && <p className="text-destructive text-sm">{errors.cliente.message}</p>}
          </div>

          {/* PM/PO */}
          <div className="space-y-2">
            <Label htmlFor="pmpoId" className="text-sm font-medium text-foreground flex items-center gap-2">
              <UserCircle2 className="w-4 h-4" />
              Project Manager/PO *
            </Label>
            <Select value={watchedValues.pmpoId} onValueChange={value => setValue("pmpoId", value)}>
              <SelectTrigger className={errors.pmpoId ? "border-destructive" : ""}>
                <SelectValue placeholder={pmpoLoading ? "Loading..." : "Select PM/PO"} />
              </SelectTrigger>
              <SelectContent>
                {pmpoLoading ? (
                  <SelectItem value="loading" disabled>Loading...</SelectItem>
                ) : pmpoUsers.length === 0 ? (
                  <SelectItem value="empty" disabled>No PM/PO users found</SelectItem>
                ) : (
                  pmpoUsers.map(user => (
                    <SelectItem key={user.id} value={user.id}>
                      <div className="flex flex-col">
                        <span className="font-medium">
                          {user.display_name || user.email}
                        </span>
                        {user.cargo && (
                          <span className="text-xs text-muted-foreground">
                            {user.cargo}
                          </span>
                        )}
                      </div>
                    </SelectItem>
                  ))
                )}
              </SelectContent>
            </Select>
            {errors.pmpoId && <p className="text-destructive text-sm">{errors.pmpoId.message}</p>}
          </div>
        </div>

        {/* Third Row: Setor/Indústria */}
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {/* Setor/Indústria */}
          <div className="space-y-2">
            <Label htmlFor="setor" className="text-sm font-medium text-foreground">
              Sector/Industry *
            </Label>
            {!isCreatingNewSector ? (
              <Select onValueChange={handleSectorChange} value={watchedValues.setor || ""} disabled={sectorsLoading}>
                <SelectTrigger className={errors.setor ? "border-destructive" : ""}>
                  <SelectValue placeholder={sectorsLoading ? "Loading sectors..." : "Select sector"} />
                </SelectTrigger>
                <SelectContent>
                  {sectors.map(sector => (
                    <SelectItem key={`sector-${sector.id}`} value={sector.name}>
                      {sector.name}
                    </SelectItem>
                  ))}
                  <SelectItem value="create-new">
                    + Create new sector
                  </SelectItem>
                </SelectContent>
              </Select>
            ) : (
              <div className="flex gap-2">
                <Input
                  value={newSectorName}
                  onChange={e => setNewSectorName(e.target.value)}
                  placeholder="Enter new sector name"
                  className={errors.setor ? "border-destructive" : ""}
                  onKeyDown={e => {
                    if (e.key === "Enter") {
                      e.preventDefault();
                      handleCreateNewSector();
                    }
                  }}
                />
                <Button type="button" variant="outline" size="icon" onClick={handleCreateNewSector} disabled={!newSectorName.trim()}>
                  <Plus className="w-4 h-4" />
                </Button>
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  onClick={() => {
                    setIsCreatingNewSector(false);
                    setNewSectorName("");
                  }}
                >
                  Cancel
                </Button>
              </div>
            )}
            {errors.setor && <p className="text-destructive text-sm">{errors.setor.message}</p>}
          </div>
        </div>

        {/* Descrição do Projeto */}
        <div className="space-y-2">
          <Label htmlFor="descricao" className="text-sm font-medium text-foreground">
            Project Description *
          </Label>
          <Textarea id="descricao" {...register("descricao")} placeholder="Describe the main objectives and context of the project" className={`min-h-[150px] ${errors.descricao ? "border-destructive" : ""}`} />
          {errors.descricao && <p className="text-destructive text-sm">{errors.descricao.message}</p>}
        </div>


        {/* Hint */}
        <div className="flex items-start gap-3 p-4 bg-muted/50 rounded-lg border border-border mt-6">
          <Info className="w-5 h-5 text-muted-foreground mt-0.5 flex-shrink-0" />
          <p className="text-sm text-muted-foreground leading-relaxed">
            A clear description will help our agents provide more accurate 
            and personalized recommendations for your project.
          </p>
        </div>

        {/* Form submission is handled by parent component */}
      </form>
    </div>;
};
export default BasicInfoForm;