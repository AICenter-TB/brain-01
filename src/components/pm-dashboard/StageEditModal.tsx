import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { useState, useEffect } from "react";
import { supabase } from "@/integrations/supabase/client";
import { toast } from "sonner";
import { useQueryClient, useQuery } from "@tanstack/react-query";
import { Pencil, Trash2, Plus, ArrowLeft, CheckCircle2, Circle, Clock, Users, Package, Loader2, CheckSquare } from "lucide-react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { ScrollArea } from "@/components/ui/scroll-area";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";

interface StageCategory {
  id: string;
  name: string;
  description: string | null;
  color: string | null;
  icon: string | null;
}

interface AvailableStage {
  id: string;
  name: string;
  description: string | null;
  category_id: string | null;
  order_index: number;
  estimated_duration: string | null;
  required_agents: string[];
  deliverables: string[] | null;
  status: string;
  agent_id: string | null;
  stage_categories?: {
    name: string;
    color: string;
  };
}

interface StageEditModalProps {
  open: boolean;
  onClose: () => void;
  stage: {
    id: string;
    nome: string;
    descricao?: string | null;
    status?: string | null;
    inicio: string;
    fim_previsto: string;
    responsavel_email?: string | null;
  } | null;
  projectId: string;
}

type ModalStep = 'actions' | 'selectCategory' | 'selectStages';

