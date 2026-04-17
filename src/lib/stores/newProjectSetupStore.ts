import { create } from 'zustand';
import { persist } from 'zustand/middleware';

// ========== Types ==========

export interface ProjectDeliverable {
  id: string; // local instance ID
  templateCategoryId: string; // stage_categories.id
  methodologyId: string;
  name: string;
  description?: string;
  color?: string;
  icon?: string;
  iconUrl?: string;
  assigneeIds: string[];
}

export interface ProjectTask {
  id: string; // local instance ID
  templateStageId?: string; // stages.id (null for custom)
  templateAgentId: string; // agents.id
  deliverableId: string; // local deliverable ID (legacy / virtual). Use blockId for the new flow.
  blockId?: string; // execution block ID (new flow)
  name: string;
  description?: string;
  isPlus: boolean;
  isExternal: boolean; // imported from another deliverable/methodology
  order: number;
  assigneeIds: string[];
  startDate: string | null; // ISO date
  endDate: string | null; // ISO date
  color?: string;
  icon?: string;
  hasAgent?: boolean; // true if AI agent executes this task
  dataScope?: ('internal' | 'external')[]; // data scope for agent tasks
}

export interface ExecutionBlock {
  id: string;
  name: string;
  order: number;
  deliverableIds: string[]; // references to ProjectDeliverable.id
  dueDate?: string | null; // ISO date (YYYY-MM-DD) — optional, used for project schedule
}

export interface TeamMember {
  id: string;
  profileId?: string; // profiles.id if from directory
  name: string;
  email: string;
  role: string; // Admin, Project Manager / PO, Especialista, C-Level, Designer
  avatarUrl?: string;
}

export interface UploadedDoc {
  id: string;
  name: string;
  fileType: string;
  fileSize: number;
  filePath: string;
  fileData?: string; // base64 content (kept locally until project is saved)
  uploadedAt: string; // ISO date
}

export interface SimilarProject {
  id: string;
  name: string;
  description?: string;
  client?: string;
  sector?: string;
  selected: boolean;
}

export type ProjectStatus = 'draft' | 'active';

// ========== Store Interface ==========

interface NewProjectSetupStore {
  // Step 1 - Identity
  clientId: string | null;
  clientName: string | null;
  projectName: string;
  sectorId: string | null;
  sectorName: string | null;
  description: string;

  // Step 1 - Structure
  selectedMethodologyIds: string[];
  projectDeliverables: ProjectDeliverable[];
  projectTasks: ProjectTask[];

  // Step 2 - Execution Blocks
  executionBlocks: ExecutionBlock[];

  // Step 1 - Documents
  uploadedDocuments: UploadedDoc[];

  // AI
  similarProjects: SimilarProject[];

  // Step 3 - Team
  teamMembers: TeamMember[];

  // Lifecycle
  status: ProjectStatus;

  // ========== Actions ==========

  // Identity
  setClientId: (id: string | null, name?: string | null) => void;
  setProjectName: (name: string) => void;
  setSectorId: (id: string | null, name?: string | null) => void;
  setDescription: (desc: string) => void;

  // Methodologies
  toggleMethodology: (id: string) => void;
  setSelectedMethodologyIds: (ids: string[]) => void;

  // Deliverables
  addDeliverable: (d: ProjectDeliverable) => void;
  removeDeliverable: (id: string) => void;
  setProjectDeliverables: (ds: ProjectDeliverable[]) => void;

  // Tasks
  addTask: (t: ProjectTask) => void;
  removeTask: (id: string) => void;
  updateTask: (id: string, updates: Partial<ProjectTask>) => void;
  setProjectTasks: (ts: ProjectTask[]) => void;

  // Documents
  addDocument: (doc: UploadedDoc) => void;
  removeDocument: (id: string) => void;

  // Similar Projects
  setSimilarProjects: (projects: SimilarProject[]) => void;
  toggleSimilarProject: (id: string) => void;

  // Team
  addTeamMember: (member: TeamMember) => void;
  removeTeamMember: (id: string) => void;
  updateTeamMember: (id: string, updates: Partial<TeamMember>) => void;
  setTeamMembers: (members: TeamMember[]) => void;

  // Execution Blocks
  addBlock: (name?: string) => void;
  removeBlock: (id: string) => void;
  updateBlock: (id: string, updates: Partial<ExecutionBlock>) => void;
  reorderBlocks: (blocks: ExecutionBlock[]) => void;
  duplicateBlock: (id: string) => void;

  // Lifecycle
  setStatus: (status: ProjectStatus) => void;

  // Reset
  reset: () => void;
}

const initialState = {
  clientId: null as string | null,
  clientName: null as string | null,
  projectName: '',
  sectorId: null as string | null,
  sectorName: null as string | null,
  description: '',
  selectedMethodologyIds: [] as string[],
  projectDeliverables: [] as ProjectDeliverable[],
  projectTasks: [] as ProjectTask[],
  executionBlocks: [] as ExecutionBlock[],
  uploadedDocuments: [] as UploadedDoc[],
  similarProjects: [] as SimilarProject[],
  teamMembers: [] as TeamMember[],
  status: 'draft' as ProjectStatus,
};

