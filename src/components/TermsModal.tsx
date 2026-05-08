import { useState } from 'react';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription } from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { ScrollArea } from '@/components/ui/scroll-area';
import { ShieldCheck } from 'lucide-react';
import { useAuth } from '@/contexts/AuthContext';
import { supabase } from '@/integrations/supabase/client';
import { toast } from 'sonner';

const TermsModal = () => {
  const { user, profile, refreshProfile } = useAuth();
  const [submitting, setSubmitting] = useState(false);

  // Show only once: after admin approval (is_verified === true) and before terms accepted.
  // Cast because generated types may not include the new column yet.
  const acceptedAt = (profile as any)?.terms_accepted_at as string | null | undefined;
  const open = !!(user && profile && profile.is_verified && !acceptedAt);

  const handleAgree = async () => {
    if (!user) return;
    setSubmitting(true);
    const { error } = await supabase
      .from('profiles')
      .update({ terms_accepted_at: new Date().toISOString() } as any)
      .eq('user_id', user.id);
    setSubmitting(false);

    if (error) {
      toast.error('Could not save. Please try again.');
      return;
    }
    await refreshProfile();
    toast.success('Welcome to Mijedu!');
  };

  return (
    <Dialog open={open}>
      <DialogContent
        className="max-w-lg p-0 overflow-hidden border-primary/20 [&>button]:hidden"
        onPointerDownOutside={(e) => e.preventDefault()}
        onEscapeKeyDown={(e) => e.preventDefault()}
        onInteractOutside={(e) => e.preventDefault()}
      >
        <DialogHeader className="px-6 pt-6">
          <div className="w-12 h-12 rounded-full bg-gradient-to-br from-primary to-secondary flex items-center justify-center mb-3">
            <ShieldCheck className="w-6 h-6 text-primary-foreground" />
          </div>
          <DialogTitle className="text-xl gradient-text">Welcome — One Last Step</DialogTitle>
          <DialogDescription>
            You've been approved! Please review and accept Mijedu's Community Terms before continuing.
          </DialogDescription>
        </DialogHeader>

        <ScrollArea className="max-h-[45vh] px-6 my-4">
          <div className="text-sm text-muted-foreground space-y-3 pr-2">
            <p><strong className="text-foreground">1. Real Identity & Respect.</strong> Mijedu is built for verified Malawian students. Use your real student identity, treat fellow members and brands with respect, and keep conversations on-topic for your tribe and the wider Bwalo.</p>
            <p><strong className="text-foreground">2. No Harm Content.</strong> No harassment, hate speech, exam-cheating coordination, scams, plagiarism, sexual content, or anything illegal under Malawian law. Reported content is reviewed by tribe admins and may lead to removal or suspension.</p>
            <p><strong className="text-foreground">3. Bwalo Market.</strong> Sellers must list real products, honour stated prices, and deliver in good faith. Mijedu is not a party to transactions but may suspend shops that violate buyer trust.</p>
            <p><strong className="text-foreground">4. Data & Privacy.</strong> Your profile, posts and activity are processed in line with the Malawi Data Protection Act. We use your data to operate the platform, personalise your feed and improve safety. You can request deletion at any time via Settings → Support.</p>
            <p><strong className="text-foreground">5. Your Account.</strong> You are responsible for activity on your account. Sharing credentials, impersonating others, or abusing verification will result in permanent suspension.</p>
            <p><strong className="text-foreground">6. Changes.</strong> These terms may evolve as Mijedu grows. Material changes will be announced in-app and you may be asked to re-accept.</p>
            <p className="text-xs">By tapping "I Agree" you confirm you've read and accepted these terms.</p>
          </div>
        </ScrollArea>

        <div className="px-6 pb-6">
          <Button
            onClick={handleAgree}
            disabled={submitting}
            className="w-full bg-gradient-to-r from-primary to-secondary hover:opacity-90 text-primary-foreground"
            size="lg"
          >
            {submitting ? 'Saving…' : 'I Agree & Continue'}
          </Button>
        </div>
      </DialogContent>
    </Dialog>
  );
};

export default TermsModal;
