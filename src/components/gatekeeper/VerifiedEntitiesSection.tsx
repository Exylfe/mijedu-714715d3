import { useEffect, useState } from 'react';
import { ShieldCheck, Building2, Store, BookOpen, Users } from 'lucide-react';
import { supabase } from '@/integrations/supabase/client';
import { Switch } from '@/components/ui/switch';
import { Input } from '@/components/ui/input';
import { Button } from '@/components/ui/button';
import { toast } from 'sonner';
import VerifiedBadge from '@/components/VerifiedBadge';
import GlassCard from './GlassCard';
import EntityVerificationRequests from './EntityVerificationRequests';

type EntityKind = 'tribe' | 'brand' | 'hub';

interface Row {
  id: string;
  name: string;
  is_verified: boolean;
  member_limit: number | null;
}

const TABLE_BY_KIND: Record<EntityKind, 'tribes' | 'brands' | 'library_courses'> = {
  tribe: 'tribes',
  brand: 'brands',
  hub: 'library_courses',
};

const NAME_FIELD: Record<EntityKind, string> = {
  tribe: 'name',
  brand: 'brand_name',
  hub: 'course_name',
};

const KIND_META: Record<EntityKind, { label: string; icon: React.ComponentType<{ className?: string }> }> = {
  tribe: { label: 'Tribes', icon: Building2 },
  brand: { label: 'Brands', icon: Store },
  hub: { label: 'Hubs (Library Courses)', icon: BookOpen },
};

const VerifiedEntitiesSection = () => {
  const [activeKind, setActiveKind] = useState<EntityKind>('tribe');
  const [rows, setRows] = useState<Row[]>([]);
  const [loading, setLoading] = useState(true);
  const [edits, setEdits] = useState<Record<string, string>>({});

  const fetchRows = async (kind: EntityKind) => {
    setLoading(true);
    const table = TABLE_BY_KIND[kind];
    const nameField = NAME_FIELD[kind];
    const { data, error } = await supabase
      .from(table)
      .select(`id, ${nameField}, is_verified, member_limit`)
      .order(nameField, { ascending: true });
    if (error) {
      toast.error(`Failed to load ${KIND_META[kind].label}`);
      setRows([]);
    } else {
      setRows(
        (data || []).map((r: any) => ({
          id: r.id,
          name: r[nameField] || '—',
          is_verified: !!r.is_verified,
          member_limit: r.member_limit ?? null,
        })),
      );
    }
    setLoading(false);
  };

  useEffect(() => {
    fetchRows(activeKind);
  }, [activeKind]);

  const toggleVerified = async (row: Row, value: boolean) => {
    const table = TABLE_BY_KIND[activeKind];
    const { error } = await supabase.rpc('admin_set_entity_verified' as any, {
      table_name: table,
      row_id: row.id,
      value,
    });
    if (error) {
      toast.error(error.message);
      return;
    }
    setRows(prev => prev.map(r => (r.id === row.id ? { ...r, is_verified: value } : r)));
    toast.success(value ? 'Marked as Verified' : 'Verification removed');
  };

  const saveLimit = async (row: Row) => {
    const raw = edits[row.id];
    const parsed = raw === '' || raw == null ? null : Number(raw);
    if (parsed !== null && (!Number.isInteger(parsed) || parsed < 1)) {
      toast.error('Enter a whole number ≥ 1, or leave blank for unlimited.');
      return;
    }
    const table = TABLE_BY_KIND[activeKind];
    const { error } = await supabase.from(table).update({ member_limit: parsed }).eq('id', row.id);
    if (error) {
      toast.error(error.message);
      return;
    }
    setRows(prev => prev.map(r => (r.id === row.id ? { ...r, member_limit: parsed } : r)));
    setEdits(prev => {
      const next = { ...prev };
      delete next[row.id];
      return next;
    });
    toast.success('Member limit updated');
  };

  return (
    <div className="space-y-4">
      <EntityVerificationRequests />
      <GlassCard className="p-5">
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 rounded-xl bg-gradient-to-br from-purple-500/20 to-pink-500/20 flex items-center justify-center">
            <ShieldCheck className="w-5 h-5 text-primary" />
          </div>
          <div>
            <h2 className="text-lg font-bold text-foreground">Verified & Capacity</h2>
            <p className="text-xs text-muted-foreground">Mark Tribes, Brands, and Hubs as Mijedu Verified and set member limits.</p>
          </div>
        </div>
      </GlassCard>

      {/* Kind tabs */}
      <div className="flex gap-2 overflow-x-auto pb-1">
        {(Object.keys(KIND_META) as EntityKind[]).map(kind => {
          const Icon = KIND_META[kind].icon;
          const active = activeKind === kind;
          return (
            <button
              key={kind}
              onClick={() => setActiveKind(kind)}
              className={`flex items-center gap-2 px-3 py-2 rounded-xl text-xs font-medium whitespace-nowrap transition-colors min-h-[44px] ${
                active
                  ? 'bg-gradient-to-r from-purple-500 to-pink-500 text-white'
                  : 'bg-muted/50 text-muted-foreground hover:bg-muted'
              }`}
            >
              <Icon className="w-4 h-4" />
              {KIND_META[kind].label}
            </button>
          );
        })}
      </div>

      {loading ? (
        <div className="flex justify-center py-12">
          <div className="w-6 h-6 border-2 border-primary border-t-transparent rounded-full animate-spin" />
        </div>
      ) : rows.length === 0 ? (
        <GlassCard className="p-8 text-center text-sm text-muted-foreground">
          No {KIND_META[activeKind].label.toLowerCase()} found.
        </GlassCard>
      ) : (
        <div className="space-y-2">
          {rows.map(row => (
            <GlassCard key={row.id} className="p-4">
              <div className="flex items-center justify-between gap-3 flex-wrap">
                <div className="flex items-center gap-2 min-w-0 flex-1">
                  <p className="text-sm font-medium text-foreground truncate">{row.name}</p>
                  {row.is_verified && <VerifiedBadge size="sm" />}
                </div>
                <div className="flex items-center gap-2 text-xs">
                  <span className="text-muted-foreground">Verified</span>
                  <Switch
                    checked={row.is_verified}
                    onCheckedChange={(v) => toggleVerified(row, v)}
                  />
                </div>
              </div>
              <div className="mt-3 flex items-center gap-2">
                <Users className="w-3.5 h-3.5 text-muted-foreground" />
                <span className="text-xs text-muted-foreground">Member limit</span>
                <Input
                  type="number"
                  min={1}
                  placeholder="Unlimited"
                  className="h-8 text-xs w-28"
                  value={edits[row.id] ?? (row.member_limit?.toString() ?? '')}
                  onChange={(e) => setEdits(prev => ({ ...prev, [row.id]: e.target.value }))}
                />
                <Button
                  size="sm"
                  variant="outline"
                  className="h-8 text-xs"
                  onClick={() => saveLimit(row)}
                  disabled={edits[row.id] === undefined}
                >
                  Save
                </Button>
              </div>
            </GlassCard>
          ))}
        </div>
      )}
    </div>
  );
};

export default VerifiedEntitiesSection;
