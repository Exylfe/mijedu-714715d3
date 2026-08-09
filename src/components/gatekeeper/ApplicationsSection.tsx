import { useCallback, useEffect, useState } from 'react';
import { supabase } from '@/integrations/supabase/client';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { toast } from 'sonner';
import { CheckCircle2, XCircle, Loader2, Mail, Building2, Radio } from 'lucide-react';

interface PendingApplication {
  id: string;
  user_id: string;
  nickname: string | null;
  entity_application: 'brand_pending' | 'media_pending';
  entity_application_name: string | null;
  created_at: string;
}

const ApplicationsSection = () => {
  const [applications, setApplications] = useState<PendingApplication[]>([]);
  const [emails, setEmails] = useState<Record<string, string>>({});
  const [loading, setLoading] = useState(true);
  const [processingId, setProcessingId] = useState<string | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    // Pending Brand/Media applications (profiles.entity_application set)
    const { data } = await supabase
      .from('profiles')
      .select('id, user_id, nickname, entity_application, entity_application_name, created_at')
      .not('entity_application', 'is', null)
      .order('created_at', { ascending: false });
    const apps = (data as unknown as PendingApplication[]) || [];
    setApplications(apps);

    // profiles has no email column — best-effort lookup via nickname_to_email
    const emailMap: Record<string, string> = {};
    const results = await Promise.all(
      apps.map(async (a) => {
        if (!a.nickname) return null;
        const { data: email } = await supabase.rpc('nickname_to_email', { _nickname: a.nickname });
        return email ? { id: a.id, email } : null;
      })
    );
    results.forEach((r) => { if (r) emailMap[r.id] = r.email; });
    setEmails(emailMap);
    setLoading(false);
  }, []);

  useEffect(() => { load(); }, [load]);

  const review = async (app: PendingApplication, approve: boolean) => {
    setProcessingId(app.id);
    const { error } = await supabase.rpc('promote_entity_application', {
      p_profile_id: app.id,
      p_approve: approve,
    });
    setProcessingId(null);
    if (error) {
      toast.error(`Error reviewing application: ${error.message}`);
      return;
    }
    toast.success(
      approve ? `${app.entity_application_name || 'Applicant'} approved!` : 'Application rejected'
    );
    load();
  };

  if (loading) {
    return <div className="flex justify-center py-16"><Loader2 className="w-6 h-6 animate-spin text-primary" /></div>;
  }

  return (
    <div className="space-y-4">
      <div>
        <h2 className="text-lg font-bold text-foreground">Applications</h2>
        <p className="text-xs text-muted-foreground">Pending Brand / Media Hub entity applications</p>
      </div>

      {applications.length === 0 ? (
        <div className="text-center py-12 text-sm text-muted-foreground rounded-xl border border-border/50 bg-card/40">
          No pending applications — new Brand / Media Hub applicants will appear here.
        </div>
      ) : (
        applications.map((app) => (
          <div key={app.id} className="flex items-center justify-between gap-3 p-3 rounded-xl bg-card border border-border/50 flex-wrap">
            <div className="min-w-0 flex-1">
              <div className="flex items-center gap-2 flex-wrap">
                {app.entity_application === 'brand_pending'
                  ? <Building2 className="w-4 h-4 text-primary" />
                  : <Radio className="w-4 h-4 text-secondary" />}
                <span className="font-medium text-foreground truncate">{app.entity_application_name || app.nickname || 'Unnamed applicant'}</span>
                <Badge variant="outline" className="text-[10px] uppercase">
                  {app.entity_application === 'brand_pending' ? 'Brand' : 'Media Hub'}
                </Badge>
              </div>
              {app.nickname && (
                <p className="text-xs text-muted-foreground flex items-center gap-1 truncate">
                  @{app.nickname} · {new Date(app.created_at).toLocaleDateString()}
                </p>
              )}
              {emails[app.id] && (
                <p className="text-xs text-muted-foreground flex items-center gap-1 truncate">
                  <Mail className="w-3 h-3" /> {emails[app.id]}
                </p>
              )}
            </div>
            <div className="flex gap-2">
              <Button
                size="sm"
                onClick={() => review(app, true)}
                disabled={processingId === app.id}
                className="gap-1"
              >
                {processingId === app.id ? <Loader2 className="w-3 h-3 animate-spin" /> : <CheckCircle2 className="w-3 h-3" />}
                Approve
              </Button>
              <Button
                size="sm"
                variant="outline"
                onClick={() => review(app, false)}
                disabled={processingId === app.id}
                className="gap-1 text-destructive hover:bg-destructive/10"
              >
                <XCircle className="w-3 h-3" />
                Reject
              </Button>
            </div>
          </div>
        ))
      )}
    </div>
  );
};

export default ApplicationsSection;
