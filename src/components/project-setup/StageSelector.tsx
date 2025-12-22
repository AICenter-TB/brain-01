import { useState, useEffect, useRef } from "react";
import { useQuery } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { CheckCircle2, Circle, Clock, Users, Package, CheckSquare } from "lucide-react";
import { useToast } from "@/hooks/use-toast";
interface StageCategory {
  id: string;
  name: string;
  description: string | null;
  color: string | null;
  icon: string | null;
}

interface Stage {
  id: string;
  name: string;
  description: string | null;
  category_id: string | null;
  order_index: number;
  estimated_duration: string | null;
  required_agents: string[];
  deliverables: string[] | null;
  status: string;
  stage_categories?: {
    name: string;
    color: string;
  };
}

interface StageSelectorProps {
  onStagesChange: (stages: Stage[]) => void;
  selectedStages?: Stage[];
}

export function StageSelector({ onStagesChange, selectedStages = [] }: StageSelectorProps) {
  const [selectedCategoryId, setSelectedCategoryId] = useState<string | null>(null);
  const [internalSelectedStages, setInternalSelectedStages] = useState<Stage[]>(selectedStages);
  const { toast } = useToast();
  const stagesSectionRef = useRef<HTMLDivElement>(null);

  const { data: categories, isLoading: categoriesLoading } = useQuery({
    queryKey: ['stage-categories'],
    queryFn: async () => {
      const { data, error } = await supabase
        .from('stage_categories')
        .select('*')
        .order('name');
      
      if (error) throw error;
      return data as StageCategory[];
    }
  });

  const { data: stages, isLoading: stagesLoading } = useQuery({
    queryKey: ['stages', selectedCategoryId],
    queryFn: async () => {
      let query = supabase
        .from('stages')
        .select(`
          *,
          stage_categories (
            name,
            color
          )
        `)
        .eq('status', 'active')
        .not('agent_id', 'is', null)
        .order('order_index');

      if (selectedCategoryId) {
        query = query.eq('category_id', selectedCategoryId);
      }
      
      const { data, error } = await query;
      
      if (error) throw error;
      return data as Stage[];
    },
    enabled: !!selectedCategoryId
  });

  useEffect(() => {
    onStagesChange(internalSelectedStages);
  }, [internalSelectedStages, onStagesChange]);

  const handleCategorySelect = (categoryId: string) => {
    setSelectedCategoryId(categoryId);
    // Scroll to stages section after a short delay for the content to render
    setTimeout(() => {
      stagesSectionRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }, 100);
  };

  const handleStageToggle = (stage: Stage) => {
    const isSelected = internalSelectedStages.some(s => s.id === stage.id);
    
    if (isSelected) {
      const newSelection = internalSelectedStages.filter(s => s.id !== stage.id);
      setInternalSelectedStages(newSelection);
      toast({
        title: "Stage removed",
        description: `${stage.name} was removed from project`,
      });
    } else {
      const newSelection = [...internalSelectedStages, stage];
      setInternalSelectedStages(newSelection);
      toast({
        title: "Stage added",
        description: `${stage.name} was added to project`,
      });
    }
  };

  const handleSelectAllStages = () => {
    if (!stages || stages.length === 0) return;
    
    // Check if all stages from current category are already selected
    const allSelected = stages.every(stage => isStageSelected(stage.id));
    
    if (allSelected) {
      // Deselect all stages from current category
      const newSelection = internalSelectedStages.filter(
        selected => !stages.some(stage => stage.id === selected.id)
      );
      setInternalSelectedStages(newSelection);
      toast({
        title: "Stages removed",
        description: `All stages from this category were removed`,
      });
    } else {
      // Add all stages that are not yet selected
      const stagesToAdd = stages.filter(stage => !isStageSelected(stage.id));
      const newSelection = [...internalSelectedStages, ...stagesToAdd];
      setInternalSelectedStages(newSelection);
      toast({
        title: "Stages added",
        description: `${stagesToAdd.length} stages were added to project`,
      });
    }
  };

  const isStageSelected = (stageId: string) => {
    return internalSelectedStages.some(s => s.id === stageId);
  };

  if (categoriesLoading) {
    return <div>Loading categories...</div>;
  }

  return (
    <div className="space-y-6">
      {/* Category Selection */}
      <div>
        <h3 className="text-lg font-semibold text-foreground mb-4">
          Select Stage Category
        </h3>
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {categories?.map((category) => (
            <Card 
              key={category.id}
              className={`cursor-pointer transition-all hover:shadow-md ${
                selectedCategoryId === category.id 
                  ? 'ring-2 ring-primary border-primary' 
                  : 'border-border'
              }`}
              onClick={() => handleCategorySelect(category.id)}
            >
              <CardHeader className="pb-3">
                <div className="flex items-center gap-3">
                  <div 
                    className="w-10 h-10 rounded-full flex items-center justify-center flex-shrink-0"
                    style={{ backgroundColor: category.color || '#6366f1' }}
                  >
                    <span className="text-white font-medium text-sm">
                      {category.name.charAt(0).toUpperCase()}
                    </span>
                  </div>
                  <div className="flex-1 min-w-0">
                    <CardTitle className="text-base">{category.name}</CardTitle>
                    {category.description && (
                      <p className="text-sm text-muted-foreground mt-1">
                        {category.description}
                      </p>
                    )}
                  </div>
                </div>
              </CardHeader>
            </Card>
          ))}
        </div>
      </div>

      {/* Stages Selection */}
      {selectedCategoryId && (
        <div ref={stagesSectionRef}>
          <div className="flex items-center justify-between mb-4">
            <h3 className="text-lg font-semibold text-foreground">
              Select Stages
            </h3>
            {stages && stages.length > 0 && (
              <Button
                variant="outline"
                size="sm"
                onClick={handleSelectAllStages}
                className="gap-2"
              >
                <CheckSquare className="w-4 h-4" />
                {stages.every(stage => isStageSelected(stage.id)) 
                  ? "Deselect All" 
                  : "Select All Stages"}
              </Button>
            )}
          </div>
          
          {stagesLoading ? (
            <div>Loading stages...</div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {stages?.map((stage) => {
                const isSelected = isStageSelected(stage.id);
                
                return (
                  <Card 
                    key={stage.id}
                    className={`cursor-pointer transition-all hover:shadow-md ${
                      isSelected 
                        ? 'ring-2 ring-primary border-primary bg-primary/5' 
                        : 'border-border'
                    }`}
                    onClick={() => handleStageToggle(stage)}
                  >
                    <CardContent className="p-4">
                      <div className="flex items-start justify-between">
                        <div className="flex-1">
                          <div className="flex items-center gap-3 mb-2">
                            {isSelected ? (
                              <CheckCircle2 className="w-5 h-5 text-primary" />
                            ) : (
                              <Circle className="w-5 h-5 text-muted-foreground" />
                            )}
                            <h4 className="font-semibold">{stage.name}</h4>
                            <Badge className="text-xs">#{stage.order_index}</Badge>
                            {stage.stage_categories && (
                              <Badge 
                                variant="secondary"
                                style={{ backgroundColor: stage.stage_categories.color }}
                                className="text-white"
                              >
                                {stage.stage_categories.name}
                              </Badge>
                            )}
                          </div>
                          
                          {stage.description && (
                            <p className="text-sm text-muted-foreground mb-3 ml-8">
                              {stage.description}
                            </p>
                          )}
                          
                          <div className="flex flex-wrap gap-4 ml-8 text-xs text-muted-foreground">
                            {stage.estimated_duration && (
                              <div className="flex items-center gap-1">
                                <Clock className="w-3 h-3" />
                                {stage.estimated_duration}
                              </div>
                            )}
                            
                            {stage.required_agents && stage.required_agents.length > 0 && (
                              <div className="flex items-center gap-1">
                                <Users className="w-3 h-3" />
                                {stage.required_agents.length} agents
                              </div>
                            )}
                            
                            {stage.deliverables && stage.deliverables.length > 0 && (
                              <div className="flex items-center gap-1">
                                <Package className="w-3 h-3" />
                                {stage.deliverables.length} deliverables
                              </div>
                            )}
                          </div>
                        </div>
                        
                        <Button
                          variant={isSelected ? "default" : "outline"}
                          size="sm"
                          onClick={(e) => {
                            e.stopPropagation();
                            handleStageToggle(stage);
                          }}
                        >
                          {isSelected ? "Selected" : "Select"}
                        </Button>
                      </div>
                    </CardContent>
                  </Card>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* Selected Stages Summary */}
      {internalSelectedStages.length > 0 && (
        <div className="bg-primary/10 border border-primary/20 rounded-lg p-4">
          <h4 className="font-semibold text-foreground mb-2">
            Selected Stages ({internalSelectedStages.length})
          </h4>
          <div className="flex flex-wrap gap-2">
            {internalSelectedStages.map((stage) => (
              <Badge key={stage.id} variant="secondary">
                {stage.name}
              </Badge>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}