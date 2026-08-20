import { useState, useEffect } from 'react';
import { Crown, Search, Plus, Building2 } from 'lucide-react';
import { supabase } from '@/integrations/supabase/client';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';
import { Dialog, DialogContent, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Label } from '@/components/ui/label';
import { useToast } from '@/hooks/use-toast';
import { Card, CardContent } from '@/components/ui/card';

interface CreateBrandModalProps {
  isOpen: boolean;
  onClose: () => void;
  onSuccess: () => void;
}

interface ExistingUser {
  user_id: string;
  nickname: string;
  tribe: string;
}

const CreateBrandModal = ({ isOpen, onClose, onSuccess }: CreateBrandModalProps) => {
  const { toast } = useToast();
  const [step, setStep] = useState<'select' | 'create'>('select');
  const [searchQuery, setSearchQuery] = useState('');
  const [users, setUsers] = useState<ExistingUser[]>([]);
  const [selectedUser, setSelectedUser] = useState<ExistingUser | null>(null);
  const [isLoading, setIsLoading] = useState(false);
  const [form, setForm] = useState({
    brand_name: '',
    brand_description: '',
    brand_logo_url: '',
    required_email_domain: '',
  });

  useEffect(() => {
    if (isOpen) {
      fetchUsers();
    }
  }, [isOpen]);

  const fetchUsers = async () => {
    // Get users who are NOT already vip_brands
    const { data: brandRoles } = await supabase
      .from('user_roles')
      .select('user_id')
      .eq('role', 'vip_brand');

    const brandUserIds = brandRoles?.map(r => r.user_id) || [];

    const { data: profiles } = await supabase
      .from('profiles')
      .select('user_id, nickname, tribe')
      .order('nickname');

    if (profiles) {
      setUsers(profiles.filter(p => !brandUserIds.includes(p.user_id)));
    }
  };

  const filteredUsers = users.filter(u => 
    u.nickname.toLowerCase().includes(searchQuery.toLowerCase()) ||
    u.tribe.toLowerCase().includes(searchQuery.toLowerCase())
  );

  const handleCreateBrand = async () => {
    if (!selectedUser || !form.brand_name) {
      toast({ title: 'Please fill required fields', variant: 'destructive' });
      return;
    }

    setIsLoading(true);

    // Add vip_brand role
    const { error: roleError } = await supabase
      .from('user_roles')
      .insert({
        user_id: selectedUser.user_id,
        role: 'vip_brand'
      });

    if (roleError) {
      toast({ title: 'Error adding brand role', description: roleError.message, variant: 'destructive' });
      setIsLoading(false);
      return;
    }

    // Update profile with brand info
    const cleanedDomain = form.required_email_domain
      .trim()
      .toLowerCase()
      .replace(/^@/, '');
    const { error: profileError } = await supabase
      .from('profiles')
      .update({
        brand_name: form.brand_name,
        brand_description: form.brand_description || null,
        brand_logo_url: form.brand_logo_url || null
      })
      .eq('user_id', selectedUser.user_id);

    if (profileError) {
      toast({ title: 'Error updating profile', description: profileError.message, variant: 'destructive' });
      setIsLoading(false);
      return;
    }

    // Create the brand record so it shows up in the signup picker
    await supabase.from('brands').insert({
      user_id: selectedUser.user_id,
      brand_name: form.brand_name,
      brand_description: form.brand_description || null,
      brand_logo_url: form.brand_logo_url || null,
      required_email_domain: cleanedDomain || null,
      is_active: true,
    });

    toast({ title: 'Brand account created!', description: `${form.brand_name} is now a VIP Brand partner` });
    resetAndClose();
    onSuccess();
  };

  const resetAndClose = () => {
    setStep('select');
    setSearchQuery('');
    setSelectedUser(null);
    setForm({ brand_name: '', brand_description: '', brand_logo_url: '', required_email_domain: '' });
    setIsLoading(false);
    onClose();
  };

  return (
    <Dialog open={isOpen} onOpenChange={resetAndClose}>
      <DialogContent className="bg-card border-border text-foreground max-w-md max-h-[80vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <Crown className="w-5 h-5 text-amber-500" />
            Create Brand Partner Account
          </DialogTitle>
        </DialogHeader>

        {step === 'select' && (
          <div className="space-y-4 mt-4">
            <div>
              <Label className="text-muted-foreground">Search for a user to convert</Label>
              <div className="relative mt-1">
                <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-muted-foreground" />
                <Input
                  placeholder="Search by nickname or tribe..."
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  className="pl-10 bg-muted border-border text-foreground"
                />
              </div>
            </div>

            <div className="max-h-60 overflow-y-auto space-y-2">
              {filteredUsers.slice(0, 10).map((user) => (
                <Card 
                  key={user.user_id}
                  onClick={() => setSelectedUser(user)}
                  className={`cursor-pointer transition-all ${
                    selectedUser?.user_id === user.user_id 
                      ? 'bg-amber-500/20 border-amber-500/50' 
                      : 'bg-muted/50 border-border hover:border-border'
                  }`}
                >
                  <CardContent className="p-3 flex items-center gap-3">
                    <div className="w-10 h-10 rounded-full bg-muted flex items-center justify-center">
                      <Building2 className="w-5 h-5 text-muted-foreground" />
                    </div>
                    <div>
                      <p className="text-foreground font-medium text-sm">{user.nickname}</p>
                      <p className="text-muted-foreground text-xs">{user.tribe}</p>
                    </div>
                  </CardContent>
                </Card>
              ))}
              {filteredUsers.length === 0 && (
                <p className="text-center text-muted-foreground py-4">No users found</p>
              )}
            </div>

            <Button
              onClick={() => setStep('create')}
              disabled={!selectedUser}
              className="w-full bg-gradient-to-r from-amber-500 to-orange-600 hover:from-amber-600 hover:to-orange-700 disabled:opacity-50"
            >
              Continue with {selectedUser?.nickname || 'selected user'}
            </Button>
          </div>
        )}

        {step === 'create' && (
          <div className="space-y-4 mt-4">
            <div className="p-3 rounded-lg bg-muted/50 border border-border">
              <p className="text-xs text-muted-foreground">Creating brand for:</p>
              <p className="text-foreground font-medium">{selectedUser?.nickname}</p>
            </div>

            <div>
              <Label className="text-muted-foreground">Brand Name *</Label>
              <Input
                placeholder="e.g., TNM Malawi"
                value={form.brand_name}
                onChange={(e) => setForm({ ...form, brand_name: e.target.value })}
                className="bg-muted border-border text-foreground mt-1"
              />
            </div>

            <div>
              <Label className="text-muted-foreground">Brand Description</Label>
              <Textarea
                placeholder="About the brand..."
                value={form.brand_description}
                onChange={(e) => setForm({ ...form, brand_description: e.target.value })}
                className="bg-muted border-border text-foreground mt-1"
              />
            </div>

            <div>
              <Label className="text-muted-foreground">Logo URL</Label>
              <Input
                placeholder="https://..."
                value={form.brand_logo_url}
                onChange={(e) => setForm({ ...form, brand_logo_url: e.target.value })}
                className="bg-muted border-border text-foreground mt-1"
              />
            </div>

            <div>
              <Label className="text-muted-foreground">Required signup email domain (optional)</Label>
              <Input
                placeholder="e.g. mijedu.com"
                value={form.required_email_domain}
                onChange={(e) => setForm({ ...form, required_email_domain: e.target.value })}
                className="bg-muted border-border text-foreground mt-1 font-mono"
              />
              <p className="mt-1 text-xs text-muted-foreground">
                If set, brand sign-ups must use an <span className="font-mono">@{form.required_email_domain.replace(/^@/, '') || 'example.com'}</span> email.
              </p>
            </div>


            <div className="flex gap-2">
              <Button
                variant="outline"
                onClick={() => setStep('select')}
                className="flex-1 border-border text-muted-foreground hover:bg-muted"
              >
                Back
              </Button>
              <Button
                onClick={handleCreateBrand}
                disabled={isLoading || !form.brand_name}
                className="flex-1 bg-gradient-to-r from-amber-500 to-orange-600 hover:from-amber-600 hover:to-orange-700"
              >
                {isLoading ? (
                  <div className="w-4 h-4 border-2 border-white border-t-transparent rounded-full animate-spin" />
                ) : (
                  <>
                    <Plus className="w-4 h-4 mr-1" /> Create Brand
                  </>
                )}
              </Button>
            </div>
          </div>
        )}
      </DialogContent>
    </Dialog>
  );
};

export default CreateBrandModal;
