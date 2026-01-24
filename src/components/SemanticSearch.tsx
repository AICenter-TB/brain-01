import { useState } from "react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Search, FileText, Sparkles, TrendingUp } from "lucide-react";
import { useToast } from "@/hooks/use-toast";
import { Skeleton } from "@/components/ui/skeleton";
import { TokenManager, SUPABASE_FUNCTIONS_URL } from "@/lib/secureClient";

interface SearchResult {
  id: number;
  content: string;
  metadata: any;
  project_id: string;
  document_type: string;
  similarity: number;
}

interface SemanticSearchProps {
  onResultSelect?: (result: SearchResult) => void;
}

export const SemanticSearch = ({ onResultSelect }: SemanticSearchProps) => {
  const [query, setQuery] = useState("");
  const [results, setResults] = useState<SearchResult[]>([]);
  const [isSearching, setIsSearching] = useState(false);
  const [suggestions, setSuggestions] = useState<string[]>([
    "Innovation strategies for digital transformation",
    "Market research insights",
    "Technology implementation roadmap",
    "Customer experience optimization"
  ]);
  const { toast } = useToast();

  const performSemanticSearch = async (searchQuery: string) => {
    if (!searchQuery.trim()) {
      toast({
        title: "Query Required",
        description: "Please enter a search query",
        variant: "destructive",
      });
      return;
    }

    setIsSearching(true);

    try {
      // Get tokens from TokenManager (keyless architecture)
      const tokens = TokenManager.getTokens();
      
      if (!tokens) {
        toast({
          title: "Authentication Required",
          description: "Please sign in to use semantic search",
          variant: "destructive",
        });
        setIsSearching(false);
        return;
      }

      // Call edge function with opaque tokens
      const response = await fetch(
        `${SUPABASE_FUNCTIONS_URL}/semantic-search`,
        {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            "x-opaque-token": tokens.opaqueToken,
            "x-csrf-token": tokens.csrfToken
          },
          body: JSON.stringify({
            query: searchQuery,
            matchCount: 10
          }),
        }
      );

      if (!response.ok) {
        throw new Error("Search failed");
      }

      const data = await response.json();
      setResults(data.results || []);

      if (data.results?.length === 0) {
        toast({
          title: "No Results",
          description: "No documents found matching your query",
        });
      }
    } catch (error) {
      console.error("Semantic search error:", error);
      toast({
        title: "Search Failed",
        description: "There was an error performing the search",
        variant: "destructive",
      });
    } finally {
      setIsSearching(false);
    }
  };

  const handleSuggestionClick = (suggestion: string) => {
    setQuery(suggestion);
    performSemanticSearch(suggestion);
  };

  return (
    <div className="space-y-6">
      {/* Search Input */}
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <Sparkles className="h-5 w-5" />
            Semantic Search
          </CardTitle>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="flex gap-2">
            <Input
              placeholder="Search knowledge base using natural language..."
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter') {
                  performSemanticSearch(query);
                }
              }}
              className="flex-1"
            />
            <Button 
              onClick={() => performSemanticSearch(query)}
              disabled={isSearching}
            >
              <Search className="h-4 w-4 mr-2" />
              Search
            </Button>
          </div>

          {/* Suggested Searches */}
          <div className="space-y-2">
            <p className="text-sm text-muted-foreground">Suggested searches:</p>
            <div className="flex flex-wrap gap-2">
              {suggestions.map((suggestion, index) => (
                <Badge
                  key={index}
                  variant="outline"
                  className="cursor-pointer hover:bg-primary hover:text-primary-foreground transition-colors"
                  onClick={() => handleSuggestionClick(suggestion)}
                >
                  {suggestion}
                </Badge>
              ))}
            </div>
          </div>
        </CardContent>
      </Card>

      {/* Search Results */}
      {isSearching && (
        <div className="space-y-4">
          {[1, 2, 3].map((i) => (
            <Card key={i}>
              <CardContent className="pt-6">
                <Skeleton className="h-4 w-full mb-2" />
                <Skeleton className="h-4 w-3/4" />
              </CardContent>
            </Card>
          ))}
        </div>
      )}

      {!isSearching && results.length > 0 && (
        <div className="space-y-4">
          <div className="flex items-center justify-between">
            <h3 className="text-lg font-semibold">Search Results</h3>
            <Badge variant="secondary">
              {results.length} {results.length === 1 ? 'result' : 'results'}
            </Badge>
          </div>

          {results.map((result) => (
            <Card 
              key={result.id}
              className="cursor-pointer hover:shadow-md transition-shadow"
              onClick={() => onResultSelect?.(result)}
            >
              <CardContent className="pt-6 space-y-3">
                <div className="flex items-start justify-between">
                  <div className="flex items-center gap-2">
                    <FileText className="h-4 w-4 text-muted-foreground" />
                    <span className="font-medium">
                      {result.metadata?.title || 'Document'}
                    </span>
                  </div>
                  <div className="flex items-center gap-2">
                    <TrendingUp className="h-3 w-3 text-green-600" />
                    <Badge variant="secondary" className="text-xs">
                      {Math.round(result.similarity * 100)}% match
                    </Badge>
                  </div>
                </div>

                <p className="text-sm text-muted-foreground line-clamp-3">
                  {result.content}
                </p>

                <div className="flex gap-2 flex-wrap">
                  <Badge variant="outline" className="text-xs">
                    {result.document_type}
                  </Badge>
                  {result.metadata?.project && (
                    <Badge variant="outline" className="text-xs">
                      {result.metadata.project}
                    </Badge>
                  )}
                </div>
              </CardContent>
            </Card>
          ))}
        </div>
      )}
    </div>
  );
};
