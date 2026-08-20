import { useCallback, useEffect, useState } from 'react';
import { supabase } from '@/integrations/supabase/client';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import {
  Select, SelectContent, SelectItem, SelectTrigger, SelectValue,
} from '@/components/ui/select';
import { Badge } from '@/components/ui/badge';
import { toast } from 'sonner';
import { UserPlus, Loader2, Copy, RefreshCw, Ban, Trash2, Crown, Users } from 'lucide-react';

interface TeamMember {
  id: string;
  user_id: string;
  team_role: string;
  created_at: string;
  nickname?: string;
  avatar_url?: string | null;
}

interface PendingInvite {
  id: string;
  email: string;
  team_role: string;
  token: string;
  created_at: string;
  expires_at: string;
}

interface Props {
  entityType: 'brand' | 'page';
  entityId: string;
  currentUserId: string;
  isSuperAdmin?: boolean;
}

const ROLE_LABEL: Record<string, string> = {
  owner: 'Owner',
  admin: 'Admin',
  editor: 'Editor',
  viewer: 'Viewer',
};

const INVITE_ROLES = ['admin', 'editor', 'viewer'] as const;

type TeamRole = 'owner' | 'admin' | 'editor' | 'viewer';

/**
 * Team management for brand/page entities (§6.5): list current members,
 * invite team members (email + role), manage pending invites (copy link /
 * resend / revoke), remove members. The owner row can never be removed —
 * enforced client-side AND by RLS (no_brand_page_owner_removal).
 */
