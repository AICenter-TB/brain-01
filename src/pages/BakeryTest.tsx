import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Loader2, Database, Search, FileText, CheckCircle, XCircle, RefreshCw, HardDrive } from "lucide-react";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import SharePointFileManager from "@/components/sharepoint/SharePointFileManager";

interface TestResult {
  name: string;
  status: "pending" | "success" | "error";
  message?: string;
  data?: unknown;
  count?: number;
}

export default function BakeryTest() {
  const [results, setResults] = useState<TestResult[]>([]);
  const [isLoading, setIsLoading] = useState(false);
  const [searchQuery, setSearchQuery] = useState("proposta comercial");
  const [searchResults, setSearchResults] = useState<unknown[]>([]);
  const [isSearching, setIsSearching] = useState(false);

  const updateResult = (name: string, update: Partial<TestResult>) => {
    setResults(prev => prev.map(r => r.name === name ? { ...r, ...update } : r));
  };

  const runAllTests = async () => {
    setIsLoading(true);
    setResults([
      { name: "Conexão com Bakery", status: "pending" },
      { name: "Tabela stg_docs_embedded", status: "pending" },
      { name: "Tabela stg_chunks_embedded", status: "pending" },
      { name: "View vw_project_catalog", status: "pending" },
      { name: "View vw_project_documents", status: "pending" },
      { name: "Tabela checkpoints", status: "pending" },
      { name: "Tabela checkpoint_blobs", status: "pending" },
      { name: "Tabela checkpoint_writes", status: "pending" },
      { name: "Tabela checkpoint_migrations", status: "pending" },
      { name: "RPC match_bakery_chunks", status: "pending" },
      { name: "RPC hybrid_search_chunks", status: "pending" },
    ]);

    try {
      // Test 1: Connection test via bakery-catalog
      try {
        const response = await fetch(
          "https://dmlbkuaohfxhresubrgo.supabase.co/functions/v1/bakery-catalog",
          {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ action: "list_projects" }),
          }
        );
        const data = await response.json();
        updateResult("Conexão com Bakery", {
          status: response.ok ? "success" : "error",
          message: response.ok ? `${data.projects?.length || 0} projetos encontrados` : data.error,
          data: data.projects?.slice(0, 3),
        });
      } catch (err) {
        updateResult("Conexão com Bakery", {
          status: "error",
          message: err instanceof Error ? err.message : "Erro desconhecido",
        });
      }

      // Test 2-9: Table counts via bakery-documents
      const tablesToTest = [
        { key: "stg_docs_embedded", table: "stg_docs_embedded" },
        { key: "stg_chunks_embedded", table: "stg_chunks_embedded" },
        { key: "vw_project_catalog", table: "vw_project_catalog" },
        { key: "vw_project_documents", table: "vw_project_documents" },
        { key: "checkpoints", table: "checkpoints" },
        { key: "checkpoint_blobs", table: "checkpoint_blobs" },
        { key: "checkpoint_writes", table: "checkpoint_writes" },
        { key: "checkpoint_migrations", table: "checkpoint_migrations" },
      ];

      for (const { key, table } of tablesToTest) {
        const resultName = table.startsWith("vw_") ? `View ${table}` : `Tabela ${table}`;
        try {
          const response = await fetch(
            "https://dmlbkuaohfxhresubrgo.supabase.co/functions/v1/bakery-documents",
            {
              method: "POST",
              headers: { "Content-Type": "application/json" },
              body: JSON.stringify({ 
                action: "test_table",
                table: table,
              }),
            }
          );
          const data = await response.json();
          
          if (response.ok && data.success) {
            updateResult(resultName, {
              status: "success",
              message: `${data.count} registros`,
              count: data.count,
              data: data.sample,
            });
          } else {
            updateResult(resultName, {
              status: "error",
              message: data.error || "Falha ao consultar",
            });
          }
        } catch (err) {
          updateResult(resultName, {
            status: "error",
            message: err instanceof Error ? err.message : "Erro desconhecido",
          });
        }
      }

      // Test 10: RPC match_bakery_chunks
      try {
        const response = await fetch(
          "https://dmlbkuaohfxhresubrgo.supabase.co/functions/v1/bakery-documents",
          {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ 
              action: "test_rpc",
              rpc_name: "match_bakery_chunks",
            }),
          }
        );
        const data = await response.json();
        updateResult("RPC match_bakery_chunks", {
          status: data.success ? "success" : "error",
          message: data.success ? `Função disponível - ${data.result_count || 0} resultados` : data.error,
          data: data.sample,
        });
      } catch (err) {
        updateResult("RPC match_bakery_chunks", {
          status: "error",
          message: err instanceof Error ? err.message : "Erro desconhecido",
        });
      }

      // Test 11: RPC hybrid_search_chunks
      try {
        const response = await fetch(
          "https://dmlbkuaohfxhresubrgo.supabase.co/functions/v1/bakery-documents",
          {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ 
              action: "test_rpc",
              rpc_name: "hybrid_search_chunks",
            }),
          }
        );
        const data = await response.json();
        updateResult("RPC hybrid_search_chunks", {
          status: data.success ? "success" : "error",
          message: data.success ? `Função disponível - ${data.result_count || 0} resultados` : data.error,
          data: data.sample,
        });
      } catch (err) {
        updateResult("RPC hybrid_search_chunks", {
          status: "error",
          message: err instanceof Error ? err.message : "Erro desconhecido",
        });
      }

    } finally {
      setIsLoading(false);
    }
  };

  const runSearch = async () => {
    if (!searchQuery.trim()) return;
    
    setIsSearching(true);
    setSearchResults([]);
    
    try {
      const response = await fetch(
        "https://dmlbkuaohfxhresubrgo.supabase.co/functions/v1/bakery-search",
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ 
            query: searchQuery,
            match_count: 10,
          }),
        }
      );
      const data = await response.json();
      
      if (data.results) {
        setSearchResults(data.results);
      } else if (data.error) {
        setSearchResults([{ error: data.error }]);
      }
    } catch (err) {
      setSearchResults([{ error: err instanceof Error ? err.message : "Erro desconhecido" }]);
    } finally {
      setIsSearching(false);
    }
  };

  const getStatusIcon = (status: TestResult["status"]) => {
    switch (status) {
      case "pending":
        return <Loader2 className="h-4 w-4 animate-spin text-muted-foreground" />;
      case "success":
        return <CheckCircle className="h-4 w-4 text-green-500" />;
      case "error":
        return <XCircle className="h-4 w-4 text-destructive" />;
    }
  };

  return (
    <div className="container mx-auto p-6 space-y-6">
      <div>
        <h1 className="text-2xl font-bold flex items-center gap-2">
          <Database className="h-6 w-6" />
          Lab & Integrations
        </h1>
        <p className="text-muted-foreground text-sm">
          Test Bakery connection, SharePoint file management, and semantic search.
        </p>
      </div>

      <Tabs defaultValue="sharepoint" className="space-y-4">
        <TabsList>
          <TabsTrigger value="sharepoint" className="gap-1.5">
            <HardDrive className="w-4 h-4" />
            SharePoint
          </TabsTrigger>
          <TabsTrigger value="bakery" className="gap-1.5">
            <Database className="w-4 h-4" />
            Bakery Tests
          </TabsTrigger>
          <TabsTrigger value="search" className="gap-1.5">
            <Search className="w-4 h-4" />
            Semantic Search
          </TabsTrigger>
        </TabsList>

        {/* ═══ TAB: SharePoint ═══ */}
        <TabsContent value="sharepoint">
          <SharePointFileManager />
        </TabsContent>

        {/* ═══ TAB: Bakery Tests ═══ */}
        <TabsContent value="bakery" className="space-y-4">
          <div className="flex justify-end">
            <Button onClick={runAllTests} disabled={isLoading}>
              {isLoading ? (
                <Loader2 className="h-4 w-4 animate-spin mr-2" />
              ) : (
                <RefreshCw className="h-4 w-4 mr-2" />
              )}
              Run All Tests
            </Button>
          </div>

          {results.length > 0 && (
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
              {results.map((result) => (
                <Card key={result.name} className="relative">
                  <CardHeader className="pb-2">
                    <CardTitle className="text-sm flex items-center gap-2">
                      {getStatusIcon(result.status)}
                      {result.name}
                    </CardTitle>
                  </CardHeader>
                  <CardContent>
                    <p className="text-sm text-muted-foreground">{result.message || "Aguardando..."}</p>
                    {result.count !== undefined && (
                      <Badge variant="secondary" className="mt-2">
                        {result.count} registros
                      </Badge>
                    )}
                    {result.data && (
                      <details className="mt-2">
                        <summary className="text-xs text-muted-foreground cursor-pointer hover:text-foreground">
                          Ver amostra de dados
                        </summary>
                        <pre className="mt-2 p-2 bg-muted rounded text-xs overflow-auto max-h-40">
                          {JSON.stringify(result.data, null, 2)}
                        </pre>
                      </details>
                    )}
                  </CardContent>
                </Card>
              ))}
            </div>
          )}

          {/* Schema Info */}
          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-2 text-base">
                <FileText className="h-5 w-5" />
                Expected Table Structure
              </CardTitle>
            </CardHeader>
            <CardContent>
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4 text-sm">
                <div>
                  <h4 className="font-medium mb-2">stg_docs_embedded</h4>
                  <ul className="list-disc list-inside text-muted-foreground space-y-1 text-xs">
                    <li>item_id (text) - Unique document ID</li>
                    <li>file_name (text) - File name</li>
                    <li>tipo_documento (text) - Document type</li>
                    <li>cliente_guess (text) - Inferred client</li>
                    <li>projeto_guess (text) - Inferred project</li>
                    <li>word_count (int) - Word count</li>
                  </ul>
                </div>
                <div>
                  <h4 className="font-medium mb-2">stg_chunks_embedded</h4>
                  <ul className="list-disc list-inside text-muted-foreground space-y-1 text-xs">
                    <li>id (uuid) - Unique chunk ID</li>
                    <li>item_id (text) - FK to parent doc</li>
                    <li>chunk_index (int) - Fragment order</li>
                    <li>text_chunk (text) - Fragment text</li>
                    <li>embedding (vector) - 1536d vector</li>
                    <li>metadata (jsonb) - Extra metadata</li>
                  </ul>
                </div>
              </div>
            </CardContent>
          </Card>
        </TabsContent>

        {/* ═══ TAB: Semantic Search ═══ */}
        <TabsContent value="search" className="space-y-4">
          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-2 text-base">
                <Search className="h-5 w-5" />
                Semantic Search Test
              </CardTitle>
            </CardHeader>
            <CardContent className="space-y-4">
              <div className="flex gap-2">
                <Input
                  placeholder="Enter a query to test..."
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  onKeyDown={(e) => e.key === "Enter" && runSearch()}
                />
                <Button onClick={runSearch} disabled={isSearching}>
                  {isSearching ? (
                    <Loader2 className="h-4 w-4 animate-spin" />
                  ) : (
                    <Search className="h-4 w-4" />
                  )}
                </Button>
              </div>

              {searchResults.length > 0 && (
                <div className="space-y-4">
                  <h3 className="font-medium text-sm">
                    Results ({searchResults.length})
                  </h3>
                  <Table>
                    <TableHeader>
                      <TableRow>
                        <TableHead className="w-12">#</TableHead>
                        <TableHead>Document</TableHead>
                        <TableHead className="w-24">Similarity</TableHead>
                        <TableHead className="w-24">Source</TableHead>
                        <TableHead>Preview</TableHead>
                      </TableRow>
                    </TableHeader>
                    <TableBody>
                      {searchResults.map((result: any, index) => (
                        <TableRow key={index}>
                          <TableCell className="text-xs">{index + 1}</TableCell>
                          <TableCell className="font-medium text-xs">
                            {result.item_id || result.id || "N/A"}
                          </TableCell>
                          <TableCell>
                            <Badge variant={
                              (result.similarity || result.vector_similarity || 0) > 0.7 
                                ? "default" 
                                : "secondary"
                            }>
                              {((result.similarity || result.vector_similarity || 0) * 100).toFixed(1)}%
                            </Badge>
                          </TableCell>
                          <TableCell>
                            <Badge variant="outline" className="text-[10px]">
                              {result.search_source || "vector"}
                            </Badge>
                          </TableCell>
                          <TableCell className="max-w-md truncate text-xs text-muted-foreground">
                            {(result.text_chunk || result.content || "").substring(0, 150)}...
                          </TableCell>
                        </TableRow>
                      ))}
                    </TableBody>
                  </Table>

                  <details>
                    <summary className="text-sm text-muted-foreground cursor-pointer hover:text-foreground">
                      Raw data
                    </summary>
                    <pre className="mt-2 p-4 bg-muted rounded text-xs overflow-auto max-h-96">
                      {JSON.stringify(searchResults, null, 2)}
                    </pre>
                  </details>
                </div>
              )}
            </CardContent>
          </Card>
        </TabsContent>
      </Tabs>
    </div>
  );
}
