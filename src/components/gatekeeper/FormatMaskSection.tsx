import { useEffect, useMemo, useState } from 'react';
import { supabase } from '@/integrations/supabase/client';
import { useAuth } from '@/hooks/useAuth';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { toast } from 'sonner';
import { Trash2, Plus, Loader2, CheckCircle2, XCircle } from 'lucide-react';

interface Tribe { id: string; name: string }
interface FormatMask { id: string; college_id: string; format_mask: string; created_at: string }

function maskToRegex(mask: string): RegExp {
  const escaped = mask.replace(/[.\\^$*+?()[\]{}|]/g, (m) => `\\${m}`);
  const pattern = escaped.replace(/[Xx]/g, '[A-Za-z]').replace(/#/g, '[0-9]');
  return new RegExp(`^${pattern}$`);
}

const FormatMaskSection = () => {
  const { isSuperAdmin, profile } = useAuth();
  const [tribes, setTribes] = useState<Tribe[]>([]);
  const [selectedTribe, setSelectedTribe] = useState<string>('');
  const [masks, setMasks] = useState<FormatMask[]>([]);
  const [newMask, setNewMask] = useState('');
  const [testId, setTestId] = useState('');
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    const load = async () => {
      const { data } = await supabase
        .from('tribes')
        .select('id,name')
        .eq('type', 'college')
        .order('name');
      if (data) {
        setTribes(data);
        if (!isSuperAdmin && profile?.tribe_id) {
          setSelectedTribe(profile.tribe_id);
        } else if (data[0]) {
          setSelectedTribe(data[0].id);
        }
      }
    };
    load();
  }, [isSuperAdmin, profile?.tribe_id]);

  useEffect(() => {
    if (!selectedTribe) return;
    const load = async () => {
      const { data } = await supabase
        .from('college_formats' as any)
        .select('id, format_mask')
        .eq('college_id', selectedTribe)
        .order('created_at', { ascending: false });
      setMasks((data as unknown as FormatMask[]) || []);
    };
    load();
  }, [selectedTribe]);

  const addMask = async () => {
    if (!newMask.trim() || !selectedTribe) return;
    setLoading(true);
    const { error } = await supabase.from('college_formats' as any).insert({
      college_id: selectedTribe,
      format_mask: newMask.trim().toUpperCase(),
      created_by: profile?.user_id,
    });
    setLoading(false);
    if (error) { toast.error(error.message); return; }
    toast.success('Format mask added');
    setNewMask('');
    const { data } = await supabase.from('college_formats' as any).select('id, format_mask')
      .eq('college_id', selectedTribe).order('created_at', { ascending: false });
    setMasks((data as unknown as FormatMask[]) || []);
  };

  const deleteMask = async (id: string) => {
    const { error } = await supabase.from('college_formats' as any).delete().eq('id', id);
    if (error) { toast.error(error.message); return; }
    setMasks(prev => prev.filter(m => m.id !== id));
    toast.success('Mask deleted');
  };

  const tribeOptions = useMemo(() => {
    if (isSuperAdmin) return tribes;
    return tribes.filter(t => t.id === profile?.tribe_id);
  }, [tribes, isSuperAdmin, profile?.tribe_id]);

  const testResults = useMemo(() => {
    if (!testId.trim()) return null;
    const id = testId.trim().toUpperCase();
    return masks.map(m => {
      try { return { id: m.id, mask: m.format_mask, ok: maskToRegex(m.format_mask).test(id) }; }
      catch { return { id: m.id, mask: m.format_mask, ok: false }; }
    });
  }, [testId, masks]);

  return (
    <div className="space-y-5">
      <header>
        <h2 className="text-xl font-bold text-foreground">Format Mask Configuration</h2>
        <p className="text-sm text-muted-foreground">
          Define Student ID patterns per college. Use <code className="px-1 rounded bg-muted">X</code> for letters,{' '}
          <code className="px-1 rounded bg-muted">#</code> for digits. Other characters match literally.
        </p>
      </header>

      <div className="rounded-2xl border border-border bg-card p-4 space-y-4">
        <div>
          <Label>College</Label>
          <Select value={selectedTribe} onValueChange={setSelectedTribe} disabled={!isSuperAdmin && !!profile?.tribe_id}>
            <SelectTrigger><SelectValue placeholder="Select college" /></SelectTrigger>
            <SelectContent>
              {tribeOptions.map(t => <SelectItem key={t.id} value={t.id}>{t.name}</SelectItem>)}
            </SelectContent>
          </Select>
        </div>

        <div className="flex gap-2 items-end">
          <div className="flex-1">
            <Label>New format mask</Label>
            <Input value={newMask} onChange={(e) => setNewMask(e.target.value.toUpperCase())} placeholder="XXXX####" className="font-mono" />
          </div>
          <Button onClick={addMask} disabled={loading || !newMask.trim() || !selectedTribe}>
            {loading ? <Loader2 className="w-4 h-4 animate-spin" /> : <><Plus className="w-4 h-4 mr-1" />Add</>}
          </Button>
        </div>

        <div>
          <Label>Test an ID against current masks</Label>
          <Input value={testId} onChange={(e) => setTestId(e.target.value)} placeholder="Type a sample ID..." className="font-mono" />
        </div>
      </div>

      <div className="rounded-2xl border border-border bg-card divide-y divide-border">
        {masks.length === 0 ? (
          <p className="p-4 text-sm text-muted-foreground">No masks configured for this college yet.</p>
        ) : masks.map((m) => {
          const test = testResults?.find(r => r.id === m.id);
          return (
            <div key={m.id} className="flex items-center justify-between p-3 gap-3">
              <div className="flex items-center gap-3 min-w-0">
                <code className="font-mono text-sm font-semibold text-foreground truncate">{m.format_mask}</code>
                {test && (
                  test.ok
                    ? <span className="flex items-center gap-1 text-xs text-emerald-600"><CheckCircle2 className="w-3.5 h-3.5" /> match</span>
                    : <span className="flex items-center gap-1 text-xs text-muted-foreground"><XCircle className="w-3.5 h-3.5" /> no match</span>
                )}
              </div>
              <Button variant="ghost" size="sm" onClick={() => deleteMask(m.id)} className="text-destructive">
                <Trash2 className="w-4 h-4" />
              </Button>
            </div>
          );
        })}
      </div>
    </div>
  );
};

export default FormatMaskSection;
