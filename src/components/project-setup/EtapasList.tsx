import { Calendar, Clock, User } from "lucide-react";
import { type EtapaProjeto } from "@/lib/stores/projectSetupStore";
import { Button } from "@/components/ui/button";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { Calendar as CalendarComponent } from "@/components/ui/calendar";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { format } from "date-fns";
import { cn } from "@/lib/utils";
import { type TeamMemberFormData } from "@/lib/validation/projectSchemas";

interface EtapasListProps {
  etapas: EtapaProjeto[];
  onUpdateEtapa: (etapaId: string, field: 'responsavelEmail' | 'inicio' | 'fimPrevisto', value: string) => void;
  teamMembers: TeamMemberFormData[];
  projectStartDate?: string;
  projectEndDate?: string;
}

const EtapasList = ({ etapas, onUpdateEtapa, teamMembers, projectStartDate, projectEndDate }: EtapasListProps) => {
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

  // Check if date is within project range
  const isDateValid = (date: Date): boolean => {
    if (!projectStartDate || !projectEndDate) return true;
    const startDate = new Date(projectStartDate);
    const endDate = new Date(projectEndDate);
    return date >= startDate && date <= endDate;
  };

  // Handle date change
  const handleDateChange = (etapaId: string, field: 'inicio' | 'fimPrevisto', date: Date | undefined) => {
    if (date) {
      const isoDate = format(date, 'yyyy-MM-dd');
      onUpdateEtapa(etapaId, field, isoDate);
    }
  };

  // Handle responsible change
  const handleResponsibleChange = (etapaId: string, email: string) => {
    onUpdateEtapa(etapaId, 'responsavelEmail', email);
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
                  <Select
                    value={etapa.responsavelEmail || ""}
                    onValueChange={(value) => handleResponsibleChange(etapa.id, value)}
                  >
                    <SelectTrigger className="w-full">
                      <SelectValue placeholder="Selecionar responsável" />
                    </SelectTrigger>
                    <SelectContent>
                      {teamMembers.map((member) => (
                        <SelectItem key={member.email} value={member.email}>
                          <div className="flex items-center gap-2">
                            <User className="w-4 h-4" />
                            <span>{member.nome}</span>
                          </div>
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </td>
                <td className="p-3">
                  <Popover>
                    <PopoverTrigger asChild>
                      <Button
                        variant="outline"
                        className={cn(
                          "w-full justify-start text-left font-normal",
                          !etapa.inicio && "text-muted-foreground"
                        )}
                      >
                        <Calendar className="mr-2 h-4 w-4" />
                        {etapa.inicio ? formatDate(etapa.inicio) : "Selecionar data"}
                      </Button>
                    </PopoverTrigger>
                    <PopoverContent className="w-auto p-0" align="start">
                      <CalendarComponent
                        mode="single"
                        selected={etapa.inicio ? new Date(etapa.inicio) : undefined}
                        onSelect={(date) => handleDateChange(etapa.id, 'inicio', date)}
                        disabled={(date) => !isDateValid(date)}
                        initialFocus
                        className="pointer-events-auto"
                      />
                    </PopoverContent>
                  </Popover>
                </td>
                <td className="p-3">
                  <Popover>
                    <PopoverTrigger asChild>
                      <Button
                        variant="outline"
                        className={cn(
                          "w-full justify-start text-left font-normal",
                          !etapa.fimPrevisto && "text-muted-foreground"
                        )}
                      >
                        <Calendar className="mr-2 h-4 w-4" />
                        {etapa.fimPrevisto ? formatDate(etapa.fimPrevisto) : "Selecionar data"}
                      </Button>
                    </PopoverTrigger>
                    <PopoverContent className="w-auto p-0" align="start">
                      <CalendarComponent
                        mode="single"
                        selected={etapa.fimPrevisto ? new Date(etapa.fimPrevisto) : undefined}
                        onSelect={(date) => handleDateChange(etapa.id, 'fimPrevisto', date)}
                        disabled={(date) => !isDateValid(date) || (etapa.inicio && date < new Date(etapa.inicio))}
                        initialFocus
                        className="pointer-events-auto"
                      />
                    </PopoverContent>
                  </Popover>
                </td>
                <td className="p-3">
                  <div className="flex items-center gap-2 text-sm text-muted-foreground">
                    <Clock className="w-4 h-4" />
                    {calculateDuration(etapa.inicio, etapa.fimPrevisto)} dias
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
            <div>
              <h4 className="font-medium text-foreground">{etapa.nome}</h4>
              {etapa.descricao && (
                <p className="text-sm text-muted-foreground mt-1">{etapa.descricao}</p>
              )}
            </div>

            <div className="space-y-3">
              <div>
                <label className="text-sm text-muted-foreground">Responsável</label>
                <Select
                  value={etapa.responsavelEmail || ""}
                  onValueChange={(value) => handleResponsibleChange(etapa.id, value)}
                >
                  <SelectTrigger className="w-full mt-1">
                    <SelectValue placeholder="Selecionar responsável" />
                  </SelectTrigger>
                  <SelectContent>
                    {teamMembers.map((member) => (
                      <SelectItem key={member.email} value={member.email}>
                        <div className="flex items-center gap-2">
                          <User className="w-4 h-4" />
                          <span>{member.nome}</span>
                        </div>
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="text-sm text-muted-foreground">Início</label>
                  <Popover>
                    <PopoverTrigger asChild>
                      <Button
                        variant="outline"
                        className={cn(
                          "w-full justify-start text-left font-normal mt-1",
                          !etapa.inicio && "text-muted-foreground"
                        )}
                      >
                        <Calendar className="mr-2 h-4 w-4" />
                        {etapa.inicio ? formatDate(etapa.inicio) : "Data"}
                      </Button>
                    </PopoverTrigger>
                    <PopoverContent className="w-auto p-0" align="start">
                      <CalendarComponent
                        mode="single"
                        selected={etapa.inicio ? new Date(etapa.inicio) : undefined}
                        onSelect={(date) => handleDateChange(etapa.id, 'inicio', date)}
                        disabled={(date) => !isDateValid(date)}
                        initialFocus
                        className="pointer-events-auto"
                      />
                    </PopoverContent>
                  </Popover>
                </div>
                <div>
                  <label className="text-sm text-muted-foreground">Fim</label>
                  <Popover>
                    <PopoverTrigger asChild>
                      <Button
                        variant="outline"
                        className={cn(
                          "w-full justify-start text-left font-normal mt-1",
                          !etapa.fimPrevisto && "text-muted-foreground"
                        )}
                      >
                        <Calendar className="mr-2 h-4 w-4" />
                        {etapa.fimPrevisto ? formatDate(etapa.fimPrevisto) : "Data"}
                      </Button>
                    </PopoverTrigger>
                    <PopoverContent className="w-auto p-0" align="start">
                      <CalendarComponent
                        mode="single"
                        selected={etapa.fimPrevisto ? new Date(etapa.fimPrevisto) : undefined}
                        onSelect={(date) => handleDateChange(etapa.id, 'fimPrevisto', date)}
                        disabled={(date) => !isDateValid(date) || (etapa.inicio && date < new Date(etapa.inicio))}
                        initialFocus
                        className="pointer-events-auto"
                      />
                    </PopoverContent>
                  </Popover>
                </div>
              </div>

              <div className="flex items-center gap-2 text-sm text-muted-foreground">
                <Clock className="w-4 h-4" />
                <span>{calculateDuration(etapa.inicio, etapa.fimPrevisto)} dias</span>
              </div>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
};

export default EtapasList;