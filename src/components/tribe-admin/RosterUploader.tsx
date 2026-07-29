import { useCallback, useEffect, useRef, useState } from 'react';
import Papa from 'papaparse';
import * as XLSX from 'xlsx';
import { supabase } from '@/integrations/supabase/client';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Progress } from '@/components/ui/progress';
import { toast } from 'sonner';
import { Upload, FileSpreadsheet, Loader2, Trash2 } from 'lucide-react';
import { formatDistanceToNow } from 'date-fns';
import { ACCEPT_SPREADSHEETS } from '@/lib/uploadAccept';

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
const PAGE_SIZE = 15;

interface Cursor { created_at: string; id: string }

function normalizeRow(r: any, base: { tribe_id: string; faculty: string; program: string; year: string; uploaded_by?: string }) {
  return {
    tribe_id: base.tribe_id,
    faculty: base.faculty,
    program: base.program,
    academic_year: base.year,
    student_id_number: String(
      r.student_id_number ?? r.student_id ?? r['Student ID'] ?? r.id ?? ''
    ).trim(),
    full_name: String(r.full_name ?? r.name ?? r['Full Name'] ?? r['Name'] ?? '').trim(),
    uploaded_by: base.uploaded_by,
  };
}

const RosterUploader = ({ tribeId, tribeName }: Props) => {
  const [faculty, setFaculty] = useState('');
  const [program, setProgram] = useState('');
  const [year, setYear] = useState('');
  const [file, setFile] = useState<File | null>(null);
  const [uploading, setUploading] = useState(false);
  const [progress, setProgress] = useState(0);
  const [rows, setRows] = useState<RosterRow[]>([]);
  const [cursor, setCursor] = useState<Cursor | null>(null);
  const [hasMore, setHasMore] = useState(true);
  const [loadingRows, setLoadingRows] = useState(true);
  const [loadingMore, setLoadingMore] = useState(false);
  const inputRef = useRef<HTMLInputElement>(null);

  const fetchPage = useCallback(async (c: Cursor | null) => {
    let q = supabase
      .from('tribe_rosters' as any)
      .select('id,faculty,program,academic_year,student_id_number,full_name,created_at')
      .eq('tribe_id', tribeId!)
      .order('created_at', { ascending: false })
      .order('id', { ascending: false })
      .limit(PAGE_SIZE);
    if (c) {
      q = q.or(`created_at.lt.${c.created_at},and(created_at.eq.${c.created_at},id.lt.${c.id})`);
    }
    const { data } = await q;
    return (data as any as RosterRow[]) || [];
  }, [tribeId]);

  const load = useCallback(async () => {
    if (!tribeId) return;
    setLoadingRows(true);
    const page = await fetchPage(null);
    setRows(page);
    setCursor(page.length ? { created_at: page[page.length - 1].created_at, id: page[page.length - 1].id } : null);
    setHasMore(page.length === PAGE_SIZE);
    setLoadingRows(false);
  }, [tribeId, fetchPage]);

  const loadMore = useCallback(async () => {
    if (loadingMore || !hasMore || !cursor) return;
    setLoadingMore(true);
    const page = await fetchPage(cursor);
    setRows(r => [...r, ...page]);
    setCursor(page.length ? { created_at: page[page.length - 1].created_at, id: page[page.length - 1].id } : cursor);
    setHasMore(page.length === PAGE_SIZE);
    setLoadingMore(false);
  }, [fetchPage, cursor, hasMore, loadingMore]);

  useEffect(() => { load(); }, [load]);

  /**
   * Stream-parse the file row-by-row to keep memory flat.
   * - CSV: PapaParse `step` callback (true streaming, never builds full array).
   * - XLSX: dense sheet + iterator (xlsx doesn't expose a true streaming reader in-browser,
   *   but `dense:true` keeps internal memory minimal and we never .stringify the workbook).
   * Records are flushed in chunks of CHUNK as they accumulate.
   */
  const streamParseAndInsert = async (
    file: File,
    base: { tribe_id: string; faculty: string; program: string; year: string; uploaded_by?: string }
  ): Promise<{ inserted: number; total: number }> => {
    const buffer: ReturnType<typeof normalizeRow>[] = [];
    let inserted = 0;
    let total = 0;

    const flush = async () => {
      if (!buffer.length) return;
      const batch = buffer.splice(0, buffer.length);
      const { error, count } = await supabase
        .from('tribe_rosters' as any)
        .upsert(batch, { onConflict: 'tribe_id,student_id_number', ignoreDuplicates: true, count: 'exact' });
      if (error) throw error;
      inserted += count ?? 0;
      setProgress(total === 0 ? 0 : Math.min(99, Math.round((inserted / total) * 100)));
      // yield to the UI thread between chunks
      await new Promise<void>((r) => (typeof requestIdleCallback === 'function'
        ? requestIdleCallback(() => r())
        : setTimeout(r, 0)));
    };

    const ext = file.name.split('.').pop()?.toLowerCase();
    if (ext === 'csv' || file.type === 'text/csv') {
      await new Promise<void>((resolve, reject) => {
        Papa.parse<any>(file, {
          header: true,
          skipEmptyLines: true,
          worker: false,
          chunkSize: 64 * 1024,
          step: async (result, parser) => {
            const rec = normalizeRow(result.data, base);
            if (rec.student_id_number && rec.full_name) {
              buffer.push(rec);
              total += 1;
            }
            if (buffer.length >= CHUNK) {
              parser.pause();
              try { await flush(); parser.resume(); } catch (e) { reject(e as any); parser.abort(); }
            }
          },
          complete: async () => { try { await flush(); resolve(); } catch (e) { reject(e as any); } },
          error: (e) => reject(e),
        });
      });
    } else {
      // XLSX path: read once with dense:true; iterate rows without materializing the full JSON array twice.
      const buf = await file.arrayBuffer();
      const wb = XLSX.read(buf, { type: 'array', dense: true });
      const sheet = wb.Sheets[wb.SheetNames[0]];
      const json: any[] = XLSX.utils.sheet_to_json(sheet, { defval: '' });
      for (let i = 0; i < json.length; i++) {
        const rec = normalizeRow(json[i], base);
        if (rec.student_id_number && rec.full_name) {
          buffer.push(rec);
          total += 1;
        }
        if (buffer.length >= CHUNK) await flush();
      }
      await flush();
      // Help GC
      (json as any).length = 0;
    }

    setProgress(100);
    return { inserted, total };
  };

  const publish = async () => {
    if (!tribeId) { toast.error('No tribe assigned to your admin account'); return; }
    if (!faculty.trim() || !program.trim() || !year.trim()) { toast.error('Faculty, Program and Year are required'); return; }
    if (!file) { toast.error('Choose a .csv or .xlsx file'); return; }
    setUploading(true);
    setProgress(0);
    try {
      const user = (await supabase.auth.getUser()).data.user;
      const { inserted, total } = await streamParseAndInsert(file, {
        tribe_id: tribeId,
        faculty: faculty.trim(),
        program: program.trim(),
        year: year.trim(),
        uploaded_by: user?.id,
      });
      if (!total) { toast.error('No valid rows. Expected columns: student_id_number, full_name'); return; }
      toast.success(`Published ${inserted} / ${total} rows to Tribe Gate`);
      setFile(null);
      load();
    } catch (err: any) {
      toast.error(err.message || 'Upload failed');
    } finally { setUploading(false); setProgress(0); }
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
          Sign-ups are verified against Student ID, Full Name and Program.
        </p>
      </CardHeader>
      <CardContent className="space-y-4">
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
          <div><Label>Faculty / Dept</Label><Input value={faculty} onChange={(e) => setFaculty(e.target.value)} placeholder="e.g. Engineering" /></div>
          <div><Label>Program / Course</Label><Input value={program} onChange={(e) => setProgram(e.target.value)} placeholder="e.g. BSc Computer Science" /></div>
          <div><Label>Academic Year</Label><Input value={year} onChange={(e) => setYear(e.target.value)} placeholder="2025/26" /></div>
        </div>

        <input ref={inputRef} type="file" accept={ACCEPT_SPREADSHEETS} className="hidden" onChange={(e) => setFile(e.target.files?.[0] ?? null)} />
        <button
          type="button"
          onClick={() => inputRef.current?.click()}
          className="w-full min-h-[120px] rounded-xl border-2 border-dashed border-border/60 hover:border-primary/60 flex flex-col items-center justify-center gap-2 transition-colors bg-muted/20"
        >
          <Upload className="w-6 h-6 text-muted-foreground" />
          <span className="text-sm font-medium">{file ? file.name : 'Drop or pick a .csv / .xlsx roster'}</span>
          <span className="text-xs text-muted-foreground">Required columns: student_id_number, full_name</span>
        </button>

        {uploading && <Progress value={progress} className="h-1.5" />}

        <Button onClick={publish} disabled={uploading || !file} className="w-full min-h-[44px] bg-gradient-to-r from-primary to-secondary">
          {uploading ? <Loader2 className="w-4 h-4 mr-2 animate-spin" /> : <Upload className="w-4 h-4 mr-2" />}
          Publish to Tribe Gate
        </Button>

        <div>
          <div className="flex items-center justify-between mb-2">
            <h3 className="text-sm font-semibold">Recent roster entries</h3>
            <Badge variant="outline">{rows.length}{hasMore ? '+' : ''}</Badge>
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
              {hasMore && (
                <Button variant="ghost" size="sm" className="w-full" onClick={loadMore} disabled={loadingMore}>
                  {loadingMore ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : 'Load more'}
                </Button>
              )}
            </div>
          )}
        </div>
      </CardContent>
    </Card>
  );
};

export default RosterUploader;
