import { useState, useMemo } from "react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { PageBreadcrumb } from "@/components/PageBreadcrumb";
import { Accordion, AccordionContent, AccordionItem, AccordionTrigger } from "@/components/ui/accordion";
import {
  Download, Search, Shield, LogIn, LayoutDashboard, FolderKanban,
  Plus, Eye, Brain, Bot, FileText, MessageSquare, Presentation,
  Network, Users, Settings, BarChart3, Briefcase, Target,
  Upload, Lock, Sparkles, Bell, Kanban, Database, Layers,
  CheckCircle2, ArrowRight, Zap, Globe, Calendar, Filter
} from "lucide-react";
import jsPDF from "jspdf";

// ─── Feature Data Model ─────────────────────────────────────────
interface Feature {
  name: string;
  description: string;
  details: string[];
  route?: string;
  permissions?: string;
  status: "active" | "beta" | "planned";
}

interface FeatureCategory {
  id: string;
  title: string;
  description: string;
  icon: React.ElementType;
  features: Feature[];
}

// ─── Complete Feature Catalog ────────────────────────────────────
const FEATURE_CATALOG: FeatureCategory[] = [
  {
    id: "auth",
    title: "1. Authentication & Security",
    description: "Secure access control, session management and user authentication",
    icon: Shield,
    features: [
      {
        name: "Email & Password Login",
        description: "Secure authentication via Supabase Auth with PKCE flow",
        details: [
          "Email/password sign-in with inline validation",
          "Password strength bar (Weak → Medium → Strong) with real-time feedback",
          "Minimum 8 characters requirement with complexity checks",
          "Show/hide password toggle",
          "Branded login page with animated background and logo",
        ],
        route: "/auth",
        status: "active",
      },
      {
        name: "Password Recovery",
        description: "Self-service password reset via email link",
        details: [
          "\"Forgot password\" flow sends recovery email via Supabase",
          "Reset password form with strength validation",
          "Custom recovery email template (HTML)",
          "Token-based secure reset process",
        ],
        route: "/auth",
        status: "active",
      },
      {
        name: "Keyless Architecture",
        description: "Frontend never stores or sees Supabase keys",
        details: [
          "Opaque tokens stored client-side (365 days validity)",
          "CSRF token validation on every state-changing request",
          "JWT stored server-side only (sessoes_opacas table)",
          "All data operations proxied through Edge Functions",
          "Automatic token rotation and cleanup",
        ],
        status: "active",
      },
      {
        name: "Session Management",
        description: "Persistent sessions with automatic cleanup",
        details: [
          "Session cleanup Edge Function for expired tokens",
          "Protected routes with loading state while verifying session",
          "Auto-redirect to /auth when session invalid",
          "Auth callback handler for email link flows",
        ],
        status: "active",
      },
      {
        name: "Theme Support",
        description: "Light and Dark mode with system preference detection",
        details: [
          "Toggle in sidebar footer (Sun/Moon icon)",
          "Persisted via next-themes library",
          "All components use semantic design tokens for both modes",
          "WCAG AA contrast compliance in both themes",
        ],
        status: "active",
      },
    ],
  },
  {
    id: "rbac",
    title: "2. Roles & Permissions (RBAC)",
    description: "Granular role-based access control across the platform",
    icon: Lock,
    features: [
      {
        name: "User Types",
        description: "Three user types with different default permissions",
        details: [
          "Admin — Full platform access, BackOffice, user management, AI Center",
          "Project Manager — Create/manage projects, PM/PO Dashboard access",
          "Agent User — Operational user, interact in projects as member, read-only on others",
        ],
        status: "active",
      },
      {
        name: "User Roles (Database Level)",
        description: "Four organizational roles controlling UI visibility",
        details: [
          "Admin, C-Level, PM/PO, Especialista",
          "Each role maps to a set of system_permissions via role_permissions table",
          "Stored in user_roles table (separate from profiles, security best-practice)",
        ],
        status: "active",
      },
      {
        name: "Permission Groups",
        description: "Seven permission groups controlling feature access",
        details: [
          "create_project — Create Project buttons and /projects/new route",
          "edit_project — Edit team, documents, project settings",
          "task_execution — Run tasks, change status, drag in Kanban",
          "view_all_projects — PM/PO Dashboard and global project list",
          "my_projects — Personal project list at /my-projects",
          "backoffice — Access /backoffice and /knowledge routes",
          "admin — Access /admin panel",
        ],
        status: "active",
      },
      {
        name: "Permission Overrides",
        description: "Manual per-user permission toggling by admin",
        details: [
          "Overrides stored in user_permission_overrides table",
          "OFF overrides take absolute precedence over role defaults",
          "Managed via Admin Panel → Users → Permissions modal",
          "Security-definer function get_user_permission_overrides()",
          "All toggles routed through manage-permission-overrides Edge Function (keyless, opaque token + CSRF)",
          "Audit log entry written to auth_logs on every change",
        ],
        status: "active",
      },
      {
        name: "Project-Level Roles",
        description: "Fine-grained permissions within each project",
        details: [
          "Owner — Full control of the project",
          "Manager — Manage team and stages",
          "Member — Edit and comment",
          "Viewer — Read-only access",
          "Guest — Limited access",
          "Custom permissions via JSONB field",
        ],
        status: "active",
      },
    ],
  },
  {
    id: "homepage",
    title: "3. Homepage",
    description: "Landing page after login with quick action cards",
    icon: LayoutDashboard,
    features: [
      {
        name: "Hero Section",
        description: "Branded welcome with animated background",
        details: [
          "Title: \"Accelerate Corporate Innovation\"",
          "Animated grid background with gradient orbs and circuit patterns",
          "Feature highlights: 50+ AI Agents, 100% Automated, 10x Faster",
        ],
        route: "/",
        status: "active",
      },
      {
        name: "Quick Action Cards",
        description: "Three action cards with permission gating",
        details: [
          "Create Project — Only visible with create_project permission",
          "Dashboard — Always visible, links to /projects",
          "Backoffice — Only visible with backoffice permission",
          "Hover effects with primary color shadow",
        ],
        route: "/",
        status: "active",
      },
    ],
  },
  {
    id: "sidebar",
    title: "4. Navigation Sidebar",
    description: "Collapsible sidebar with role-based navigation",
    icon: Layers,
    features: [
      {
        name: "Sidebar Navigation",
        description: "Persistent sidebar with dynamic menu items",
        details: [
          "Collapsible with toggle button (68px collapsed, 256px expanded)",
          "Auto-collapses on /admin and /knowledge routes",
          "Brand logo adapts to theme (light/dark variants)",
          "Active route highlighting with primary color",
          "Version indicator in footer (v1.0.6)",
        ],
        status: "active",
      },
      {
        name: "Navigation Items (Permission-Gated)",
        description: "Menu items visibility controlled by permissions",
        details: [
          "Create Project — Requires create_project permission",
          "Homepage — Always visible",
          "Projects — Expandable with 'My Projects' and 'View All Projects' sub-items",
          "BackOffice — Requires backoffice permission",
          "PM/PO Dashboard — Requires view_all_projects permission",
          "Admin Panel — Requires admin permission",
        ],
        status: "active",
      },
      {
        name: "User Profile Dropdown",
        description: "Profile management from sidebar footer",
        details: [
          "Avatar with fallback initials",
          "Profile modal with photo upload, name, bio, role editing",
          "Profile pictures stored in Supabase Storage (profile-pictures bucket)",
          "My Projects shortcut",
          "Sign Out with confirmation dialog",
        ],
        status: "active",
      },
    ],
  },
  {
    id: "project-setup",
    title: "5. Project Setup (Creation)",
    description: "3-step guided project creation wizard",
    icon: Plus,
    features: [
      {
        name: "Step 1: Basic Information",
        description: "Client, name, description and sector selection",
        details: [
          "Client selector — fetched from clients table, option to create new",
          "Project name and description fields",
          "Sector/industry selection from sectors table",
          "Project type selection from project_types table",
          "AI-powered description refinement via refine-project-description Edge Function",
        ],
        route: "/projects/new",
        status: "active",
      },
      {
        name: "Step 2: Team & Schedule",
        description: "Team member assignment and timeline definition",
        details: [
          "Add team members by email with role assignment",
          "Start and end date pickers",
          "PM/PO assignment",
          "Team member management (add/remove)",
        ],
        route: "/projects/new",
        status: "active",
      },
      {
        name: "Step 3: Project Definition",
        description: "Methodology, deliverables, stages and AI agent assignment",
        details: [
          "Methodology selector — fetched from methodologies table",
          "Stage selector — filter by methodology with drag-and-drop reordering",
          "Deliverable selector with category grouping",
          "Task selector per deliverable with AI agent assignment",
          "AI Autofill — Auto-populates scope, objectives, priorities via generate-project-autofill",
          "Similar projects section — Shows related projects from vector search",
          "Planning Briefing form with auto-save",
          "Project preview sidebar with summary card",
          "Gantt chart preview of timeline",
          "Documentation support with file upload",
        ],
        route: "/projects/new",
        status: "active",
      },
      {
        name: "Project Save & SharePoint Sync",
        description: "Saving project and creating folder structure",
        details: [
          "Save to projects table via projects-api Edge Function",
          "Create SharePoint folder structure: Root → Setup Docs → Deliverable folders → Task folders",
          "Generate project sheet (PDF) uploaded to SharePoint setup folder",
          "Vectorize project data for semantic search",
          "Redirect to /projects/:id after creation",
        ],
        status: "active",
      },
    ],
  },
  {
    id: "project-details",
    title: "6. Project Details",
    description: "Comprehensive project management view with tasks, team, documents and AI",
    icon: FolderKanban,
    features: [
      {
        name: "Project Header",
        description: "Project overview with key metrics and actions",
        details: [
          "Project name, client, methodology and status display",
          "Overall progress bar (auto-calculated from task completion)",
          "Delivery date (computed from latest task/stage end date)",
          "PM/PO assignment modal (auto-opens if no PM/PO assigned)",
          "Export report button — generates PDF with jsPDF (tasks, team, timeline)",
          "Navigate to Kanban, Mind Map, Messages, Slides sub-pages",
        ],
        route: "/projects/:id",
        status: "active",
      },
      {
        name: "Progress Dashboard",
        description: "Visual dashboard with task and deliverable metrics",
        details: [
          "Total tasks vs completed count",
          "Deliverables progress grid",
          "Stage completion percentages",
          "Auto-calculated via database triggers (recalculate_project_progress, recalculate_deliverable_progress, recalculate_stage_progress)",
        ],
        status: "active",
      },
      {
        name: "Tasks+ Overview",
        description: "Advanced task management with agent-powered tasks",
        details: [
          "Tasks with is_plus flag for AI-powered execution",
          "Create Task+ dialog with agent selection",
          "Task dependencies visualization",
        ],
        status: "active",
      },
      {
        name: "Gantt Chart",
        description: "Interactive timeline visualization of deliverables and tasks",
        details: [
          "Color-coded by deliverable with dynamic palette",
          "Shows task start/end dates with dependency links",
          "Responsive horizontal scroll",
          "Today marker line",
        ],
        status: "active",
      },
      {
        name: "Run Your Project",
        description: "Execute tasks, manage deliverables and generate documents",
        details: [
          "List and Kanban view toggle for deliverables/tasks",
          "Add deliverable and task dialogs",
          "Assign team members to deliverables and tasks",
          "Drag-and-drop deliverable reordering (DnD Kit)",
          "Run task → Opens agent chat with project context",
          "Task status management (not_started → in_progress → completed)",
          "Delete deliverable with confirmation modal and SharePoint cleanup",
        ],
        status: "active",
      },
      {
        name: "AI Agent Chat",
        description: "Chat with AI agents within project context",
        details: [
          "Agent-specific prompt with project vectorization context",
          "Document selection for targeted analysis",
          "Chat history persistence in agent_chat_messages table",
          "Generate PDF from agent response",
          "Document approval workflow (approve → upload to SharePoint)",
        ],
        status: "active",
      },
      {
        name: "Generated Documents",
        description: "View and manage AI-generated documents",
        details: [
          "List of agent_documents for the project",
          "Inline editing with AI-assisted editor (edit-document-chat Edge Function)",
          "Document approval status (pending → approved → rejected)",
          "PDF export with formatted content",
          "SharePoint upload on approval",
        ],
        status: "active",
      },
      {
        name: "Project Files Manager",
        description: "Upload and manage project files",
        details: [
          "File upload to Supabase Storage with metadata",
          "Associate files with deliverables and tasks",
          "File listing with type, size and upload date",
          "Download and delete operations",
        ],
        status: "active",
      },
      {
        name: "Project Team Manager",
        description: "View and manage team members assigned to the project",
        details: [
          "Team member list with roles and avatars",
          "Add/remove members from project",
          "Role assignment per member",
        ],
        status: "active",
      },
      {
        name: "Project Chat",
        description: "Real-time team communication within the project",
        details: [
          "Chat powered by project-chat Edge Function",
          "Context-aware AI responses using project vectorization",
          "Audio recording with transcription (transcribe-audio Edge Function)",
        ],
        status: "active",
      },
      {
        name: "SharePoint Integration",
        description: "Automatic folder structure and document sync",
        details: [
          "Auto-create SharePoint folder on project activation",
          "Folder hierarchy: Root → Setup → Deliverables → Tasks",
          "Project sheet generation and upload",
          "Document upload on approval",
          "SharePoint File Manager component for browsing",
        ],
        status: "active",
      },
    ],
  },
  {
    id: "project-subpages",
    title: "7. Project Sub-Pages",
    description: "Specialized views per project: Kanban, Mind Map, Messages, Slides",
    icon: Kanban,
    features: [
      {
        name: "Kanban Board",
        description: "Visual task management with drag-and-drop columns",
        details: [
          "Custom columns with color coding",
          "Create/edit/delete columns and tasks",
          "Drag-and-drop tasks between columns (DnD Kit)",
          "Task detail modal with priority, description and status",
          "AI-powered Kanban generation from project context (generate-kanban Edge Function)",
          "Read-only mode for viewers",
        ],
        route: "/projects/:id/kanban",
        status: "active",
      },
      {
        name: "Mind Map",
        description: "Visual idea mapping with React Flow",
        details: [
          "Interactive node-based graph editor",
          "AI-powered mind map generation from project data (generate-mindmap Edge Function)",
          "Custom prompt support for targeted generation",
          "Save/load maps to mind_maps table",
          "Controls: zoom, pan, minimap",
          "Read-only mode for non-owners",
        ],
        route: "/projects/:id/mindmap",
        status: "active",
      },
      {
        name: "Messages (Canvas)",
        description: "Team messaging system with channel blocks",
        details: [
          "Message blocks (channels) with create/delete capability",
          "Real-time message sending with user attribution",
          "Intelligent Chat with AI context (intelligent-chat Edge Function)",
          "User sidebar showing block members",
          "Flow-based visualization of message blocks",
          "Message vectorization for semantic search (vectorize-message Edge Function)",
        ],
        route: "/projects/:id/messages",
        status: "active",
      },
      {
        name: "Slides Generator (Moda API)",
        description: "AI-powered presentation creation and editing via Moda API",
        details: [
          "Two modes via Tabs: Create (brief → deck) and Edit (upload existing PPTX → modify)",
          "Aspect ratio selector enforced strictly in prompt (16:9, 9:16, 1:1, 4:3, 4:5) — overrides Moda default 1080x1080",
          "Slide count selector (1–20) with explicit dimension/count enforcement block",
          "Brain Design toggle — when ON, hides custom design input and silently injects The Bakery brand spec (logos, palette Poppins/Roboto, color rules)",
          "Brain Design tag detected in History/Active Job UI and rendered as compact badge",
          "Design instructions textarea (manual) when Brain Design is OFF",
          "Analyze design from images — upload up to 3 PNG/JPG (paste or file picker), GPT vision summarizes design language and fills the design input",
          "Edit mode: PPTX upload to moda-uploads bucket → signed URL sent to Moda /v1/uploads/from-url with role 'source'",
          "Edit instructions textarea for natural-language modifications to existing deck",
          "Active Job panel with live status polling and full prompt visibility",
          "History panel listing previous jobs with prompt preview",
          "Export buttons: PPTX and PDF (open in new tab)",
          "Available inside project context (/projects/:id/slides) and standalone (/slides)",
          "Backend: moda-slides Edge Function + moda-webhook for async completion",
        ],
        route: "/projects/:id/slides",
        status: "active",
      },
    ],
  },
  {
    id: "dashboards",
    title: "8. Dashboards",
    description: "Multiple dashboard views for different roles",
    icon: BarChart3,
    features: [
      {
        name: "Projects Dashboard",
        description: "Global project listing with filters and quick access",
        details: [
          "\"Continue Where You Stopped\" — 3 most recent projects",
          "Full project grid with filter panel (stage, sort, progress range, search)",
          "Project cards with client name, progress bar, stages, team count",
          "Vectorize project button for semantic search",
          "Permission-gated: requires view_all_projects",
        ],
        route: "/projects",
        status: "active",
      },
      {
        name: "My Projects",
        description: "Personal project list (owned or team member)",
        details: [
          "Shows only projects where user is owner or team member",
          "Search, pagination (12 per page), status badges",
          "Progress bar per project",
          "New Project button (permission-gated)",
        ],
        route: "/my-projects",
        status: "active",
      },
      {
        name: "PM/PO Dashboard",
        description: "Project management overview with filters and analytics",
        details: [
          "Metric cards: Total, Active, Completion Rate, Completed projects",
          "Filters: Member, Project, Quarter",
          "Monthly progress line chart (recharts)",
          "Status distribution pie chart",
          "Ongoing projects list with stage progress",
          "Risks & delays section from stage_completion_requests",
          "Team managers display with avatars",
          "Project detail view modal",
        ],
        route: "/pm-dashboard",
        status: "active",
      },
      {
        name: "BackOffice Dashboard",
        description: "AI operations center with predictive analytics",
        details: [
          "Metric cards: Total Projects, Active, Avg Progress, At Risk",
          "Projects Requiring Attention — risk computation (deadline + progress)",
          "Project Trends & Predictions — line chart with 2-month linear forecast",
          "Status Distribution — donut chart (Active/Draft/Completed)",
          "Quick shortcuts: Marketing Agent, Knowledge Management, Admin Panel",
          "AI Agent Activity feed",
          "Three tabs: Overview, Knowledge, Predictive",
          "Telemetry tracking: page view, create project click, shortcut clicks, tab changes",
        ],
        route: "/backoffice",
        status: "active",
      },
      {
        name: "Predictive Dashboard",
        description: "AI-powered forecasting and risk analysis",
        details: [
          "Project completion predictions",
          "Risk scoring based on deadline proximity and progress rate",
          "Trend analysis with historical data",
        ],
        route: "/backoffice (Predictive tab)",
        status: "active",
      },
    ],
  },
  {
    id: "ai",
    title: "9. AI & Knowledge Management",
    description: "AI agents, knowledge base, semantic search and document generation",
    icon: Brain,
    features: [
      {
        name: "Knowledge Management",
        description: "AI agent chat for knowledge exploration and document generation",
        details: [
          "Agent selector sidebar — all available agents from agents table",
          "Chat interface with AI agent (generate-agent-chat-response Edge Function)",
          "Audio recording with transcription",
          "File upload support (.txt, .md, .json)",
          "Generate document from chat history → saves to agent_documents",
          "Document repository with PDF export",
          "Agent documents listing with status badges",
        ],
        route: "/conhecimento",
        status: "active",
      },
      {
        name: "Semantic Search (Vector Search)",
        description: "Search across all project data using natural language",
        details: [
          "Embedding generation via create-embedding Edge Function (OpenAI)",
          "Vector similarity search with match_documents database function",
          "Project-scoped or global search",
          "HNSW indexes for fast similarity queries",
          "Vectorization of projects, messages and uploaded documents",
        ],
        status: "active",
      },
      {
        name: "AI Agent System",
        description: "Configurable AI agents with prompts and capabilities",
        details: [
          "Agent types: standard and plus (with dependencies)",
          "Custom prompts per agent",
          "External prompts support (JSONB)",
          "Icon and color customization",
          "Agent categories for organization",
          "Agent test chat in AI Center",
        ],
        status: "active",
      },
      {
        name: "Document Generation",
        description: "AI-generated documents with approval workflow",
        details: [
          "Generate responses via generate-agent-response Edge Function",
          "PDF generation with jsPDF (formatted headers, sections, lists)",
          "Document edit with AI chat (edit-document-chat Edge Function)",
          "Approval workflow: pending → approved → rejected",
          "Approved documents uploaded to SharePoint",
          "Document notifications system",
        ],
        status: "active",
      },
      {
        name: "AI Queue System",
        description: "Rate-limited AI request queue for reliability",
        details: [
          "ai_request_queue table for async processing",
          "ai-queue-worker Edge Function for batch processing",
          "Rate limiting via ai_rate_limit_tracker table",
          "Priority-based queue ordering",
          "Automatic retry with max attempts",
          "7-day cleanup of completed/failed items",
        ],
        status: "active",
      },
    ],
  },
  {
    id: "marketing",
    title: "10. Marketing Dashboard",
    description: "AI-powered marketing agent workspace",
    icon: Target,
    features: [
      {
        name: "Marketing Agent Chat",
        description: "Specialized AI agents for marketing tasks",
        details: [
          "Dynamic agent cards from agents table (category: marketing)",
          "Agent chat dialog with conversation history",
          "Marketing plan generation and storage",
          "Document repository with categories (Plans, Contents, Reports, Campaigns)",
        ],
        route: "/marketing",
        status: "active",
      },
      {
        name: "Marketing Metrics",
        description: "Dashboard stats for marketing operations",
        details: [
          "Plans Created, Contents Generated, Active Users, Hours Operated",
          "Notifications panel with mark-all-read",
          "Recent files listing",
        ],
        route: "/marketing",
        status: "active",
      },
    ],
  },
  {
    id: "admin",
    title: "11. Admin Panel",
    description: "System administration with user, agent, and data management",
    icon: Settings,
    features: [
      {
        name: "Admin Dashboard",
        description: "System overview with key metrics",
        details: [
          "Stats cards: Total Users, Active Agents, Total Projects, Pending Requests",
          "Recent Activity feed",
          "Quick Actions: Manage Users, Configure AI Agents, System Settings",
        ],
        route: "/admin",
        permissions: "admin",
        status: "active",
      },
      {
        name: "User Management",
        description: "CRUD operations for platform users",
        details: [
          "User listing with search and pagination (fetches all pages)",
          "User invitation form (creates user via create-user Edge Function)",
          "User edit dialog — change display name, role, type, profile picture",
          "User deletion with confirmation modal (via profiles-api)",
          "Permissions modal — toggle permission groups per user",
          "System role assignment (Admin/User via user_roles table)",
          "User type assignment (Admin/Project Manager/Agent User)",
          "User role assignment (Admin/C-Level/PM-PO/Especialista)",
        ],
        route: "/admin (Users tab)",
        permissions: "admin",
        status: "active",
      },
      {
        name: "AI Center",
        description: "Manage AI agents, stages, methodologies",
        details: [
          "Agents Management — CRUD for AI agents with prompt editor, icon picker, color, capabilities",
          "Agent test chat — test agent responses inline",
          "Stages Management — Create/edit project stages with ordering",
          "Stage Categories — Manage deliverable categories",
          "Methodologies — Create/edit methodologies with icon, color, description",
          "Drag-and-drop reordering for agents, stages, deliverables (DnD Kit SortableContext)",
        ],
        route: "/admin (AI Center tab)",
        permissions: "admin",
        status: "active",
      },
      {
        name: "Projects Management",
        description: "Admin view of all projects",
        details: [
          "Projects listing with status, client, progress",
          "Bulk operations capability",
        ],
        route: "/admin (Projects tab)",
        permissions: "admin",
        status: "active",
      },
      {
        name: "Data Management",
        description: "Manage clients, sectors and project types",
        details: [
          "Clients Management — CRUD for client companies",
          "Sectors Management — CRUD for industry sectors",
          "Project Types Management — CRUD for project categories",
        ],
        route: "/admin (Data Management tab)",
        permissions: "admin",
        status: "active",
      },
      {
        name: "Auth Logs",
        description: "Authentication event monitoring",
        details: [
          "Log entries: login, logout, password reset, page access events",
          "User agent and IP tracking (LGPD-compliant masking)",
          "Searchable and sortable log table",
          "90-day retention policy",
        ],
        route: "/admin (Auth Logs tab)",
        permissions: "admin",
        status: "active",
      },
      {
        name: "System Settings",
        description: "Platform configuration",
        details: [
          "App name and description",
          "Maintenance mode toggle",
          "Registration control",
          "Email notification settings",
          "Max file size configuration",
          "Default user type selection",
        ],
        route: "/admin (Settings tab)",
        permissions: "admin",
        status: "active",
      },
    ],
  },
  {
    id: "notifications",
    title: "12. Notifications",
    description: "Real-time notification system across the platform",
    icon: Bell,
    features: [
      {
        name: "Header Notifications",
        description: "Notification dropdown in main header",
        details: [
          "Bell icon with unread count badge",
          "Dropdown with recent notifications",
          "Mark as read functionality",
          "Links to relevant project/document",
        ],
        status: "active",
      },
      {
        name: "Document Notifications",
        description: "Alerts for document lifecycle events",
        details: [
          "Notification types: submission, approval, rejection",
          "document_notifications table with status tracking",
          "Sender and recipient tracking",
          "Rejection reason support",
        ],
        status: "active",
      },
      {
        name: "Message Notifications",
        description: "Alerts for new messages in channels",
        details: [
          "message_notifications table per user",
          "Unread tracking with read_at timestamp",
          "Block-level notification grouping",
        ],
        status: "active",
      },
    ],
  },
  {
    id: "infrastructure",
    title: "13. Backend Infrastructure",
    description: "Edge Functions, database architecture and integrations",
    icon: Database,
    features: [
      {
        name: "Edge Functions (40+ Functions)",
        description: "Serverless backend logic on Supabase",
        details: [
          "agents-api — CRUD for AI agents",
          "projects-api — Project lifecycle management",
          "profiles-api — User profile management",
          "documents-api — Document CRUD and search",
          "kanban-api — Kanban board operations",
          "messages-api — Message block and chat operations",
          "notifications-api — Notification management",
          "settings-api — System settings and dashboard stats",
          "stage-requests-api — Stage completion requests",
          "stages-api — Stage management",
          "marketing-api — Marketing plans and documents",
          "sharepoint-api — SharePoint integration",
          "project-files-api — File management",
          "auth-proxy — Authentication proxy (keyless)",
          "data-proxy — Generic data proxy for secure queries",
          "password-recovery-api — Password reset flow",
          "create-user / delete-user — User lifecycle",
          "generate-agent-response — AI response generation",
          "generate-agent-chat-response — Chat with AI agents",
          "generate-kanban — AI Kanban board generation",
          "generate-mindmap — AI Mind Map generation",
          "generate-slides — AI presentation generation",
          "generate-slide-image — AI image generation for slides",
          "generate-project-autofill — AI project setup assistance",
          "generate-prototype-visual — Visual prototype generation",
          "generate-schedule-dates — AI schedule planning",
          "generate-knowledge-pdf / generate-agent-pdf — PDF generation",
          "create-embedding — Vector embedding generation (OpenAI)",
          "semantic-search — Semantic query across documents",
          "vectorize-project / vectorize-message / vectorize-uploaded-document — Content vectorization",
          "transcribe-audio — Audio to text (OpenAI Whisper)",
          "upload-document — Document upload with vectorization",
          "edit-document-chat — AI-assisted document editing",
          "intelligent-chat — Context-aware intelligent chat",
          "knowledge-chat / knowledge-sharepoint-chat — Knowledge base chat",
          "project-chat — Project-scoped AI chat",
          "process-message — Message processing pipeline",
          "refine-project-description — AI description enhancement",
          "save-approved-plan — Approved plan persistence",
          "session-cleanup — Expired session cleanup",
          "ai-queue-worker — Async AI request processing",
          "n8n-brain-chat — External n8n integration",
          "copilot-chat — Copilot integration",
          "bakery-* — External bakery system integration (catalog, chat, documents, search, intelligent-router)",
          "mcp-bakery — MCP protocol for bakery",
        ],
        status: "active",
      },
      {
        name: "Database Triggers",
        description: "Automatic data integrity and computed fields",
        details: [
          "recalculate_project_progress — Updates project % when tasks change",
          "recalculate_deliverable_progress — Updates deliverable % when tasks change",
          "recalculate_stage_progress — Updates stage % when tasks change",
          "cascade_deliverable_to_project — Cascades deliverable completion to project status",
          "handle_new_user — Creates profile and user_role on new auth.users entry",
          "update_updated_at_column — Auto-updates timestamps",
        ],
        status: "active",
      },
      {
        name: "Security Functions",
        description: "Server-side security enforcement",
        details: [
          "has_role() — Check user role (SECURITY DEFINER)",
          "has_project_permission() — Check project-level permission",
          "can_manage_project_roles() — Check project role management rights",
          "is_project_member() — Check project membership",
          "is_block_member() — Check message block membership",
          "get_user_permissions() — Retrieve all permissions for a user",
          "user_has_permission() — Check specific permission",
          "generate_opaque_token() / generate_csrf_token() — Token generation",
          "match_documents() — Secure vector similarity search",
        ],
        status: "active",
      },
      {
        name: "External Integrations",
        description: "Third-party service connections",
        details: [
          "SharePoint — Folder structure management, document upload (Microsoft Graph API)",
          "OpenAI — GPT for text generation, Whisper for audio transcription, Embeddings for vectorization",
          "Perplexity — External research capabilities",
          "n8n — Workflow automation webhooks",
          "Microsoft Copilot — Copilot integration",
          "MSAL — Microsoft authentication support",
        ],
        status: "active",
      },
    ],
  },
  {
    id: "chat-brain",
    title: "14. Chat Brain (Knowledge Chat Pro)",
    description: "Senior consultant AI chat with executive-grade outputs and multimodal UX",
    icon: Brain,
    features: [
      {
        name: "Conversational Brain Chat",
        description: "Standalone and project-scoped chat with Brain virtual agent",
        details: [
          "Standalone mode (/conhecimento) and project-scoped (Chat Brain sheet inside Project Details)",
          "Wide right-side sheet accessed from project header",
          "Virtual agent with fixed UUID 00000000-0000-0000-0000-000000000001 (Brain)",
          "Senior consultant persona prompt in pt-BR with executive report formatting",
          "10-message context window with smart auto-generated session titles",
          "Local persistence via knowledge_chat_messages table",
        ],
        route: "/conhecimento",
        status: "active",
      },
      {
        name: "Advanced Multimodal UX",
        description: "Voice, audio playback and streaming responses",
        details: [
          "Whisper-powered audio recording → transcription to chat input",
          "Text-to-Speech (TTS) playback of assistant replies",
          "Streaming responses via Lovable AI Gateway",
          "Markdown rendering with FormattedText (bold, lists, headers)",
          "Inline conversational UI components: charts, link previews",
        ],
        status: "active",
      },
      {
        name: "RAG with SharePoint + Project Context",
        description: "Hybrid retrieval combining vector store and SharePoint",
        details: [
          "knowledge-sharepoint-chat Edge Function bridges Brain with SharePoint folders",
          "Prioritizes index.md / index.json files when present",
          "Date parsing from filenames for time-bounded queries",
          "Project document filter when invoked from a project",
          "Context limit and source citations in responses",
        ],
        status: "active",
      },
      {
        name: "Document Persistence from Chat",
        description: "Save Brain replies as project documents",
        details: [
          "Save any assistant reply as a PDF stored under the project",
          "Solid blue branded header on exported PDFs",
          "Listed in Generated Documents with the agent attribution = Brain",
          "Optional sync to SharePoint via standard approval workflow",
        ],
        status: "active",
      },
      {
        name: "Admin-Configurable System Prompt",
        description: "Global Brain persona managed by admins",
        details: [
          "system_settings key for the global chat prompt",
          "Editable from Admin Panel → Settings",
          "Hot-reloaded by chat Edge Functions on every call",
        ],
        permissions: "admin",
        status: "active",
      },
    ],
  },
  {
    id: "slides-platform",
    title: "15. Slides Platform (Moda)",
    description: "Standalone and in-project AI deck creation and editing",
    icon: Presentation,
    features: [
      {
        name: "Standalone Slides Studio",
        description: "Create and edit decks without a project",
        details: [
          "Available at /slides for users with proper permission",
          "Same Create/Edit tabs and Brain Design toggle as in-project",
          "Job history scoped to the user",
        ],
        route: "/slides",
        status: "active",
      },
      {
        name: "Brain Design (Brand Lock)",
        description: "Single-toggle brand enforcement for The Bakery",
        details: [
          "Centralized prompt in src/lib/constants/brainDesignPrompt.ts",
          "Locks logos (negative for dark, color for light), Poppins/Roboto typography, palette",
          "Hides custom design input when ON to avoid prompt mixing",
          "Tag [Brain Design ON] persisted per job and rendered as a compact badge in UI",
        ],
        status: "active",
      },
      {
        name: "Design Analysis from Images",
        description: "Vision-powered design extraction",
        details: [
          "Upload up to 3 reference images (file picker or paste from clipboard)",
          "analyze-design-images Edge Function calls GPT vision and summarizes design language only (ignores project names / unrelated text)",
          "Summary auto-fills the design instructions field",
          "Does NOT influence canvas dimensions",
        ],
        status: "active",
      },
      {
        name: "Edit Existing PPTX (Source Mode)",
        description: "Upload a PPTX and request modifications",
        details: [
          "Drop a .pptx into the Edit tab → uploaded to moda-uploads private bucket",
          "Signed URL forwarded to Moda /v1/uploads/from-url with role: 'source'",
          "Strict dimension/slide-count enforcement is bypassed to preserve original deck",
          "Returns updated PPTX + PDF for download (new tab)",
        ],
        status: "active",
      },
      {
        name: "Strict Aspect Ratio Enforcement",
        description: "Fixes Moda default-square issue",
        details: [
          "Selectable formats: 16:9, 9:16, 1:1, 4:3, 4:5",
          "Edge Function injects 'STRICT REQUIREMENT — CANVAS SIZE & ASPECT RATIO' block in prompt",
          "Diagnostic logs of format_category, width, height in moda-slides function",
        ],
        status: "active",
      },
    ],
  },
  {
    id: "project-details-advanced",
    title: "16. Project Details — Advanced Capabilities",
    description: "Recently added flows on the project workspace",
    icon: FolderKanban,
    features: [
      {
        name: "Free Tasks (Detached from Deliverables)",
        description: "Tasks with nullable deliverable_id grouped in a Free Tasks container",
        details: [
          "Task creation supports 'no deliverable' mode",
          "Free Tasks Container stage groups them visually",
          "Drag-and-drop between deliverables and Free Tasks",
          "DnD overlay portaled to body with zIndex 9999 (no clipping)",
        ],
        status: "active",
      },
      {
        name: "Tasks+ (Plus Dependencies)",
        description: "AI tasks with execution prerequisites",
        details: [
          "plus_dependencies array of task IDs blocks execution until satisfied",
          "Tasks+ Overview panel for monitoring",
          "Create Task+ Dialog with agent + dependency picker",
        ],
        status: "active",
      },
      {
        name: "Multi-Methodology Projects",
        description: "Combine multiple frameworks in one project",
        details: [
          "project_methodologies join table",
          "Setup wizard supports selecting multiple methodologies",
          "Stage and deliverable catalog filtered by all selected frameworks",
        ],
        status: "active",
      },
      {
        name: "Centralized File Management with Vision",
        description: "All project files in one manager with AI vision support",
        details: [
          "ProjectFilesManager with type/size/uploader metadata",
          "Files associable with deliverables and tasks",
          "Chat with vision: images sent as base64 to OpenAI for analysis",
        ],
        status: "active",
      },
      {
        name: "Document Approval & SharePoint Sync",
        description: "Approve AI documents → PDF synced to SharePoint",
        details: [
          "Manual approval required for any AI-generated edit",
          "Approved documents converted to PDF and uploaded to '20. Brain / [Project]' SharePoint hierarchy",
          "Notification fired on approval/rejection",
        ],
        status: "active",
      },
      {
        name: "Assignee Resolution",
        description: "Robust avatar/name resolution for any assignment",
        details: [
          "Resolves via profile_id first, then by email fallback",
          "Supports many users per task (legacy single-assignee compatible)",
          "Assignment dialog reuses team members of the project",
        ],
        status: "active",
      },
      {
        name: "Cascading Progress Automation",
        description: "Database-driven progress rollup",
        details: [
          "Triggers cascade task completion → deliverable % → stage % → project %",
          "Status enum: not_started, in_progress, completed, delayed, blocked",
          "No client-side recompute needed",
        ],
        status: "active",
      },
      {
        name: "Client View (Public Bento Dashboard)",
        description: "Read-only project preview for stakeholders",
        details: [
          "Public route /projects/:id/preview with no sidebar",
          "Bento grid summary with progress, deliverables, team",
          "No authentication required",
        ],
        route: "/projects/:id/preview",
        status: "active",
      },
    ],
  },
  {
    id: "project-creation-advanced",
    title: "17. Project Creation — AI-Assisted",
    description: "Smart setup flows powered by AI and semantic search",
    icon: Sparkles,
    features: [
      {
        name: "AI-Assisted Setup from PDF",
        description: "Auto-fill project from a briefing PDF",
        details: [
          "Upload a PDF brief → extraction populates name, scope, objectives, deliverables",
          "generate-project-autofill Edge Function",
          "User reviews and edits before saving",
        ],
        route: "/projects/new",
        status: "active",
      },
      {
        name: "Similar Projects Context",
        description: "Semantic recommendations during setup",
        details: [
          "Top 3 similar projects retrieved via vector search",
          "Inspiration card with quick links",
        ],
        status: "active",
      },
      {
        name: "Global Catalog Selection",
        description: "Reuse stages, deliverables and tasks across projects",
        details: [
          "All catalog items (global stages/deliverables/tasks) available in builder",
          "Filter by methodology",
        ],
        status: "active",
      },
      {
        name: "External Agents Workflow",
        description: "Perplexity-powered research pipeline",
        details: [
          "External agents run Perplexity sonar with a 5-prompt chained pipeline",
          "Results stored as project documents",
        ],
        status: "active",
      },
    ],
  },
  {
    id: "admin-advanced",
    title: "18. Admin — Lifecycle & Governance",
    description: "Robust user lifecycle, audits and global configuration",
    icon: Shield,
    features: [
      {
        name: "User Lifecycle Robustness",
        description: "Idempotent creation, recursive listings",
        details: [
          "Idempotent create-user (safe retries)",
          "Unlimited recursive pagination for admin user lists",
          "Profile photo upload to profile-pictures bucket",
        ],
        permissions: "admin",
        status: "active",
      },
      {
        name: "User Deletion with Reassignment",
        description: "Safe deletion that preserves project ownership",
        details: [
          "On delete, projects and project_roles owned by the user are reassigned to the acting admin",
          "Opaque sessions for the user are revoked",
          "Cannot delete the last remaining admin",
          "Audit entry written to auth_logs",
        ],
        permissions: "admin",
        status: "active",
      },
      {
        name: "Audit Logs (auth_logs)",
        description: "Comprehensive event log for security and RBAC",
        details: [
          "Tracks login, logout, password reset, page access, RBAC changes, permission overrides",
          "LGPD-compliant masking (last 3 digits of PII, domain-only emails)",
          "90-day retention",
        ],
        permissions: "admin",
        status: "active",
      },
      {
        name: "Global System Settings",
        description: "Key-value store for platform-wide configuration",
        details: [
          "system_settings table",
          "Manages chat system prompt, feature flags, defaults",
          "Edited from Admin → Settings",
        ],
        permissions: "admin",
        status: "active",
      },
      {
        name: "Backoffice Dashboard Architecture",
        description: "MoM risk metrics and management dashboard",
        details: [
          "Month-over-Month risk calculations",
          "Metrics cache for fast loads",
          "Project trends with linear forecast",
        ],
        permissions: "backoffice",
        status: "active",
      },
    ],
  },
  {
    id: "integrations",
    title: "19. Integrations",
    description: "External services and authentication providers",
    icon: Globe,
    features: [
      {
        name: "SharePoint Folder Hierarchy",
        description: "Auto-managed Brain folder tree on Microsoft 365",
        details: [
          "Root: '20. Brain / [Project Name]'",
          "Sub-tree: Setup Docs → Deliverables → Tasks",
          "Project sheet PDF written into Setup folder on creation",
          "Approved documents synced as PDFs to the right deliverable/task folder",
          "Browser via SharePointFileManager component",
        ],
        status: "active",
      },
      {
        name: "Microsoft MSAL (Entra ID)",
        description: "Enterprise SSO and Graph API access",
        details: [
          "Popup-based MSAL login for SharePoint scopes",
          "Graph API used for folder + file operations",
          "Token cache integrated with Brain auth",
        ],
        status: "active",
      },
      {
        name: "Lovable AI Gateway",
        description: "Unified gateway for all AI calls",
        details: [
          "Used by Brain Chat, Slides prompt assembly, document edits",
          "Streaming support, model fallback",
          "TTS and Whisper transcription endpoints",
        ],
        status: "active",
      },
      {
        name: "External Bakery Integration",
        description: "Bridge to The Bakery datastore",
        details: [
          "Read-only access to stg_docs_embedded / stg_chunks_embedded / stg_docs_minimalista_embedded",
          "Service-role access only (never altered)",
          "Metadata mapping standard: file_name → doc_title for Bakery views",
          "MCP-Bakery protocol surface for advanced clients",
        ],
        status: "active",
      },
      {
        name: "n8n Brain Webhook",
        description: "Workflow automation entry point",
        details: [
          "n8n-brain-chat Edge Function relays prompts to n8n",
          "Used for orchestrated multi-step automations",
        ],
        status: "active",
      },
      {
        name: "Microsoft Copilot",
        description: "Direct Line bridge to Copilot agents",
        details: [
          "copilot-chat Edge Function with Direct Line secret",
          "Tenant-scoped configuration via secrets",
        ],
        status: "active",
      },
    ],
  },
  {
    id: "misc",
    title: "20. Additional Features",
    description: "Supporting features and utilities",
    icon: Zap,
    features: [
      {
        name: "Document View Page",
        description: "Full-page document viewer with metadata",
        details: [
          "Formatted text rendering with markdown support",
          "Agent attribution with icon and color",
          "Project association display",
          "Download as PDF option",
        ],
        route: "/documents/:id",
        status: "active",
      },
      {
        name: "Filling Guide",
        description: "Step-by-step guide for project information input",
        details: [
          "Introduction and field explanations",
          "Best practices for project setup",
          "Tips for effective descriptions",
        ],
        route: "/filling-guide",
        status: "active",
      },
      {
        name: "Project Preview (Client)",
        description: "Public-facing project preview for stakeholders",
        details: [
          "Simplified view without sidebar",
          "Project summary with key metrics",
          "No authentication required (direct URL access)",
        ],
        route: "/projects/:id/preview",
        status: "active",
      },
      {
        name: "Telemetry & Analytics",
        description: "Page access tracking and event logging",
        details: [
          "usePageAccessTracker — Logs page views to auth_logs",
          "useBackofficeTelemetry — Tracks BackOffice interactions",
          "Event types: page_view, create_project_click, shortcut_click, tab_change",
          "Non-blocking telemetry (silent failure)",
        ],
        status: "active",
      },
      {
        name: "Error Handling",
        description: "Graceful error management across the platform",
        details: [
          "ErrorBoundary component for catching React render errors",
          "404 Not Found page with navigation back",
          "Lazy loading with retry on chunk load failure (stale deploy recovery)",
          "Toast notifications for success/error feedback (shadcn Sonner)",
          "Inline error messages for form validation",
        ],
        status: "active",
      },
      {
        name: "PWA Support",
        description: "Progressive Web App capabilities",
        details: [
          "manifest.json with app metadata",
          "service-worker.js for offline caching",
          "robots.txt for SEO",
        ],
        status: "active",
      },
    ],
  },
];

