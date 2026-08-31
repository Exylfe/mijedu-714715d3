import { useState } from 'react';
import { motion } from 'framer-motion';
import { Search, Users, Clock, CheckCircle2, AlertTriangle } from 'lucide-react';
import { Input } from '@/components/ui/input';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import {
  AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent,
  AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle,
} from '@/components/ui/alert-dialog';
import MemberCard from './MemberCard';
import GlassCard from './GlassCard';
import { toast } from 'sonner';
import { supabase } from '@/integrations/supabase/client';
import { useAuth } from '@/hooks/useAuth';


interface Member {
  id: string;
  user_id: string;
  nickname: string;
  tribe: string;
  tribe_type: 'college' | 'media';
  is_verified: boolean;
  created_at: string;
  last_active_at?: string | null;
  has_student_id?: boolean;
}

interface Tribe {
  id: string;
  name: string;
  type: string;
}

interface MembersSectionProps {
  allMembers: Member[];
  pendingMembers: Member[];
  /** Live database counts (not just the loaded page). */
  totalCount?: number;
  verifiedTotal?: number;
  pendingTotal?: number;
  processingId: string | null;
  setProcessingId: (id: string | null) => void;
  onRefresh: () => void;
  showTribe?: boolean;
  isSuperAdmin?: boolean;
  adminTribe?: string | null;
  filterTribe?: string | null;
  tribes?: Tribe[];
  userRoles?: Record<string, string>;
  onRoleChange?: (member: Member, newRole: string) => void;
}