const TeamPanel = ({ entityType, entityId, currentUserId, isSuperAdmin = false }: Props) => {
  const [members, setMembers] = useState<TeamMember[]>([]);
  const [invites, setInvites] = useState<PendingInvite[]>([]);
  const [loading, setLoading] = useState(true);
  const [inviteEmail, setInviteEmail] = useState('');
  const [inviteRole, setInviteRole] = useState<TeamRole>('editor');
  const [sending, setSending] = useState(false);
  const [actingId, setActingId] = useState<string | null>(null);

  const canManage = isSuperAdmin || members.some(m => m.user_id === currentUserId && (m.team_role === 'owner' || m.team_role === 'admin'));

  const load = useCallback(async () => {
    setLoading(true);
    const { data: membersData } = await supabase
      .from('entity_members')
      .select('id, user_id, team_role, created_at')
      .eq('entity_type', entityType)
      .eq('entity_id', entityId);

    let withNames: TeamMember[] = (membersData as TeamMember[]) || [];
    if (withNames.length > 0) {
      const userIds = [...new Set(withNames.map(m => m.user_id))];
      const { data: profiles } = await supabase
        .from('profiles')
        .select('user_id, nickname, avatar_url')
        .in('user_id', userIds);
      const nameMap = new Map((profiles || []).map(p => [p.user_id, p]));
      withNames = withNames.map(m => ({
        ...m,
        nickname: nameMap.get(m.user_id)?.nickname,
        avatar_url: nameMap.get(m.user_id)?.avatar_url,
      }));
    }

    const { data: invitesData } = await supabase
      .from('entity_invites')
      .select('id, email, team_role, token, created_at, expires_at')
      .eq('entity_type', entityType)
      .eq('entity_id', entityId)
      .eq('status', 'pending')
      .order('created_at', { ascending: false });

    setMembers(withNames);
    setInvites((invitesData as PendingInvite[]) || []);
    setLoading(false);
  }, [entityType, entityId]);

  useEffect(() => { load(); }, [load]);

  const sendInvite = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!inviteEmail.trim()) { toast.error('Enter an email address'); return; }
    setSending(true);
    const { error } = await supabase.from('entity_invites').insert({
      entity_type: entityType,
      entity_id: entityId,
      email: inviteEmail.trim().toLowerCase(),
      team_role: inviteRole,
      invited_by: currentUserId,
    });
    setSending(false);
    if (error) {
      toast.error(error.message);
      return;
    }
    toast.success('Invite sent! Share the invite link with them.');
    setInviteEmail('');
    load();
  };

  const copyLink = async (invite: PendingInvite) => {
    const url = `${window.location.origin}/invite/${invite.token}`;
    try {
      await navigator.clipboard.writeText(url);
      toast.success('Invite link copied');
    } catch {
      toast.error('Could not copy link');
    }
  };

  const revokeInvite = async (invite: PendingInvite) => {
    setActingId(invite.id);
    const { error } = await supabase
      .from('entity_invites')
      .update({ status: 'revoked' })
      .eq('id', invite.id);
    setActingId(null);
    if (error) { toast.error(error.message); return; }
    toast.success('Invite revoked');
    load();
  };

  const resendInvite = async (invite: PendingInvite) => {
    setActingId(invite.id);
    // Revoke the old invite and issue a fresh token.
    await supabase.from('entity_invites').update({ status: 'revoked' }).eq('id', invite.id);
    const { error } = await supabase.from('entity_invites').insert({
      entity_type: entityType,
      entity_id: entityId,
      email: invite.email,
      team_role: invite.team_role as TeamRole,
      invited_by: currentUserId,
    });
    setActingId(null);
    if (error) { toast.error(error.message); return; }
    toast.success('New invite created — copy the fresh link');
    load();
  };

  const removeMember = async (member: TeamMember) => {
    if (member.team_role === 'owner') { toast.error('The owner cannot be removed'); return; }
    if (!confirm(`Remove ${member.nickname || member.user_id} from this team?`)) return;
    setActingId(member.id);
    const { error } = await supabase.from('entity_members').delete().eq('id', member.id);
    setActingId(null);
    if (error) {
      toast.error(error.message);
      return;
    }
    toast.success('Member removed');
    load();
  };

  const changeRole = async (member: TeamMember, role: string) => {
    if (member.team_role === 'owner') { toast.error("The owner's role cannot be changed"); return; }
    setActingId(member.id);
    const { error } = await supabase
      .from('entity_members')
      .update({ team_role: role as TeamRole })
      .eq('id', member.id);
    setActingId(null);
    if (error) { toast.error(error.message); return; }
    toast.success('Role updated');
    load();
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
      {/* Invite form */}
      {canManage && (
        <form onSubmit={sendInvite} className="p-4 rounded-2xl border border-border/50 bg-card">
          <h3 className="text-sm font-semibold text-foreground flex items-center gap-2 mb-3">
            <UserPlus className="w-4 h-4 text-primary" />
            Invite team member
          </h3>
          <div className="space-y-3">
            <div>
              <Label>Email</Label>
              <Input
                type="email"
                value={inviteEmail}
                onChange={(e) => setInviteEmail(e.target.value)}
                placeholder="teammate@example.com"
                autoComplete="off"
              />
            </div>
            <div>
              <Label>Team role</Label>
              <Select value={inviteRole} onValueChange={(v) => setInviteRole(v as TeamRole)}>
                <SelectTrigger><SelectValue /></SelectTrigger>
                <SelectContent>
                  {INVITE_ROLES.map(r => (
                    <SelectItem key={r} value={r}>{ROLE_LABEL[r]}</SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <Button type="submit" disabled={sending} className="w-full min-h-[44px] bg-gradient-to-r from-primary to-secondary">
              {sending ? <Loader2 className="w-4 h-4 animate-spin" /> : 'Send Invite'}
            </Button>
            <p className="text-[11px] text-muted-foreground">
              The invite link is created immediately — share it with them (they'll join with their email).
            </p>
          </div>
        </form>
      )}

      {/* Pending invites */}
      {canManage && invites.length > 0 && (
        <div>
          <h3 className="text-sm font-semibold text-foreground mb-2">
            Pending invites ({invites.length})
          </h3>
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

      {/* Members */}
      <div>
        <h3 className="text-sm font-semibold text-foreground mb-2 flex items-center gap-2">
          <Users className="w-4 h-4 text-primary" />
          Team members ({members.length})
        </h3>
        {members.length === 0 ? (
          <p className="text-sm text-muted-foreground">No team members yet.</p>
        ) : (
          <div className="space-y-2">
            {members.map(member => {
              const isOwner = member.team_role === 'owner';
              const isSelf = member.user_id === currentUserId;
              return (
                <div key={member.id} className="p-3 rounded-xl border border-border/50 bg-card flex items-center justify-between gap-2">
                  <div className="flex items-center gap-3 min-w-0">
                    {member.avatar_url ? (
                      <img src={member.avatar_url} alt="" className="w-9 h-9 rounded-full object-cover shrink-0" />
                    ) : (
                      <div className="w-9 h-9 rounded-full bg-muted flex items-center justify-center shrink-0 text-xs font-semibold text-muted-foreground">
                        {(member.nickname || '?').slice(0, 2).toUpperCase()}
                      </div>
                    )}
                    <div className="min-w-0">
                      <p className="text-sm font-medium text-foreground truncate flex items-center gap-1.5">
                        {member.nickname || 'Member'}
                        {isSelf && <span className="text-[10px] text-muted-foreground">(you)</span>}
                      </p>
                      <p className="text-[11px] text-muted-foreground truncate">{member.user_id.slice(0, 8)}</p>
                    </div>
                  </div>

                  <div className="flex items-center gap-2 shrink-0">
                    {isOwner ? (
                      <Badge className="gap-1 bg-amber-500/15 text-amber-600 border-amber-500/30">
                        <Crown className="w-3 h-3" /> Owner
                      </Badge>
                    ) : canManage ? (
                      <Select value={member.team_role} onValueChange={(r) => changeRole(member, r)} disabled={actingId === member.id}>
                        <SelectTrigger className="h-8 w-24 text-xs">
                          <SelectValue />
                        </SelectTrigger>
                        <SelectContent>
                          {INVITE_ROLES.map(r => (
                            <SelectItem key={r} value={r}>{ROLE_LABEL[r]}</SelectItem>
                          ))}
                        </SelectContent>
                      </Select>
                    ) : (
                      <Badge variant="outline">{ROLE_LABEL[member.team_role]}</Badge>
                    )}

                    {canManage && !isOwner && !isSelf && (
                      <Button
                        size="icon"
                        variant="ghost"
                        className="h-8 w-8 text-destructive"
                        disabled={actingId === member.id}
                        onClick={() => removeMember(member)}
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </Button>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
};

export default TeamPanel;
