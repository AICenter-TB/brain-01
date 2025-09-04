import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { ScrollArea } from "@/components/ui/scroll-area";
import { useMarketingPlans, type MarketingPlan } from "@/hooks/useMarketingPlans";
import { 
  Star, 
  Calendar, 
  Eye, 
  Copy, 
  Loader2,
  FileText 
} from "lucide-react";

interface ApprovedPlansSectionProps {
  onSelectPlan?: (plan: MarketingPlan) => void;
  showSelectButton?: boolean;
}

export function ApprovedPlansSection({ onSelectPlan, showSelectButton = false }: ApprovedPlansSectionProps) {
  const { plans, isLoading, error } = useMarketingPlans();

  const formatTimestamp = (timestamp: string) => {
    return new Date(timestamp).toLocaleString('pt-BR');
  };

  if (isLoading) {
    return (
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <Star className="w-5 h-5" />
            Planos Aprovados
          </CardTitle>
        </CardHeader>
        <CardContent>
          <div className="flex items-center justify-center p-8">
            <Loader2 className="w-6 h-6 animate-spin mr-2" />
            <span>Carregando planos...</span>
          </div>
        </CardContent>
      </Card>
    );
  }

  if (error) {
    return (
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <Star className="w-5 h-5" />
            Planos Aprovados
          </CardTitle>
        </CardHeader>
        <CardContent>
          <div className="text-center p-8 text-red-600">
            <p>Erro ao carregar planos: {error}</p>
          </div>
        </CardContent>
      </Card>
    );
  }

  return (
    <Card>
      <CardHeader>
        <CardTitle className="flex items-center gap-2">
          <Star className="w-5 h-5" />
          Planos Aprovados ({plans.length})
        </CardTitle>
      </CardHeader>
      <CardContent>
        {plans.length === 0 ? (
          <div className="text-center p-8 text-slate-500">
            <FileText className="w-12 h-12 mx-auto mb-4 text-slate-300" />
            <p>Nenhum plano aprovado ainda.</p>
            <p className="text-sm mt-2">
              Aprove planos no chat para vê-los aqui.
            </p>
          </div>
        ) : (
          <ScrollArea className="h-[400px]">
            <div className="space-y-3">
              {plans.map((plan) => (
                <Card key={plan.id} className="p-4 border border-slate-200">
                  <div className="flex items-start justify-between">
                    <div className="flex-1">
                      <div className="flex items-center gap-3 mb-2">
                        <h4 className="font-semibold text-sm">{plan.title}</h4>
                        <Badge variant="default" className="bg-green-100 text-green-800 text-xs">
                          {plan.type}
                        </Badge>
                        <Badge variant="outline" className="text-xs">
                          {plan.status}
                        </Badge>
                      </div>
                      <p className="text-xs text-slate-600 mb-2 line-clamp-2">
                        {plan.content.substring(0, 150)}...
                      </p>
                      <div className="flex items-center gap-2 text-xs text-slate-500">
                        <Calendar className="w-3 h-3" />
                        {formatTimestamp(plan.created_at)}
                      </div>
                    </div>
                    
                    <div className="flex gap-2 ml-4">
                      <Button
                        size="sm"
                        variant="outline"
                        onClick={() => {
                          // Create a dialog or modal to view full content
                          const dialog = document.createElement('div');
                          dialog.innerHTML = `
                            <div class="fixed inset-0 bg-black/50 z-50 flex items-center justify-center p-4">
                              <div class="bg-white rounded-lg max-w-4xl max-h-[80vh] overflow-hidden">
                                <div class="p-6 border-b">
                                  <h3 class="text-lg font-semibold">${plan.title}</h3>
                                </div>
                                <div class="p-6 overflow-y-auto max-h-[60vh]">
                                  <pre class="whitespace-pre-wrap text-sm">${plan.content}</pre>
                                </div>
                                <div class="p-6 border-t">
                                  <button class="px-4 py-2 bg-slate-600 text-white rounded hover:bg-slate-700" onclick="this.closest('.fixed').remove()">
                                    Fechar
                                  </button>
                                </div>
                              </div>
                            </div>
                          `;
                          document.body.appendChild(dialog);
                        }}
                      >
                        <Eye className="w-3 h-3 mr-1" />
                        Ver
                      </Button>
                      
                      {showSelectButton && onSelectPlan && (
                        <Button
                          size="sm"
                          onClick={() => onSelectPlan(plan)}
                        >
                          <Copy className="w-3 h-3 mr-1" />
                          Usar
                        </Button>
                      )}
                    </div>
                  </div>
                </Card>
              ))}
            </div>
          </ScrollArea>
        )}
      </CardContent>
    </Card>
  );
}