import { useState } from "react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { useNewProjectSetupStore } from "@/lib/stores/newProjectSetupStore";
import { useProjectVectorization } from "@/hooks/useProjectVectorization";
import { supabase } from "@/integrations/supabase/client";
import { Search, Sparkles, FolderSearch } from "lucide-react";
import SimilarProjectCard from "./SimilarProjectCard";
import SimilarProjectDetailModal from "./SimilarProjectDetailModal";

const SimilarProjectsSection = () => {
  const store = useNewProjectSetupStore();
  const { searchSimilarProjects, isSearching } = useProjectVectorization();
  const [hasSearched, setHasSearched] = useState(false);
  const [detailProjectId, setDetailProjectId] = useState<string | null>(null);
  const [detailOpen, setDetailOpen] = useState(false);

  const canSearch = store.description.trim().length > 20;

  const handleSearch = async () => {
    if (!canSearch) return;

    const query = [
      store.projectName,
      store.sectorName,
      store.description,
    ].filter(Boolean).join(' — ');

    const results = await searchSimilarProjects(query, 5);
    setHasSearched(true);

    if (!results || results.length === 0) {
      store.setSimilarProjects([]);
      return;
    }

    // Extract unique project IDs from vector results
    const projectIds = [...new Set(results.map(r => r.project_id).filter(Boolean))];

    if (projectIds.length === 0) {
      store.setSimilarProjects([]);
      return;
    }

    // Fetch project details from DB
    const { data: projects } = await supabase
      .from('projects')
      .select('id, nome, descricao, cliente, tipo_projeto')
      .in('id', projectIds)
      .limit(3);

    if (!projects || projects.length === 0) {
      store.setSimilarProjects([]);
      return;
    }

    const similar = projects.map(p => ({
      id: p.id,
      name: p.nome,
      description: p.descricao || undefined,
      client: p.cliente || undefined,
      sector: p.tipo_projeto || undefined,
      selected: false,
    }));

    store.setSimilarProjects(similar);
  };

  const handleView = (id: string) => {
    setDetailProjectId(id);
    setDetailOpen(true);
  };

  return (
    <>
      <Card className="border-border/60 bg-gradient-to-br from-card via-card to-primary/[0.02]">
        <CardHeader className="pb-3">
          <div className="flex items-center justify-between">
            <CardTitle className="text-base flex items-center gap-2">
              <FolderSearch className="w-4 h-4 text-primary" />
              Similar Projects
            </CardTitle>
            <Button
              variant="outline"
              size="sm"
              className="h-8 text-xs gap-1.5"
              disabled={!canSearch || isSearching}
              onClick={handleSearch}
            >
              {isSearching ? (
                <div className="w-3 h-3 border-2 border-current border-t-transparent rounded-full animate-spin" />
              ) : (
                <Search className="w-3 h-3" />
              )}
              {isSearching ? "Searching..." : "Find Similar"}
            </Button>
          </div>
          <p className="text-xs text-muted-foreground">
            Search your portfolio for similar projects to use as reference.
            {!canSearch && (
              <span className="text-destructive/70 ml-1">
                (add more project description to enable search)
              </span>
            )}
          </p>
        </CardHeader>

        <CardContent>
          {/* Loading state */}
          {isSearching && (
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              {[1, 2, 3].map(i => (
                <div key={i} className="space-y-3 p-4 border border-border/40 rounded-lg">
                  <Skeleton className="h-4 w-3/4" />
                  <Skeleton className="h-3 w-1/2" />
                  <Skeleton className="h-8 w-full" />
                  <Skeleton className="h-8 w-full" />
                </div>
              ))}
            </div>
          )}

          {/* Empty state (after search) */}
          {!isSearching && hasSearched && store.similarProjects.length === 0 && (
            <div className="flex flex-col items-center justify-center py-8 text-center">
              <Sparkles className="w-8 h-8 text-muted-foreground/40 mb-2" />
              <p className="text-sm text-muted-foreground">
                No similar projects found in your portfolio.
              </p>
              <p className="text-xs text-muted-foreground/70 mt-1">
                Try adjusting the project description for better results.
              </p>
            </div>
          )}

          {/* Results */}
          {!isSearching && store.similarProjects.length > 0 && (
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              {store.similarProjects.map(project => (
                <SimilarProjectCard
                  key={project.id}
                  project={project}
                  onToggle={store.toggleSimilarProject}
                  onView={handleView}
                />
              ))}
            </div>
          )}

          {/* Initial state */}
          {!isSearching && !hasSearched && store.similarProjects.length === 0 && (
            <div className="flex flex-col items-center justify-center py-6 text-center">
              <FolderSearch className="w-8 h-8 text-muted-foreground/30 mb-2" />
              <p className="text-xs text-muted-foreground">
                Click "Find Similar" to search your portfolio for reference projects.
              </p>
            </div>
          )}
        </CardContent>
      </Card>

      {/* Detail Modal */}
      <SimilarProjectDetailModal
        projectId={detailProjectId}
        open={detailOpen}
        onOpenChange={setDetailOpen}
      />
    </>
  );
};

export default SimilarProjectsSection;
