import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { Upload, Plus, User, Users, UserPlus } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Badge } from "@/components/ui/badge";
import { useToast } from "@/hooks/use-toast";
import { useState, useEffect, useRef } from "react";
import { 
  teamConfigSchema, 
  type TeamConfigFormData, 
  type TeamMemberFormData 
} from "@/lib/validation/projectSchemas";
import { PROJECT_ROLES, PERMISSIONS, ROLE_TEMPLATES, type ProjectRole, type Permission } from "@/lib/roles";
import TeamList from "./TeamList";
import TeamMemberModal from "./TeamMemberModal";

interface TeamFormProps {
  onSubmit: (data: TeamConfigFormData) => void;
  defaultValues?: Partial<TeamConfigFormData>;
}

const TeamForm = ({ onSubmit, defaultValues }: TeamFormProps) => {
  const { toast } = useToast();
  const [teamMembers, setTeamMembers] = useState<TeamMemberFormData[]>(defaultValues?.membros || []);
  const [showMemberModal, setShowMemberModal] = useState(false);
  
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
  const onSubmitRef = useRef(onSubmit);
  onSubmitRef.current = onSubmit;
  
  useEffect(() => {
    if (teamMembers.length > 0) {
      const formData = { membros: teamMembers };
      const validation = teamConfigSchema.safeParse(formData);
      if (validation.success) {
        // Use timeout to prevent infinite loops during form initialization
        const timer = setTimeout(() => {
          onSubmitRef.current(validation.data);
        }, 0);
        return () => clearTimeout(timer);
      }
    }
  }, [teamMembers]);

  // Auto-populate permissions when role is selected
  useEffect(() => {
    if (papel && papel in ROLE_TEMPLATES) {
      setPermissoes(ROLE_TEMPLATES[papel as ProjectRole]);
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
        title: "Name required",
        description: "Enter the full name of the member."
      });
      return false;
    }
    
    if (!email.trim() || !/\S+@\S+\.\S+/.test(email)) {
      toast({
        variant: "destructive",
        title: "Invalid email", 
        description: "Enter a valid email address."
      });
      return false;
    }
    
    if (!papel) {
      toast({
        variant: "destructive",
        title: "Role required",
        description: "Select the member's role in the project."
      });
      return false;
    }
    
    if (permissoes.length === 0) {
      toast({
        variant: "destructive",
        title: "Permissions required",
        description: "Select at least one permission."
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
        title: "Duplicate email",
        description: "A member with this email already exists."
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
      papel: papel as ProjectRole,
      permissoes: [...permissoes]
    };

    if (editingIndex !== null) {
      // Update existing member
      const updatedMembers = [...teamMembers];
      updatedMembers[editingIndex] = newMember;
      setTeamMembers(updatedMembers);
      
      toast({
        title: "Member updated",
        description: "Information saved successfully."
      });
    } else {
      // Add new member
      setTeamMembers([...teamMembers, newMember]);
      
      toast({
        title: "Member added",
        description: `${newMember.nome} was added to the team.`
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
    const updatedMembers = teamMembers.filter((_, i) => i !== index);
    setTeamMembers(updatedMembers);
    
    // If editing this member, reset form
    if (editingIndex === index) {
      resetMemberForm();
    } else if (editingIndex !== null && editingIndex > index) {
      setEditingIndex(editingIndex - 1);
    }

    // Immediately sync with store
    const formData = { membros: updatedMembers };
    const validation = teamConfigSchema.safeParse(formData);
    if (validation.success) {
      onSubmitRef.current(validation.data);
    }

    toast({
      title: "Member removed",
      description: "Member was removed from the team."
    });
  };

  const handleRoleChange = (index: number, newRole: ProjectRole) => {
    const updatedMembers = [...teamMembers];
    updatedMembers[index] = {
      ...updatedMembers[index],
      papel: newRole,
      permissoes: ROLE_TEMPLATES[newRole]
    };
    setTeamMembers(updatedMembers);
    
    toast({
      title: "Role updated",
      description: `${updatedMembers[index].nome}'s role changed to ${newRole}.`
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
        title: "Invalid file",
        description: "Select a valid JSON file."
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
          title: "Team loaded",
          description: "Information loaded successfully."
        });
      } catch (error) {
        toast({
          variant: "destructive",
          title: "Invalid file",
          description: "Use JSON in the expected format."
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
      <div className="mb-6">
        <div className="flex items-center gap-3 mb-2">
          <div className="w-8 h-8 rounded-full bg-coral text-coral-foreground flex items-center justify-center text-sm font-semibold">
            3
          </div>
          <h2 className="text-xl font-semibold text-foreground">
            Team Configuration
          </h2>
        </div>
        <p className="text-muted-foreground ml-11">
          Add members and define roles
        </p>
      </div>

      {/* Add Member Section */}
      <div className="mb-8">
        <div className="flex items-center justify-between mb-4">
          <h3 className="text-lg font-semibold text-foreground flex items-center gap-2">
            <Plus className="w-5 h-5 text-coral" />
            {editingIndex !== null ? "Edit Team Member" : "Add Team Member"}
          </h3>
          
          <Button
            type="button"
            variant="outline"
            onClick={() => setShowMemberModal(true)}
            className="gap-2 border-coral text-coral hover:bg-coral/10"
          >
            <UserPlus className="w-4 h-4" />
            Select from Directory
          </Button>
        </div>
        
        <div className="space-y-4">
          {/* First Row: Name and Email */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div className="space-y-2">
              <Label className="text-sm font-medium text-foreground">
                Full Name *
              </Label>
              <Input
                value={nome}
                onChange={(e) => setNome(e.target.value)}
                placeholder="Ex: John Smith"
                className="focus-visible:ring-2 focus-visible:ring-coral/40"
              />
            </div>
            
            <div className="space-y-2">
              <Label className="text-sm font-medium text-foreground">
                Email *
              </Label>
              <Input
                type="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="Ex: john.smith@company.com"
                className="focus-visible:ring-2 focus-visible:ring-coral/40"
              />
            </div>
          </div>

          {/* Second Row: Role */}
          <div className="space-y-2">
            <Label className="text-sm font-medium text-foreground">
              Project Role *
            </Label>
            <Select value={papel} onValueChange={(value) => setPapel(value as ProjectRole)}>
              <SelectTrigger className="focus-visible:ring-2 focus-visible:ring-coral/40">
                <SelectValue placeholder="Select role" />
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
            <Label className="text-sm font-medium text-foreground">
              Permissions *
            </Label>
            <div className="flex flex-wrap gap-2">
              {PERMISSIONS.map((permission) => (
                <Badge
                  key={permission}
                  variant={permissoes.includes(permission) ? "default" : "outline"}
                  className={`cursor-pointer transition-colors ${
                    permissoes.includes(permission)
                      ? "bg-coral hover:bg-coral/90 text-coral-foreground border-coral"
                      : "hover:bg-accent hover:text-accent-foreground focus-visible:ring-2 focus-visible:ring-coral/40"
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
            className="w-full bg-coral hover:bg-coral/90 text-coral-foreground border border-coral focus-visible:ring-2 focus-visible:ring-coral/40"
          >
            <Plus className="w-4 h-4 mr-2" />
            {editingIndex !== null ? "Save Changes" : "Add Member"}
          </Button>

          {editingIndex !== null && (
            <Button
              variant="outline"
              onClick={resetMemberForm}
              className="w-full"
            >
              Cancel Edit
            </Button>
          )}
        </div>
      </div>

      {/* Team Members List */}
      <div className="border-t border-border pt-6">
        <h3 className="text-lg font-semibold text-foreground mb-4 flex items-center gap-2">
          <Users className="w-5 h-5 text-coral" />
          Team Members ({teamMembers.length})
        </h3>
        
        <TeamList 
          members={teamMembers}
          onEdit={handleEditMember}
          onRemove={handleRemoveMember}
          onRoleChange={handleRoleChange}
        />
      </div>

      {/* Validation Errors */}
      {errors.membros && (
        <div className="mt-4 p-3 bg-destructive/10 border border-destructive/20 rounded-lg">
          <p className="text-destructive text-sm">{errors.membros.message}</p>
        </div>
      )}

      {/* Member Selection Modal */}
      <TeamMemberModal
        open={showMemberModal}
        onOpenChange={setShowMemberModal}
        onSelect={(member) => {
          setNome(member.nome);
          setEmail(member.email);
        }}
        selectedEmails={teamMembers.map(m => m.email.toLowerCase())}
      />
    </div>
  );
};

export default TeamForm;