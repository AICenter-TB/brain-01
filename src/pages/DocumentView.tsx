import { useEffect, useState } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import { supabase } from '@/integrations/supabase/client';
import Header from '@/components/Header';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { ArrowLeft, Download, Calendar, User } from 'lucide-react';
import { format } from 'date-fns';
import { enUS } from 'date-fns/locale';
import { FormattedText } from '@/components/FormattedText';

interface DocumentData {
  id: string;
  title: string;
  content: string;
  document_type: string;
  created_at: string;
  agent_id: string;
  project_id: string;
  agents?: {
    name: string;
    category: string;
    color?: string;
  };
  projects?: {
    nome: string;
  };
}

export default function DocumentView() {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const [document, setDocument] = useState<DocumentData | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    loadDocument();
  }, [id]);

  const loadDocument = async () => {
    try {
      // Get document
      const { data: docData, error: docError } = await supabase
        .from('agent_documents')
        .select('*')
        .eq('id', id)
        .single();

      if (docError) throw docError;

      // Get agent info
      const { data: agentData } = await supabase
        .from('agents')
        .select('name, category, color')
        .eq('id', docData.agent_id)
        .single();

      // Get project info
      const { data: projectData } = await supabase
        .from('projects')
        .select('nome')
        .eq('id', docData.project_id)
        .single();

      setDocument({
        ...docData,
        agents: agentData || undefined,
        projects: projectData || undefined,
      });
    } catch (error) {
      console.error('Error loading document:', error);
    } finally {
      setLoading(false);
    }
  };

  const handleDownload = () => {
    if (!document) return;
    
    const blob = new Blob([document.content], { type: 'text/plain;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const link = window.document.createElement('a');
    link.href = url;
    link.download = `${document.title}.txt`;
    window.document.body.appendChild(link);
    link.click();
    window.document.body.removeChild(link);
    URL.revokeObjectURL(url);
  };

  const handleBack = () => {
    if (document?.project_id) {
      navigate(`/projects/${document.project_id}`);
    } else {
      window.close();
    }
  };

  if (loading) {
    return (
      <div className="min-h-screen bg-background">
        <Header />
        <main className="container mx-auto px-4 py-8">
          <div className="text-center py-8">
            <p className="text-muted-foreground">Loading document...</p>
          </div>
        </main>
      </div>
    );
  }

  if (!document) {
    return (
      <div className="min-h-screen bg-background">
        <Header />
        <main className="container mx-auto px-4 py-8">
          <div className="text-center py-8">
            <p className="text-muted-foreground">Document not found.</p>
            <Button onClick={handleBack} className="mt-4">
              <ArrowLeft className="h-4 w-4 mr-2" />
              Back
            </Button>
          </div>
        </main>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-background">
      <Header />
      
      <main className="container mx-auto px-4 py-8 max-w-4xl">
        {/* Header */}
        <div className="flex items-start justify-between mb-6">
          <div className="space-y-2">
            <div className="flex items-center gap-3">
              <Button 
                variant="ghost" 
                size="sm" 
                onClick={handleBack}
                className="text-muted-foreground hover:text-foreground"
              >
                <ArrowLeft className="h-4 w-4 mr-1" />
                Back
              </Button>
            </div>
            
            <h1 className="text-3xl font-bold text-foreground">
              {document.title}
            </h1>
            
            <div className="flex items-center gap-3 text-sm text-muted-foreground">
              {document.agents && (
                <div className="flex items-center gap-2">
                  <div 
                    className="w-3 h-3 rounded-full"
                    style={{ backgroundColor: document.agents.color || '#6366f1' }}
                  />
                  <span>{document.agents.name}</span>
                  <Badge variant="secondary" className="text-xs">
                    {document.agents.category}
                  </Badge>
                </div>
              )}
              <span>|</span>
              <div className="flex items-center gap-1">
                <Calendar className="h-4 w-4" />
                {format(new Date(document.created_at), "MMMM dd, yyyy 'at' HH:mm", {
                  locale: enUS
                })}
              </div>
              {document.projects && (
                <>
                  <span>|</span>
                  <div className="flex items-center gap-1">
                    <User className="h-4 w-4" />
                    {document.projects.nome}
                  </div>
                </>
              )}
            </div>
          </div>

          <Button onClick={handleDownload}>
            <Download className="h-4 w-4 mr-2" />
            Download
          </Button>
        </div>

        {/* Document Content */}
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center justify-between">
              <span>Document Content</span>
              <Badge variant="outline">{document.document_type}</Badge>
            </CardTitle>
          </CardHeader>
          <CardContent>
            <div className="prose prose-sm max-w-none dark:prose-invert">
              <FormattedText text={document.content} />
            </div>
          </CardContent>
        </Card>
      </main>
    </div>
  );
}