// ─── PDF Export Utility ──────────────────────────────────────────
function exportFeaturesToPDF() {
  const pdf = new jsPDF({ orientation: "portrait", unit: "mm", format: "a4" });
  const pageW = pdf.internal.pageSize.getWidth();
  const pageH = pdf.internal.pageSize.getHeight();
  const margin = 18;
  const maxW = pageW - margin * 2;
  let y = margin;

  const checkPage = (needed: number) => {
    if (y + needed > pageH - margin) {
      pdf.addPage();
      y = margin;
    }
  };

  // ── Cover Page ──
  pdf.setFillColor(15, 15, 25);
  pdf.rect(0, 0, pageW, pageH, "F");

  pdf.setFontSize(32);
  pdf.setFont("helvetica", "bold");
  pdf.setTextColor(255, 255, 255);
  pdf.text("Brain Platform", pageW / 2, pageH / 2 - 20, { align: "center" });

  pdf.setFontSize(16);
  pdf.setFont("helvetica", "normal");
  pdf.setTextColor(180, 180, 200);
  pdf.text("Complete Feature Documentation", pageW / 2, pageH / 2, { align: "center" });

  pdf.setFontSize(10);
  pdf.setTextColor(120, 120, 140);
  pdf.text(`Generated on ${new Date().toLocaleDateString("en-US", { year: "numeric", month: "long", day: "numeric" })}`, pageW / 2, pageH / 2 + 15, { align: "center" });
  pdf.text(`Total Features: ${FEATURE_CATALOG.reduce((a, c) => a + c.features.length, 0)}`, pageW / 2, pageH / 2 + 22, { align: "center" });

  // ── Table of Contents ──
  pdf.addPage();
  y = margin;
  pdf.setTextColor(0);
  pdf.setFontSize(20);
  pdf.setFont("helvetica", "bold");
  pdf.text("Table of Contents", margin, y);
  y += 12;

  FEATURE_CATALOG.forEach((cat, idx) => {
    checkPage(8);
    pdf.setFontSize(11);
    pdf.setFont("helvetica", "normal");
    pdf.setTextColor(60, 60, 60);
    pdf.text(`${idx + 1}. ${cat.title.replace(/^\d+\.\s*/, "")} (${cat.features.length} features)`, margin + 4, y);
    y += 7;
  });

  // ── Feature Sections ──
  FEATURE_CATALOG.forEach((category) => {
    pdf.addPage();
    y = margin;

    // Category header
    pdf.setFillColor(240, 240, 250);
    pdf.roundedRect(margin - 2, y - 6, maxW + 4, 18, 3, 3, "F");

    pdf.setFontSize(16);
    pdf.setFont("helvetica", "bold");
    pdf.setTextColor(30, 30, 60);
    pdf.text(category.title, margin, y + 4);
    y += 6;

    pdf.setFontSize(9);
    pdf.setFont("helvetica", "normal");
    pdf.setTextColor(100, 100, 120);
    pdf.text(category.description, margin, y + 4);
    y += 14;

    category.features.forEach((feature) => {
      checkPage(30);

      // Feature name
      pdf.setFontSize(12);
      pdf.setFont("helvetica", "bold");
      pdf.setTextColor(0);
      const nameLines = pdf.splitTextToSize(feature.name, maxW - 40);
      nameLines.forEach((line: string) => {
        checkPage(7);
        pdf.text(line, margin, y);
        y += 6;
      });

      // Status badge
      const statusX = margin + pdf.getTextWidth(nameLines[0]) + 4;
      if (statusX < pageW - margin - 20) {
        pdf.setFontSize(7);
        pdf.setFont("helvetica", "bold");
        const badgeColor = feature.status === "active" ? [34, 197, 94] : feature.status === "beta" ? [234, 179, 8] : [148, 163, 184];
        pdf.setTextColor(badgeColor[0], badgeColor[1], badgeColor[2]);
        pdf.text(feature.status.toUpperCase(), statusX, nameLines.length > 1 ? y - 6 : y - 6);
      }

      // Description
      pdf.setFontSize(10);
      pdf.setFont("helvetica", "normal");
      pdf.setTextColor(80, 80, 80);
      const descLines = pdf.splitTextToSize(feature.description, maxW);
      descLines.forEach((line: string) => {
        checkPage(6);
        pdf.text(line, margin, y);
        y += 5;
      });
      y += 2;

      // Route
      if (feature.route) {
        checkPage(6);
        pdf.setFontSize(8);
        pdf.setTextColor(100, 100, 180);
        pdf.text(`Route: ${feature.route}`, margin + 4, y);
        y += 4;
      }

      // Permissions
      if (feature.permissions) {
        checkPage(6);
        pdf.setFontSize(8);
        pdf.setTextColor(180, 100, 100);
        pdf.text(`Required: ${feature.permissions} permission`, margin + 4, y);
        y += 4;
      }

      // Details
      feature.details.forEach((detail) => {
        checkPage(6);
        pdf.setFontSize(9);
        pdf.setFont("helvetica", "normal");
        pdf.setTextColor(50, 50, 50);
        const detailLines = pdf.splitTextToSize(`• ${detail}`, maxW - 8);
        detailLines.forEach((line: string) => {
          checkPage(5);
          pdf.text(line, margin + 4, y);
          y += 4.5;
        });
      });

      y += 6;

      // Separator
      checkPage(4);
      pdf.setDrawColor(230, 230, 230);
      pdf.line(margin, y, pageW - margin, y);
      y += 6;
    });
  });

  // ── Footer on all pages ──
  const totalPages = pdf.getNumberOfPages();
  pdf.setFontSize(7);
  pdf.setTextColor(150, 150, 150);
  for (let i = 1; i <= totalPages; i++) {
    pdf.setPage(i);
    pdf.text(`Brain Platform — Feature Documentation — Page ${i} of ${totalPages}`, pageW / 2, pageH - 8, { align: "center" });
  }

  pdf.save("brain-platform-features.pdf");
}

