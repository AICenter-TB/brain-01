import { useEffect, useState } from 'react';
import { useForm, Controller } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { Loader2, Send } from 'lucide-react';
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

interface InlineTicketFormProps {
  defaultType?: TicketType;
  defaultPriority?: TicketPriority;
  onSubmitted?: () => void;
}

/**
 * SUPPT12–SUPPT22 — Inline "Open a Ticket" form, always visible below quick actions.
 * Mockup parity: full-width two-column layout, no modal.
 */
export function InlineTicketForm({
  defaultType,
  defaultPriority,
  onSubmitted,
}: InlineTicketFormProps) {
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
      type: defaultType ?? 'bug',
      projectId: null,
      title: '',
      description: '',
      pageModule: 'Other',
      priority: defaultPriority ?? 'medium',
      attachments: [],
    },
  });

  // Sync defaults when user clicks a quick-action card
  useEffect(() => {
    if (defaultType) setValue('type', defaultType, { shouldDirty: false });
    if (defaultPriority) setValue('priority', defaultPriority, { shouldDirty: false });
  }, [defaultType, defaultPriority, setValue]);

  // Sync user info once profile loads
  useEffect(() => {
    if (userProfile?.displayName) setValue('userName', userProfile.displayName);
    if (userProfile?.email) setValue('userEmail', userProfile.email);
  }, [userProfile?.displayName, userProfile?.email, setValue]);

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
      reset({
        userName: userProfile?.displayName || '',
        userEmail: userProfile?.email || '',
        type: 'bug',
        projectId: null,
        title: '',
        description: '',
        pageModule: 'Other',
        priority: 'medium',
        attachments: [],
      });
      onSubmitted?.();
    } catch (err: any) {
      toast.error(err?.message || 'Failed to create ticket');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <form onSubmit={handleSubmit(onSubmit)} className="space-y-6">
      {/* Name & Email */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
        <div className="space-y-2">
          <Label htmlFor="userName" className="text-sm font-medium">
            Name:
          </Label>
          <Input id="userName" {...register('userName')} disabled className="h-11" />
        </div>
        <div className="space-y-2">
          <Label htmlFor="userEmail" className="text-sm font-medium">
            E-mail Bakery
          </Label>
          <Input id="userEmail" {...register('userEmail')} disabled className="h-11" />
        </div>
      </div>

      {/* Type & Project */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
        <div className="space-y-2">
          <Label className="text-sm font-medium">Type of request:</Label>
          <Controller
            control={control}
            name="type"
            render={({ field }) => (
              <Select value={field.value} onValueChange={field.onChange}>
                <SelectTrigger className="h-11">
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
        <div className="space-y-2">
          <Label className="text-sm font-medium">Related project:</Label>
          <Controller
            control={control}
            name="projectId"
            render={({ field }) => (
              <Select
                value={field.value || 'none'}
                onValueChange={(v) => field.onChange(v === 'none' ? null : v)}
              >
                <SelectTrigger className="h-11">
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
      <div className="space-y-2">
        <Label htmlFor="title" className="text-sm font-medium">
          Title Call:
        </Label>
        <Input
          id="title"
          maxLength={200}
          placeholder="Enter the ticket title here."
          className="h-11"
          {...register('title')}
        />
        {errors.title && (
          <p className="text-xs text-destructive">{errors.title.message}</p>
        )}
      </div>

      {/* Description */}
      <div className="space-y-2">
        <Label htmlFor="description" className="text-sm font-medium">
          Problem description:
        </Label>
        <Textarea
          id="description"
          rows={5}
          maxLength={5000}
          placeholder="Write a detailed description of the problem."
          {...register('description')}
        />
        {errors.description && (
          <p className="text-xs text-destructive">{errors.description.message}</p>
        )}
      </div>

      {/* Page/Module & Priority */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
        <div className="space-y-2">
          <Label className="text-sm font-medium">Page/Module:</Label>
          <Controller
            control={control}
            name="pageModule"
            render={({ field }) => (
              <Select value={field.value} onValueChange={field.onChange}>
                <SelectTrigger className="h-11">
                  <SelectValue placeholder="Project page" />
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
        <div className="space-y-2">
          <Label className="text-sm font-medium">Priority:</Label>
          <Controller
            control={control}
            name="priority"
            render={({ field }) => (
              <Select value={field.value} onValueChange={field.onChange}>
                <SelectTrigger className="h-11">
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
      <div className="space-y-2">
        <AttachmentsDropzone
          value={attachments}
          onChange={(next) => setValue('attachments', next, { shouldDirty: true })}
        />
      </div>

      <div>
        <Button type="submit" disabled={submitting} className="h-12 px-8 text-base font-medium">
          {submitting ? (
            <Loader2 className="h-4 w-4 mr-2 animate-spin" />
          ) : (
            <Send className="h-4 w-4 mr-2" />
          )}
          Send Ticket
        </Button>
      </div>
    </form>
  );
}
