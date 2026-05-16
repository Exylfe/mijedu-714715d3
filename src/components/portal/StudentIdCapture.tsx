import { useRef, useState } from 'react';
import { Camera, CheckCircle2 } from 'lucide-react';

interface StudentIdCaptureProps {
  file: File | null;
  onChange: (f: File | null) => void;
}

const StudentIdCapture = ({ file, onChange }: StudentIdCaptureProps) => {
  const inputRef = useRef<HTMLInputElement>(null);
  const [preview, setPreview] = useState<string | null>(null);

  const handle = (e: React.ChangeEvent<HTMLInputElement>) => {
    const f = e.target.files?.[0] ?? null;
    onChange(f);
    if (f) {
      const url = URL.createObjectURL(f);
      setPreview(url);
    } else {
      setPreview(null);
    }
  };

  return (
    <div>
      <input
        ref={inputRef}
        type="file"
        accept="image/*"
        capture="environment"
        className="hidden"
        onChange={handle}
      />
      <button
        type="button"
        onClick={() => inputRef.current?.click()}
        className="w-full min-h-[120px] rounded-xl border-2 border-dashed border-border/60 hover:border-primary/60 transition-colors flex flex-col items-center justify-center gap-2 bg-muted/20"
      >
        {preview ? (
          <>
            <img src={preview} alt="Student ID preview" className="max-h-24 rounded-lg object-cover" />
            <span className="flex items-center gap-1 text-xs text-emerald-500">
              <CheckCircle2 className="w-3.5 h-3.5" /> Tap to retake
            </span>
          </>
        ) : (
          <>
            <Camera className="w-7 h-7 text-muted-foreground" />
            <span className="text-sm font-medium text-foreground">Capture Student ID</span>
            <span className="text-xs text-muted-foreground">Live photo of your physical card</span>
          </>
        )}
      </button>
      {file && <p className="mt-2 text-xs text-muted-foreground truncate">{file.name}</p>}
    </div>
  );
};

export default StudentIdCapture;