// ─── Main Component ──────────────────────────────────────────────
export default function Features() {
  const [search, setSearch] = useState("");

  const totalFeatures = FEATURE_CATALOG.reduce((a, c) => a + c.features.length, 0);
  const totalDetails = FEATURE_CATALOG.reduce((a, c) => a + c.features.reduce((b, f) => b + f.details.length, 0), 0);

  const filteredCatalog = useMemo(() => {
    if (!search.trim()) return FEATURE_CATALOG;
    const q = search.toLowerCase();
    return FEATURE_CATALOG.map((cat) => ({
      ...cat,
      features: cat.features.filter(
        (f) =>
          f.name.toLowerCase().includes(q) ||
          f.description.toLowerCase().includes(q) ||
          f.details.some((d) => d.toLowerCase().includes(q))
      ),
    })).filter((cat) => cat.features.length > 0);
  }, [search]);

  const matchedFeatures = filteredCatalog.reduce((a, c) => a + c.features.length, 0);

  return (
    <div className="min-h-full bg-background">
      <main className="container mx-auto px-4 py-8 space-y-6 max-w-5xl">
        <PageBreadcrumb items={[{ label: "Features" }]} />

        {/* Header */}
        <div className="flex flex-col sm:flex-row sm:items-start sm:justify-between gap-4">
          <div>
            <h1 className="text-3xl font-bold text-foreground">Platform Features</h1>
            <p className="text-muted-foreground mt-1">
              Complete documentation of all Brain Platform capabilities
            </p>
            <div className="flex items-center gap-3 mt-3">
              <Badge variant="secondary" className="text-xs">
                {FEATURE_CATALOG.length} Categories
              </Badge>
              <Badge variant="secondary" className="text-xs">
                {totalFeatures} Features
              </Badge>
              <Badge variant="secondary" className="text-xs">
                {totalDetails} Details
              </Badge>
            </div>
          </div>
          <Button onClick={exportFeaturesToPDF} className="w-full sm:w-auto gap-2">
            <Download className="h-4 w-4" />
            Export PDF
          </Button>
        </div>

        {/* Search */}
        <div className="relative max-w-md">
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
          <Input
            placeholder="Search features, descriptions..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            className="pl-9"
          />
          {search && (
            <span className="absolute right-3 top-1/2 -translate-y-1/2 text-xs text-muted-foreground">
              {matchedFeatures} matches
            </span>
          )}
        </div>

        {/* Feature Categories */}
        <div className="space-y-4">
          {filteredCatalog.map((category) => {
            const Icon = category.icon;
            return (
              <Card key={category.id} className="overflow-hidden">
                <CardHeader className="bg-muted/30 pb-3">
                  <div className="flex items-center gap-3">
                    <div className="p-2.5 rounded-lg bg-primary/10">
                      <Icon className="h-5 w-5 text-primary" />
                    </div>
                    <div className="flex-1">
                      <CardTitle className="text-lg">{category.title}</CardTitle>
                      <p className="text-sm text-muted-foreground mt-0.5">{category.description}</p>
                    </div>
                    <Badge variant="outline" className="text-xs">
                      {category.features.length} features
                    </Badge>
                  </div>
                </CardHeader>
                <CardContent className="p-0">
                  <Accordion type="multiple" className="w-full">
                    {category.features.map((feature, idx) => (
                      <AccordionItem key={idx} value={`${category.id}-${idx}`}>
                        <AccordionTrigger className="px-6 hover:no-underline">
                          <div className="flex items-center gap-3 text-left">
                            <span className="font-medium">{feature.name}</span>
                            <Badge
                              variant={feature.status === "active" ? "default" : "secondary"}
                              className="text-[10px] px-1.5 py-0"
                            >
                              {feature.status}
                            </Badge>
                          </div>
                        </AccordionTrigger>
                        <AccordionContent className="px-6 pb-4">
                          <p className="text-sm text-muted-foreground mb-3">{feature.description}</p>
                          {feature.route && (
                            <div className="flex items-center gap-2 mb-2 text-xs text-primary">
                              <Globe className="h-3 w-3" />
                              <span className="font-mono">{feature.route}</span>
                            </div>
                          )}
                          {feature.permissions && (
                            <div className="flex items-center gap-2 mb-2 text-xs text-destructive">
                              <Lock className="h-3 w-3" />
                              <span>Requires: {feature.permissions}</span>
                            </div>
                          )}
                          <ul className="space-y-1.5 mt-2">
                            {feature.details.map((detail, dIdx) => (
                              <li key={dIdx} className="flex items-start gap-2 text-sm">
                                <CheckCircle2 className="h-3.5 w-3.5 text-primary mt-0.5 shrink-0" />
                                <span className="text-foreground/80">{detail}</span>
                              </li>
                            ))}
                          </ul>
                        </AccordionContent>
                      </AccordionItem>
                    ))}
                  </Accordion>
                </CardContent>
              </Card>
            );
          })}
        </div>

        {filteredCatalog.length === 0 && (
          <div className="text-center py-12 text-muted-foreground">
            <Search className="h-8 w-8 mx-auto mb-3 opacity-30" />
            <p>No features match your search.</p>
          </div>
        )}
      </main>
    </div>
  );
}
