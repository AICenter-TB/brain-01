import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { Users, UserPlus } from "lucide-react";
import { Button } from "@/components/ui/button";
import { useToast } from "@/hooks/use-toast";
import { useState, useEffect, useRef } from "react";
import { 
  teamConfigSchema, 
  type TeamConfigFormData, 
  type TeamMemberFormData 
} from "@/lib/validation/projectSchemas";
import { ROLE_TEMPLATES, type ProjectRole } from "@/lib/roles";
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
  
  // Main form for validation
  const {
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
        const timer = setTimeout(() => {
          onSubmitRef.current(validation.data);
        }, 0);
        return () => clearTimeout(timer);
      }
    }
  }, [teamMembers]);

  const handleAddMemberFromDirectory = (member: { nome: string; email: string; cargo?: string }) => {
    // Check for duplicate email
    const normalizedEmail = member.email.toLowerCase().trim();
    const isDuplicate = teamMembers.some(m => m.email.toLowerCase() === normalizedEmail);
    
    if (isDuplicate) {
      toast({
        variant: "destructive",
        title: "Duplicate member",
        description: "This member is already in the team."
      });
      return;
    }

    // Add with default role - user will need to select role
    const newMember: TeamMemberFormData = {
      nome: member.nome,
      email: normalizedEmail,
      papel: "Viewer" as ProjectRole, // Default role
      permissoes: ROLE_TEMPLATES["Viewer"]
    };

    setTeamMembers([...teamMembers, newMember]);
    
    toast({
      title: "Member added",
      description: `${member.nome} was added to the team. Please select their role.`
    });
  };

  const handleRemoveMember = (index: number) => {
    const updatedMembers = teamMembers.filter((_, i) => i !== index);
    setTeamMembers(updatedMembers);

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
          Select members from the directory and define their roles
        </p>
        
        {/* Add Member Button - Below title */}
        <div className="mt-4 ml-11">
          <Button
            type="button"
            onClick={() => setShowMemberModal(true)}
            className="gap-2 bg-coral hover:bg-coral/90 text-coral-foreground"
          >
            <UserPlus className="w-4 h-4" />
            Select from Directory
          </Button>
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
          onRemove={handleRemoveMember}
          onRoleChange={handleRoleChange}
        />
      </div>

      {/* Validation Errors */}
      {typeof errors.membros?.message === "string" && errors.membros.message.length > 0 && (
        <div className="mt-4 p-3 bg-destructive/10 border border-destructive/20 rounded-lg">
          <p className="text-destructive text-sm">{errors.membros.message}</p>
        </div>
      )}

      {/* Member Selection Modal */}
      <TeamMemberModal
        open={showMemberModal}
        onOpenChange={setShowMemberModal}
        onSelect={handleAddMemberFromDirectory}
        selectedEmails={teamMembers.map(m => m.email.toLowerCase())}
      />
    </div>
  );
};

export default TeamForm;