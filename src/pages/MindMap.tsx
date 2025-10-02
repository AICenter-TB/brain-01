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
import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';
import { ArrowLeft, Sparkles, Save, Loader2, MessageSquare } from 'lucide-react';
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
  const [showCustomPrompt, setShowCustomPrompt] = useState(false);
  const [customPrompt, setCustomPrompt] = useState('');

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

  const generateMindMap = async (withCustomPrompt: boolean = false) => {
    setIsGenerating(true);
    setShowCustomPrompt(false);
    try {
      const { data: projectData, error: projectError } = await supabase
        .from('project_complete_view')
        .select('*')
        .eq('project_id', id)
        .single();

      if (projectError) throw projectError;

      // Helper para criar palavras-chave curtas
      const makeKeyword = (text: string, maxLength: number = 40) => {
        if (!text) return '';
        return text.length > maxLength ? text.substring(0, maxLength) + '...' : text;
      };

      // Parser helper
      const parseJSON = (data: any) => {
        if (!data) return [];
        if (Array.isArray(data)) return data;
        if (typeof data === 'string') {
          try {
            return JSON.parse(data);
          } catch (e) {
            return [];
          }
        }
        return [];
      };

      const centerX = 500;
      const centerY = 300;
      const radius = 300;
      
      const allNodes = [];
      const allEdges = [];
      let nodeCounter = 0;

      // 1. NÓ CENTRAL - Projeto
      allNodes.push({
        id: 'center',
        data: { label: projectData.project_name || 'Projeto' },
        position: { x: centerX, y: centerY },
        style: {
          background: '#ef4444',
          color: '#fff',
          padding: '16px 32px',
          borderRadius: '12px',
          fontSize: '18px',
          fontWeight: 'bold',
          border: '3px solid #dc2626',
          minWidth: '200px',
          textAlign: 'center',
        },
      });

      // Parse data
      const objectives = parseJSON(projectData.objectives);
      const scopeAreas = parseJSON(projectData.scope_areas);
      const priorities = parseJSON(projectData.priorities);
      const stages = parseJSON(projectData.stages);
      const teamMembers = parseJSON(projectData.team_members);

      // 2. RAMOS PRINCIPAIS (6 categorias ao redor do centro)
      const mainBranches = [
        {
          id: 'objectives-branch',
          label: 'Objetivos',
          color: '#6366f1',
          hasData: objectives.length > 0
        },
        {
          id: 'scope-branch',
          label: 'Escopo',
          color: '#8b5cf6',
          hasData: scopeAreas.length > 0
        },
        {
          id: 'team-branch',
          label: 'Equipe',
          color: '#ec4899',
          hasData: teamMembers.length > 0
        },
        {
          id: 'stages-branch',
          label: 'Cronograma',
          color: '#f59e0b',
          hasData: stages.length > 0
        },
        {
          id: 'priorities-branch',
          label: 'Prioridades',
          color: '#10b981',
          hasData: priorities.length > 0
        },
        {
          id: 'deliverables-branch',
          label: 'Entregas',
          color: '#06b6d4',
          hasData: stages.length > 0
        }
      ];

      // Filter only branches with data
      const activeBranches = mainBranches.filter(b => b.hasData);
      const branchCount = Math.max(activeBranches.length, 4); // Mínimo 4 ramos
      const angleStep = (2 * Math.PI) / branchCount;

      // Create main branch nodes
      activeBranches.forEach((branch, index) => {
        const angle = index * angleStep - Math.PI / 2; // Start from top
        const x = centerX + radius * Math.cos(angle);
        const y = centerY + radius * Math.sin(angle);

        allNodes.push({
          id: branch.id,
          data: { label: branch.label },
          position: { x: x - 60, y: y - 20 },
          style: {
            background: branch.color,
            color: '#fff',
            padding: '12px 24px',
            borderRadius: '8px',
            fontSize: '14px',
            fontWeight: '600',
            minWidth: '120px',
            textAlign: 'center',
          },
        });

        allEdges.push({
          id: `e-center-${branch.id}`,
          source: 'center',
          target: branch.id,
          animated: true,
          style: { stroke: branch.color, strokeWidth: 2, strokeDasharray: '5,5' },
        });
      });

      // 3. SUB-RAMOS - Detalhes de cada categoria
      const subRadius = 150;

      // Objetivos sub-nodes
      if (objectives.length > 0) {
        const branchIndex = activeBranches.findIndex(b => b.id === 'objectives-branch');
        if (branchIndex >= 0) {
          const mainAngle = branchIndex * angleStep - Math.PI / 2;
          const mainX = centerX + radius * Math.cos(mainAngle);
          const mainY = centerY + radius * Math.sin(mainAngle);

          objectives.slice(0, 3).forEach((obj: any, idx: number) => {
            const subAngle = mainAngle - 0.4 + (idx * 0.4);
            const subX = mainX + subRadius * Math.cos(subAngle);
            const subY = mainY + subRadius * Math.sin(subAngle);
            const subId = `obj-${nodeCounter++}`;

            allNodes.push({
              id: subId,
              data: { label: makeKeyword(obj.objetivo || String(obj), 35) },
              position: { x: subX - 50, y: subY - 15 },
              style: {
                background: '#818cf8',
                color: '#fff',
                padding: '8px 16px',
                borderRadius: '6px',
                fontSize: '12px',
              },
            });

            allEdges.push({
              id: `e-${subId}`,
              source: 'objectives-branch',
              target: subId,
              style: { stroke: '#6366f1', strokeWidth: 1 },
            });
          });
        }
      }

      // Escopo sub-nodes
      if (scopeAreas.length > 0) {
        const branchIndex = activeBranches.findIndex(b => b.id === 'scope-branch');
        if (branchIndex >= 0) {
          const mainAngle = branchIndex * angleStep - Math.PI / 2;
          const mainX = centerX + radius * Math.cos(mainAngle);
          const mainY = centerY + radius * Math.sin(mainAngle);

          scopeAreas.slice(0, 3).forEach((area: any, idx: number) => {
            const subAngle = mainAngle - 0.4 + (idx * 0.4);
            const subX = mainX + subRadius * Math.cos(subAngle);
            const subY = mainY + subRadius * Math.sin(subAngle);
            const subId = `scope-${nodeCounter++}`;

            allNodes.push({
              id: subId,
              data: { label: makeKeyword(area.area || String(area), 35) },
              position: { x: subX - 50, y: subY - 15 },
              style: {
                background: '#a78bfa',
                color: '#fff',
                padding: '8px 16px',
                borderRadius: '6px',
                fontSize: '12px',
              },
            });

            allEdges.push({
              id: `e-${subId}`,
              source: 'scope-branch',
              target: subId,
              style: { stroke: '#8b5cf6', strokeWidth: 1 },
            });
          });
        }
      }

      // Equipe sub-nodes
      if (teamMembers.length > 0) {
        const branchIndex = activeBranches.findIndex(b => b.id === 'team-branch');
        if (branchIndex >= 0) {
          const mainAngle = branchIndex * angleStep - Math.PI / 2;
          const mainX = centerX + radius * Math.cos(mainAngle);
          const mainY = centerY + radius * Math.sin(mainAngle);

          teamMembers.slice(0, 3).forEach((member: any, idx: number) => {
            const subAngle = mainAngle - 0.4 + (idx * 0.4);
            const subX = mainX + subRadius * Math.cos(subAngle);
            const subY = mainY + subRadius * Math.sin(subAngle);
            const subId = `team-${nodeCounter++}`;

            allNodes.push({
              id: subId,
              data: { label: makeKeyword(member.nome || member.name || String(member), 30) },
              position: { x: subX - 50, y: subY - 15 },
              style: {
                background: '#f472b6',
                color: '#fff',
                padding: '8px 16px',
                borderRadius: '6px',
                fontSize: '12px',
              },
            });

            allEdges.push({
              id: `e-${subId}`,
              source: 'team-branch',
              target: subId,
              style: { stroke: '#ec4899', strokeWidth: 1 },
            });
          });
        }
      }

      // Cronograma sub-nodes
      if (stages.length > 0) {
        const branchIndex = activeBranches.findIndex(b => b.id === 'stages-branch');
        if (branchIndex >= 0) {
          const mainAngle = branchIndex * angleStep - Math.PI / 2;
          const mainX = centerX + radius * Math.cos(mainAngle);
          const mainY = centerY + radius * Math.sin(mainAngle);

          stages.slice(0, 3).forEach((stage: any, idx: number) => {
            const subAngle = mainAngle - 0.4 + (idx * 0.4);
            const subX = mainX + subRadius * Math.cos(subAngle);
            const subY = mainY + subRadius * Math.sin(subAngle);
            const subId = `stage-${nodeCounter++}`;

            allNodes.push({
              id: subId,
              data: { label: makeKeyword(stage.nome || stage.name || String(stage), 35) },
              position: { x: subX - 50, y: subY - 15 },
              style: {
                background: '#fbbf24',
                color: '#fff',
                padding: '8px 16px',
                borderRadius: '6px',
                fontSize: '12px',
              },
            });

            allEdges.push({
              id: `e-${subId}`,
              source: 'stages-branch',
              target: subId,
              style: { stroke: '#f59e0b', strokeWidth: 1 },
            });
          });
        }
      }

      // Prioridades sub-nodes
      if (priorities.length > 0) {
        const branchIndex = activeBranches.findIndex(b => b.id === 'priorities-branch');
        if (branchIndex >= 0) {
          const mainAngle = branchIndex * angleStep - Math.PI / 2;
          const mainX = centerX + radius * Math.cos(mainAngle);
          const mainY = centerY + radius * Math.sin(mainAngle);

          priorities.slice(0, 3).forEach((priority: any, idx: number) => {
            const subAngle = mainAngle - 0.4 + (idx * 0.4);
            const subX = mainX + subRadius * Math.cos(subAngle);
            const subY = mainY + subRadius * Math.sin(subAngle);
            const subId = `priority-${nodeCounter++}`;

            allNodes.push({
              id: subId,
              data: { label: makeKeyword(priority.prioridade || String(priority), 35) },
              position: { x: subX - 50, y: subY - 15 },
              style: {
                background: '#34d399',
                color: '#fff',
                padding: '8px 16px',
                borderRadius: '6px',
                fontSize: '12px',
              },
            });

            allEdges.push({
              id: `e-${subId}`,
              source: 'priorities-branch',
              target: subId,
              style: { stroke: '#10b981', strokeWidth: 1 },
            });
          });
        }
      }

      setNodes(allNodes);
      setEdges(allEdges);

      toast({
        title: 'Mapa Mental Gerado',
        description: 'Mapa mental criado com sucesso seguindo as melhores práticas',
      });
    } catch (error) {
      console.error('Error generating mind map:', error);
      toast({
        title: 'Falha na Geração',
        description: 'Erro ao gerar o mapa mental. Tente novamente.',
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
            <Button 
              variant="outline" 
              size="icon"
              onClick={() => setShowCustomPrompt(!showCustomPrompt)}
              className={showCustomPrompt ? 'bg-primary text-primary-foreground' : ''}
            >
              <MessageSquare className="h-4 w-4" />
            </Button>
            <Button onClick={() => generateMindMap(showCustomPrompt)} disabled={isGenerating}>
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
                  onChange={(e) => setCustomPrompt(e.target.value)}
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
