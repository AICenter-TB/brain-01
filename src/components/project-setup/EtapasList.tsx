import { Calendar, Clock, User, Brain, Edit, Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { type EtapaProjeto } from "@/lib/stores/projectSetupStore";

interface EtapasListProps {
  etapas: EtapaProjeto[];
  onEdit: (index: number) => void;
  onRemove: (index: number) => void;
}

const EtapasList = ({ etapas, onEdit, onRemove }: EtapasListProps) => {
  // Calculate duration in days
  const calculateDuration = (inicio: string, fim: string): number => {
    const startDate = new Date(inicio);
    const endDate = new Date(fim);
    const timeDiff = endDate.getTime() - startDate.getTime();
    const daysDiff = Math.ceil(timeDiff / (1000 * 3600 * 24));
    return daysDiff;
  };

  // Format date for display
  const formatDate = (isoDate: string): string => {
    const date = new Date(isoDate);
    return date.toLocaleDateString("pt-BR");
  };

  return (
    <div className="space-y-4">
      <h3 className="text-lg font-semibold text-foreground mb-4 flex items-center gap-2">
        <Calendar className="w-5 h-5 text-muted-foreground" />
        Etapas do Projeto ({etapas.length})
      </h3>

      {/* Desktop Table View */}
      <div className="hidden md:block overflow-x-auto">
        <table className="w-full border border-border rounded-lg">
          <thead className="bg-muted">
            <tr>
              <th className="text-left p-3 text-sm font-medium text-foreground border-b border-border">
                Nome
              </th>
              <th className="text-left p-3 text-sm font-medium text-foreground border-b border-border">
                Responsável
              </th>
              <th className="text-left p-3 text-sm font-medium text-foreground border-b border-border">
                Início
              </th>
              <th className="text-left p-3 text-sm font-medium text-foreground border-b border-border">
                Fim
              </th>
              <th className="text-left p-3 text-sm font-medium text-foreground border-b border-border">
                Duração (dias)
              </th>
              <th className="text-left p-3 text-sm font-medium text-foreground border-b border-border">
                Agentes IA (qtd)
              </th>
              <th className="text-left p-3 text-sm font-medium text-foreground border-b border-border">
                Ações
              </th>
            </tr>
          </thead>
          <tbody>
            {etapas.map((etapa, index) => (
              <tr key={etapa.id} className="border-b border-border hover:bg-muted">
                <td className="p-3">
                  <div>
                    <div className="font-medium text-foreground">{etapa.nome}</div>
                    {etapa.descricao && (
                      <div className="text-sm text-muted-foreground mt-1 truncate max-w-xs">
                        {etapa.descricao}
                      </div>
                    )}
                  </div>
                </td>
                <td className="p-3">
                  {etapa.responsavelEmail ? (
                    <div className="flex items-center gap-2 text-sm">
                      <User className="w-4 h-4 text-muted-foreground" />
                      <span className="text-foreground">{etapa.responsavelEmail}</span>
                    </div>
                  ) : (
                    <span className="text-muted-foreground text-sm">Não definido</span>
                  )}
                </td>
                <td className="p-3 text-sm text-muted-foreground">
                  {formatDate(etapa.inicio)}
                </td>
                <td className="p-3 text-sm text-muted-foreground">
                  {formatDate(etapa.fimPrevisto)}
                </td>
                <td className="p-3">
                  <div className="flex items-center gap-2 text-sm text-muted-foreground">
                    <Clock className="w-4 h-4" />
                    {calculateDuration(etapa.inicio, etapa.fimPrevisto)}
                  </div>
                </td>
                <td className="p-3">
                  <div className="flex items-center gap-2">
                    <Brain className="w-4 h-4 text-muted-foreground" />
                    <Badge variant="secondary" className="text-xs">
                      {etapa.agentesIA.length}
                    </Badge>
                  </div>
                </td>
                <td className="p-3">
                  <div className="flex items-center gap-2">
                    <Button
                      variant="ghost"
                      size="sm"
                      onClick={() => onEdit(index)}
                      className="h-8 w-8 p-0"
                      aria-label={`Editar ${etapa.nome}`}
                    >
                      <Edit className="w-4 h-4" />
                    </Button>
                    <Button
                      variant="ghost"
                      size="sm"
                      onClick={() => onRemove(index)}
                      className="h-8 w-8 p-0 text-destructive hover:text-destructive hover:bg-destructive/10"
                      aria-label={`Remover ${etapa.nome}`}
                    >
                      <Trash2 className="w-4 h-4" />
                    </Button>
                  </div>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {/* Mobile Card View */}
      <div className="md:hidden space-y-4">
        {etapas.map((etapa, index) => (
          <div
            key={etapa.id}
            className="bg-card border border-border rounded-lg p-4 space-y-3"
          >
            <div className="flex items-start justify-between">
              <div>
                <h4 className="font-medium text-foreground">{etapa.nome}</h4>
                {etapa.descricao && (
                  <p className="text-sm text-muted-foreground mt-1">{etapa.descricao}</p>
                )}
              </div>
              <div className="flex items-center gap-2">
                <Button
                  variant="ghost"
                  size="sm"
                  onClick={() => onEdit(index)}
                  className="h-8 w-8 p-0"
                  aria-label={`Editar ${etapa.nome}`}
                >
                  <Edit className="w-4 h-4" />
                </Button>
                <Button
                  variant="ghost"
                  size="sm"
                  onClick={() => onRemove(index)}
                  className="h-8 w-8 p-0 text-destructive hover:text-destructive hover:bg-destructive/10"
                  aria-label={`Remover ${etapa.nome}`}
                >
                  <Trash2 className="w-4 h-4" />
                </Button>
              </div>
            </div>

            <div className="grid grid-cols-2 gap-3 text-sm">
              <div>
                <div className="text-muted-foreground">Início</div>
                <div className="font-medium text-foreground">{formatDate(etapa.inicio)}</div>
              </div>
              <div>
                <div className="text-muted-foreground">Fim</div>
                <div className="font-medium text-foreground">{formatDate(etapa.fimPrevisto)}</div>
              </div>
            </div>

            <div className="flex items-center justify-between text-sm">
              <div className="flex items-center gap-2">
                <Clock className="w-4 h-4 text-muted-foreground" />
                <span className="text-foreground">{calculateDuration(etapa.inicio, etapa.fimPrevisto)} dias</span>
              </div>
              <div className="flex items-center gap-2">
                <Brain className="w-4 h-4 text-muted-foreground" />
                <Badge variant="secondary" className="text-xs">
                  {etapa.agentesIA.length} agentes IA
                </Badge>
              </div>
            </div>

            {etapa.responsavelEmail && (
              <div className="flex items-center gap-2 text-sm text-muted-foreground">
                <User className="w-4 h-4 text-muted-foreground" />
                <span>{etapa.responsavelEmail}</span>
              </div>
            )}
          </div>
        ))}
      </div>
    </div>
  );
};

export default EtapasList;