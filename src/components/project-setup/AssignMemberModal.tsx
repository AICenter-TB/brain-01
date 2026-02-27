import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { Badge } from "@/components/ui/badge";
import { Check } from "lucide-react";
import type { TeamMember } from "@/lib/stores/newProjectSetupStore";

interface AssignMemberModalProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  teamMembers: TeamMember[];
  onSelect: (member: TeamMember) => void;
  /** IDs already assigned — shown with a check but still toggleable */
  alreadyAssignedIds?: string[];
}

const AssignMemberModal = ({
  open,
  onOpenChange,
  teamMembers,
  onSelect,
  alreadyAssignedIds = [],
}: AssignMemberModalProps) => {
  const getInitials = (name: string) =>
    name.split(" ").map((n) => n[0]).join("").toUpperCase().slice(0, 2);

  const handleSelect = (member: TeamMember) => {
    // Don't close modal — allow multi-select toggling
    onSelect(member);
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-md max-h-[70vh] overflow-hidden flex flex-col">
        <DialogHeader>
          <DialogTitle className="text-lg font-semibold">Assign Team Members</DialogTitle>
          <DialogDescription>
            Select one or more team members to assign as responsible. Click again to remove.
          </DialogDescription>
        </DialogHeader>

        <div className="flex-1 overflow-y-auto space-y-2 mt-2 pr-1">
          {teamMembers.length === 0 ? (
            <div className="text-center py-8 text-muted-foreground text-sm">
              No team members added to this project yet.
            </div>
          ) : (
            teamMembers.map((member) => {
              const isAssigned = alreadyAssignedIds.includes(member.id);
              return (
                <Button
                  key={member.id}
                  variant="outline"
                  className={`w-full h-auto p-3 justify-start gap-3 transition-all ${
                    isAssigned
                      ? "border-primary/40 bg-primary/5"
                      : "hover:border-primary hover:bg-primary/5"
                  }`}
                  onClick={() => handleSelect(member)}
                >
                  <Avatar className="h-10 w-10 border border-border">
                    <AvatarImage src={member.avatarUrl || undefined} />
                    <AvatarFallback className="bg-muted text-muted-foreground text-xs font-bold">
                      {getInitials(member.name)}
                    </AvatarFallback>
                  </Avatar>

                  <div className="flex-1 text-left min-w-0">
                    <p className="font-medium text-foreground text-sm truncate">{member.name}</p>
                    <p className="text-xs text-muted-foreground truncate">{member.email}</p>
                  </div>

                  <Badge variant="secondary" className="text-[10px] h-5 shrink-0">
                    {member.role}
                  </Badge>

                  {isAssigned && <Check className="w-4 h-4 text-primary shrink-0" />}
                </Button>
              );
            })
          )}
        </div>

        <div className="flex justify-end pt-3 border-t border-border">
          <Button onClick={() => onOpenChange(false)}>
            Done
          </Button>
        </div>
      </DialogContent>
    </Dialog>
  );
};

export default AssignMemberModal;
