import { useCallback, useEffect, useState } from 'react';
import { BadgeCheck, Crown, Store, GraduationCap, Loader2 } from 'lucide-react';
import { supabase } from '@/integrations/supabase/client';
import { Button } from '@/components/ui/button';
import { toast } from 'sonner';
import GlassCard from './GlassCard';

interface RequestRow {
  id: string;
  subject_type: string;
  subject_id: string;
  status: string;
  created_at: string;
  payload: Record<string, unknown> | null;
  name?: string;
}

const TIER_META: Record<string, { label: string; icon: React.ComponentType<{ className?: string }>; tone: string }> = {
  student: { label: 'Student', icon: GraduationCap, tone: 'text-emerald-500' },
  brand: { label: 'Brand', icon: Store, tone: 'text-emerald-500' },
  tribe: { label: 'Tribe', icon: Crown, tone: 'text-amber-500' },
};

/**
 * Admin review queue for the tiered verification system
 * (`verification_requests`). Approving flips the subject's verified flag
 * through the `admin_set_entity_verified` / `admin_set_verification` RPCs.
 */
const EntityVerificationRequests = () => {
  const [rows, setRows] = useState<RequestRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState<string | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    const { data, error } = await supabase
      .from('verification_requests')
      .select('id, subject_type, subject_id, status, created_at, payload')
      .eq('status', 'pending')
      .order('created_at', { ascending: true })
      .limit(50);

    if (error) {
      toast.error('Could not load verification requests');
      setRows([]);
      setLoading(false);
      return;
    }

    const list = (data || []) as unknown as RequestRow[];

    // Resolve display names per subject type.
    const byType: Record<string, string[]> = {};
    list.forEach(r => { (byType[r.subject_type] ||= []).push(r.subject_id); });

    const names = new Map<string, string>();
    await Promise.all(Object.entries(byType).map(async ([type, ids]) => {
      if (type === 'tribe') {
        const { data: t } = await supabase.from('tribes').select('id, name').in('id', ids);
        (t || []).forEach(x => names.set(x.id, x.name));
      } else if (type === 'brand') {
        const { data: b } = await supabase.from('brands').select('id, brand_name').in('id', ids);
        (b || []).forEach(x => names.set(x.id, x.brand_name));
      } else {
        const { data: p } = await supabase.from('profiles').select('id, nickname').in('id', ids);
        (p || []).forEach(x => names.set(x.id, x.nickname));
      }
    }));

    list.forEach(r => { r.name = names.get(r.subject_id) || r.subject_id.slice(0, 8); });
    setRows(list);
    setLoading(false);
  }, []);

  useEffect(() => { load(); }, [load]);

  const review = async (row: RequestRow, approve: boolean) => {
    setBusy(row.id);
    try {
      if (approve) {
        if (row.subject_type === 'tribe' || row.subject_type === 'brand') {
          const { error } = await supabase.rpc('admin_set_entity_verified', {
            table_name: row.subject_type === 'tribe' ? 'tribes' : 'brands',
            row_id: row.subject_id,
            value: true,
          });
          if (error) throw error;
        } else {
          const { error } = await supabase.rpc('admin_set_verification', {
            profile_id: row.subject_id,
            verified: true,
          });
          if (error) throw error;
        }
      }

      const { error: updErr } = await supabase
        .from('verification_requests')
        .update({
          status: approve ? 'approved' : 'rejected',
          reviewed_at: new Date().toISOString(),
        })
        .eq('id', row.id);
      if (updErr) throw updErr;

      toast.success(approve ? 'Verified' : 'Request rejected');
      setRows(prev => prev.filter(r => r.id !== row.id));
    } catch (e) {
      toast.error(e instanceof Error ? e.message : 'Review failed');
    } finally {
      setBusy(null);
    }
  };

  return (
    <GlassCard className="p-4">
      <div className="mb-3 flex items-center gap-2">
        <BadgeCheck className="h-5 w-5 text-primary" />
        <h3 className="font-semibold text-foreground">Verification requests</h3>
        <span className="ml-auto rounded-full bg-muted px-2 py-0.5 text-xs text-muted-foreground">
          {rows.length} pending
        </span>
      </div>

      {loading ? (
        <div className="space-y-2">
          {[0, 1, 2].map(i => <div key={i} className="h-14 rounded-lg skeleton-shimmer" />)}
        </div>
      ) : rows.length === 0 ? (
        <p className="py-6 text-center text-sm text-muted-foreground">No pending requests.</p>
      ) : (
        <ul className="space-y-2">
          {rows.map(row => {
            const meta = TIER_META[row.subject_type] || TIER_META.student;
            const Icon = meta.icon;
            return (
              <li
                key={row.id}
                className="flex flex-wrap items-center gap-3 rounded-lg border border-border bg-card p-3"
              >
                <Icon className={`h-5 w-5 shrink-0 ${meta.tone}`} />
                <div className="min-w-0 flex-1">
                  <p className="truncate text-sm font-medium text-foreground">{row.name}</p>
                  <p className="text-xs text-muted-foreground">
                    {meta.label} · {new Date(row.created_at).toLocaleDateString()}
                  </p>
                </div>
                <div className="flex gap-2">
                  <Button
                    size="sm"
                    variant="outline"
                    disabled={busy === row.id}
                    onClick={() => review(row, false)}
                  >
                    Reject
                  </Button>
                  <Button size="sm" disabled={busy === row.id} onClick={() => review(row, true)}>
                    {busy === row.id ? <Loader2 className="h-4 w-4 animate-spin" /> : 'Approve'}
                  </Button>
                </div>
              </li>
            );
          })}
        </ul>
      )}
    </GlassCard>
  );
};

export default EntityVerificationRequests;
