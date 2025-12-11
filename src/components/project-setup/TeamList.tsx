import { Pencil, Trash2, User, Mail, Shield, Users } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { type TeamMemberFormData } from "@/lib/validation/projectSchemas";
import { PROJECT_ROLES, type ProjectRole } from "@/lib/roles";

interface TeamListProps {
  members: TeamMemberFormData[];
  onEdit: (index: number) => void;
  onRemove: (index: number) => void;
  onRoleChange?: (index: number, newRole: ProjectRole) => void;
}

const TeamList = ({ members, onEdit, onRemove, onRoleChange }: TeamListProps) => {
  if (members.length === 0) {
    return (
      <div className="text-center py-12 px-6 bg-muted/50 rounded-lg border-2 border-dashed border-border">
        <Users className="w-12 h-12 text-muted-foreground mx-auto mb-4" />
        <h4 className="text-lg font-medium text-foreground mb-2">
          Nenhum membro adicionado
        </h4>
        <p className="text-muted-foreground">
          Adicione pelo menos um membro para continuar
        </p>
      </div>
    );
  }

  return (
    <div className="space-y-4">
      {/* Desktop Table View */}
      <div className="hidden md:block">
        <div className="bg-muted/50 rounded-lg p-4 grid grid-cols-12 gap-4 text-sm font-medium text-muted-foreground border border-border">
          <div className="col-span-3">Nome</div>
          <div className="col-span-3">Email</div>
          <div className="col-span-2">Papel</div>
          <div className="col-span-3">Permissões</div>
          <div className="col-span-1 text-center">Ações</div>
        </div>
        
        <div className="space-y-2 mt-2">
          {members.map((member, index) => (
            <div
              key={index}
              className="bg-card border border-border rounded-lg p-4 grid grid-cols-12 gap-4 items-center hover:bg-muted/50 transition-colors"
            >
              <div className="col-span-3">
                <div className="flex items-center gap-2">
                  <User className="w-4 h-4 text-muted-foreground" />
                  <span className="font-medium text-foreground">{member.nome}</span>
                </div>
              </div>
              
              <div className="col-span-3">
                <div className="flex items-center gap-2">
                  <Mail className="w-4 h-4 text-muted-foreground" />
                  <span className="text-muted-foreground">{member.email}</span>
                </div>
              </div>
              
              <div className="col-span-2">
                {onRoleChange ? (
                  <Select
                    value={member.papel}
                    onValueChange={(value) => onRoleChange(index, value as ProjectRole)}
                  >
                    <SelectTrigger className="h-8 text-xs">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      {PROJECT_ROLES.map((role) => (
                        <SelectItem key={role} value={role}>
                          {role}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                ) : (
                  <Badge 
                    variant={member.papel === "Owner" ? "default" : "secondary"}
                    className={member.papel === "Owner" ? "bg-primary hover:bg-primary/90" : ""}
                  >
                    {member.papel}
                  </Badge>
                )}
              </div>
              
              <div className="col-span-3">
                <div className="flex flex-wrap gap-1">
                  {member.permissoes.slice(0, 2).map((permission) => (
                    <Badge key={permission} variant="outline" className="text-xs">
                      {permission}
                    </Badge>
                  ))}
                  {member.permissoes.length > 2 && (
                    <Badge variant="outline" className="text-xs">
                      +{member.permissoes.length - 2}
                    </Badge>
                  )}
                </div>
              </div>
              
              <div className="col-span-1 flex justify-center gap-1">
                <Button
                  variant="ghost"
                  size="sm"
                  onClick={() => onEdit(index)}
                  className="h-8 w-8 p-0 hover:bg-accent hover:text-accent-foreground"
                  aria-label={`Editar ${member.nome}`}
                >
                  <Pencil className="w-4 h-4" />
                </Button>
                <Button
                  variant="ghost"
                  size="sm"
                  onClick={() => onRemove(index)}
                  className="h-8 w-8 p-0 hover:bg-red-50 hover:text-red-600"
                  aria-label={`Remover ${member.nome}`}
                >
                  <Trash2 className="w-4 h-4" />
                </Button>
              </div>
            </div>
          ))}
        </div>
      </div>

      {/* Mobile Card View */}
      <div className="md:hidden space-y-4">
        {members.map((member, index) => (
          <div
            key={index}
            className="bg-card border border-border rounded-lg p-4 space-y-3"
          >
            <div className="flex items-start justify-between">
              <div className="space-y-1 flex-1">
                <div className="flex items-center gap-2">
                  <User className="w-4 h-4 text-muted-foreground" />
                  <h4 className="font-medium text-foreground">{member.nome}</h4>
                </div>
                <div className="flex items-center gap-2">
                  <Mail className="w-4 h-4 text-muted-foreground" />
                  <span className="text-muted-foreground text-sm">{member.email}</span>
                </div>
              </div>
              
              <div className="flex gap-1">
                <Button
                  variant="ghost"
                  size="sm"
                  onClick={() => onEdit(index)}
                  className="h-8 w-8 p-0 hover:bg-accent hover:text-accent-foreground"
                  aria-label={`Editar ${member.nome}`}
                >
                  <Pencil className="w-4 h-4" />
                </Button>
                <Button
                  variant="ghost"
                  size="sm"
                  onClick={() => onRemove(index)}
                  className="h-8 w-8 p-0 hover:bg-red-50 hover:text-red-600"
                  aria-label={`Remover ${member.nome}`}
                >
                  <Trash2 className="w-4 h-4" />
                </Button>
              </div>
            </div>
            
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <Shield className="w-4 h-4 text-muted-foreground" />
                {onRoleChange ? (
                  <Select
                    value={member.papel}
                    onValueChange={(value) => onRoleChange(index, value as ProjectRole)}
                  >
                    <SelectTrigger className="h-8 text-xs min-w-[140px]">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      {PROJECT_ROLES.map((role) => (
                        <SelectItem key={role} value={role}>
                          {role}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                ) : (
                  <Badge 
                    variant={member.papel === "Owner" ? "default" : "secondary"}
                    className={member.papel === "Owner" ? "bg-primary hover:bg-primary/90" : ""}
                  >
                    {member.papel}
                  </Badge>
                )}
              </div>
            </div>
            
            <div className="space-y-2">
              <div className="text-xs font-medium text-muted-foreground uppercase tracking-wide">
                Permissões
              </div>
              <div className="flex flex-wrap gap-1">
                {member.permissoes.map((permission) => (
                  <Badge key={permission} variant="outline" className="text-xs">
                    {permission}
                  </Badge>
                ))}
              </div>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
};

export default TeamList;