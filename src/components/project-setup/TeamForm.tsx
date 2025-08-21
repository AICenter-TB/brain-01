import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { Upload, Plus, User, Users } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Badge } from "@/components/ui/badge";
import { useToast } from "@/hooks/use-toast";
import { useState, useEffect } from "react";
import { 
  teamConfigSchema, 
  type TeamConfigFormData, 
  type TeamMemberFormData 
} from "@/lib/validation/projectSchemas";
import { PROJECT_ROLES, PERMISSIONS, ROLE_TEMPLATES, type ProjectRole, type Permission } from "@/lib/roles";
import TeamList from "./TeamList";

interface TeamFormProps {
  onSubmit: (data: TeamConfigFormData) => void;
  defaultValues?: Partial<TeamConfigFormData>;
}

const TeamForm = ({ onSubmit, defaultValues }: TeamFormProps) => {
  const { toast } = useToast();
  const [teamMembers, setTeamMembers] = useState<TeamMemberFormData[]>(defaultValues?.membros || []);
  
  // Form for adding individual members
  const [nome, setNome] = useState("");
  const [email, setEmail] = useState("");
  const [papel, setPapel] = useState<ProjectRole | "">("");
  const [permissoes, setPermissoes] = useState<Permission[]>([]);
  const [editingIndex, setEditingIndex] = useState<number | null>(null);
  
  // Main form for validation
  const {
    handleSubmit,
    setValue,
    formState: { errors },
    trigger
  } = useForm<TeamConfigFormData>({
    resolver: zodResolver(teamConfigSchema),
    defaultValues: { membros: teamMembers },
    mode: "onChange"
  });

  // Update form when teamMembers change
  useEffect(() => {
    setValue("membros", teamMembers);
    trigger("membros");
  }, [teamMembers, setValue, trigger]);

  // Sync with parent component when team changes and is valid
  useEffect(() => {
    if (teamMembers.length > 0) {
      const formData = { membros: teamMembers };
      const validation = teamConfigSchema.safeParse(formData);
      if (validation.success) {
        onSubmit(validation.data);
      }
    }
  }, [teamMembers, onSubmit]);

  // Auto-populate permissions when role is selected
  useEffect(() => {
    if (papel && papel in ROLE_TEMPLATES) {
      setPermissoes(ROLE_TEMPLATES[papel]);
    }
  }, [papel]);

  const resetMemberForm = () => {
    setNome("");
    setEmail("");
    setPapel("");
    setPermissoes([]);
    setEditingIndex(null);
  };

  const validateMemberData = () => {
    if (!nome.trim()) {
      toast({
        variant: "destructive",
        title: "Nome obrigatório",
        description: "Informe o nome completo do membro."
      });
      return false;
    }
    
    if (!email.trim() || !/\S+@\S+\.\S+/.test(email)) {
      toast({
        variant: "destructive",
        title: "E-mail inválido", 
        description: "Informe um e-mail válido."
      });
      return false;
    }
    
    if (!papel) {
      toast({
        variant: "destructive",
        title: "Papel obrigatório",
        description: "Selecione o papel do membro no projeto."
      });
      return false;
    }
    
    if (permissoes.length === 0) {
      toast({
        variant: "destructive",
        title: "Permissões obrigatórias",
        description: "Selecione pelo menos uma permissão."
      });
      return false;
    }

    // Check for duplicate email (excluding the member being edited)
    const normalizedEmail = email.toLowerCase().trim();
    const isDuplicate = teamMembers.some((member, index) => 
      member.email.toLowerCase() === normalizedEmail && index !== editingIndex
    );
    
    if (isDuplicate) {
      toast({
        variant: "destructive",
        title: "E-mail duplicado",
        description: "Já existe um membro com este e-mail."
      });
      return false;
    }
    
    return true;
  };

  const handleAddMember = () => {
    if (!validateMemberData()) return;

    const newMember: TeamMemberFormData = {
      nome: nome.trim(),
      email: email.toLowerCase().trim(),
      papel,
      permissoes: [...permissoes]
    };

    if (editingIndex !== null) {
      // Update existing member
      const updatedMembers = [...teamMembers];
      updatedMembers[editingIndex] = newMember;
      setTeamMembers(updatedMembers);
      
      toast({
        title: "Membro atualizado",
        description: "As informações foram salvas com sucesso."
      });
    } else {
      // Add new member
      setTeamMembers([...teamMembers, newMember]);
      
      toast({
        title: "Membro adicionado",
        description: `${newMember.nome} foi adicionado ao time.`
      });
    }

    resetMemberForm();
  };

  const handleEditMember = (index: number) => {
    const member = teamMembers[index];
    setNome(member.nome);
    setEmail(member.email);
    setPapel(member.papel as ProjectRole);
    setPermissoes([...member.permissoes]);
    setEditingIndex(index);
  };

  const handleRemoveMember = (index: number) => {
    const member = teamMembers[index];
    
    // Check if removing the last owner
    const owners = teamMembers.filter(m => m.papel === "Owner");
    if (member.papel === "Owner" && owners.length === 1) {
      toast({
        variant: "destructive",
        title: "Não é possível remover",
        description: "Deve existir pelo menos um membro com papel de Owner."
      });
      return;
    }

    const updatedMembers = teamMembers.filter((_, i) => i !== index);
    setTeamMembers(updatedMembers);
    
    // If editing this member, reset form
    if (editingIndex === index) {
      resetMemberForm();
    } else if (editingIndex !== null && editingIndex > index) {
      setEditingIndex(editingIndex - 1);
    }

    toast({
      title: "Membro removido",
      description: `${member.nome} foi removido do time.`
    });
  };

  const togglePermission = (permission: Permission) => {
    if (permissoes.includes(permission)) {
      setPermissoes(permissoes.filter(p => p !== permission));
    } else {
      setPermissoes([...permissoes, permission]);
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
        const result = teamConfigSchema.safeParse(jsonData);
        if (!result.success) {
          throw new Error("Invalid format");
        }

        setTeamMembers(jsonData.membros);
        resetMemberForm();
        
        toast({
          title: "Time carregado",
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

  return (
    <div className="bg-white border border-slate-200 rounded-2xl p-8 shadow-sm">
      {/* Card Header */}
      <div className="flex items-center justify-between mb-6">
        <div>
          <div className="flex items-center gap-3 mb-2">
            <div className="w-8 h-8 rounded-full bg-[#E74266] text-white flex items-center justify-center text-sm font-semibold">
              3
            </div>
            <h2 className="text-xl font-semibold text-[#110039]">
              Configuração do Time
            </h2>
          </div>
          <p className="text-slate-500 ml-11">
            Adicionar membros e definir papéis
          </p>
        </div>
        <div>
          <input
            type="file"
            accept=".json"
            onChange={handleFileUpload}
            className="hidden"
            id="upload-team"
          />
          <Button
            variant="ghost"
            size="sm"
            className="h-9 px-3 text-sm border border-slate-200 hover:bg-slate-50"
            onClick={() => document.getElementById("upload-team")?.click()}
          >
            <Upload className="w-4 h-4 mr-2" />
            Upload Informações
          </Button>
        </div>
      </div>

      {/* Add Member Section */}
      <div className="mb-8">
        <h3 className="text-lg font-semibold text-slate-800 mb-4 flex items-center gap-2">
          <Plus className="w-5 h-5 text-[#E74266]" />
          {editingIndex !== null ? "Editar Membro do Time" : "Adicionar Membro do Time"}
        </h3>
        
        <div className="space-y-4">
          {/* First Row: Name and Email */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div className="space-y-2">
              <Label className="text-sm font-medium text-slate-700">
                Nome Completo *
              </Label>
              <Input
                value={nome}
                onChange={(e) => setNome(e.target.value)}
                placeholder="Ex: João Silva"
                className="focus-visible:ring-2 focus-visible:ring-[#E74266]/40"
              />
            </div>
            
            <div className="space-y-2">
              <Label className="text-sm font-medium text-slate-700">
                Email *
              </Label>
              <Input
                type="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="Ex: joao.silva@empresa.com"
                className="focus-visible:ring-2 focus-visible:ring-[#E74266]/40"
              />
            </div>
          </div>

          {/* Second Row: Role */}
          <div className="space-y-2">
            <Label className="text-sm font-medium text-slate-700">
              Papel no Projeto *
            </Label>
            <Select value={papel} onValueChange={(value) => setPapel(value as ProjectRole)}>
              <SelectTrigger className="focus-visible:ring-2 focus-visible:ring-[#E74266]/40">
                <SelectValue placeholder="Selecione o papel" />
              </SelectTrigger>
              <SelectContent>
                {PROJECT_ROLES.map((role) => (
                  <SelectItem key={role} value={role}>
                    {role}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>

          {/* Third Row: Permissions */}
          <div className="space-y-2">
            <Label className="text-sm font-medium text-slate-700">
              Permissões *
            </Label>
            <div className="flex flex-wrap gap-2">
              {PERMISSIONS.map((permission) => (
                <Badge
                  key={permission}
                  variant={permissoes.includes(permission) ? "default" : "outline"}
                  className={`cursor-pointer transition-colors ${
                    permissoes.includes(permission)
                      ? "bg-[#E74266] hover:bg-[#cf3c5c] text-white border-[#E74266]"
                      : "hover:bg-slate-50 focus-visible:ring-2 focus-visible:ring-[#E74266]/40"
                  }`}
                  onClick={() => togglePermission(permission)}
                >
                  {permission}
                </Badge>
              ))}
            </div>
          </div>

          {/* Add Member Button */}
          <Button
            onClick={handleAddMember}
            className="w-full bg-[#E74266] hover:bg-[#cf3c5c] text-white border border-[#E74266] focus-visible:ring-2 focus-visible:ring-[#E74266]/40"
          >
            <Plus className="w-4 h-4 mr-2" />
            {editingIndex !== null ? "Salvar Alterações" : "Adicionar Membro"}
          </Button>

          {editingIndex !== null && (
            <Button
              variant="outline"
              onClick={resetMemberForm}
              className="w-full"
            >
              Cancelar Edição
            </Button>
          )}
        </div>
      </div>

      {/* Team Members List */}
      <div className="border-t border-slate-200 pt-6">
        <h3 className="text-lg font-semibold text-slate-800 mb-4 flex items-center gap-2">
          <Users className="w-5 h-5 text-slate-600" />
          Membros do Time ({teamMembers.length})
        </h3>
        
        <TeamList 
          members={teamMembers}
          onEdit={handleEditMember}
          onRemove={handleRemoveMember}
        />
      </div>

      {/* Validation Errors */}
      {errors.membros && (
        <div className="mt-4 p-3 bg-red-50 border border-red-200 rounded-lg">
          <p className="text-red-600 text-sm">{errors.membros.message}</p>
        </div>
      )}

      {/* Form submission handled through onSubmit callback */}
    </div>
  );
};

export default TeamForm;