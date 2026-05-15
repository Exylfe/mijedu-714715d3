import { useEffect, useState, useCallback } from 'react';
import { useAuth } from '@/contexts/AuthContext';
import { supabase } from '@/integrations/supabase/client';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { BookOpen, MessageCircle, Trash2, Loader2, Search } from 'lucide-react';
import { toast } from 'sonner';
import VerifiedBadge from '@/components/VerifiedBadge';

export interface SavedCourse {
  id: string;
  tribe: string;
  program: string;
  year: number;
  semester: number;
  course_name: string;
  course_code: string | null;
  is_verified?: boolean;
}

interface Props {
  onOpenChat: (course: SavedCourse) => void;
  onGoSearch: () => void;
}

const LibraryProjects = ({ onOpenChat, onGoSearch }: Props) => {
  const { user } = useAuth();
  const [items, setItems] = useState<SavedCourse[]>([]);
  const [loading, setLoading] = useState(true);

  const load = useCallback(async () => {
    if (!user) return;
    setLoading(true);
    const { data, error } = await supabase
      .from('user_library_courses')
      .select('course_id, library_courses(*)')
      .eq('user_id', user.id)
      .order('created_at', { ascending: false });
    if (error) toast.error(error.message);
    const courses = (data || [])
      .map((r: any) => r.library_courses)
      .filter(Boolean) as SavedCourse[];
    setItems(courses);
    setLoading(false);
  }, [user]);

  useEffect(() => { load(); }, [load]);

  const remove = async (course_id: string) => {
    if (!user) return;
    const { error } = await supabase
      .from('user_library_courses')
      .delete()
      .eq('user_id', user.id)
      .eq('course_id', course_id);
    if (error) { toast.error(error.message); return; }
    // Free up a hub seat
    await supabase
      .from('hub_members')
      .delete()
      .eq('user_id', user.id)
      .eq('hub_id', course_id);
    setItems((prev) => prev.filter((c) => c.id !== course_id));
    toast.success('Removed from your projects');
  };

  if (loading) {
    return <div className="flex justify-center py-12"><Loader2 className="w-6 h-6 animate-spin text-muted-foreground" /></div>;
  }

  if (items.length === 0) {
    return (
      <div className="p-6 text-center space-y-4">
        <div className="inline-flex items-center justify-center w-14 h-14 rounded-2xl bg-primary/10">
          <BookOpen className="w-7 h-7 text-primary" />
        </div>
        <div>
          <p className="text-sm font-semibold">No saved courses yet</p>
          <p className="text-xs text-muted-foreground mt-1">
            Search the Librarian by course code to add a course brain to your projects.
          </p>
        </div>
        <Button onClick={onGoSearch} className="rounded-xl">
          <Search className="w-4 h-4 mr-2" />
          Search Librarian
        </Button>
      </div>
    );
  }

  return (
    <div className="p-4 space-y-3">
      <div className="flex items-center justify-between">
        <p className="text-xs uppercase tracking-wide text-muted-foreground font-semibold">My Course Brains ({items.length})</p>
        <Button variant="ghost" size="sm" onClick={onGoSearch} className="h-8 text-xs">
          <Search className="w-3.5 h-3.5 mr-1" /> Add
        </Button>
      </div>
      {items.map((c) => (
        <Card key={c.id} className="p-3 rounded-2xl">
          <div className="flex items-start gap-3">
            <div className="w-10 h-10 rounded-xl bg-primary/10 flex items-center justify-center shrink-0">
              <BookOpen className="w-5 h-5 text-primary" />
            </div>
            <div className="flex-1 min-w-0">
              <div className="flex items-center gap-2">
                <p className="text-sm font-bold truncate">{c.course_name}</p>
                {c.is_verified && <VerifiedBadge size="sm" />}
                {c.course_code && (
                  <span className="text-[10px] font-mono px-1.5 py-0.5 rounded bg-muted text-muted-foreground shrink-0">
                    {c.course_code}
                  </span>
                )}
              </div>
              <p className="text-[11px] text-muted-foreground truncate mt-0.5">
                {c.tribe} • {c.program} • Y{c.year} S{c.semester}
              </p>
              <div className="flex gap-2 mt-2">
                <Button size="sm" className="flex-1 h-8 text-xs rounded-lg" onClick={() => onOpenChat(c)}>
                  <MessageCircle className="w-3.5 h-3.5 mr-1.5" /> Open Chat
                </Button>
                <Button size="icon" variant="ghost" className="h-8 w-8 text-muted-foreground hover:text-destructive" onClick={() => remove(c.id)}>
                  <Trash2 className="w-3.5 h-3.5" />
                </Button>
              </div>
            </div>
          </div>
        </Card>
      ))}
    </div>
  );
};

export default LibraryProjects;
