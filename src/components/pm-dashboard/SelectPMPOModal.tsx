import { useState, useEffect } from 'react';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription } from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { entityApi } from '@/lib/secureClient';
import { toast } from 'sonner';
import { UserCircle2 } from 'lucide-react';

interface SelectPMPOModalProps {
  open: boolean;
  onClose: () => void;
  projectId: string;
  currentPMPO?: string | null;
}

interface PMPOUser {
  id: string;
  display_name: string | null;
  email: string | null;
  cargo: string | null;
}

export function SelectPMPOModal({ open, onClose, projectId, currentPMPO }: SelectPMPOModalProps) {
  const [pmpoUsers, setPmpoUsers] = useState<PMPOUser[]>([]);
  const [selectedPMPO, setSelectedPMPO] = useState<string>(currentPMPO || '');
  const [isLoading, setIsLoading] = useState(false);
  const [isSaving, setIsSaving] = useState(false);

  useEffect(() => {
    if (open) {
      loadPMPOUsers();
    }
  }, [open]);

  useEffect(() => {
    if (open) {
      setSelectedPMPO(currentPMPO || '');
    }
  }, [open, currentPMPO]);

  const loadPMPOUsers = async () => {
    setIsLoading(true);
    try {
      const response = await entityApi.call('profiles-api', 'listar', {
        user_type: 'project_manager',
        limit: 100
      });

      if (response.error) throw new Error(response.error.message);
      
      // Handle both array and paginated response
      const users = Array.isArray(response.data) ? response.data : (response.data as any)?.data || [];
      setPmpoUsers(users);
    } catch (error) {
      console.error('Error loading PM/PO users:', error);
      toast.error('Failed to load PM/PO users');
    } finally {
      setIsLoading(false);
    }
  };

  const handleSave = async () => {
    if (!selectedPMPO) {
      toast.error('Please select a PM/PO');
      return;
    }

    setIsSaving(true);
    try {
      const response = await entityApi.projects.update(projectId, {
        pmPoId: selectedPMPO
      });

      if (response.error) throw new Error(response.error.message);

      toast.success('PM/PO assigned successfully');
      onClose();
    } catch (error) {
      console.error('Error assigning PM/PO:', error);
      toast.error('Failed to assign PM/PO');
    } finally {
      setIsSaving(false);
    }
  };

  return (
    <Dialog
      open={open}
      onOpenChange={(nextOpen) => {
        // Only close when the Dialog is actually closing
        if (!nextOpen) onClose();
      }}
    >
      <DialogContent className="sm:max-w-[500px]">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <UserCircle2 className="h-5 w-5 text-primary" />
            Select Project Manager/Product Owner
          </DialogTitle>
          <DialogDescription>
            Every project must have a PM/PO assigned. Please select one from the list below.
          </DialogDescription>
        </DialogHeader>

        <div className="space-y-4 py-4">
          <div className="space-y-2">
            <label className="text-sm font-medium">PM/PO *</label>
            <Select
              value={selectedPMPO}
              onValueChange={setSelectedPMPO}
              disabled={isLoading || pmpoUsers.length === 0}
            >
              <SelectTrigger>
                <SelectValue
                  placeholder={
                    isLoading
                      ? 'Loading PM/PO users...'
                      : pmpoUsers.length === 0
                        ? 'No PM/PO users available'
                        : 'Select a PM/PO'
                  }
                />
              </SelectTrigger>
              <SelectContent>
                {pmpoUsers.map((user) => (
                  <SelectItem key={user.id} value={user.id}>
                    <div className="flex flex-col">
                      <span className="font-medium">{user.display_name || user.email}</span>
                      {user.cargo && (
                        <span className="text-xs text-muted-foreground">{user.cargo}</span>
                      )}
                    </div>
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
            {pmpoUsers.length === 0 && !isLoading && (
              <p className="text-xs text-muted-foreground">
                No PM/PO users found. Please contact an administrator.
              </p>
            )}
          </div>

          <div className="flex justify-end gap-2 pt-4">
            <Button variant="outline" onClick={onClose} disabled={isSaving}>
              Cancel
            </Button>
            <Button
              onClick={handleSave}
              disabled={!selectedPMPO || isSaving || isLoading}
            >
              {isSaving
                ? 'Saving...'
                : currentPMPO
                  ? 'Update PM/PO'
                  : 'Assign PM/PO'}
            </Button>
          </div>
        </div>
      </DialogContent>
    </Dialog>
  );
}
