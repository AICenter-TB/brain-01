import { useState, useCallback, useEffect } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import ReactFlow, { Node, Edge, addEdge, Connection, useNodesState, useEdgesState, Controls, Background, BackgroundVariant, MiniMap } from 'reactflow';
import 'reactflow/dist/style.css';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Textarea } from '@/components/ui/textarea';
import { Sparkles, Save, Loader2, MessageSquare, AlertCircle } from 'lucide-react';
import { supabase } from '@/integrations/supabase/client';
import { useToast } from '@/hooks/use-toast';
import { useProjectOwnership } from '@/hooks/useProjectOwnership';
import { Alert, AlertDescription } from '@/components/ui/alert';
import { PageBreadcrumb } from '@/components/PageBreadcrumb';
import { entityApi, isSecureModeEnabled } from '@/lib/secureClient';

interface MindMapData {
  nodes: Node[];
  edges: Edge[];
}

export default function MindMap() {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const { isReadOnly, loading: ownershipLoading } = useProjectOwnership(id);
  const { toast } = useToast();
  const [nodes, setNodes, onNodesChange] = useNodesState([]);
  const [edges, setEdges, onEdgesChange] = useEdgesState([]);
  const [isGenerating, setIsGenerating] = useState(false);
  const [isSaving, setIsSaving] = useState(false);
  const [projectName, setProjectName] = useState('');
  const [showCustomPrompt, setShowCustomPrompt] = useState(false);
  const [customPrompt, setCustomPrompt] = useState('');
  const [savedMindMaps, setSavedMindMaps] = useState<any[]>([]);
  const [selectedMindMapId, setSelectedMindMapId] = useState<string | null>(null);

  useEffect(() => {
    loadProject();
    loadSavedMindMaps();
  }, [id]);

  const loadProject = async () => {
    if (!id) return;
    
    try {
      if (isSecureModeEnabled()) {
        const { data, error } = await entityApi.projects.get(id);
        if (error) throw error;
        setProjectName(data?.nome || '');
      } else {
        const { data, error } = await supabase
          .from('projects')
          .select('nome, descricao')
          .eq('id', id)
          .single();
        if (error) throw error;
        setProjectName(data.nome);
      }
    } catch (error) {
      console.error('Error loading project:', error);
      toast({
        title: 'Error',
        description: 'Failed to load project',
        variant: 'destructive'
      });
    }
  };

  const loadSavedMindMaps = async () => {
    if (!id) return;
    
    try {
      if (isSecureModeEnabled()) {
        const { data, error } = await entityApi.mindMaps.list(id);
        if (error) throw error;
        setSavedMindMaps(data || []);
        
        // Load the most recent map automatically
        if (data && data.length > 0) {
          loadMindMapById(data[0].id);
        }
      } else {
        const { data, error } = await supabase
          .from('mind_maps')
          .select('*')
          .eq('project_id', id)
          .order('created_at', { ascending: false });
        if (error) throw error;
        setSavedMindMaps(data || []);

        // Load the most recent map automatically
        if (data && data.length > 0) {
          loadMindMapById(data[0].id);
        }
      }
    } catch (error) {
      console.error('Error loading saved mind maps:', error);
    }
  };

  const loadMindMapById = async (mindMapId: string) => {
    try {
      let mindMapData;
      
      if (isSecureModeEnabled()) {
        const { data, error } = await entityApi.mindMaps.get(mindMapId);
        if (error) throw error;
        mindMapData = data;
      } else {
        const { data, error } = await supabase
          .from('mind_maps')
          .select('*')
          .eq('id', mindMapId)
          .single();
        if (error) throw error;
        mindMapData = data;
      }
      
      if (mindMapData) {
        const nodesData = typeof mindMapData.nodes === 'string' 
          ? JSON.parse(mindMapData.nodes) 
          : mindMapData.nodes;
        const edgesData = typeof mindMapData.edges === 'string' 
          ? JSON.parse(mindMapData.edges) 
          : mindMapData.edges;
        setNodes(nodesData as Node[]);
        setEdges(edgesData as Edge[]);
        setSelectedMindMapId(mindMapId);
        setCustomPrompt(mindMapData.custom_prompt || '');
      }
    } catch (error) {
      console.error('Error loading mind map:', error);
    }
  };

  const onConnect = useCallback(
    (params: Connection) => setEdges(eds => addEdge(params, eds)), 
    [setEdges]
  );

  const generateMindMap = async (withCustomPrompt: boolean = false) => {
    setIsGenerating(true);
    setShowCustomPrompt(false);
    try {
      // Call edge function to generate mind map with AI
      const { data: mindMapData, error } = await supabase.functions.invoke('generate-mindmap', {
        body: {
          projectId: id,
          customPrompt: customPrompt || null
        }
      });

      if (error) {
        console.error('Error generating mind map:', error);
        throw error;
      }

      if (mindMapData && mindMapData.nodes && mindMapData.edges) {
        setNodes(mindMapData.nodes);
        setEdges(mindMapData.edges);
        toast({
          title: 'Mapa Mental Gerado',
          description: customPrompt 
            ? 'Mapa mental personalizado criado com sucesso' 
            : 'Mapa mental geral criado com base nos dados do projeto'
        });
      } else {
        throw new Error('Invalid mind map data received');
      }
    } catch (error) {
      console.error('Error generating mind map:', error);
      toast({
        title: 'Falha na Geração',
        description: 'Erro ao gerar o mapa mental. Tente novamente.',
        variant: 'destructive'
      });
    } finally {
      setIsGenerating(false);
    }
  };

  const saveMindMap = async () => {
    if (!id) return;
    
    setIsSaving(true);
    try {
      const title = customPrompt 
        ? `Mapa Mental - ${customPrompt.substring(0, 50)}...` 
        : `Mapa Mental Geral - ${new Date().toLocaleDateString()}`;

      let savedData;
      
      if (isSecureModeEnabled()) {
        const { data, error } = await entityApi.mindMaps.create({
          project_id: id,
          title,
          custom_prompt: customPrompt || null,
          nodes: nodes as any,
          edges: edges as any
        });
        if (error) throw error;
        savedData = data;
      } else {
        const { data, error } = await supabase
          .from('mind_maps')
          .insert([{
            project_id: id,
            title,
            custom_prompt: customPrompt || null,
            nodes: nodes as any,
            edges: edges as any
          }])
          .select()
          .single();
        if (error) throw error;
        savedData = data;
      }

      toast({
        title: 'Mapa Mental Salvo',
        description: 'Seu mapa mental foi salvo com sucesso'
      });

      // Reload saved maps list
      loadSavedMindMaps();
      if (savedData) {
        setSelectedMindMapId(savedData.id);
      }
    } catch (error) {
      console.error('Error saving mind map:', error);
      toast({
        title: 'Falha ao Salvar',
        description: 'Erro ao salvar o mapa mental',
        variant: 'destructive'
      });
    } finally {
      setIsSaving(false);
    }
  };

  return (
    <div className="min-h-full bg-background">
      <main className="container mx-auto px-4 py-8">
        <PageBreadcrumb
          items={[
            { label: "Projects", href: "/projects" },
            { label: projectName || "Project", href: `/projects/${id}` },
            { label: "Mind Map" }
          ]}
        />

        {!ownershipLoading && isReadOnly && (
          <Alert className="mb-6 border-amber-200 bg-amber-50">
            <AlertCircle className="h-4 w-4 text-amber-600" />
            <AlertDescription className="text-amber-800">
              Você está visualizando este Mind Map no modo somente leitura. Você não pode gerar, editar ou salvar alterações.
            </AlertDescription>
          </Alert>
        )}

        <div className="mb-6 flex items-center justify-between">
          <div>
            <h1 className="text-2xl font-bold">Mind Map</h1>
            <p className="text-sm text-muted-foreground">{projectName}</p>
          </div>
          <div className="flex gap-2">
            <Button 
              variant="outline" 
              size="icon" 
              onClick={() => setShowCustomPrompt(!showCustomPrompt)} 
              className={showCustomPrompt ? 'bg-primary text-primary-foreground' : ''}
              disabled={!ownershipLoading && isReadOnly}
            >
              <MessageSquare className="h-4 w-4" />
            </Button>
            <Button onClick={() => generateMindMap(showCustomPrompt)} disabled={isGenerating || (!ownershipLoading && isReadOnly)}>
              {isGenerating ? (
                <>
                  <Loader2 className="h-4 w-4 mr-2 animate-spin" />
                  Generating...
                </>
              ) : (
                <>
                  <Sparkles className="h-4 w-4 mr-2" />
                  Generate with AI
                </>
              )}
            </Button>
            <Button onClick={saveMindMap} disabled={isSaving || nodes.length === 0 || (!ownershipLoading && isReadOnly)} variant="outline">
              {isSaving ? (
                <>
                  <Loader2 className="h-4 w-4 mr-2 animate-spin" />
                  Saving...
                </>
              ) : (
                <>
                  <Save className="h-4 w-4 mr-2" />
                  Save
                </>
              )}
            </Button>
          </div>
        </div>

        {showCustomPrompt && (
          <Card className="mb-4">
            <CardContent className="pt-6">
              <div className="space-y-2">
                <label className="text-sm font-medium">
                  Instruções personalizadas para o mapa mental
                </label>
                <Textarea 
                  placeholder="Ex: Foque mais nos prazos e entregas, adicione riscos do projeto..." 
                  value={customPrompt} 
                  onChange={e => setCustomPrompt(e.target.value)} 
                  rows={3} 
                  className="resize-none" 
                />
                <p className="text-xs text-muted-foreground">
                  Digite instruções adicionais para personalizar a geração do mapa mental
                </p>
              </div>
            </CardContent>
          </Card>
        )}

        <div className="grid grid-cols-1 lg:grid-cols-4 gap-4">
          <Card className="lg:col-span-3 h-[600px]">
            <CardContent className="p-0 h-full">
              <ReactFlow 
                nodes={nodes} 
                edges={edges} 
                onNodesChange={onNodesChange} 
                onEdgesChange={onEdgesChange} 
                onConnect={onConnect} 
                fitView
              >
                <Controls />
                <MiniMap />
                <Background variant={BackgroundVariant.Dots} gap={12} size={1} />
              </ReactFlow>
            </CardContent>
          </Card>

          <Card className="h-[600px] overflow-hidden">
            <CardHeader>
              <CardTitle className="text-sm">Mapas Salvos</CardTitle>
            </CardHeader>
            <CardContent className="p-0">
              <div className="overflow-y-auto h-[520px] px-4 pb-4">
                {savedMindMaps.length === 0 ? (
                  <p className="text-sm text-muted-foreground text-center py-4">
                    Nenhum mapa salvo ainda
                  </p>
                ) : (
                  <div className="space-y-2">
                    {savedMindMaps.map(map => (
                      <button 
                        key={map.id} 
                        onClick={() => loadMindMapById(map.id)} 
                        className={`w-full text-left p-3 rounded-lg border transition-colors ${
                          selectedMindMapId === map.id 
                            ? 'bg-primary text-primary-foreground border-primary' 
                            : 'bg-card hover:bg-accent border-border'
                        }`}
                      >
                        <p className="text-sm font-medium line-clamp-2">
                          {map.title}
                        </p>
                        <p className="text-xs mt-1 opacity-70">
                          {new Date(map.created_at).toLocaleDateString('pt-BR')}
                        </p>
                      </button>
                    ))}
                  </div>
                )}
              </div>
            </CardContent>
          </Card>
        </div>
      </main>
    </div>
  );
}
