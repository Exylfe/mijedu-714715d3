import { useRef, useState } from 'react';
import { Camera, CheckCircle2, FolderOpen } from 'lucide-react';
import { ACCEPT_IMAGES, validateFiles } from '@/lib/uploadAccept';
import { toast } from 'sonner';

interface StudentIdCaptureProps {
  file: File | null;
  onChange: (f: File | null) => void;
}

const StudentIdCapture = ({ file, onChange }: StudentIdCaptureProps) => {
  /** Full file browser — no `capture`, so users can reach Downloads / Drive / SD card. */
  const browseRef = useRef<HTMLInputElement>(null);
  /** Dedicated "take photo" path — the only place `capture` is used. */
  const cameraRef = useRef<HTMLInputElement>(null);
  const [preview, setPreview] = useState<string | null>(null);

  const handle = (e: React.ChangeEvent<HTMLInputElement>) => {
    const { valid, errors } = validateFiles(e.target.files, {
      maxSizeMB: 10,
      kinds: ['image', 'document'],
      maxFiles: 1,
    });
    e.target.value = '';
    errors.forEach((msg) => toast.error(msg));
    const f = valid[0] ?? null;
    if (!f) return;
    onChange(f);
    setPreview((prev) => {
      if (prev) URL.revokeObjectURL(prev);
      return URL.createObjectURL(f);
    });
  };

  return (
    <div>
      <input ref={browseRef} type="file" accept={ACCEPT_IMAGES} className="hidden" onChange={handle} />
      <input ref={cameraRef} type="file" accept="image/*" capture="environment" className="hidden" onChange={handle} />

      <button
        type="button"
        onClick={() => browseRef.current?.click()}
        className="w-full min-h-[120px] rounded-xl border-2 border-dashed border-border/60 hover:border-primary/60 transition-colors flex flex-col items-center justify-center gap-2 bg-muted/20"
      >
        {preview ? (
          <>
            <img src={preview} alt="Student ID preview" className="max-h-24 rounded-lg object-cover" loading="lazy" />
            <span className="flex items-center gap-1 text-xs text-emerald-500">
              <CheckCircle2 className="w-3.5 h-3.5" /> Tap to choose a different file
            </span>
          </>
        ) : (
          <>
            <FolderOpen className="w-7 h-7 text-muted-foreground" />
            <span className="text-sm font-medium text-foreground">Upload Student ID</span>
            <span className="text-xs text-muted-foreground">Browse any folder, storage or cloud drive</span>
          </>
        )}
      </button>

      <button
        type="button"
        onClick={() => cameraRef.current?.click()}
        className="mt-2 w-full min-h-[44px] rounded-xl border border-border/60 hover:border-primary/60 transition-colors flex items-center justify-center gap-2 text-sm text-muted-foreground"
      >
        <Camera className="w-4 h-4" />
        Take a photo instead
      </button>

      {file && <p className="mt-2 text-xs text-muted-foreground truncate">{file.name}</p>}
    </div>
  );
};

export default StudentIdCapture;
