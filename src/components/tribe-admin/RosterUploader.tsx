import { useEffect, useRef, useState } from 'react';
import * as XLSX from 'xlsx';
import { supabase } from '@/integrations/supabase/client';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { toast } from 'sonner';
import { Upload, FileSpreadsheet, Loader2, Trash2 } from 'lucide-react';
import { formatDistanceToNow } from 'date-fns';

interface Props { tribeId: string | null; tribeName: string | null }

interface RosterRow {
  id: string;
  faculty: string;
  program: string;
  academic_year: string;
  student_id_number: string;
  full_name: string;
  created_at: string;
}

const CHUNK = 500;

const RosterUploader = ({ tribeId, tribeName }: Props) => {
  const [faculty, setFaculty] = useState('');
  const [program, setProgram] = useState('');
  const [year, setYear] = useState('');
  const [file, setFile] = useState<File | null>(null);
  const [uploading, setUploading] = useState(false);
  const [rows, setRows] = useState<RosterRow[]>([]);
  const [loadingRows, setLoadingRows] = useState(true);
  const inputRef = useRef<HTMLInputElement>(null);

  const load = async () => {
    if (!tribeId) return;
    setLoadingRows(true);
    const { data } = await supabase
      .from('tribe_rosters' as any)
      .select('*')
      .eq('tribe_id', tribeId)
      .order('created_at', { ascending: false })
      .limit(50);
    setRows((data as any) || []);
    setLoadingRows(false);
  };

  useEffect(() => { load(); /* eslint-disable-next-line react-hooks/exhaustive-deps */ }, [tribeId]);

  const publish = async () => {
    if (!tribeId) { toast.error('No tribe assigned to your admin account'); return; }
    if (!faculty.trim() || !program.trim() || !year.trim()) { toast.error('Faculty, Program and Year are required'); return; }
    if (!file) { toast.error('Choose a .csv or .xlsx file'); return; }
    setUploading(true);
    try {
      const buf = await file.arrayBuffer();
      const wb = XLSX.read(buf, { type: 'array' });
      const sheet = wb.Sheets[wb.SheetNames[0]];
      const json: any[] = XLSX.utils.sheet_to_json(sheet, { defval: '' });
      const records = json.map((r) => ({
        tribe_id: tribeId,
        faculty: faculty.trim(),
        program: program.trim(),
        academic_year: year.trim(),
        student_id_number: String(r.student_id_number ?? r.student_id ?? r['Student ID'] ?? r.id ?? '').trim(),
        full_name: String(r.full_name ?? r.name ?? r['Full Name'] ?? r['Name'] ?? '').trim(),
      })).filter(r => r.student_id_number && r.full_name);

      if (!records.length) { toast.error('No valid rows. Expected columns: student_id_number, full_name'); setUploading(false); return; }

      const user = (await supabase.auth.getUser()).data.user;
      let inserted = 0;
      for (let i = 0; i < records.length; i += CHUNK) {
        const batch = records.slice(i, i + CHUNK).map(r => ({ ...r, uploaded_by: user?.id }));
        const { error, count } = await supabase
          .from('tribe_rosters' as any)
          .upsert(batch, { onConflict: 'tribe_id,student_id_number', ignoreDuplicates: true, count: 'exact' });
        if (error) throw error;
        inserted += count ?? 0;
      }
      toast.success(`Published ${inserted} / ${records.length} rows to Tribe Gate`);
      setFile(null);
      load();
    } catch (err: any) {
      toast.error(err.message || 'Upload failed');
    } finally { setUploading(false); }
  };

  const deleteRow = async (id: string) => {
    const { error } = await supabase.from('tribe_rosters' as any).delete().eq('id', id);
    if (error) { toast.error(error.message); return; }
    setRows(r => r.filter(x => x.id !== id));
  };

  return (
    <Card className="bg-card/50 backdrop-blur border-border/50">
      <CardHeader>
        <CardTitle className="flex items-center gap-2 text-base">
          <FileSpreadsheet className="w-4 h-4 text-primary" />
          Tribe Gate — Student Roster
        </CardTitle>
        <p className="text-xs text-muted-foreground">
          Upload approved students for <span className="font-medium text-foreground">{tribeName ?? 'your tribe'}</span>.
          Sign-ups are blocked unless all 5 fields match.
        </p>
      </CardHeader>
      <CardContent className="space-y-4">
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
          <div><Label>Faculty / Dept</Label><Input value={faculty} onChange={(e) => setFaculty(e.target.value)} placeholder="e.g. Engineering" /></div>
          <div><Label>Program / Course</Label><Input value={program} onChange={(e) => setProgram(e.target.value)} placeholder="e.g. BSc Computer Science" /></div>
          <div><Label>Academic Year</Label><Input value={year} onChange={(e) => setYear(e.target.value)} placeholder="2025/26" /></div>
        </div>

        <input ref={inputRef} type="file" accept=".csv,.xlsx,.xls" className="hidden" onChange={(e) => setFile(e.target.files?.[0] ?? null)} />
        <button
          type="button"
          onClick={() => inputRef.current?.click()}
          className="w-full min-h-[120px] rounded-xl border-2 border-dashed border-border/60 hover:border-primary/60 flex flex-col items-center justify-center gap-2 transition-colors bg-muted/20"
        >
          <Upload className="w-6 h-6 text-muted-foreground" />
          <span className="text-sm font-medium">{file ? file.name : 'Drop or pick a .csv / .xlsx roster'}</span>
          <span className="text-xs text-muted-foreground">Required columns: student_id_number, full_name</span>
        </button>

        <Button onClick={publish} disabled={uploading || !file} className="w-full min-h-[44px] bg-gradient-to-r from-primary to-secondary">
          {uploading ? <Loader2 className="w-4 h-4 mr-2 animate-spin" /> : <Upload className="w-4 h-4 mr-2" />}
          Publish to Tribe Gate
        </Button>

        <div>
          <div className="flex items-center justify-between mb-2">
            <h3 className="text-sm font-semibold">Recent roster entries</h3>
            <Badge variant="outline">{rows.length}</Badge>
          </div>
          {loadingRows ? (
            <div className="flex justify-center py-6"><Loader2 className="w-5 h-5 animate-spin text-primary" /></div>
          ) : rows.length === 0 ? (
            <p className="text-xs text-muted-foreground text-center py-4">No roster entries yet.</p>
          ) : (
            <div className="space-y-1 max-h-72 overflow-y-auto">
              {rows.map(r => (
                <div key={r.id} className="flex items-center justify-between gap-2 px-3 py-2 rounded-lg bg-muted/30 text-xs">
                  <div className="min-w-0 flex-1">
                    <p className="font-medium truncate text-foreground">{r.full_name} <span className="text-muted-foreground">· {r.student_id_number}</span></p>
                    <p className="text-muted-foreground truncate">{r.faculty} · {r.program} · {r.academic_year} · {formatDistanceToNow(new Date(r.created_at), { addSuffix: true })}</p>
                  </div>
                  <Button size="icon" variant="ghost" onClick={() => deleteRow(r.id)}>
                    <Trash2 className="w-3.5 h-3.5 text-destructive" />
                  </Button>
                </div>
              ))}
            </div>
          )}
        </div>
      </CardContent>
    </Card>
  );
};

export default RosterUploader;
