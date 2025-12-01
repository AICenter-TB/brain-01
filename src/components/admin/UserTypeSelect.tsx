import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Label } from '@/components/ui/label';
import { UserType, USER_TYPE_LABELS, USER_TYPE_DESCRIPTIONS } from '@/lib/types/userTypes';

interface UserTypeSelectProps {
  value: UserType;
  onValueChange: (value: UserType) => void;
  disabled?: boolean;
}

export default function UserTypeSelect({ value, onValueChange, disabled }: UserTypeSelectProps) {
  return (
    <div className="space-y-2">
      <Label htmlFor="userType">User Type</Label>
      <Select 
        value={value} 
        onValueChange={onValueChange}
        disabled={disabled}
      >
        <SelectTrigger id="userType">
          <SelectValue placeholder="Select user type" />
        </SelectTrigger>
        <SelectContent className="bg-popover">
          {Object.entries(USER_TYPE_LABELS).map(([type, label]) => (
            <SelectItem key={type} value={type}>
              <div>
                <div className="font-medium">{label}</div>
                <div className="text-xs opacity-70">
                  {USER_TYPE_DESCRIPTIONS[type as UserType]}
                </div>
              </div>
            </SelectItem>
          ))}
        </SelectContent>
      </Select>
    </div>
  );
}