import { useState } from 'react';
import { supabase } from '@/integrations/supabase/client';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import {
  Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter,
} from '@/components/ui/dialog';
import { toast } from 'sonner';
import { Loader2, Plus, Trash2 } from 'lucide-react';

export interface TribeContact {
  label: string;
  value: string;
  [key: string]: string;
}

export interface TribeProfileFields {
  cover_url: string | null;
  bio: string | null;
  links: Record<string, string>;
  contacts: TribeContact[];
}

interface Props {
  tribeId: string;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  initial: TribeProfileFields;
  onSaved: (fields: TribeProfileFields) => void;
}

const LINK_KEYS = ['website', 'admissions', 'facebook', 'instagram', 'twitter'] as const;

/**
 * Admin-only editor for a tribe's public profile: cover photo, bio,
 * official links and contact rows. Writes straight to `tribes`; RLS
 * restricts updates to tribe admins and super admins.
 */
const TribeProfileEditor = ({ tribeId, open, onOpenChange, initial, onSaved }: Props) => {
  const [coverUrl, setCoverUrl] = useState(initial.cover_url || '');
  const [bio, setBio] = useState(initial.bio || '');
  const [links, setLinks] = useState<Record<string, string>>(initial.links || {});
  const [contacts, setContacts] = useState<TribeContact[]>(initial.contacts || []);
  const [saving, setSaving] = useState(false);

  const save = async () => {
    setSaving(true);
    const cleanLinks = Object.fromEntries(
      Object.entries(links).filter(([, v]) => v && v.trim() !== ''),
    );
    const cleanContacts = contacts.filter(c => c.label.trim() && c.value.trim());
    const payload = {
      cover_url: coverUrl.trim() || null,
      bio: bio.trim() || null,
      links: cleanLinks,
      contacts: cleanContacts,
    };
    const { error } = await supabase
      .from('tribes')
      .update(payload as never)
      .eq('id', tribeId);
    setSaving(false);
    if (error) { toast.error(error.message); return; }
    toast.success('Tribe profile updated');
    onSaved(payload as TribeProfileFields);
    onOpenChange(false);
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-md max-h-[85vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle>Edit tribe profile</DialogTitle>
        </DialogHeader>

        <div className="space-y-4">
          <div>
            <Label htmlFor="tribe-cover">Cover image URL</Label>
            <Input
              id="tribe-cover"
              value={coverUrl}
              onChange={(e) => setCoverUrl(e.target.value)}
              placeholder="https://..."
              className="mt-1"
            />
          </div>

          <div>
            <Label htmlFor="tribe-bio">Bio</Label>
            <Textarea
              id="tribe-bio"
              value={bio}
              onChange={(e) => setBio(e.target.value)}
              maxLength={500}
              placeholder="Tell students what this campus is about"
              className="mt-1 min-h-[90px]"
            />
          </div>

          <div className="space-y-2">
            <Label>Official links</Label>
            {LINK_KEYS.map((key) => (
              <Input
                key={key}
                value={links[key] || ''}
                onChange={(e) => setLinks(prev => ({ ...prev, [key]: e.target.value }))}
                placeholder={`${key} URL`}
              />
            ))}
          </div>

          <div className="space-y-2">
            <div className="flex items-center justify-between">
              <Label>Contacts / departments</Label>
              <Button
                type="button"
                size="sm"
                variant="outline"
                onClick={() => setContacts(prev => [...prev, { label: '', value: '' }])}
              >
                <Plus className="w-4 h-4 mr-1" /> Add
              </Button>
            </div>
            {contacts.map((c, i) => (
              <div key={i} className="flex gap-2">
                <Input
                  value={c.label}
                  placeholder="Registrar"
                  onChange={(e) => setContacts(prev => prev.map((x, ix) => ix === i ? { ...x, label: e.target.value } : x))}
                />
                <Input
                  value={c.value}
                  placeholder="registrar@campus.ac"
                  onChange={(e) => setContacts(prev => prev.map((x, ix) => ix === i ? { ...x, value: e.target.value } : x))}
                />
                <Button
                  type="button"
                  variant="ghost"
                  size="icon"
                  aria-label="Remove contact"
                  onClick={() => setContacts(prev => prev.filter((_, ix) => ix !== i))}
                >
                  <Trash2 className="w-4 h-4 text-destructive" />
                </Button>
              </div>
            ))}
          </div>
        </div>

        <DialogFooter>
          <Button variant="outline" onClick={() => onOpenChange(false)}>Cancel</Button>
          <Button onClick={save} disabled={saving}>
            {saving ? <Loader2 className="w-4 h-4 animate-spin" /> : 'Save profile'}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
};

export default TribeProfileEditor;