export function StageEditModal({ open, onClose, stage, projectId }: StageEditModalProps) {
  const queryClient = useQueryClient();
  
  const [currentStep, setCurrentStep] = useState<ModalStep>('actions');
  const [selectedCategoryId, setSelectedCategoryId] = useState<string | null>(null);
  const [selectedStages, setSelectedStages] = useState<AvailableStage[]>([]);
  const [isSaving, setIsSaving] = useState(false);
  const [showDeleteConfirm, setShowDeleteConfirm] = useState(false);
  const [isDeleting, setIsDeleting] = useState(false);

  // Fetch stage categories
  const { data: categories, isLoading: categoriesLoading } = useQuery({
    queryKey: ['stage-categories'],
    queryFn: async () => {
      const { data, error } = await supabase
        .from('stage_categories')
        .select('*')
        .order('name');
      
      if (error) throw error;
      return data as StageCategory[];
    },
    enabled: open && currentStep === 'selectCategory'
  });

  // Fetch available stages for selected category
  const { data: availableStages, isLoading: stagesLoading } = useQuery({
    queryKey: ['available-stages', selectedCategoryId],
    queryFn: async () => {
      const { data, error } = await supabase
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
        .eq('category_id', selectedCategoryId)
        .order('order_index');
      
      if (error) throw error;
      return data as AvailableStage[];
    },
    enabled: open && currentStep === 'selectStages' && !!selectedCategoryId
  });

  // Reset state when modal opens/closes
  useEffect(() => {
    if (open) {
      setCurrentStep('actions');
      setSelectedCategoryId(null);
      setSelectedStages([]);
    }
  }, [open]);

  const handleDeleteStage = async () => {
    if (!stage?.id) return;
    
    setIsDeleting(true);
    try {
      const { error } = await supabase
        .from('project_stages')
        .delete()
        .eq('id', stage.id);

      if (error) throw error;

      toast.success('Stage deleted successfully');
      queryClient.invalidateQueries({ queryKey: ['project-details', projectId] });
      queryClient.invalidateQueries({ queryKey: ['projects'] });
      setShowDeleteConfirm(false);
      onClose();
    } catch (error) {
      console.error('Error deleting stage:', error);
      toast.error('Failed to delete stage');
    } finally {
      setIsDeleting(false);
    }
  };

  const handleCategorySelect = (categoryId: string) => {
    setSelectedCategoryId(categoryId);
    setCurrentStep('selectStages');
  };

  const handleStageToggle = (stageData: AvailableStage) => {
    const isSelected = selectedStages.some(s => s.id === stageData.id);
    
    if (isSelected) {
      setSelectedStages(prev => prev.filter(s => s.id !== stageData.id));
    } else {
      setSelectedStages(prev => [...prev, stageData]);
    }
  };

  const handleSelectAllStages = () => {
    if (!availableStages || availableStages.length === 0) return;
    
    const allSelected = availableStages.every(s => selectedStages.some(sel => sel.id === s.id));
    
    if (allSelected) {
      // Remove all stages from current category
      setSelectedStages(prev => prev.filter(
        selected => !availableStages.some(s => s.id === selected.id)
      ));
    } else {
      // Add all stages that aren't selected yet
      const stagesToAdd = availableStages.filter(s => !selectedStages.some(sel => sel.id === s.id));
      setSelectedStages(prev => [...prev, ...stagesToAdd]);
    }
  };

  const isStageSelected = (stageId: string) => {
    return selectedStages.some(s => s.id === stageId);
  };

  const handleSaveChanges = async () => {
    if (selectedStages.length === 0) {
      toast.error('Please select at least one stage');
      return;
    }

    setIsSaving(true);
    try {
      // Get the current max order for the project
      const { data: existingStages } = await supabase
        .from('project_stages')
        .select('ordem')
        .eq('project_id', projectId)
        .order('ordem', { ascending: false })
        .limit(1);

      let nextOrder = (existingStages?.[0]?.ordem ?? 0) + 1;

      // Create new project stages from selected stages
      const today = new Date().toISOString().split('T')[0];
      const nextWeek = new Date(Date.now() + 7 * 24 * 60 * 60 * 1000).toISOString().split('T')[0];

      const newStages = selectedStages.map((s, index) => ({
        project_id: projectId,
        nome: s.name,
        descricao: s.description,
        inicio: today,
        fim_previsto: nextWeek,
        ordem: nextOrder + index,
        status: 'not_started' as const,
        agentes_ia: s.agent_id ? [s.agent_id] : []
      }));

      const { error } = await supabase
        .from('project_stages')
        .insert(newStages);

      if (error) throw error;

      toast.success(`${selectedStages.length} stage(s) added successfully`);
      queryClient.invalidateQueries({ queryKey: ['project-details', projectId] });
      queryClient.invalidateQueries({ queryKey: ['projects'] });
      onClose();
    } catch (error) {
      console.error('Error adding stages:', error);
      toast.error('Failed to add stages');
    } finally {
      setIsSaving(false);
    }
  };

  const handleBack = () => {
    if (currentStep === 'selectStages') {
      setCurrentStep('selectCategory');
      setSelectedCategoryId(null);
    } else if (currentStep === 'selectCategory') {
      setCurrentStep('actions');
    }
  };

  if (!stage) return null;

  const renderActionsStep = () => (
    <div className="space-y-4 py-4">
      <p className="text-sm text-muted-foreground">
        Choose an action for "{stage.nome}"
      </p>
      
      <div className="flex gap-3">
        <Button
          variant="destructive"
          className="gap-2"
          onClick={() => setShowDeleteConfirm(true)}
        >
          <Trash2 className="h-4 w-4" />
          Delete stage
        </Button>
        
        <Button
          className="gap-2"
          onClick={() => setCurrentStep('selectCategory')}
        >
          <Plus className="h-4 w-4" />
          Add new stage
        </Button>
      </div>
    </div>
  );

  const renderCategoryStep = () => (
    <div className="space-y-4 py-4">
      <Button
        variant="ghost"
        size="sm"
        className="gap-2 -ml-2"
        onClick={handleBack}
      >
        <ArrowLeft className="h-4 w-4" />
        Back
      </Button>

      <div>
        <h3 className="text-base font-semibold text-foreground mb-4">
          Select Stage Category
        </h3>
        
        {categoriesLoading ? (
          <div className="flex items-center justify-center py-8">
            <Loader2 className="h-6 w-6 animate-spin text-primary" />
          </div>
        ) : (
          <ScrollArea className="h-[400px] pr-4">
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {categories?.map((category) => (
                <Card 
                  key={category.id}
                  className="cursor-pointer transition-all hover:shadow-md hover:border-primary"
                  onClick={() => handleCategorySelect(category.id)}
                >
                  <CardHeader className="pb-3">
                    <div className="flex items-start gap-3">
                      <div 
                        className="w-10 h-10 rounded-full flex items-center justify-center flex-shrink-0"
                        style={{ backgroundColor: category.color || 'hsl(var(--primary))' }}
                      >
                        <span className="text-white font-medium text-sm">
                          {category.name.charAt(0).toUpperCase()}
                        </span>
                      </div>
                      <div className="flex-1 min-w-0">
                        <CardTitle className="text-base">{category.name}</CardTitle>
                        {category.description && (
                          <p className="text-sm text-muted-foreground mt-1 line-clamp-3">
                            {category.description}
                          </p>
                        )}
                      </div>
                    </div>
                  </CardHeader>
                </Card>
              ))}
            </div>
          </ScrollArea>
        )}
      </div>
    </div>
  );

  const renderStagesStep = () => {
    const allSelected = availableStages?.every(s => isStageSelected(s.id)) ?? false;
    
    return (
      <div className="space-y-4 py-4">
        <Button
          variant="ghost"
          size="sm"
          className="gap-2 -ml-2"
          onClick={handleBack}
        >
          <ArrowLeft className="h-4 w-4" />
          Back
        </Button>

        <div className="flex items-center justify-between">
          <h3 className="text-base font-semibold text-foreground">
            Select Stages
          </h3>
          {availableStages && availableStages.length > 0 && (
            <Button
              variant="outline"
              size="sm"
              onClick={handleSelectAllStages}
              className="gap-2"
            >
              <CheckSquare className="w-4 h-4" />
              {allSelected ? "Deselect All" : "Select All Stages"}
            </Button>
          )}
        </div>

        {stagesLoading ? (
          <div className="flex items-center justify-center py-8">
            <Loader2 className="h-6 w-6 animate-spin text-primary" />
          </div>
        ) : availableStages && availableStages.length > 0 ? (
          <ScrollArea className="h-[350px] pr-4">
            <div className="grid grid-cols-1 gap-3">
              {availableStages.map((stageData) => {
                const isSelected = isStageSelected(stageData.id);
                
                return (
                  <Card 
                    key={stageData.id}
                    className={`cursor-pointer transition-all hover:shadow-md ${
                      isSelected 
                        ? 'ring-2 ring-primary border-primary bg-primary/5' 
                        : 'border-border'
                    }`}
                    onClick={() => handleStageToggle(stageData)}
                  >
                    <CardContent className="p-4">
                      <div className="flex items-start justify-between gap-4">
                        <div className="flex-1">
                          <div className="flex items-center gap-3 mb-2">
                            {isSelected ? (
                              <CheckCircle2 className="w-5 h-5 text-primary flex-shrink-0" />
                            ) : (
                              <Circle className="w-5 h-5 text-muted-foreground flex-shrink-0" />
                            )}
                            <h4 className="font-semibold">{stageData.name}</h4>
                            <Badge variant="secondary" className="text-xs">#{stageData.order_index}</Badge>
                            {stageData.stage_categories && (
                              <Badge 
                                style={{ backgroundColor: stageData.stage_categories.color }}
                                className="text-white text-xs"
                              >
                                {stageData.stage_categories.name}
                              </Badge>
                            )}
                          </div>
                          
                          {stageData.description && (
                            <p className="text-sm text-muted-foreground mb-3 ml-8 line-clamp-2">
                              {stageData.description}
                            </p>
                          )}
                          
                          <div className="flex flex-wrap gap-4 ml-8 text-xs text-muted-foreground">
                            {stageData.estimated_duration && (
                              <div className="flex items-center gap-1">
                                <Clock className="w-3 h-3" />
                                {stageData.estimated_duration}
                              </div>
                            )}
                            
                            {stageData.required_agents && stageData.required_agents.length > 0 && (
                              <div className="flex items-center gap-1">
                                <Users className="w-3 h-3" />
                                {stageData.required_agents.length} agents
                              </div>
                            )}
                            
                            {stageData.deliverables && stageData.deliverables.length > 0 && (
                              <div className="flex items-center gap-1">
                                <Package className="w-3 h-3" />
                                {stageData.deliverables.length} deliverables
                              </div>
                            )}
                          </div>
                        </div>
                        
                        <Button
                          variant={isSelected ? "default" : "outline"}
                          size="sm"
                          onClick={(e) => {
                            e.stopPropagation();
                            handleStageToggle(stageData);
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
          </ScrollArea>
        ) : (
          <div className="text-center py-8 text-muted-foreground">
            No stages available in this category
          </div>
        )}

        {/* Selected Stages Summary */}
        {selectedStages.length > 0 && (
          <div className="bg-primary/10 border border-primary/20 rounded-lg p-4">
            <h4 className="font-semibold text-foreground mb-2">
              Selected Stages ({selectedStages.length})
            </h4>
            <div className="flex flex-wrap gap-2">
              {selectedStages.map((s) => (
                <Badge key={s.id} variant="secondary">
                  {s.name}
                </Badge>
              ))}
            </div>
          </div>
        )}

        {/* Footer Actions */}
        <div className="flex justify-end gap-2 pt-4 border-t">
          <Button
            variant="outline"
            onClick={onClose}
            disabled={isSaving}
          >
            Cancel
          </Button>
          <Button
            onClick={handleSaveChanges}
            disabled={isSaving || selectedStages.length === 0}
          >
            {isSaving ? (
              <>
                <Loader2 className="h-4 w-4 animate-spin mr-2" />
                Saving...
              </>
            ) : (
              'Save Changes'
            )}
          </Button>
        </div>
      </div>
    );
  };

  return (
    <>
      <Dialog open={open} onOpenChange={onClose}>
        <DialogContent className="sm:max-w-[700px] max-h-[90vh] overflow-hidden">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2">
              <Pencil className="h-5 w-5 text-primary" />
              Edit Stage
            </DialogTitle>
            <DialogDescription>
              Update stage information below.
            </DialogDescription>
          </DialogHeader>

          {currentStep === 'actions' && renderActionsStep()}
          {currentStep === 'selectCategory' && renderCategoryStep()}
          {currentStep === 'selectStages' && renderStagesStep()}
        </DialogContent>
      </Dialog>

      {/* Delete Confirmation Dialog */}
      <AlertDialog open={showDeleteConfirm} onOpenChange={setShowDeleteConfirm}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Delete Stage</AlertDialogTitle>
            <AlertDialogDescription>
              Are you sure you want to delete "{stage.nome}"? This action cannot be undone.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel disabled={isDeleting}>Cancel</AlertDialogCancel>
            <AlertDialogAction
              onClick={handleDeleteStage}
              disabled={isDeleting}
              className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
            >
              {isDeleting ? (
                <>
                  <Loader2 className="h-4 w-4 animate-spin mr-2" />
                  Deleting...
                </>
              ) : (
                'Delete'
              )}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </>
  );
}