export const useNewProjectSetupStore = create<NewProjectSetupStore>()(
  persist(
    (set, get) => ({
      ...initialState,

      // Identity
      setClientId: (id, name) => set({ clientId: id, clientName: name ?? null }),
      setProjectName: (name) => set({ projectName: name }),
      setSectorId: (id, name) => set({ sectorId: id, sectorName: name ?? null }),
      setDescription: (desc) => set({ description: desc }),

      // Methodologies
      toggleMethodology: (id) => set((state) => {
        const exists = state.selectedMethodologyIds.includes(id);
        if (exists) {
          // Remove methodology and its deliverables/tasks
          const delivIdsToRemove = state.projectDeliverables
            .filter(d => d.methodologyId === id)
            .map(d => d.id);
          return {
            selectedMethodologyIds: state.selectedMethodologyIds.filter(m => m !== id),
            projectDeliverables: state.projectDeliverables.filter(d => d.methodologyId !== id),
            projectTasks: state.projectTasks.filter(t => !delivIdsToRemove.includes(t.deliverableId)),
          };
        }
        return { selectedMethodologyIds: [...state.selectedMethodologyIds, id] };
      }),
      setSelectedMethodologyIds: (ids) => set({ selectedMethodologyIds: ids }),

      // Deliverables
      addDeliverable: (d) => set((state) => ({
        projectDeliverables: [...state.projectDeliverables, d],
      })),
      removeDeliverable: (id) => set((state) => ({
        projectDeliverables: state.projectDeliverables.filter(d => d.id !== id),
        projectTasks: state.projectTasks.filter(t => t.deliverableId !== id),
      })),
      setProjectDeliverables: (ds) => set({ projectDeliverables: ds }),

      // Tasks
      addTask: (t) => set((state) => ({
        projectTasks: [...state.projectTasks, t],
      })),
      removeTask: (id) => set((state) => ({
        projectTasks: state.projectTasks.filter(t => t.id !== id),
      })),
      updateTask: (id, updates) => set((state) => ({
        projectTasks: state.projectTasks.map(t =>
          t.id === id ? { ...t, ...updates } : t
        ),
      })),
      setProjectTasks: (ts) => set({ projectTasks: ts }),

      // Documents
      addDocument: (doc) => set((state) => ({
        uploadedDocuments: [...state.uploadedDocuments, doc],
      })),
      removeDocument: (id) => set((state) => ({
        uploadedDocuments: state.uploadedDocuments.filter(d => d.id !== id),
      })),

      // Similar Projects
      setSimilarProjects: (projects) => set({ similarProjects: projects }),
      toggleSimilarProject: (id) => set((state) => ({
        similarProjects: state.similarProjects.map(p =>
          p.id === id ? { ...p, selected: !p.selected } : p
        ),
      })),

      // Team
      addTeamMember: (member) => set((state) => ({
        teamMembers: [...state.teamMembers, member],
      })),
      removeTeamMember: (id) => set((state) => ({
        teamMembers: state.teamMembers.filter(m => m.id !== id),
      })),
      updateTeamMember: (id, updates) => set((state) => ({
        teamMembers: state.teamMembers.map(m =>
          m.id === id ? { ...m, ...updates } : m
        ),
      })),
      setTeamMembers: (members) => set({ teamMembers: members }),

      // Execution Blocks
      addBlock: (name) => set((state) => {
        const order = state.executionBlocks.length + 1;
        return {
          executionBlocks: [...state.executionBlocks, {
            id: crypto.randomUUID(),
            name: name || `Block ${order}`,
            order,
            deliverableIds: [],
          }],
        };
      }),
      removeBlock: (id) => set((state) => ({
        executionBlocks: state.executionBlocks.filter(b => b.id !== id),
      })),
      updateBlock: (id, updates) => set((state) => ({
        executionBlocks: state.executionBlocks.map(b =>
          b.id === id ? { ...b, ...updates } : b
        ),
      })),
      reorderBlocks: (blocks) => set({ executionBlocks: blocks }),
      duplicateBlock: (id) => set((state) => {
        const block = state.executionBlocks.find(b => b.id === id);
        if (!block) return {};
        const newBlockId = crypto.randomUUID();
        // Clone deliverables and tasks for this block
        const newDeliverables: ProjectDeliverable[] = [];
        const newTasks: ProjectTask[] = [];
        const delivIdMap: Record<string, string> = {};

        block.deliverableIds.forEach(dId => {
          const deliv = state.projectDeliverables.find(d => d.id === dId);
          if (deliv) {
            const newDelivId = crypto.randomUUID();
            delivIdMap[dId] = newDelivId;
            newDeliverables.push({ ...deliv, id: newDelivId });
            // Clone tasks for this deliverable
            state.projectTasks
              .filter(t => t.deliverableId === dId)
              .forEach(t => {
                newTasks.push({ ...t, id: crypto.randomUUID(), deliverableId: newDelivId });
              });
          }
        });

        return {
          executionBlocks: [...state.executionBlocks, {
            id: newBlockId,
            name: `${block.name} (copy)`,
            order: state.executionBlocks.length + 1,
            deliverableIds: newDeliverables.map(d => d.id),
          }],
          projectDeliverables: [...state.projectDeliverables, ...newDeliverables],
          projectTasks: [...state.projectTasks, ...newTasks],
        };
      }),

      // Lifecycle
      setStatus: (status) => set({ status }),

      // Reset
      reset: () => set(initialState),
    }),
    {
      name: 'new-project-setup-storage',
    }
  )
);
