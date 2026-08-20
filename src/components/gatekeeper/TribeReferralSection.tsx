import { useCallback, useEffect, useState } from 'react';
import { supabase } from '@/integrations/supabase/client';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import {
  Select, SelectContent, SelectItem, SelectTrigger, SelectValue,
} from '@/components/ui/select';
import { toast } from 'sonner';
import { UserPlus, Loader2, Copy, RefreshCw, Ban, Building2 } from 'lucide-react';
import { useAuth } from '@/hooks/useAuth';

type TeamRole = 'owner' | 'admin' | 'editor' | 'viewer';

interface TribeOption { id: string; name: string; type: string }
interface PendingInvite {
  id: string;
  email: string;
  team_role: string;
  token: string;
  created_at: string;
  expires_at: string;
}

const ROLE_LABEL: Record<string, string> = {
  owner: 'Owner',
  admin: 'Admin',
  editor: 'Editor',
  viewer: 'Viewer',
};

/**
 * Tribe-referral invite form for /gatekeeper (§6.5). Uses the same
 * entity_invites mechanism with entity_type='tribe'. Acceptance inserts into
 * user_roles as tribe_admin (team_role on the invite is informational only).
 */
const TribeReferralSection = () => {
  const { user, isSuperAdmin, adminTribe } = useAuth();
  const [tribes, setTribes] = useState<TribeOption[]>([]);
  const [tribeId, setTribeId] = useState<string>('');
  const [tribeName, setTribeName] = useState<string>('');
  const [invites, setInvites] = useState<PendingInvite[]>([]);
  const [email, setEmail] = useState('');
  const [teamRole, setTeamRole] = useState<TeamRole>('editor');
  const [sending, setSending] = useState(false);
  const [actingId, setActingId] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);

  // Resolve the tribe this admin manages.
  useEffect(() => {
    (async () => {
      if (!user) { setLoading(false); return; }

      let targetTribeId: string | null = null;
      if (isSuperAdmin) {
        const { data: allTribes } = await supabase
          .from('tribes')
          .select('id, name, type')
          .order('name');
        setTribes((allTribes as TribeOption[]) || []);
        if (tribes.length === 0 && allTribes && allTribes.length > 0) {
          targetTribeId = allTribes[0].id;
          setTribeId(allTribes[0].id);
          setTribeName(allTribes[0].name);
        }
      } else {
        const { data: roles } = await supabase
          .from('user_roles')
          .select('tribe_id')
          .eq('user_id', user.id)
          .eq('role', 'tribe_admin')
          .maybeSingle();
        targetTribeId = (roles as { tribe_id: string | null } | null)?.tribe_id ?? null;
        if (targetTribeId) {
          const { data: tribe } = await supabase
            .from('tribes')
            .select('id, name, type')
            .eq('id', targetTribeId)
            .maybeSingle();
          if (tribe) {
            setTribeId(tribe.id);
            setTribeName(tribe.name);
          }
        }
      }
      setLoading(false);
    })();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [user, isSuperAdmin]);

  const loadInvites = useCallback(async (id: string) => {
    const { data } = await supabase
      .from('entity_invites')
      .select('id, email, team_role, token, created_at, expires_at')
      .eq('entity_type', 'tribe')
      .eq('entity_id', id)
      .eq('status', 'pending')
      .order('created_at', { ascending: false });
    setInvites((data as PendingInvite[]) || []);
  }, []);

  useEffect(() => {
    if (tribeId) loadInvites(tribeId);
  }, [tribeId, loadInvites]);

  const onTribeChange = (id: string) => {
    setTribeId(id);
    const t = tribes.find(x => x.id === id);
    setTribeName(t?.name ?? '');
  };

  const sendInvite = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!tribeId) { toast.error('Select a tribe first'); return; }
    if (!email.trim()) { toast.error('Enter an email address'); return; }
    setSending(true);
    const { error } = await supabase.from('entity_invites').insert({
      entity_type: 'tribe' as const,
      entity_id: tribeId,
      email: email.trim().toLowerCase(),
      team_role: teamRole,
      invited_by: user?.id,
    });
    setSending(false);
    if (error) { toast.error(error.message); return; }
    toast.success('Referral invite sent — share the link with them');
    setEmail('');
    loadInvites(tribeId);
  };

  const copyLink = async (invite: PendingInvite) => {
    try {
      await navigator.clipboard.writeText(`${window.location.origin}/invite/${invite.token}`);
      toast.success('Invite link copied');
    } catch {
      toast.error('Could not copy link');
    }
  };

  const revokeInvite = async (invite: PendingInvite) => {
    setActingId(invite.id);
    const { error } = await supabase.from('entity_invites').update({ status: 'revoked' }).eq('id', invite.id);
    setActingId(null);
    if (error) { toast.error(error.message); return; }
    toast.success('Invite revoked');
    loadInvites(tribeId);
  };

  const resendInvite = async (invite: PendingInvite) => {
    setActingId(invite.id);
    await supabase.from('entity_invites').update({ status: 'revoked' }).eq('id', invite.id);
    const { error } = await supabase.from('entity_invites').insert({
      entity_type: 'tribe' as const,
      entity_id: tribeId,
      email: invite.email,
      team_role: invite.team_role as TeamRole,
      invited_by: user?.id,
    });
    setActingId(null);
    if (error) { toast.error(error.message); return; }
    toast.success('New invite created — copy the fresh link');
    loadInvites(tribeId);
  };

  if (loading) {
    return (
      <div className="flex items-center justify-center py-10">
        <Loader2 className="w-6 h-6 animate-spin text-muted-foreground" />
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <div className="p-4 rounded-2xl border border-border/50 bg-card">
        <h3 className="text-sm font-semibold text-foreground flex items-center gap-2 mb-3">
          <UserPlus className="w-4 h-4 text-primary" />
          Invite a tribe admin (referral)
        </h3>
        {isSuperAdmin ? (
          <div className="mb-3">
            <Label>Tribe</Label>
            <Select value={tribeId} onValueChange={onTribeChange}>
              <SelectTrigger><SelectValue placeholder="Select a tribe" /></SelectTrigger>
              <SelectContent>
                {tribes.map(t => (
                  <SelectItem key={t.id} value={t.id}>
                    <span className="menu-label">{t.name}</span>
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
        ) : (
          <div className="mb-3 px-3 py-2 rounded-xl bg-muted/50 border border-border/50 text-sm text-foreground flex items-center gap-2">
            <Building2 className="w-4 h-4 text-primary" />
            {tribeName || adminTribe || 'Your tribe'}
          </div>
        )}
        <form onSubmit={sendInvite} className="space-y-3">
          <div>
            <Label>Email</Label>
            <Input
              type="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="admin@example.com"
              autoComplete="off"
            />
          </div>
          <div>
            <Label>Role (informational — all tribe admins are equal)</Label>
            <Select value={teamRole} onValueChange={(v) => setTeamRole(v as TeamRole)}>
              <SelectTrigger><SelectValue /></SelectTrigger>
              <SelectContent>
                {(['admin', 'editor', 'viewer'] as const).map(r => (
                  <SelectItem key={r} value={r}>{ROLE_LABEL[r]}</SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
          <Button type="submit" disabled={sending || !tribeId} className="w-full min-h-[44px] bg-gradient-to-r from-primary to-secondary">
            {sending ? <Loader2 className="w-4 h-4 animate-spin" /> : 'Send Referral Invite'}
          </Button>
        </form>
      </div>

      {invites.length > 0 && (
        <div>
          <h3 className="text-sm font-semibold text-foreground mb-2">Pending invites ({invites.length})</h3>
          <div className="space-y-2">
            {invites.map(inv => (
              <div key={inv.id} className="p-3 rounded-xl border border-border/50 bg-card flex items-center justify-between gap-2">
                <div className="min-w-0">
                  <p className="text-sm font-medium text-foreground truncate">{inv.email}</p>
                  <p className="text-[11px] text-muted-foreground">
                    {ROLE_LABEL[inv.team_role]} · expires {new Date(inv.expires_at).toLocaleDateString()}
                  </p>
                </div>
                <div className="flex gap-1 shrink-0">
                  <Button size="icon" variant="ghost" className="h-8 w-8" title="Copy invite link" onClick={() => copyLink(inv)}>
                    <Copy className="w-3.5 h-3.5" />
                  </Button>
                  <Button size="icon" variant="ghost" className="h-8 w-8" title="Resend (new link)" disabled={actingId === inv.id} onClick={() => resendInvite(inv)}>
                    <RefreshCw className="w-3.5 h-3.5" />
                  </Button>
                  <Button size="icon" variant="ghost" className="h-8 w-8 text-destructive" title="Revoke invite" disabled={actingId === inv.id} onClick={() => revokeInvite(inv)}>
                    <Ban className="w-3.5 h-3.5" />
                  </Button>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
};

export default TribeReferralSection;
