import { useEffect, useRef, useState } from 'react';
import * as XLSX from 'xlsx';
import { supabase } from '@/integrations/supabase/client';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { toast } from 'sonner';
import { Upload, Trash2, Building2, Radio, Loader2 } from 'lucide-react';
import { ACCEPT_SPREADSHEETS } from '@/lib/uploadAccept';

interface Row {
  id: string;
  email: string;
  code: string;
  company_name: string;
  portal: 'brand' | 'media';
  is_used: boolean;
  created_at: string;
}

const CorporateWhitelistSection = () => {
  const [rows, setRows] = useState<Row[]>([]);
  const [loading, setLoading] = useState(true);
  const [uploading, setUploading] = useState(false);
  const inputRef = useRef<HTMLInputElement>(null);

  const load = async () => {
    setLoading(true);
    const { data } = await supabase
      .from('corporate_whitelist' as any)
      .select('id, email, code, company_name, portal, is_used, created_at')
      .order('created_at', { ascending: false })
      .limit(500);
    setRows((data as any) || []);
    setLoading(false);
  };

  useEffect(() => { load(); }, []);

  const handleFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setUploading(true);
    const CHUNK = 500;
    const flush = async (buffer: any[]): Promise<number> => {
      if (!buffer.length) return 0;
      const user = (await supabase.auth.getUser()).data.user;
      const payload = buffer.map((r) => ({ ...r, uploaded_by: user?.id }));
      const { error, count } = await supabase
        .from('corporate_whitelist' as any)
        .insert(payload, { count: 'exact' });
      if (error) throw error;
      return count ?? buffer.length;
    };
    const normalize = (r: any) => ({
      email: String(r.email ?? r.Email ?? '').trim(),
      code: String(r.code ?? r.Code ?? '').trim().toUpperCase().slice(0, 6),
      company_name: String(r.company_name ?? r.company ?? r.Company ?? r['Company Name'] ?? '').trim(),
      portal: (String(r.portal ?? r.Portal ?? 'brand').toLowerCase() === 'media' ? 'media' : 'brand') as 'brand' | 'media',
    });
    const isValid = (r: ReturnType<typeof normalize>) => r.email && r.code.length === 6 && r.company_name;

    try {
      let inserted = 0; let total = 0;
      const ext = file.name.split('.').pop()?.toLowerCase();
      if (ext === 'csv' || file.type === 'text/csv') {
        const Papa = (await import('papaparse')).default;
        const buf: any[] = [];
        await new Promise<void>((resolve, reject) => {
          Papa.parse<any>(file, {
            header: true, skipEmptyLines: true, chunkSize: 64 * 1024,
            step: async (res, parser) => {
              const rec = normalize(res.data);
              if (isValid(rec)) { buf.push(rec); total += 1; }
              if (buf.length >= CHUNK) {
                parser.pause();
                try { inserted += await flush(buf.splice(0, buf.length)); parser.resume(); }
                catch (e) { reject(e as any); parser.abort(); }
              }
            },
            complete: async () => { try { inserted += await flush(buf); resolve(); } catch (e) { reject(e as any); } },
            error: (err) => reject(err),
          });
        });
      } else {
        const arr = await file.arrayBuffer();
        const wb = XLSX.read(arr, { type: 'array', dense: true });
        const sheet = wb.Sheets[wb.SheetNames[0]];
        const json: any[] = XLSX.utils.sheet_to_json(sheet, { defval: '' });
        const buf: any[] = [];
        for (let i = 0; i < json.length; i++) {
          const rec = normalize(json[i]);
          if (!isValid(rec)) continue;
          buf.push(rec); total += 1;
          if (buf.length >= CHUNK) inserted += await flush(buf.splice(0, buf.length));
        }
        inserted += await flush(buf);
        (json as any).length = 0;
      }

      if (!total) { toast.error('No valid rows found. Expected columns: email, code, company_name, portal'); return; }
      toast.success(`Imported ${inserted} / ${total} codes`);
      load();
    } catch (err: any) {
      toast.error(err.message || 'Upload failed');
    } finally { setUploading(false); }
  };

  const handleDelete = async (id: string) => {
    const { error } = await supabase.from('corporate_whitelist' as any).delete().eq('id', id);
    if (error) { toast.error(error.message); return; }
    setRows(rs => rs.filter(r => r.id !== id));
  };

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between flex-wrap gap-3">
        <div>
          <h2 className="text-lg font-bold text-foreground">Corporate Whitelist</h2>
          <p className="text-xs text-muted-foreground">Upload pre-approved brand/media emails + 6-char codes</p>
        </div>
        <input ref={inputRef} type="file" accept={ACCEPT_SPREADSHEETS} className="hidden" onChange={handleFile} />
        <Button onClick={() => inputRef.current?.click()} disabled={uploading}>
          {uploading ? <Loader2 className="w-4 h-4 mr-2 animate-spin" /> : <Upload className="w-4 h-4 mr-2" />}
          Upload CSV / XLSX
        </Button>
      </div>

      <div className="rounded-xl border border-border/50 bg-card/40 p-3 text-xs text-muted-foreground">
        Required columns: <code>email</code>, <code>code</code> (6 chars), <code>company_name</code>, <code>portal</code> (<code>brand</code> or <code>media</code>).
      </div>

      {loading ? (
        <div className="flex justify-center py-10"><Loader2 className="w-6 h-6 animate-spin text-primary" /></div>
      ) : rows.length === 0 ? (
        <div className="text-center py-10 text-sm text-muted-foreground">No codes uploaded yet.</div>
      ) : (
        <div className="space-y-2">
          {rows.map((r) => (
            <div key={r.id} className="flex items-center justify-between gap-3 p-3 rounded-xl bg-card border border-border/50">
              <div className="min-w-0 flex-1">
                <div className="flex items-center gap-2 flex-wrap">
                  {r.portal === 'brand' ? <Building2 className="w-4 h-4 text-primary" /> : <Radio className="w-4 h-4 text-secondary" />}
                  <span className="font-medium text-foreground truncate">{r.company_name}</span>
                  <Badge variant="outline" className="text-[10px] uppercase">{r.portal}</Badge>
                  {r.is_used
                    ? <Badge className="bg-emerald-500/10 text-emerald-500 border-emerald-500/30 text-[10px]">Used</Badge>
                    : <Badge className="bg-amber-500/10 text-amber-500 border-amber-500/30 text-[10px]">Unused</Badge>}
                </div>
                <p className="text-xs text-muted-foreground truncate">{r.email} · <span className="font-mono tracking-widest">{r.code}</span></p>
              </div>
              <Button size="icon" variant="ghost" onClick={() => handleDelete(r.id)}>
                <Trash2 className="w-4 h-4 text-destructive" />
              </Button>
            </div>
          ))}
        </div>
      )}
    </div>
  );
};

export default CorporateWhitelistSection;
