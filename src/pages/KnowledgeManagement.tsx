import { useState, useMemo } from "react";
import { useQuery } from "@tanstack/react-query";
import { useNavigate } from "react-router-dom";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Button } from "@/components/ui/button";
import { Search, FileText, Database, TrendingUp, Download, Sparkles } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { Skeleton } from "@/components/ui/skeleton";
import { useToast } from "@/hooks/use-toast";
import jsPDF from "jspdf";
import { SemanticSearch } from "@/components/SemanticSearch";

export default function KnowledgeManagement() {
  const [searchTerm, setSearchTerm] = useState("");
  const { toast } = useToast();
  const navigate = useNavigate();

  const exportToPDF = (title: string, content: string, metadata?: any) => {
    try {
      const doc = new jsPDF();
      const pageWidth = doc.internal.pageSize.getWidth();
      const pageHeight = doc.internal.pageSize.getHeight();
      const margin = 20;
      const maxWidth = pageWidth - 2 * margin;
      let yPosition = margin;

      // Title
      doc.setFontSize(18);
      doc.setFont("helvetica", "bold");
      const titleLines = doc.splitTextToSize(title, maxWidth);
      doc.text(titleLines, margin, yPosition);
      yPosition += titleLines.length * 10 + 10;

      // Metadata
      if (metadata) {
        doc.setFontSize(10);
        doc.setFont("helvetica", "normal");
        if (metadata.project) {
          doc.text(`Project: ${metadata.project}`, margin, yPosition);
          yPosition += 7;
        }
        if (metadata.client) {
          doc.text(`Client: ${metadata.client}`, margin, yPosition);
          yPosition += 7;
        }
        if (metadata.date) {
          doc.text(`Date: ${metadata.date}`, margin, yPosition);
          yPosition += 7;
        }
        if (metadata.type) {
          doc.text(`Type: ${metadata.type}`, margin, yPosition);
          yPosition += 7;
        }
        yPosition += 10;
      }

      // Content
      doc.setFontSize(11);
      doc.setFont("helvetica", "normal");
      const contentLines = doc.splitTextToSize(content, maxWidth);
      
      contentLines.forEach((line: string) => {
        if (yPosition > pageHeight - margin) {
          doc.addPage();
          yPosition = margin;
        }
        doc.text(line, margin, yPosition);
        yPosition += 7;
      });

      doc.save(`${title.replace(/[^a-z0-9]/gi, '_').toLowerCase()}.pdf`);
      
      toast({
        title: "PDF Exported",
        description: "Document has been exported successfully",
      });
    } catch (error) {
      console.error("Error exporting PDF:", error);
      toast({
        title: "Export Failed",
        description: "There was an error exporting the document",
        variant: "destructive",
      });
    }
  };

  // Fetch all projects
  const { data: projects, isLoading: loadingProjects } = useQuery({
    queryKey: ['knowledge-projects'],
    queryFn: async () => {
      const { data, error } = await supabase
        .from('projects')
        .select('*')
        .order('created_at', { ascending: false });
      if (error) throw error;
      return data;
    }
  });

  // Fetch all documents
  const { data: documents, isLoading: loadingDocuments } = useQuery({
    queryKey: ['knowledge-documents'],
    queryFn: async () => {
      const { data, error } = await supabase
        .from('documents')
        .select(`
          *,
          projects!inner(nome, cliente)
        `)
        .order('created_at', { ascending: false });
      if (error) throw error;
      return data;
    }
  });

  // Fetch all agent documents
  const { data: agentDocuments, isLoading: loadingAgentDocs } = useQuery({
    queryKey: ['knowledge-agent-documents'],
    queryFn: async () => {
      const { data, error } = await supabase
        .from('agent_documents')
        .select('*')
        .order('created_at', { ascending: false });
      if (error) throw error;
      return data;
    }
  });

  const isLoading = loadingProjects || loadingDocuments || loadingAgentDocs;

  // Filter documents based on search
  const filteredDocuments = useMemo(() => {
    if (!documents) return [];
    
    return documents.filter(doc => {
      const searchLower = searchTerm.toLowerCase();
      const projectName = doc.projects?.nome?.toLowerCase() || '';
      const projectClient = doc.projects?.cliente?.toLowerCase() || '';
      const content = doc.content?.toLowerCase() || '';
      
      return projectName.includes(searchLower) || 
             projectClient.includes(searchLower) || 
             content.includes(searchLower);
    });
  }, [documents, searchTerm]);

  // Filter agent documents based on search
  const filteredAgentDocs = useMemo(() => {
    if (!agentDocuments) return [];
    
    return agentDocuments.filter(doc => {
      const searchLower = searchTerm.toLowerCase();
      const title = doc.title?.toLowerCase() || '';
      const content = doc.content?.toLowerCase() || '';
      
      return title.includes(searchLower) || content.includes(searchLower);
    });
  }, [agentDocuments, searchTerm]);

  // Calculate analytics
  const analytics = useMemo(() => {
    const totalDocs = (documents?.length || 0) + (agentDocuments?.length || 0);
    const projectsWithDocs = new Set([
      ...(documents?.map(d => d.project_id) || []),
      ...(agentDocuments?.map(d => d.project_id) || [])
    ]).size;

    // Documents by project with project ID
    const docsByProject: { [key: string]: { count: number; projectId: string | null } } = {};
    documents?.forEach(doc => {
      const projectName = doc.projects?.nome || 'Unknown';
      if (!docsByProject[projectName]) {
        docsByProject[projectName] = { count: 0, projectId: doc.project_id };
      }
      docsByProject[projectName].count += 1;
    });
    agentDocuments?.forEach(doc => {
      const project = projects?.find(p => p.id === doc.project_id);
      const projectName = project?.nome || 'Unknown';
      if (!docsByProject[projectName]) {
        docsByProject[projectName] = { count: 0, projectId: doc.project_id };
      }
      docsByProject[projectName].count += 1;
    });

    return {
      totalDocuments: totalDocs,
      projectsWithDocs,
      projectDocuments: documents?.length || 0,
      agentDocuments: agentDocuments?.length || 0,
      docsByProject
    };
  }, [documents, agentDocuments, projects]);

  return (
    <div className="min-h-full bg-background">
      
      <main className="container mx-auto px-4 py-8 space-y-8">
        {/* Header Section */}
        <div className="space-y-4">
          <h1 className="text-4xl font-bold text-foreground">Knowledge Management</h1>
          <p className="text-xl text-muted-foreground">
            Access and manage your complete knowledge base across all projects
          </p>
        </div>

        {/* Analytics Cards */}
        <div className="grid gap-6 sm:grid-cols-2 lg:grid-cols-4">
          <Card className="border-l-4 border-l-violet-500">
            <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
              <CardTitle className="text-sm font-medium">Total Documents</CardTitle>
              <Database className="h-5 w-5 text-muted-foreground" />
            </CardHeader>
            <CardContent>
              {isLoading ? (
                <Skeleton className="h-8 w-16" />
              ) : (
                <>
                  <div className="text-2xl font-bold">{analytics.totalDocuments}</div>
                  <p className="text-xs text-muted-foreground">
                    Across all projects
                  </p>
                </>
              )}
            </CardContent>
          </Card>

          <Card className="border-l-4 border-l-fuchsia-500">
            <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
              <CardTitle className="text-sm font-medium">Total Documents</CardTitle>
              <TrendingUp className="h-5 w-5 text-muted-foreground" />
            </CardHeader>
            <CardContent>
              {isLoading ? (
                <Skeleton className="h-8 w-16" />
              ) : (
                <>
                  <div className="text-2xl font-bold">{analytics.projectsWithDocs}</div>
                  <p className="text-xs text-muted-foreground">
                    With documentation
                  </p>
                </>
              )}
            </CardContent>
          </Card>

          <Card className="border-l-4 border-l-cyan-500">
            <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
              <CardTitle className="text-sm font-medium">Project Docs</CardTitle>
               <FileText className="h-5 w-5 text-muted-foreground" />
            </CardHeader>
            <CardContent>
              {isLoading ? (
                <Skeleton className="h-8 w-16" />
              ) : (
                <>
                  <div className="text-2xl font-bold">{analytics.projectDocuments}</div>
                  <p className="text-xs text-muted-foreground">
                    Project documents
                  </p>
                </>
              )}
            </CardContent>
          </Card>

          <Card className="border-l-4 border-l-rose-500">
            <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
              <CardTitle className="text-sm font-medium">Agent Docs</CardTitle>
              <FileText className="h-5 w-5 text-muted-foreground" />
            </CardHeader>
            <CardContent>
              {isLoading ? (
                <Skeleton className="h-8 w-16" />
              ) : (
                <>
                  <div className="text-2xl font-bold">{analytics.agentDocuments}</div>
                  <p className="text-xs text-muted-foreground">
                    AI-generated docs
                  </p>
                </>
              )}
            </CardContent>
          </Card>
        </div>

        {/* Search Bar */}
        <div className="flex gap-2">
          <div className="relative flex-1">
            <Search className="absolute left-3 top-1/2 transform -translate-y-1/2 h-5 w-5 text-muted-foreground" />
            <Input
              placeholder="Search across all knowledge base..."
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              className="pl-10 bg-background"
            />
          </div>
          <Button className="bg-primary text-primary-foreground hover:bg-primary/90">
            <Search className="h-5 w-5" />
          </Button>
        </div>

        {/* Content Tabs */}
        <Tabs defaultValue="by-project" className="space-y-6">
          <TabsList>
            <TabsTrigger value="by-project" className="hover:bg-primary/10 data-[state=active]:bg-primary data-[state=active]:text-primary-foreground">By Project</TabsTrigger>
            <TabsTrigger value="project-docs" className="hover:bg-primary/10 data-[state=active]:bg-primary data-[state=active]:text-primary-foreground">Project Documents</TabsTrigger>
            <TabsTrigger value="agent-docs" className="hover:bg-primary/10 data-[state=active]:bg-primary data-[state=active]:text-primary-foreground">Agent Documents</TabsTrigger>
            <TabsTrigger value="semantic-search" className="hover:bg-primary/10 data-[state=active]:bg-primary data-[state=active]:text-primary-foreground">
              <Sparkles className="h-5 w-5 mr-2" />
              Semantic Search
            </TabsTrigger>
          </TabsList>

          <TabsContent value="semantic-search">
            <SemanticSearch onResultSelect={(result) => {
              toast({
                title: "Document Selected",
                description: `Viewing: ${result.metadata?.title || 'Document'}`,
              });
            }} />
          </TabsContent>

          <TabsContent value="by-project" className="space-y-6">
            {isLoading ? (
              <div className="space-y-4">
                {[1, 2, 3].map((i) => (
                  <Skeleton key={i} className="h-32 w-full" />
                ))}
              </div>
            ) : (
              <div className="grid gap-6">
                {Object.entries(analytics.docsByProject).map(([projectName, data]) => (
                  <Card 
                    key={projectName} 
                    className="cursor-pointer hover:border-primary/50 hover:shadow-md transition-all"
                    onClick={() => data.projectId && navigate(`/projects/${data.projectId}`)}
                  >
                    <CardHeader>
                      <CardTitle className="flex items-center justify-between">
                        <span>{projectName}</span>
                        <Badge className="bg-primary text-primary-foreground hover:bg-primary/90">{data.count} documents</Badge>
                      </CardTitle>
                    </CardHeader>
                    <CardContent>
                      <div className="space-y-2">
                        <p className="text-sm text-muted-foreground">
                          Total of {data.count} documents in this project
                        </p>
                      </div>
                    </CardContent>
                  </Card>
                ))}
              </div>
            )}
          </TabsContent>

          <TabsContent value="project-docs" className="space-y-6">
            {isLoading ? (
              <div className="space-y-4">
                {[1, 2, 3, 4].map((i) => (
                  <Skeleton key={i} className="h-24 w-full" />
                ))}
              </div>
            ) : filteredDocuments.length > 0 ? (
              <div className="space-y-4">
                {filteredDocuments.map((doc) => (
                  <Card key={doc.id}>
                    <CardHeader>
                      <CardTitle className="text-lg flex items-start justify-between">
                        <div className="flex items-center gap-2">
                          <FileText className="h-5 w-5" />
                          <span>{doc.projects?.nome || 'Unknown Project'}</span>
                        </div>
                        <div className="flex items-center gap-2">
                          <Badge variant="outline">{doc.document_type}</Badge>
                          <Button
                            size="sm"
                            variant="ghost"
                            onClick={() => exportToPDF(
                              doc.projects?.nome || 'Document',
                              doc.content,
                              {
                                project: doc.projects?.nome,
                                client: doc.projects?.cliente,
                                date: new Date(doc.created_at).toLocaleDateString(),
                                type: doc.document_type
                              }
                            )}
                          >
                            <Download className="h-5 w-5" />
                          </Button>
                        </div>
                      </CardTitle>
                      <CardDescription>
                        Client: {doc.projects?.cliente || 'N/A'} • 
                        Created: {new Date(doc.created_at).toLocaleDateString()}
                      </CardDescription>
                    </CardHeader>
                    <CardContent>
                      <p className="text-sm text-muted-foreground line-clamp-2">
                        {doc.content}
                      </p>
                    </CardContent>
                  </Card>
                ))}
              </div>
            ) : (
              <Card>
                <CardContent className="flex flex-col items-center justify-center py-12">
                  <FileText className="h-12 w-12 text-muted-foreground mb-4" />
                  <p className="text-muted-foreground">No project documents found</p>
                </CardContent>
              </Card>
            )}
          </TabsContent>

          <TabsContent value="agent-docs" className="space-y-6">
            {isLoading ? (
              <div className="space-y-4">
                {[1, 2, 3, 4].map((i) => (
                  <Skeleton key={i} className="h-24 w-full" />
                ))}
              </div>
            ) : filteredAgentDocs.length > 0 ? (
              <div className="space-y-4">
                {filteredAgentDocs.map((doc) => {
                  const project = projects?.find(p => p.id === doc.project_id);
                  return (
                    <Card key={doc.id}>
                      <CardHeader>
                        <CardTitle className="text-lg flex items-start justify-between">
                          <div className="space-y-1">
                            <div className="flex items-center gap-2">
                              <FileText className="h-5 w-5" />
                              <span>{doc.title}</span>
                            </div>
                            <div className="text-sm font-normal text-muted-foreground">
                              {project?.nome || 'Unknown Project'}
                            </div>
                          </div>
                          <div className="flex items-center gap-2">
                            <Badge variant="outline">{doc.document_type}</Badge>
                            <Badge variant="secondary">Agent</Badge>
                            <Button
                              size="sm"
                              variant="ghost"
                              onClick={() => exportToPDF(
                                doc.title,
                                doc.content,
                                {
                                  project: project?.nome,
                                  client: project?.cliente,
                                  date: new Date(doc.created_at).toLocaleDateString(),
                                  type: doc.document_type,
                                  status: doc.status
                                }
                              )}
                            >
                              <Download className="h-5 w-5" />
                            </Button>
                          </div>
                        </CardTitle>
                        <CardDescription>
                          Client: {project?.cliente || 'N/A'} • 
                          Created: {new Date(doc.created_at).toLocaleDateString()} •
                          Status: {doc.status}
                        </CardDescription>
                      </CardHeader>
                      <CardContent>
                        <p className="text-sm text-muted-foreground line-clamp-3">
                          {doc.content}
                        </p>
                      </CardContent>
                    </Card>
                  );
                })}
              </div>
            ) : (
              <Card>
                <CardContent className="flex flex-col items-center justify-center py-12">
                  <FileText className="h-12 w-12 text-muted-foreground mb-4" />
                  <p className="text-muted-foreground">No agent documents found</p>
                </CardContent>
              </Card>
            )}
          </TabsContent>
        </Tabs>
      </main>
    </div>
  );
}
