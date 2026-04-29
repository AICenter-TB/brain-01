// FAQ seed content. Keep all copy in English (UI policy).
export type FaqCategory = 'platform' | 'creation' | 'execution' | 'support';

export interface FaqItem {
  id: string;
  category: FaqCategory;
  question: string;
  answer: string;
}

export const faqItems: FaqItem[] = [
  {
    id: 'platform-1',
    category: 'platform',
    question: 'What is the BRAIN Platform?',
    answer:
      'BRAIN is The Bakery’s strategic intelligence platform. It centralizes projects, deliverables, knowledge, and AI assistants in a single workspace so consultants and clients can collaborate around real-time outputs.',
  },
  {
    id: 'platform-2',
    category: 'platform',
    question: 'How is my data protected?',
    answer:
      'BRAIN uses a keyless architecture. The frontend never stores Supabase keys — all requests pass through Edge Functions with opaque tokens, CSRF protection, and Row Level Security on every table.',
  },
  {
    id: 'platform-3',
    category: 'platform',
    question: 'Where do I manage my profile and notifications?',
    answer:
      'Click your avatar in the sidebar to open the Profile modal. From there you can update your name, photo, role, and notification preferences.',
  },
  {
    id: 'creation-1',
    category: 'creation',
    question: 'How do I create a new project?',
    answer:
      'Click "Create Project" in the sidebar. You can start from scratch, from a methodology template (Strategy, CVB, Foresight, Open Innovation), or let the AI Setup extract the structure from a briefing PDF.',
  },
  {
    id: 'creation-2',
    category: 'creation',
    question: 'Can I combine multiple methodologies in one project?',
    answer:
      'Yes. During setup, select more than one methodology and BRAIN will merge their deliverables and tasks, keeping the framework reference for each item.',
  },
  {
    id: 'creation-3',
    category: 'creation',
    question: 'How do I add team members to a project?',
    answer:
      'Open the project, go to Team, and invite users by email. You can assign multiple owners per task and grant granular access through the RBAC system.',
  },
  {
    id: 'execution-1',
    category: 'execution',
    question: 'How does the Chat Brain work inside a project?',
    answer:
      'Chat Brain is your project-aware AI consultant. It reads your deliverables, uploaded documents, and SharePoint files to answer questions, draft documents, and generate slides — always grounded in your project context.',
  },
  {
    id: 'execution-2',
    category: 'execution',
    question: 'How do I generate slides from a deliverable?',
    answer:
      'Open the deliverable, click "Generate Slides", choose up to 5 angles, and BRAIN will produce 7 polished slides in English. You can then edit, approve, and export them.',
  },
  {
    id: 'execution-3',
    category: 'execution',
    question: 'How do approvals and document syncing work?',
    answer:
      'AI-generated documents require manual approval before they are considered final. Once approved, BRAIN automatically syncs the PDF version to the project’s SharePoint folder.',
  },
  {
    id: 'execution-4',
    category: 'execution',
    question: 'How do I track progress across deliverables?',
    answer:
      'Task completion automatically cascades up to deliverables and the overall project through database triggers, so the progress bars you see are always real-time.',
  },
];
