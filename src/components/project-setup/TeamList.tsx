import { Trash2, User, Mail, Users } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { type TeamMemberFormData } from "@/lib/validation/projectSchemas";

const TEAM_ROLES = ["Especialista", "Project Manager", "Designer", "C-Level", "Admin"] as const;

interface TeamListProps {
  members: TeamMemberFormData[];
  onRemove: (index: number) => void;
  onUpdateRole?: (index: number, role: string) => void;
}

const TeamList = ({ members, onRemove, onUpdateRole }: TeamListProps) => {
  if (members.length === 0) {
    return (
      <div className="text-center py-12 px-6 bg-muted/50 rounded-lg border-2 border-dashed border-border">
        <Users className="w-12 h-12 text-muted-foreground mx-auto mb-4" />
        <h4 className="text-lg font-medium text-foreground mb-2">
          No members added
        </h4>
        <p className="text-muted-foreground">
          Add at least one member to continue
        </p>
      </div>
    );
  }

  return (
    <div className="space-y-4">
      {/* Desktop Table View */}
      <div className="hidden md:block">
        <div className="bg-muted/50 rounded-lg p-4 grid grid-cols-12 gap-4 text-sm font-medium text-muted-foreground border border-border">
          <div className="col-span-4">Name</div>
          <div className="col-span-4">Email</div>
          <div className="col-span-3">Role</div>
          <div className="col-span-1 text-center">Actions</div>
        </div>
        
        <div className="space-y-2 mt-2">
          {members.map((member, index) => (
            <div
              key={index}
              className="bg-card border border-border rounded-lg p-4 grid grid-cols-12 gap-4 items-center hover:bg-muted/50 transition-colors"
            >
              <div className="col-span-4">
                <div className="flex items-center gap-2">
                  <User className="w-4 h-4 text-muted-foreground" />
                  <span className="font-medium text-foreground">{member.nome}</span>
                </div>
              </div>
              
              <div className="col-span-4">
                <div className="flex items-center gap-2">
                  <Mail className="w-4 h-4 text-muted-foreground" />
                  <span className="text-muted-foreground">{member.email}</span>
                </div>
              </div>
              
              <div className="col-span-3">
                {onUpdateRole ? (
                  <Select
                    value={member.papel}
                    onValueChange={(val) => onUpdateRole(index, val)}
                  >
                    <SelectTrigger className="h-8 text-xs">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      {TEAM_ROLES.map(role => (
                        <SelectItem key={role} value={role}>{role}</SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                ) : (
                  <span className="text-sm text-muted-foreground">{member.papel}</span>
                )}
              </div>
              
              <div className="col-span-1 flex justify-center">
                <Button
                  variant="ghost"
                  size="sm"
                  onClick={() => onRemove(index)}
                  className="h-8 w-8 p-0 hover:bg-red-50 hover:text-red-600 dark:hover:bg-red-950"
                  aria-label={`Remove ${member.nome}`}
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
              
              <Button
                variant="ghost"
                size="sm"
                onClick={() => onRemove(index)}
                className="h-8 w-8 p-0 hover:bg-red-50 hover:text-red-600 dark:hover:bg-red-950"
                aria-label={`Remove ${member.nome}`}
              >
                <Trash2 className="w-4 h-4" />
              </Button>
            </div>
            
            <div>
              {onUpdateRole ? (
                <Select
                  value={member.papel}
                  onValueChange={(val) => onUpdateRole(index, val)}
                >
                  <SelectTrigger className="h-8 text-xs w-40">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {TEAM_ROLES.map(role => (
                      <SelectItem key={role} value={role}>{role}</SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              ) : (
                <span className="text-sm text-muted-foreground">{member.papel}</span>
              )}
            </div>
          </div>
        ))}
      </div>
    </div>
  );
};

export default TeamList;
