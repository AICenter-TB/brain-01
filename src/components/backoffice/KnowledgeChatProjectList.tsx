import { useState, useEffect } from 'react';
// v2.2 - Added document selection support for chat context
import { ScrollArea } from '@/components/ui/scroll-area';
import { Button } from '@/components/ui/button';
import { Skeleton } from '@/components/ui/skeleton';
import { Badge } from '@/components/ui/badge';
import { Input } from '@/components/ui/input';
import { Folder, Search, X, Building2, Eye } from 'lucide-react';
import { ProjectDocumentsModal, SelectedDocument } from './ProjectDocumentsModal';

interface Project {
  project: string;
  client: string;
  doc_count: number;
}

interface KnowledgeChatProjectListProps {
  selectedProject: string | null;
  onSelectProject: (project: string | null) => void;
  onSelectDocuments?: (docs: SelectedDocument[]) => void;
}

const BAKERY_FUNCTION_URL = 'https://dmlbkuaohfxhresubrgo.supabase.co/functions/v1/bakery-catalog';

export function KnowledgeChatProjectList({ 
  selectedProject, 
  onSelectProject,
  onSelectDocuments,
}: KnowledgeChatProjectListProps) {
  const [projects, setProjects] = useState<Project[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [searchTerm, setSearchTerm] = useState('');
  const [error, setError] = useState<string | null>(null);
  
  // Modal state
  const [modalOpen, setModalOpen] = useState(false);
  const [modalProject, setModalProject] = useState<Project | null>(null);

  useEffect(() => {
    loadProjects();
  }, []);

  const loadProjects = async () => {
    setIsLoading(true);
    setError(null);
    
    try {
      const response = await fetch(BAKERY_FUNCTION_URL, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action: 'list_projects' }), // SEM LIMITE - carrega todos
      });

      const data = await response.json();
      
      if (data.projects && Array.isArray(data.projects)) {
        setProjects(data.projects);
      } else if (data.error) {
        setError(data.error);
      }
    } catch (err) {
      console.error('Failed to load projects:', err);
      setError('Failed to load projects');
    } finally {
      setIsLoading(false);
    }
  };

  const filteredProjects = projects.filter(p => 
    p.project?.toLowerCase().includes(searchTerm.toLowerCase()) ||
    p.client?.toLowerCase().includes(searchTerm.toLowerCase())
  );

  const handleOpenDocuments = (e: React.MouseEvent, project: Project) => {
    e.stopPropagation();
    setModalProject(project);
    setModalOpen(true);
  };

  return (
    <>
      <div className="flex flex-col h-full overflow-hidden">
        {/* Header - altura fixa */}
        <div className="flex-shrink-0 p-3 border-b border-border/50">
          <div className="flex items-center gap-2 mb-3">
            <Building2 className="h-4 w-4 text-primary" />
            <h3 className="font-semibold text-sm">Projects</h3>
            <Badge variant="secondary" className="ml-auto text-xs">
              {projects.length}
            </Badge>
          </div>
          
          {/* Search */}
          <div className="relative">
            <Search className="absolute left-2 top-1/2 -translate-y-1/2 h-3.5 w-3.5 text-muted-foreground" />
            <Input
              placeholder="Search..."
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              className="h-8 pl-7 text-xs"
            />
          </div>
        </div>

        {/* Clear Filter - altura fixa */}
        {selectedProject && (
          <div className="flex-shrink-0 p-2 border-b border-border/50">
            <Button
              variant="ghost" 
              size="sm" 
              className="w-full justify-start text-xs h-8 text-muted-foreground hover:text-foreground"
              onClick={() => onSelectProject(null)}
            >
              <X className="h-3.5 w-3.5 mr-2" />
              Clear filter
            </Button>
          </div>
        )}

        {/* Project List - área com scroll */}
        <ScrollArea className="flex-1 min-h-0">
          <div className="p-2 space-y-1">
            {isLoading ? (
              <>
                {Array.from({ length: 8 }).map((_, i) => (
                  <Skeleton key={i} className="h-12 w-full" />
                ))}
              </>
            ) : error ? (
              <div className="text-sm text-muted-foreground text-center py-4">
                {error}
                <Button variant="link" size="sm" onClick={loadProjects} className="block mx-auto mt-2">
                  Try again
                </Button>
              </div>
            ) : filteredProjects.length === 0 ? (
              <div className="text-sm text-muted-foreground text-center py-4">
                No projects found
              </div>
            ) : (
              filteredProjects.map((project) => (
                <div
                  key={project.project}
                  className={`grid w-full grid-cols-[1fr_auto] items-center gap-2 p-2 rounded-md cursor-pointer transition-colors ${
                    selectedProject === project.project
                      ? 'bg-primary/10 border border-primary/30'
                      : 'hover:bg-muted/50'
                  }`}
                  onClick={() =>
                    onSelectProject(selectedProject === project.project ? null : project.project)
                  }
                >
                  <div className="flex min-w-0 items-start gap-2">
                    <Folder className="h-4 w-4 text-muted-foreground flex-shrink-0 mt-0.5" />
                    <div className="min-w-0 flex-1">
                      <p className="text-xs font-medium truncate">{project.project}</p>
                      {project.client && project.client !== project.project && (
                        <p className="text-[10px] text-muted-foreground truncate">
                          {project.client}
                        </p>
                      )}
                    </div>
                  </div>

                  <div className="flex items-center justify-end gap-1">
                    <Badge variant="outline" className="text-[10px] h-5 tabular-nums">
                      {typeof project.doc_count === 'number' ? project.doc_count : 0}
                    </Badge>
                    <Button
                      variant="ghost"
                      size="icon"
                      className="h-6 w-6"
                      onClick={(e) => handleOpenDocuments(e, project)}
                      title="View documents"
                    >
                      <Eye className="h-3.5 w-3.5 text-muted-foreground hover:text-foreground" />
                    </Button>
                  </div>
                </div>
              ))
            )}
          </div>
        </ScrollArea>
      </div>

      {/* Documents Modal */}
      {modalProject && (
        <ProjectDocumentsModal
          open={modalOpen}
          onOpenChange={setModalOpen}
          projectName={modalProject.project}
          clientName={modalProject.client}
          onSelectDocuments={onSelectDocuments}
        />
      )}
    </>
  );
}
