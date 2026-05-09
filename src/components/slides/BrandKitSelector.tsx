import { useMemo } from 'react';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Label } from '@/components/ui/label';
import { Badge } from '@/components/ui/badge';
import { Palette } from 'lucide-react';
import { useBrandKits, type BrandKit } from '@/hooks/useBrandKits';
import { useClients } from '@/hooks/useClients';

interface Props {
  value: string | null;
  onChange: (kit: BrandKit | null) => void;
}

/**
 * Dropdown that lets the user pick a Brand Kit (one per client) to auto-apply
 * the client's visual identity to a slide generation request.
 *
 * The parent receives the full BrandKit and is responsible for forwarding
 * `design_prompt` + `attachment_paths` to Moda via `brandKitToModaConfig`.
 */
export function BrandKitSelector({ value, onChange }: Props) {
  const { kits, isLoading } = useBrandKits();
  const { clients } = useClients();

  const selected = useMemo(() => kits.find(k => k.id === value) || null, [kits, value]);
  const clientName = (id: string | null) => clients.find(c => c.id === id)?.name || 'No client';

  return (
    <div className="space-y-2 rounded-lg border border-border/60 bg-muted/20 p-3">
      <div className="flex items-center justify-between gap-2">
        <Label className="text-xs font-medium flex items-center gap-1.5">
          <Palette className="h-3.5 w-3.5 text-primary" />
          Brand kit
        </Label>
        {selected && (
          <Badge variant="secondary" className="text-[10px]">{clientName(selected.client_id)}</Badge>
        )}
      </div>
      <Select
        value={value || 'none'}
        onValueChange={(v) => onChange(v === 'none' ? null : (kits.find(k => k.id === v) || null))}
      >
        <SelectTrigger className="h-9 text-xs">
          <SelectValue placeholder={isLoading ? 'Loading…' : 'No brand kit'} />
        </SelectTrigger>
        <SelectContent>
          <SelectItem value="none" className="text-xs">No brand kit</SelectItem>
          {kits.map(k => (
            <SelectItem key={k.id} value={k.id} className="text-xs">
              {k.name} <span className="text-muted-foreground">— {clientName(k.client_id)}</span>
            </SelectItem>
          ))}
        </SelectContent>
      </Select>
      {selected && (
        <div className="flex items-center gap-2 pt-1">
          {selected.logo_url && (
            <img src={selected.logo_url} alt="" className="h-8 w-8 rounded object-contain border border-border/40 bg-background" />
          )}
          <div className="flex gap-1">
            {[selected.primary_color, selected.secondary_color, selected.accent_color]
              .filter(Boolean)
              .map((c, i) => (
                <span key={i} className="h-5 w-5 rounded border border-border/60" style={{ background: c! }} />
              ))}
          </div>
          {selected.reference_files?.length > 0 && (
            <span className="text-[10px] text-muted-foreground">
              {selected.reference_files.length} reference file{selected.reference_files.length === 1 ? '' : 's'}
            </span>
          )}
        </div>
      )}
    </div>
  );
}
