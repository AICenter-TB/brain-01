import { useState } from "react";
import { useProjectVectorization, type VectorSearchResult } from "@/hooks/useProjectVectorization";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Search, Loader2 } from "lucide-react";

export function VectorSearch() {
  const [query, setQuery] = useState("");
  const [results, setResults] = useState<VectorSearchResult[]>([]);
  const { searchSimilarProjects, isSearching } = useProjectVectorization();

  const handleSearch = async () => {
    if (!query.trim()) return;
    
    const searchResults = await searchSimilarProjects(query);
    setResults(searchResults);
  };

  const formatSimilarity = (similarity: number) => {
    return (similarity * 100).toFixed(1) + '%';
  };

  return (
    <div className="space-y-6">
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <Search className="h-5 w-5" />
            Busca Vetorial de Projetos
          </CardTitle>
        </CardHeader>
        <CardContent>
          <div className="flex gap-2">
            <Input
              placeholder="Digite sua consulta (ex: projetos de marketing digital...)"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              onKeyPress={(e) => e.key === 'Enter' && handleSearch()}
              className="flex-1"
            />
            <Button 
              onClick={handleSearch} 
              disabled={isSearching || !query.trim()}
            >
              {isSearching ? (
                <Loader2 className="h-4 w-4 animate-spin" />
              ) : (
                <Search className="h-4 w-4" />
              )}
            </Button>
          </div>
        </CardContent>
      </Card>

      {results.length > 0 && (
        <div className="space-y-4">
          <h3 className="text-lg font-semibold">
            Resultados Encontrados ({results.length})
          </h3>
          
          {results.map((result, index) => (
            <Card key={result.id} className="border-l-4 border-l-primary">
              <CardHeader className="pb-3">
                <div className="flex items-start justify-between">
                  <CardTitle className="text-base">
                    {result.metadata?.project_name || 'Projeto sem nome'}
                  </CardTitle>
                  <Badge variant="secondary">
                    {formatSimilarity(result.similarity)} similar
                  </Badge>
                </div>
                <div className="flex flex-wrap gap-2 text-sm text-muted-foreground">
                  {result.metadata?.client && (
                    <Badge variant="outline">
                      Cliente: {result.metadata.client}
                    </Badge>
                  )}
                  {result.metadata?.project_type && (
                    <Badge variant="outline">
                      Tipo: {result.metadata.project_type}
                    </Badge>
                  )}
                  {result.metadata?.status && (
                    <Badge variant="outline">
                      Status: {result.metadata.status}
                    </Badge>
                  )}
                </div>
              </CardHeader>
              <CardContent>
                <p className="text-sm text-muted-foreground line-clamp-3">
                  {result.content.substring(0, 300)}...
                </p>
              </CardContent>
            </Card>
          ))}
        </div>
      )}

      {results.length === 0 && query && !isSearching && (
        <Card>
          <CardContent className="text-center py-8">
            <p className="text-muted-foreground">
              Nenhum projeto similar encontrado para "{query}"
            </p>
          </CardContent>
        </Card>
      )}
    </div>
  );
}