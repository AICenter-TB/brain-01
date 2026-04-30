import { z } from 'zod';

export const TICKET_TYPES = ['critical', 'bug', 'question', 'ai_agent_request', 'other'] as const;
export const TICKET_PRIORITIES = ['low', 'medium', 'high'] as const;
export const PAGE_MODULES = [
  'Homepage',
  'Projects',
  'Chat-GPT',
  'Slides',
  'BackOffice',
  'PM Dashboard',
  'Help Center',
  'Admin Panel',
  'Other',
] as const;

export type TicketType = (typeof TICKET_TYPES)[number];
export type TicketPriority = (typeof TICKET_PRIORITIES)[number];
export type PageModule = (typeof PAGE_MODULES)[number];

export const newTicketSchema = z.object({
  userName: z.string().trim().min(1).max(200),
  userEmail: z.string().trim().email().max(255),
  type: z.enum(TICKET_TYPES, { required_error: 'Select a request type' }),
  projectId: z.string().uuid().nullable().optional(),
  title: z
    .string()
    .trim()
    .min(3, { message: 'Title must be at least 3 characters' })
    .max(200, { message: 'Title is too long' }),
  description: z
    .string()
    .trim()
    .min(10, { message: 'Description must be at least 10 characters' })
    .max(5000, { message: 'Description is too long' }),
  pageModule: z.enum(PAGE_MODULES, { required_error: 'Select a module' }),
  priority: z.enum(TICKET_PRIORITIES),
  attachments: z
    .array(
      z.object({
        name: z.string(),
        path: z.string(),
        size: z.number(),
        type: z.string(),
        url: z.string().optional(),
      }),
    )
    .max(5)
    .default([]),
});

export type NewTicketInput = z.infer<typeof newTicketSchema>;

export const TYPE_LABELS: Record<TicketType, string> = {
  critical: 'Critical Problem',
  bug: 'Bug',
  question: 'Usage Question',
  ai_agent_request: 'AI Agent Request',
  other: 'Other',
};

export const PRIORITY_LABELS: Record<TicketPriority, string> = {
  low: 'Low',
  medium: 'Medium',
  high: 'High',
};

export const STATUS_LABELS: Record<string, string> = {
  open: 'Open',
  review: 'In Review',
  closed: 'Closed',
};
