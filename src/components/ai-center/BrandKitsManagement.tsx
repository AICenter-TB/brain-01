import { useState } from 'react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { Card } from '@/components/ui/card';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter } from '@/components/ui/dialog';
import { AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle } from '@/components/ui/alert-dialog';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Plus, Pencil, Trash2, Palette, FileText, Image as ImageIcon, Loader2 } from 'lucide-react';
import { useBrandKits, type BrandKit } from '@/hooks/useBrandKits';
import { useClients } from '@/hooks/useClients';
import { uploadFileForModa, uploadPublicImage } from '@/lib/utils/modaUploads';
import { supabase } from '@/integrations/supabase/client';
import { toast } from 'sonner';

type Form = Partial<BrandKit> & { name: string };
const empty: Form = {
  name: '', client_id: null, description: '',
  primary_color: '#0F172A', secondary_color: '#3B82F6', accent_color: '#F59E0B',
  font_heading: '', font_body: '', logo_url: '', design_prompt: '', reference_files: [],
};

/**
 * AI Center page for CRUD of client Brand Kits. Admins maintain visual IDs
 * (colors, fonts, logos, reference decks) per client so the Slide Creator
 * can apply them with one click — no programming required.
 */
export function BrandKitsManagement() {
  const { kits, isLoading, create, update, remove } = useBrandKits();
  const { clients } = useClients();
  const [open, setOpen] = useState(false);
  const [form, setForm] = useState<Form>(empty);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [uploading, setUploading] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState<BrandKit | null>(null);

  const openNew = () => { setForm(empty); setEditingId(null); setOpen(true); };
  const openEdit = (k: BrandKit) => { setForm({ ...k }); setEditingId(k.id); setOpen(true); };

  const handleLogo = async (file: File) => {
    setUploading(true);
    try {
      const { data: { user } } = await supabase.auth.getUser();
      if (!user) throw new Error('Not authenticated');
      const url = await uploadPublicImage(file, user.id);
      setForm(f => ({ ...f, logo_url: url }));
      toast.success('Logo uploaded');
    } catch (e) { toast.error(e instanceof Error ? e.message : 'Upload failed'); }
    finally { setUploading(false); }
  };

  const handleReference = async (file: File) => {
    setUploading(true);
    try {
      const { data: { user } } = await supabase.auth.getUser();
      if (!user) throw new Error('Not authenticated');
      const path = await uploadFileForModa(file, user.id, 'brand-kits');
      setForm(f => ({
        ...f,
        reference_files: [...(f.reference_files || []), { path, name: file.name }],
      }));
    } catch (e) { toast.error(e instanceof Error ? e.message : 'Upload failed'); }
    finally { setUploading(false); }
  };

  const save = async () => {
    if (!form.name.trim()) { toast.error('Name is required'); return; }
    const payload = { ...form, name: form.name.trim() };
    if (editingId) await update.mutateAsync({ id: editingId, ...payload });
    else await create.mutateAsync(payload);
    setOpen(false);
  };

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <div>
          <h2 className="text-xl font-semibold flex items-center gap-2"><Palette className="w-5 h-5" /> Brand Kits</h2>
          <p className="text-sm text-muted-foreground">One visual identity per client — picked in the Slide Creator.</p>
        </div>
        <Button onClick={openNew} className="gap-2"><Plus className="w-4 h-4" /> New brand kit</Button>
      </div>

      {isLoading ? (
        <div className="flex justify-center py-12"><Loader2 className="w-6 h-6 animate-spin text-muted-foreground" /></div>
      ) : kits.length === 0 ? (
        <Card className="p-12 text-center text-sm text-muted-foreground">No brand kits yet.</Card>
      ) : (
        <div className="grid gap-3 md:grid-cols-2 lg:grid-cols-3">
          {kits.map(k => (
            <Card key={k.id} className="p-4 space-y-3">
              <div className="flex items-start justify-between gap-2">
                <div className="min-w-0">
                  <h3 className="font-semibold text-sm truncate">{k.name}</h3>
                  <p className="text-xs text-muted-foreground truncate">
                    {clients.find(c => c.id === k.client_id)?.name || 'No client'}
                  </p>
                </div>
                <div className="flex gap-1">
                  <Button size="icon" variant="ghost" className="h-7 w-7" onClick={() => openEdit(k)}><Pencil className="w-3.5 h-3.5" /></Button>
                  <Button size="icon" variant="ghost" className="h-7 w-7 text-destructive hover:text-destructive" onClick={() => setConfirmDelete(k)}><Trash2 className="w-3.5 h-3.5" /></Button>
                </div>
              </div>
              <div className="flex items-center gap-2">
                {k.logo_url && <img src={k.logo_url} alt="" className="h-10 w-10 rounded object-contain border border-border/40 bg-background" />}
                <div className="flex gap-1">
                  {[k.primary_color, k.secondary_color, k.accent_color].filter(Boolean).map((c, i) => (
                    <span key={i} className="h-6 w-6 rounded border border-border/60" style={{ background: c! }} />
                  ))}
                </div>
              </div>
              {k.reference_files?.length > 0 && (
                <p className="text-[11px] text-muted-foreground flex items-center gap-1"><FileText className="w-3 h-3" /> {k.reference_files.length} reference</p>
              )}
            </Card>
          ))}
        </div>
      )}

      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent className="max-w-2xl max-h-[85vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle>{editingId ? 'Edit' : 'New'} brand kit</DialogTitle>
          </DialogHeader>

          <div className="space-y-4">
            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1.5">
                <Label className="text-xs">Name *</Label>
                <Input value={form.name} onChange={e => setForm(f => ({ ...f, name: e.target.value }))} placeholder="Acme — main brand" />
              </div>
              <div className="space-y-1.5">
                <Label className="text-xs">Client</Label>
                <Select value={form.client_id || 'none'} onValueChange={v => setForm(f => ({ ...f, client_id: v === 'none' ? null : v }))}>
                  <SelectTrigger className="h-9 text-xs"><SelectValue /></SelectTrigger>
                  <SelectContent>
                    <SelectItem value="none">No client</SelectItem>
                    {clients.map(c => <SelectItem key={c.id} value={c.id}>{c.name}</SelectItem>)}
                  </SelectContent>
                </Select>
              </div>
            </div>

            <div className="space-y-1.5">
              <Label className="text-xs">Description</Label>
              <Input value={form.description || ''} onChange={e => setForm(f => ({ ...f, description: e.target.value }))} />
            </div>

            <div className="grid grid-cols-3 gap-3">
              {(['primary_color', 'secondary_color', 'accent_color'] as const).map(key => (
                <div key={key} className="space-y-1.5">
                  <Label className="text-xs capitalize">{key.replace('_color', '')}</Label>
                  <div className="flex gap-2 items-center">
                    <Input type="color" value={form[key] || '#000000'} onChange={e => setForm(f => ({ ...f, [key]: e.target.value }))} className="h-9 w-12 p-1" />
                    <Input value={form[key] || ''} onChange={e => setForm(f => ({ ...f, [key]: e.target.value }))} className="h-9 text-xs flex-1" />
                  </div>
                </div>
              ))}
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1.5">
                <Label className="text-xs">Heading font</Label>
                <Input value={form.font_heading || ''} onChange={e => setForm(f => ({ ...f, font_heading: e.target.value }))} placeholder="Inter, Geist…" />
              </div>
              <div className="space-y-1.5">
                <Label className="text-xs">Body font</Label>
                <Input value={form.font_body || ''} onChange={e => setForm(f => ({ ...f, font_body: e.target.value }))} placeholder="Inter, IBM Plex…" />
              </div>
            </div>

            <div className="space-y-1.5">
              <Label className="text-xs">Logo</Label>
              <div className="flex items-center gap-3">
                {form.logo_url && <img src={form.logo_url} alt="" className="h-12 w-12 rounded border border-border/40 object-contain bg-background" />}
                <Button type="button" variant="outline" size="sm" disabled={uploading} onClick={() => document.getElementById('bk-logo')?.click()}>
                  <ImageIcon className="w-3.5 h-3.5 mr-1.5" /> Upload logo
                </Button>
                <input id="bk-logo" type="file" accept="image/*" hidden onChange={e => e.target.files?.[0] && handleLogo(e.target.files[0])} />
              </div>
            </div>

            <div className="space-y-1.5">
              <Label className="text-xs">Design prompt</Label>
              <Textarea
                value={form.design_prompt || ''}
                onChange={e => setForm(f => ({ ...f, design_prompt: e.target.value }))}
                placeholder="Editorial layout, generous whitespace, photo-led hero slides, monochrome accents…"
                rows={4}
                className="text-xs"
              />
            </div>

            <div className="space-y-1.5">
              <Label className="text-xs">Reference files (PPTX / PDF)</Label>
              <div className="flex items-center gap-3">
                <Button type="button" variant="outline" size="sm" disabled={uploading} onClick={() => document.getElementById('bk-ref')?.click()}>
                  <FileText className="w-3.5 h-3.5 mr-1.5" /> Add reference
                </Button>
                <input id="bk-ref" type="file" accept=".pptx,.pdf,.doc,.docx" hidden onChange={e => e.target.files?.[0] && handleReference(e.target.files[0])} />
                {uploading && <Loader2 className="w-4 h-4 animate-spin text-muted-foreground" />}
              </div>
              {form.reference_files && form.reference_files.length > 0 && (
                <ul className="space-y-1 pt-1">
                  {form.reference_files.map((r, i) => (
                    <li key={i} className="flex items-center justify-between text-xs bg-muted/40 rounded px-2 py-1">
                      <span className="truncate">{r.name}</span>
                      <button
                        type="button"
                        className="text-destructive hover:underline text-[11px]"
                        onClick={() => setForm(f => ({ ...f, reference_files: f.reference_files!.filter((_, j) => j !== i) }))}
                      >Remove</button>
                    </li>
                  ))}
                </ul>
              )}
            </div>
          </div>

          <DialogFooter>
            <Button variant="outline" onClick={() => setOpen(false)}>Cancel</Button>
            <Button onClick={save} disabled={create.isPending || update.isPending}>
              {(create.isPending || update.isPending) && <Loader2 className="w-4 h-4 mr-1.5 animate-spin" />}
              Save
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <AlertDialog open={!!confirmDelete} onOpenChange={o => !o && setConfirmDelete(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Delete brand kit?</AlertDialogTitle>
            <AlertDialogDescription>
              "{confirmDelete?.name}" will be permanently removed. Slide jobs already created keep their settings.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancel</AlertDialogCancel>
            <AlertDialogAction
              className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
              onClick={async () => { if (confirmDelete) { await remove.mutateAsync(confirmDelete.id); setConfirmDelete(null); } }}
            >Delete</AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}
