import { useState } from 'react';
import { supabase } from '@/integrations/supabase/client';
import { Input } from '@/components/ui/input';
import { Button } from '@/components/ui/button';
import { Label } from '@/components/ui/label';
import { Search, Loader2, ShieldCheck, ShieldAlert } from 'lucide-react';
import { toast } from 'sonner';
import { yearTier, yearLabel } from '@/lib/yearTier';

interface LookupRow {
  user_id: string;
  nickname: string;
  full_name: string | null;
  email: string | null;
  year_of_study: number | null;
  student_id_number: string | null;
  tribe: string | null;
  tribe_id: string | null;
  status: string | null;
  is_verified: boolean;
  avatar_url: string | null;
}

const StudentIdLookup = () => {
  const [query, setQuery] = useState('');
  const [loading, setLoading] = useState(false);
  const [searched, setSearched] = useState(false);
  const [results, setResults] = useState<LookupRow[]>([]);

  const runSearch = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!query.trim()) return;
    setLoading(true);
    setSearched(true);
    const { data, error } = await supabase.rpc('admin_lookup_student_id' as any, {
      _student_id: query.trim(),
    });
    setLoading(false);
    if (error) { toast.error(error.message); return; }
    setResults((data as unknown as LookupRow[]) || []);
  };

  return (
    <div className="space-y-5">
      <header>
        <h2 className="text-xl font-bold text-foreground">Reverse ID Lookup</h2>
        <p className="text-sm text-muted-foreground">
          Search exactly by Student ID. Tribe Admins are scoped to their college; Super Admins see all.
        </p>
      </header>

      <form onSubmit={runSearch} className="flex gap-2 items-end">
        <div className="flex-1">
          <Label>Student ID</Label>
          <Input
            value={query}
            onChange={(e) => setQuery(e.target.value.toUpperCase())}
            placeholder="Exact ID, e.g. ABCD1234"
            className="font-mono tracking-wider"
          />
        </div>
        <Button type="submit" disabled={loading || !query.trim()}>
          {loading ? <Loader2 className="w-4 h-4 animate-spin" /> : <><Search className="w-4 h-4 mr-1" />Search</>}
        </Button>
      </form>

      {searched && !loading && results.length === 0 && (
        <div className="rounded-2xl border border-border bg-card p-6 text-center text-sm text-muted-foreground">
          No registered student matches this ID number.
        </div>
      )}

      <div className="space-y-3">
        {results.map((r) => {
          const tier = yearTier(r.year_of_study ?? undefined);
          return (
            <div key={r.user_id} className={`rounded-2xl border bg-card p-4 ring-2 ${tier.ringClass}/40`}>
              <div className="flex items-start gap-3">
                <div className={`w-12 h-12 rounded-xl bg-gradient-to-br ${tier.gradientClass} flex items-center justify-center text-white font-bold`}>
                  {(r.full_name || r.nickname || '?').slice(0, 1).toUpperCase()}
                </div>
                <div className="flex-1 min-w-0">
                  <div className="flex items-center gap-2 flex-wrap">
                    <h3 className="font-semibold text-foreground truncate">{r.full_name || r.nickname}</h3>
                    <span className={`text-[10px] px-2 py-0.5 rounded-full border ${tier.badgeClass}`}>
                      {tier.label} · {yearLabel(r.year_of_study ?? undefined)}
                    </span>
                    {r.is_verified
                      ? <span className="flex items-center gap-1 text-[10px] text-emerald-600"><ShieldCheck className="w-3 h-3" /> verified</span>
                      : <span className="flex items-center gap-1 text-[10px] text-amber-600"><ShieldAlert className="w-3 h-3" /> unverified</span>}
                  </div>
                  <dl className="mt-2 grid grid-cols-2 gap-x-3 gap-y-1 text-xs">
                    <dt className="text-muted-foreground">Email</dt><dd className="text-foreground truncate">{r.email || '—'}</dd>
                    <dt className="text-muted-foreground">Student ID</dt><dd className="font-mono text-foreground">{r.student_id_number}</dd>
                    <dt className="text-muted-foreground">College</dt><dd className="text-foreground truncate">{r.tribe || '—'}</dd>
                    <dt className="text-muted-foreground">Status</dt><dd className="text-foreground">{r.status || 'active'}</dd>
                  </dl>
                </div>
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
};

export default StudentIdLookup;
