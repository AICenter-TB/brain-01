import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Shield, User, Users } from "lucide-react";

export type SystemRole = 'admin' | 'moderator' | 'user';

interface SystemRoleSelectProps {
  value: SystemRole;
  onValueChange: (value: SystemRole) => void;
  disabled?: boolean;
}

const roleIcons = {
  admin: Shield,
  moderator: Users,
  user: User
};

const roleLabels = {
  admin: 'Admin',
  moderator: 'Moderador',
  user: 'Usuário'
};

const roleDescriptions = {
  admin: 'Acesso total ao sistema',
  moderator: 'Pode moderar conteúdo',
  user: 'Acesso padrão'
};

export default function SystemRoleSelect({ value, onValueChange, disabled }: SystemRoleSelectProps) {
  const roles: SystemRole[] = ['admin', 'moderator', 'user'];

  return (
    <div className="space-y-2">
      <Label htmlFor="system-role">Role do Sistema</Label>
      <Select 
        value={value} 
        onValueChange={onValueChange}
        disabled={disabled}
      >
        <SelectTrigger id="system-role">
          <SelectValue placeholder="Selecionar role do sistema">
            {value && (
              <div className="flex items-center gap-2">
                {(() => {
                  const Icon = roleIcons[value];
                  return <Icon className="h-4 w-4" />;
                })()}
                <span>{roleLabels[value]}</span>
              </div>
            )}
          </SelectValue>
        </SelectTrigger>
        <SelectContent>
          {roles.map((role) => {
            const Icon = roleIcons[role];
            return (
              <SelectItem key={role} value={role}>
                <div className="flex flex-col items-start gap-1">
                  <div className="flex items-center gap-2">
                    <Icon className="h-4 w-4" />
                    <span className="font-medium">{roleLabels[role]}</span>
                  </div>
                  <span className="text-xs text-muted-foreground">
                    {roleDescriptions[role]}
                  </span>
                </div>
              </SelectItem>
            );
          })}
        </SelectContent>
      </Select>
      <p className="text-xs text-muted-foreground">
        A role do sistema controla as permissões globais do usuário
      </p>
    </div>
  );
}