const MembersSection = ({ 
  allMembers, 
  pendingMembers, 
  totalCount,
  verifiedTotal,
  pendingTotal,
  processingId, 
  setProcessingId,
  onRefresh,
  showTribe,
  isSuperAdmin,
  adminTribe,
  filterTribe,
  tribes = [],
  userRoles = {},
  onRoleChange
}: MembersSectionProps) => {
  const [searchQuery, setSearchQuery] = useState('');
  const [activeTab, setActiveTab] = useState('all');
  const [pendingDelete, setPendingDelete] = useState<Member | null>(null);
  const [confirmText, setConfirmText] = useState('');

  // For tribe_admin: filter out super_admin and vip_brand users from the list
  const visibleMembers = isSuperAdmin 
    ? allMembers 
    : allMembers.filter(m => {
        const memberRole = userRoles[m.user_id];
        return memberRole !== 'super_admin' && memberRole !== 'vip_brand';
      });

  const filteredAllMembers = visibleMembers;
  const filteredPendingMembers = visibleMembers.filter(m => !m.is_verified);

  const verifiedMembers = filteredAllMembers.filter(m => m.is_verified);

  // Tab counts use the live database totals when provided, so they agree with
  // the dashboard and Explore instead of counting only the loaded page.
  const allTabCount = totalCount ?? filteredAllMembers.length;
  const pendingTabCount = pendingTotal ?? filteredPendingMembers.length;
  const verifiedTabCount = verifiedTotal ?? verifiedMembers.length;

  const filterMembers = (members: Member[]) => {
    if (!searchQuery) return members;
    const query = searchQuery.toLowerCase();
    return members.filter(m => 
      m.nickname.toLowerCase().includes(query) ||
      m.tribe.toLowerCase().includes(query)
    );
  };

  const displayMembers = activeTab === 'pending' 
    ? filterMembers(filteredPendingMembers)
    : activeTab === 'verified'
    ? filterMembers(verifiedMembers)
    : filterMembers(filteredAllMembers);

  const handleApprove = async (member: Member) => {
    setProcessingId(member.id);
    const { error } = await supabase.rpc('admin_set_verification' as any, {
      profile_id: member.id,
      verified: true,
      admin_tribe: isSuperAdmin ? null : adminTribe ?? null,
    });

    if (error) {
      toast.error('Failed to approve user');
    } else {
      toast.success(`${member.nickname} has been verified!`);
      onRefresh();
    }
    setProcessingId(null);
  };

  const handleBan = async (member: Member) => {
    setProcessingId(member.id);
    const { error } = await supabase.rpc('admin_set_verification' as any, {
      profile_id: member.id,
      verified: false,
      admin_tribe: isSuperAdmin ? null : adminTribe ?? null,
    });

    if (error) {
      toast.error('Failed to ban user');
    } else {
      toast.success(`${member.nickname} has been banned`);
      onRefresh();
    }
    setProcessingId(null);
  };

  const handleMakeAdmin = async (member: Member, role: string, tribeOverride?: string) => {
    setProcessingId(member.id);
    
    // Check if role already exists
    const { data: existingRole } = await supabase
      .from('user_roles')
      .select('id')
      .eq('user_id', member.user_id)
      .eq('role', role as any)
      .maybeSingle();

    if (existingRole) {
      toast.info(`${member.nickname} already has this role`);
      setProcessingId(null);
      return;
    }

    // Insert new role
    const tribeValue = role === 'tribe_admin' ? (tribeOverride || member.tribe) : null;
    const { error } = await supabase
      .from('user_roles')
      .insert({
        user_id: member.user_id,
        role: role as any,
        tribe: tribeValue
      });

    if (error) {
      toast.error('Failed to assign role');
      console.error(error);
      setProcessingId(null);
      return;
    }

    // AUTO-CREATE SHOP: If promoting to vip_brand, automatically create a brand/shop hub
    if (role === 'vip_brand') {
      const brandName = member.nickname + "'s Shop";
      
      // Update profile with brand info
      await supabase
        .from('profiles')
        .update({
          brand_name: brandName,
          brand_description: `Official shop for ${member.nickname}`
        })
        .eq('user_id', member.user_id);

      // Create entry in brands table
      const { error: brandError } = await supabase
        .from('brands')
        .insert({
          user_id: member.user_id,
          brand_name: brandName,
          is_active: true
        });

      if (brandError) {
        console.error('Brand creation error:', brandError);
        toast.warning(`${member.nickname} promoted to Brand Owner, but shop hub had an issue`);
      } else {
        toast.success(`${member.nickname} is now a Brand Owner with an auto-generated Shop Hub!`);
      }
    } else {
      toast.success(`${member.nickname} is now a ${role.replace('_', ' ')}`);
    }

    onRefresh();
    setProcessingId(null);
  };

  const handleRevokeAdmin = async (member: Member) => {
    setProcessingId(member.id);
    
    const { error } = await supabase
      .from('user_roles')
      .delete()
      .eq('user_id', member.user_id)
      .neq('role', 'user');

    if (error) {
      toast.error('Failed to revoke admin');
      console.error(error);
    } else {
      toast.success(`Admin privileges revoked for ${member.nickname}`);
      onRefresh();
    }
    setProcessingId(null);
  };

  const handleDeleteUser = (member: Member) => {
    setPendingDelete(member);
    setConfirmText('');
  };

  const confirmDeleteUser = async () => {
    if (!pendingDelete) return;
    const member = pendingDelete;
    setProcessingId(member.id);
    try {
      const res = await supabase.functions.invoke('delete-user-account', {
        body: { targetUserId: member.user_id },
      });
      if (res.error) {
        toast.error('Failed to delete account');
        console.error(res.error);
      } else {
        toast.success(`${member.nickname}'s account has been permanently deleted`);
        onRefresh();
      }
    } catch (error) {
      console.error('Delete error:', error);
      toast.error('Failed to delete account');
    }
    setProcessingId(null);
    setPendingDelete(null);
    setConfirmText('');
  };

  return (
    <div className="space-y-4">
      {filterTribe && (
        <div className="flex items-center gap-2">
          <span className="px-3 py-1.5 rounded-full bg-primary/10 text-primary text-sm font-medium">
            Showing: {filterTribe}
          </span>
        </div>
      )}

      <motion.div
        initial={{ opacity: 0, y: 10 }}
        animate={{ opacity: 1, y: 0 }}
      >
        <GlassCard className="p-3">
          <div className="relative">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-muted-foreground" />
            <Input
              placeholder="Search members..."
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              className="pl-10 bg-transparent border-0 focus-visible:ring-0"
            />
          </div>
        </GlassCard>
      </motion.div>

      <Tabs value={activeTab} onValueChange={setActiveTab}>
        <TabsList className="w-full grid grid-cols-3 bg-muted/30 p-1 rounded-xl">
          <TabsTrigger 
            value="all"
            className="rounded-lg data-[state=active]:bg-card data-[state=active]:shadow-sm"
          >
            <Users className="w-4 h-4 mr-1.5" />
            All ({allTabCount})
          </TabsTrigger>
          <TabsTrigger 
            value="pending"
            className="rounded-lg data-[state=active]:bg-card data-[state=active]:shadow-sm"
          >
            <Clock className="w-4 h-4 mr-1.5" />
            Pending ({pendingTabCount})
          </TabsTrigger>
          <TabsTrigger 
            value="verified"
            className="rounded-lg data-[state=active]:bg-card data-[state=active]:shadow-sm"
          >
            <CheckCircle2 className="w-4 h-4 mr-1.5" />
            Verified ({verifiedTabCount})
          </TabsTrigger>
        </TabsList>

        <TabsContent value={activeTab} className="mt-4">
          {displayMembers.length === 0 ? (
            <GlassCard className="p-8 text-center">
              <Users className="w-12 h-12 text-muted-foreground mx-auto mb-3" />
              <p className="text-foreground font-medium">No members found</p>
              <p className="text-sm text-muted-foreground">
                {searchQuery ? 'Try a different search term' : 'Members will appear here'}
              </p>
            </GlassCard>
          ) : (
            <div className="space-y-2">
               {displayMembers.map((member, index) => (
                <MemberCard
                  key={member.id}
                  member={member}
                  index={index}
                  processingId={processingId}
                  onApprove={handleApprove}
                  onBan={handleBan}
                  onMakeAdmin={handleMakeAdmin}
                  onRevokeAdmin={handleRevokeAdmin}
                  onDeleteUser={isSuperAdmin ? handleDeleteUser : undefined}
                  showTribe={showTribe}
                  tribes={tribes}
                  userRoles={userRoles}
                  onRoleChange={onRoleChange}
                  isSuperAdmin={isSuperAdmin}
                />
              ))}
            </div>
          )}
        </TabsContent>
      </Tabs>

      <AlertDialog open={!!pendingDelete} onOpenChange={(o) => { if (!o) { setPendingDelete(null); setConfirmText(''); } }}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle className="flex items-center gap-2 text-destructive">
              <AlertTriangle className="w-5 h-5" />
              Permanently delete this account?
            </AlertDialogTitle>
            <AlertDialogDescription>
              Are you absolutely sure you want to permanently delete{' '}
              <span className="font-semibold text-foreground">{pendingDelete?.nickname}</span>'s
              account? This will erase their profile, posts, and login credentials. This action cannot be undone.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <div className="space-y-2">
            <p className="text-xs text-muted-foreground">
              Type <span className="font-mono font-semibold">DELETE</span> to confirm:
            </p>
            <Input
              value={confirmText}
              onChange={(e) => setConfirmText(e.target.value)}
              placeholder="DELETE"
              className="font-mono"
              autoFocus
            />
          </div>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancel</AlertDialogCancel>
            <AlertDialogAction
              disabled={confirmText !== 'DELETE'}
              onClick={confirmDeleteUser}
              className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
            >
              Permanently delete
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
};

export default MembersSection;
