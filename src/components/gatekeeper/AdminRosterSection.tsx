import { useCallback, useEffect, useState } from 'react';
import { supabase } from '@/integrations/supabase/client';
import { useAuth } from '@/hooks/useAuth';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Badge } from '@/components/ui/badge';
import { toast } from 'sonner';
import { Crown, Shield, Trash2, Loader2, Mail, UserCog } from 'lucide-react';

interface SuperAdminRow {
  user_id: string;
  nickname?: string | null;
  is_platform_owner: boolean;
}

const AdminRosterSection = () => {
  const { isPlatformOwner } = useAuth();
  const [superAdmins, setSuperAdmins] = useState<SuperAdminRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [inviteEmail, setInviteEmail] = useState('');
  const [inviteBusy, setInviteBusy] = useState(false);
  const [processingId, setProcessingId] = useState<string | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    const { data: saData } = await supabase
      .from('user_roles')
      .select('user_id')
      .eq('role', 'super_admin');
    if (saData && saData.length > 0) {
      const saUserIds = saData.map((r) => r.user_id);
      const { data: saProfiles } = await supabase
        .from('profiles')
        .select('user_id, nickname, is_platform_owner')
        .in('user_id', saUserIds);
      const profileMap = new Map((saProfiles || []).map((p) => [p.user_id, p]));
      setSuperAdmins(saUserIds.map((uid) => ({
        user_id: uid,
        nickname: profileMap.get(uid)?.nickname ?? null,
        is_platform_owner: !!profileMap.get(uid)?.is_platform_owner,
      })));
    } else {
      setSuperAdmins([]);
    }
    setLoading(false);
  }, []);

  useEffect(() => { load(); }, [load]);

  // Only the platform owner manages the roster — the sidebar item is hidden for others anyway
  if (!isPlatformOwner) return null;

  const invite = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!inviteEmail.trim()) { toast.error('Enter an email address'); return; }
    setInviteBusy(true);
    const { data: uid, error: lookupErr } = await supabase.rpc('admin_get_user_id_by_email', {
      p_email: inviteEmail.trim(),
    });
    if (lookupErr || !uid) {
      setInviteBusy(false);
      toast.error('User not found', { description: 'No account with that email. They must sign up first.' });
      return;
    }
    const { error: insertErr } = await supabase
      .from('user_roles')
      .insert({ user_id: uid, role: 'super_admin' });
    setInviteBusy(false);
    if (insertErr) { toast.error('Could not add super admin', { description: insertErr.message }); return; }
    toast.success('Super admin added');
    setInviteEmail('');
    load();
  };

  const remove = async (row: SuperAdminRow) => {
    if (row.is_platform_owner) { toast.error('The platform owner cannot be removed'); return; }
    if (!confirm(`Remove ${row.nickname || row.user_id} from super admins?`)) return;
    setProcessingId(row.user_id);
    const { error } = await supabase
      .from('user_roles')
      .delete()
      .eq('user_id', row.user_id)
      .eq('role', 'super_admin');
    setProcessingId(null);
    if (error) { toast.error('Could not remove super admin', { description: error.message }); return; }
    toast.success('Super admin removed');
    load();
  };

  if (loading) {
    return <div className="flex justify-center py-16"><Loader2 className="w-6 h-6 animate-spin text-primary" /></div>;
  }

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between flex-wrap gap-3">
        <div>
          <h2 className="text-lg font-bold text-foreground flex items-center gap-2">
            <UserCog className="w-5 h-5 text-primary" />
            Admin Roster
          </h2>
          <p className="text-xs text-muted-foreground">
            Add or remove super admins. Only the platform owner manages this roster.
          </p>
        </div>
      </div>

      <form onSubmit={invite} className="flex gap-2 items-end flex-wrap">
        <div className="flex-1 min-w-[220px]">
          <Label htmlFor="admin-email" className="text-xs text-muted-foreground mb-1 block">Invite by email</Label>
          <Input
            id="admin-email"
            type="email"
            placeholder="user@example.com"
            value={inviteEmail}
            onChange={(e) => setInviteEmail(e.target.value)}
          />
        </div>
        <Button type="submit" disabled={inviteBusy} className="gap-2">
          {inviteBusy ? <Loader2 className="w-4 h-4 animate-spin" /> : <Mail className="w-4 h-4" />}
          Add
        </Button>
      </form>

      <div className="space-y-2">
        {superAdmins.length === 0 && (
          <p className="text-sm text-muted-foreground">No super admins found.</p>
        )}
        {superAdmins.map((row) => (
          <div key={row.user_id} className="flex items-center justify-between gap-3 px-4 py-3 rounded-xl bg-card border border-border/50">
            <div className="flex items-center gap-3 min-w-0">
              {row.is_platform_owner
                ? <Crown className="w-4 h-4 text-amber-500 flex-shrink-0" />
                : <Shield className="w-4 h-4 text-primary flex-shrink-0" />}
              <div className="min-w-0">
                <p className="text-sm font-medium text-foreground truncate">{row.nickname || 'Unnamed admin'}</p>
                <p className="text-xs text-muted-foreground font-mono truncate">{row.user_id}</p>
              </div>
            </div>
            {row.is_platform_owner ? (
              <Badge variant="outline" className="flex-shrink-0">Owner</Badge>
            ) : (
              <Button
                onClick={() => remove(row)}
                disabled={processingId === row.user_id}
                variant="outline"
                size="sm"
                className="gap-1 text-destructive hover:bg-destructive/10 flex-shrink-0"
              >
                {processingId === row.user_id ? <Loader2 className="w-3 h-3 animate-spin" /> : <Trash2 className="w-3 h-3" />}
                Remove
              </Button>
            )}
          </div>
        ))}
      </div>
    </div>
  );
};

export default AdminRosterSection;
