import { useState, useEffect } from 'react';
import { ScrollArea } from '@/components/ui/scroll-area';
import { Button } from '@/components/ui/button';
import { Skeleton } from '@/components/ui/skeleton';
import { Badge } from '@/components/ui/badge';
import { Input } from '@/components/ui/input';
import { Folder, Search, X, Building2 } from 'lucide-react';

interface Project {
  project: string;
  client: string;
  doc_count: number;
}

interface KnowledgeChatProjectListProps {
  selectedProject: string | null;
  onSelectProject: (project: string | null) => void;
}

const BAKERY_FUNCTION_URL = 'https://dmlbkuaohfxhresubrgo.supabase.co/functions/v1/bakery-catalog';

export function KnowledgeChatProjectList({ 
  selectedProject, 
  onSelectProject 
}: KnowledgeChatProjectListProps) {
  const [projects, setProjects] = useState<Project[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [searchTerm, setSearchTerm] = useState('');
  const [error, setError] = useState<string | null>(null);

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
        body: JSON.stringify({ action: 'list_projects', limit: 100 }),
      });

      const data = await response.json();
      
      if (data.projects && Array.isArray(data.projects)) {
        setProjects(data.projects);
      } else if (data.error) {
        setError(data.error);
      }
    } catch (err) {
      console.error('Failed to load projects:', err);
      setError('Falha ao carregar projetos');
    } finally {
      setIsLoading(false);
    }
  };

  const filteredProjects = projects.filter(p => 
    p.project?.toLowerCase().includes(searchTerm.toLowerCase()) ||
    p.client?.toLowerCase().includes(searchTerm.toLowerCase())
  );

  return (
    <div className="flex flex-col h-full border-r border-border/50 bg-muted/30">
      {/* Header */}
      <div className="p-3 border-b border-border/50">
        <div className="flex items-center gap-2 mb-3">
          <Building2 className="h-4 w-4 text-primary" />
          <h3 className="font-semibold text-sm">Projetos</h3>
          <Badge variant="secondary" className="ml-auto text-xs">
            {projects.length}
          </Badge>
        </div>
        
        {/* Search */}
        <div className="relative">
          <Search className="absolute left-2 top-1/2 -translate-y-1/2 h-3.5 w-3.5 text-muted-foreground" />
          <Input
            placeholder="Buscar..."
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
            className="h-8 pl-7 text-xs"
          />
        </div>
      </div>

      {/* Clear Filter */}
      {selectedProject && (
        <div className="p-2 border-b border-border/50">
          <Button 
            variant="ghost" 
            size="sm" 
            className="w-full justify-start text-xs h-8 text-muted-foreground hover:text-foreground"
            onClick={() => onSelectProject(null)}
          >
            <X className="h-3.5 w-3.5 mr-2" />
            Limpar filtro
          </Button>
        </div>
      )}

      {/* Project List */}
      <ScrollArea className="flex-1">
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
                Tentar novamente
              </Button>
            </div>
          ) : filteredProjects.length === 0 ? (
            <div className="text-sm text-muted-foreground text-center py-4">
              Nenhum projeto encontrado
            </div>
          ) : (
            filteredProjects.map((project) => (
              <Button
                key={project.project}
                variant={selectedProject === project.project ? "secondary" : "ghost"}
                size="sm"
                className={`w-full justify-start text-left h-auto py-2 px-2 ${
                  selectedProject === project.project ? 'bg-primary/10 border border-primary/30' : ''
                }`}
                onClick={() => onSelectProject(
                  selectedProject === project.project ? null : project.project
                )}
              >
                <div className="flex items-start gap-2 w-full min-w-0">
                  <Folder className="h-4 w-4 text-muted-foreground flex-shrink-0 mt-0.5" />
                  <div className="flex-1 min-w-0">
                    <p className="text-xs font-medium truncate">{project.project}</p>
                    {project.client && project.client !== project.project && (
                      <p className="text-[10px] text-muted-foreground truncate">
                        {project.client}
                      </p>
                    )}
                  </div>
                  <Badge variant="outline" className="text-[10px] h-5 flex-shrink-0">
                    {project.doc_count}
                  </Badge>
                </div>
              </Button>
            ))
          )}
        </div>
      </ScrollArea>
    </div>
  );
}
