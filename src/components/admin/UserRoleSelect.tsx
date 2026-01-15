import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Label } from '@/components/ui/label';
import { Shield, Crown, Briefcase, User } from 'lucide-react';
import { 
  UserRole, 
  USER_ROLES, 
  USER_ROLE_LABELS, 
  USER_ROLE_DESCRIPTIONS 
} from '@/lib/types/permissions';

interface UserRoleSelectProps {
  value: UserRole;
  onValueChange: (value: UserRole) => void;
  disabled?: boolean;
}

const roleIcons: Record<UserRole, React.ElementType> = {
  admin: Shield,
  c_level: Crown,
  pm_po: Briefcase,
  especialista: User
};

export default function UserRoleSelect({ value, onValueChange, disabled }: UserRoleSelectProps) {
  return (
    <div className="space-y-2">
      <Label htmlFor="userRole">User Role</Label>
      <Select 
        value={value} 
        onValueChange={onValueChange}
        disabled={disabled}
      >
        <SelectTrigger id="userRole">
          <SelectValue placeholder="Select user role">
            {value && (
              <div className="flex items-center gap-2">
                {(() => {
                  const Icon = roleIcons[value];
                  return <Icon className="h-4 w-4" />;
                })()}
                <span>{USER_ROLE_LABELS[value]}</span>
              </div>
            )}
          </SelectValue>
        </SelectTrigger>
        <SelectContent className="bg-popover">
          {USER_ROLES.map((role) => {
            const Icon = roleIcons[role];
            return (
              <SelectItem key={role} value={role}>
                <div className="flex items-start gap-3 py-1">
                  <Icon className="h-4 w-4 mt-0.5 shrink-0" />
                  <div>
                    <div className="font-medium">{USER_ROLE_LABELS[role]}</div>
                    <div className="text-xs text-muted-foreground max-w-[280px]">
                      {USER_ROLE_DESCRIPTIONS[role]}
                    </div>
                  </div>
                </div>
              </SelectItem>
            );
          })}
        </SelectContent>
      </Select>
      <p className="text-xs text-muted-foreground">
        Define o papel e permissões globais do usuário no sistema.
      </p>
    </div>
  );
}
