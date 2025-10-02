import { useState, useCallback, useEffect } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import ReactFlow, {
  Node,
  Edge,
  addEdge,
  Connection,
  useNodesState,
  useEdgesState,
  Controls,
  Background,
  BackgroundVariant,
  MiniMap,
} from 'reactflow';
import 'reactflow/dist/style.css';
import Header from '@/components/Header';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { ArrowLeft, Sparkles, Save, Loader2 } from 'lucide-react';
import { supabase } from '@/integrations/supabase/client';
import { useToast } from '@/hooks/use-toast';

interface MindMapData {
  nodes: Node[];
  edges: Edge[];
}

export default function MindMap() {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const { toast } = useToast();
  const [nodes, setNodes, onNodesChange] = useNodesState([]);
  const [edges, setEdges, onEdgesChange] = useEdgesState([]);
  const [isGenerating, setIsGenerating] = useState(false);
  const [isSaving, setIsSaving] = useState(false);
  const [projectName, setProjectName] = useState('');

  useEffect(() => {
    loadProject();
    loadSavedMindMap();
  }, [id]);

  const loadProject = async () => {
    try {
      const { data, error } = await supabase
        .from('projects')
        .select('nome, descricao')
        .eq('id', id)
        .single();

      if (error) throw error;
      setProjectName(data.nome);
    } catch (error) {
      console.error('Error loading project:', error);
      toast({
        title: 'Error',
        description: 'Failed to load project',
        variant: 'destructive',
      });
    }
  };

  const loadSavedMindMap = async () => {
    try {
      const { data, error } = await supabase
        .from('documents')
        .select('content, metadata')
        .eq('project_id', id)
        .eq('document_type', 'mindmap')
        .order('created_at', { ascending: false })
        .limit(1)
        .single();

      if (error && error.code !== 'PGRST116') throw error;

      if (data && data.metadata && typeof data.metadata === 'object' && 'mindmap' in data.metadata) {
        const mindMapData = (data.metadata as any).mindmap as MindMapData;
        if (mindMapData.nodes && mindMapData.edges) {
          setNodes(mindMapData.nodes);
          setEdges(mindMapData.edges);
        }
      }
    } catch (error) {
      console.error('Error loading saved mind map:', error);
    }
  };

  const onConnect = useCallback(
    (params: Connection) => setEdges((eds) => addEdge(params, eds)),
    [setEdges]
  );

  const generateMindMap = async () => {
    setIsGenerating(true);
    try {
      const { data: projectData, error: projectError } = await supabase
        .from('project_complete_view')
        .select('*')
        .eq('project_id', id)
        .single();

      if (projectError) throw projectError;

      // For now, create a simple mind map structure based on project data
      const centerNode = {
        id: 'center',
        label: projectData.project_name || 'Project',
        type: 'center',
        position: { x: 400, y: 300 }
      };

      const mainNodes = [];
      const connections = [];
      let nodeId = 1;

      // Parse objectives if it's a JSON string
      let objectives = projectData.objectives;
      if (typeof objectives === 'string') {
        try {
          objectives = JSON.parse(objectives);
        } catch (e) {
          objectives = [];
        }
      }

      // Parse scope areas if it's a JSON string
      let scopeAreas = projectData.scope_areas;
      if (typeof scopeAreas === 'string') {
        try {
          scopeAreas = JSON.parse(scopeAreas);
        } catch (e) {
          scopeAreas = [];
        }
      }

      // Add objectives as main nodes (limit to 5)
      if (objectives && Array.isArray(objectives)) {
        objectives.slice(0, 5).forEach((obj: any, idx: number) => {
          const objId = `obj-${nodeId++}`;
          const label = obj.objetivo || obj.name || obj.title || String(obj);
          mainNodes.push({
            id: objId,
            label: label.length > 50 ? label.substring(0, 50) + '...' : label,
            type: 'main',
            position: { x: 150 + (idx * 200), y: 100 }
          });
          connections.push({ from: 'center', to: objId });
        });
      }

      // Add scope areas as sub nodes (limit to 5)
      if (scopeAreas && Array.isArray(scopeAreas)) {
        scopeAreas.slice(0, 5).forEach((area: any, idx: number) => {
          const areaId = `area-${nodeId++}`;
          const label = area.area || area.name || area.title || String(area);
          mainNodes.push({
            id: areaId,
            label: label.length > 50 ? label.substring(0, 50) + '...' : label,
            type: 'sub',
            position: { x: 150 + (idx * 200), y: 500 }
          });
          connections.push({ from: 'center', to: areaId });
        });
      }

      const mindMapData = {
        nodes: [centerNode, ...mainNodes],
        connections
      };


      const newNodes: Node[] = mindMapData.nodes.map((node: any) => ({
        id: node.id,
        data: { label: node.label },
        position: node.position || { x: Math.random() * 500, y: Math.random() * 500 },
        style: {
          background: node.type === 'center' ? '#ef4444' : node.type === 'main' ? '#6366f1' : '#8b5cf6',
          color: '#fff',
          padding: '10px 20px',
          borderRadius: '8px',
          fontSize: node.type === 'center' ? '16px' : '14px',
          fontWeight: node.type === 'center' ? 'bold' : 'normal',
        },
      }));

      const newEdges: Edge[] = mindMapData.connections?.map((conn: any, idx: number) => ({
        id: `e${idx}`,
        source: conn.from,
        target: conn.to,
        animated: true,
        style: { stroke: '#94a3b8' },
      })) || [];

      setNodes(newNodes);
      setEdges(newEdges);

      toast({
        title: 'Mind Map Generated',
        description: 'Your mind map has been created successfully',
      });
    } catch (error) {
      console.error('Error generating mind map:', error);
      toast({
        title: 'Generation Failed',
        description: 'Failed to generate mind map. Please try again.',
        variant: 'destructive',
      });
    } finally {
      setIsGenerating(false);
    }
  };

  const saveMindMap = async () => {
    setIsSaving(true);
    try {
      const mindMapData: MindMapData = {
        nodes,
        edges,
      };

      const { error } = await supabase.from('documents').insert([{
        project_id: id,
        content: `Mind Map for ${projectName}`,
        document_type: 'mindmap',
        metadata: { mindmap: mindMapData } as any,
      }]);

      if (error) throw error;

      toast({
        title: 'Mind Map Saved',
        description: 'Your mind map has been saved successfully',
      });
    } catch (error) {
      console.error('Error saving mind map:', error);
      toast({
        title: 'Save Failed',
        description: 'Failed to save mind map',
        variant: 'destructive',
      });
    } finally {
      setIsSaving(false);
    }
  };

  return (
    <div className="min-h-screen bg-background">
      <Header />
      <main className="container mx-auto px-4 py-8">
        <div className="mb-6 flex items-center justify-between">
          <div className="flex items-center gap-4">
            <Button variant="ghost" size="sm" onClick={() => navigate(`/projects/${id}`)}>
              <ArrowLeft className="h-4 w-4 mr-2" />
              Back to Project
            </Button>
            <div>
              <h1 className="text-2xl font-bold">Mind Map</h1>
              <p className="text-sm text-muted-foreground">{projectName}</p>
            </div>
          </div>
          <div className="flex gap-2">
            <Button onClick={generateMindMap} disabled={isGenerating}>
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
            <Button onClick={saveMindMap} disabled={isSaving || nodes.length === 0} variant="outline">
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

        <Card className="h-[600px]">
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
      </main>
    </div>
  );
}
