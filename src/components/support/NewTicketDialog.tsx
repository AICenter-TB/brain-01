import { useEffect, useState } from 'react';
import { useForm, Controller } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { Loader2 } from 'lucide-react';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { toast } from 'sonner';
import { useSecureAuth } from '@/hooks/useSecureAuth';
import { useProjects } from '@/hooks/useProjects';
import { useCreateSupportTicket } from '@/hooks/useSupportTickets';
import {
  newTicketSchema,
  TICKET_TYPES,
  TICKET_PRIORITIES,
  PAGE_MODULES,
  TYPE_LABELS,
  PRIORITY_LABELS,
  type NewTicketInput,
  type TicketType,
  type TicketPriority,
} from '@/lib/validation/supportSchemas';
import { AttachmentsDropzone } from './AttachmentsDropzone';

interface NewTicketDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  defaultType?: TicketType;
  defaultPriority?: TicketPriority;
}

export function NewTicketDialog({
  open,
  onOpenChange,
  defaultType,
  defaultPriority,
}: NewTicketDialogProps) {
  const { userProfile } = useSecureAuth();
  const { projects, isLoading: projectsLoading } = useProjects();
  const createTicket = useCreateSupportTicket();
  const [submitting, setSubmitting] = useState(false);

  const {
    control,
    register,
    handleSubmit,
    reset,
    watch,
    setValue,
    formState: { errors },
  } = useForm<NewTicketInput>({
    resolver: zodResolver(newTicketSchema),
    defaultValues: {
      userName: userProfile?.displayName || '',
      userEmail: userProfile?.email || '',
      type: defaultType ?? 'question',
      projectId: null,
      title: '',
      description: '',
      pageModule: 'Other',
      priority: defaultPriority ?? 'medium',
      attachments: [],
    },
  });

  // Sync form when dialog opens with new defaults
  useEffect(() => {
    if (open) {
      reset({
        userName: userProfile?.displayName || '',
        userEmail: userProfile?.email || '',
        type: defaultType ?? 'question',
        projectId: null,
        title: '',
        description: '',
        pageModule: 'Other',
        priority: defaultPriority ?? 'medium',
        attachments: [],
      });
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, defaultType, defaultPriority, userProfile?.displayName, userProfile?.email]);

  const attachments = (watch('attachments') ?? []) as Array<{
    name: string;
    path: string;
    size: number;
    type: string;
    url?: string;
  }>;

  const onSubmit = async (values: NewTicketInput) => {
    setSubmitting(true);
    try {
      await createTicket.mutateAsync(values);
      toast.success('Ticket created successfully');
      onOpenChange(false);
    } catch (err: any) {
      toast.error(err?.message || 'Failed to create ticket');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-2xl max-h-[90vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle>Open new ticket</DialogTitle>
          <DialogDescription>
            Tell us what happened. Required fields are marked with *.
          </DialogDescription>
        </DialogHeader>

        <form onSubmit={handleSubmit(onSubmit)} className="space-y-4">
          {/* Name & Email (auto-filled, disabled) */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div className="space-y-1.5">
              <Label htmlFor="userName">Name *</Label>
              <Input id="userName" {...register('userName')} disabled />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="userEmail">E-mail Bakery *</Label>
              <Input id="userEmail" {...register('userEmail')} disabled />
            </div>
          </div>

          {/* Type & Project */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div className="space-y-1.5">
              <Label>Type of request *</Label>
              <Controller
                control={control}
                name="type"
                render={({ field }) => (
                  <Select value={field.value} onValueChange={field.onChange}>
                    <SelectTrigger>
                      <SelectValue placeholder="Select a type" />
                    </SelectTrigger>
                    <SelectContent>
                      {TICKET_TYPES.map((t) => (
                        <SelectItem key={t} value={t}>
                          {TYPE_LABELS[t]}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                )}
              />
              {errors.type && (
                <p className="text-xs text-destructive">{errors.type.message}</p>
              )}
            </div>
            <div className="space-y-1.5">
              <Label>Related project</Label>
              <Controller
                control={control}
                name="projectId"
                render={({ field }) => (
                  <Select
                    value={field.value || 'none'}
                    onValueChange={(v) => field.onChange(v === 'none' ? null : v)}
                  >
                    <SelectTrigger>
                      <SelectValue
                        placeholder={projectsLoading ? 'Loading…' : 'No project'}
                      />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="none">No project</SelectItem>
                      {projects.map((p) => (
                        <SelectItem key={p.id} value={p.id}>
                          {p.nome}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                )}
              />
            </div>
          </div>

          {/* Title */}
          <div className="space-y-1.5">
            <Label htmlFor="title">Title Call *</Label>
            <Input id="title" maxLength={200} {...register('title')} />
            {errors.title && (
              <p className="text-xs text-destructive">{errors.title.message}</p>
            )}
          </div>

          {/* Description */}
          <div className="space-y-1.5">
            <Label htmlFor="description">Problem description *</Label>
            <Textarea
              id="description"
              rows={5}
              maxLength={5000}
              {...register('description')}
            />
            {errors.description && (
              <p className="text-xs text-destructive">{errors.description.message}</p>
            )}
          </div>

          {/* Page/Module & Priority */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div className="space-y-1.5">
              <Label>Page/Module *</Label>
              <Controller
                control={control}
                name="pageModule"
                render={({ field }) => (
                  <Select value={field.value} onValueChange={field.onChange}>
                    <SelectTrigger>
                      <SelectValue placeholder="Select a module" />
                    </SelectTrigger>
                    <SelectContent>
                      {PAGE_MODULES.map((m) => (
                        <SelectItem key={m} value={m}>
                          {m}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                )}
              />
            </div>
            <div className="space-y-1.5">
              <Label>Priority *</Label>
              <Controller
                control={control}
                name="priority"
                render={({ field }) => (
                  <Select value={field.value} onValueChange={field.onChange}>
                    <SelectTrigger>
                      <SelectValue placeholder="Select priority" />
                    </SelectTrigger>
                    <SelectContent>
                      {TICKET_PRIORITIES.map((p) => (
                        <SelectItem key={p} value={p}>
                          {PRIORITY_LABELS[p]}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                )}
              />
            </div>
          </div>

          {/* Attachments */}
          <div className="space-y-1.5">
            <Label>Attachments</Label>
            <AttachmentsDropzone
              value={attachments}
              onChange={(next) => setValue('attachments', next, { shouldDirty: true })}
            />
          </div>

          <DialogFooter className="gap-2 pt-2">
            <Button
              type="button"
              variant="outline"
              onClick={() => onOpenChange(false)}
              disabled={submitting}
            >
              Cancel
            </Button>
            <Button type="submit" disabled={submitting}>
              {submitting && <Loader2 className="h-4 w-4 mr-2 animate-spin" />}
              Send Ticket
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
