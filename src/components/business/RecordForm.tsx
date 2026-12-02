import { useState } from 'react';
import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';
import { Button } from '@/components/ui/button';
import { Select, SelectTrigger, SelectValue, SelectContent, SelectItem } from '@/components/ui/select';
import { Checkbox } from '@/components/ui/checkbox';
import { Field, errorMessage } from './ui';
export type FormValue = string | number | boolean | null;
export interface FormField {key:string;label:string;type?:'text'|'textarea'|'number'|'date'|'select'|'checkbox'|'email';required?:boolean;options?:{value:string;label:string}[];min?:number;max?:number;}
export default function RecordForm({fields, initial={}, onSave, submitLabel='Save'}:{fields:FormField[];initial?:Record<string,unknown>;onSave:(values:Record<string,FormValue>)=>Promise<void>;submitLabel?:string}) {
 const [values,setValues]=useState<Record<string,FormValue>>(()=>Object.fromEntries(fields.map(f=>[f.key, (initial[f.key]??(f.type==='checkbox'?false:'')) as FormValue])));
 const [busy,setBusy]=useState(false);const [error,setError]=useState('');
 const change=(key:string,v:FormValue)=>setValues(prev=>({...prev,[key]:v}));
 return <form onSubmit={async e=>{e.preventDefault();setBusy(true);setError('');try{await onSave(Object.fromEntries(fields.map(f=>[f.key,f.type==='number'?(values[f.key]===''?null:Number(values[f.key])):(values[f.key]===''?null:values[f.key])])));}catch(e){setError(errorMessage(e));}finally{setBusy(false);}}} className="space-y-4">
 <div className="grid sm:grid-cols-2 gap-4">{fields.map(f=><Field key={f.key} label={f.label} htmlFor={`f-${f.key}`} className={f.type==='textarea'?'sm:col-span-2':undefined}>
 {f.type==='textarea'?<Textarea id={`f-${f.key}`} rows={3} required={f.required} value={String(values[f.key]??'')} onChange={e=>change(f.key,e.target.value)}/>:f.type==='select'?<Select value={String(values[f.key]??'')} onValueChange={v=>change(f.key,v)} required={f.required}><SelectTrigger id={`f-${f.key}`} aria-label={f.label}><SelectValue placeholder="Select"/></SelectTrigger><SelectContent>{f.options?.map(o=><SelectItem key={o.value} value={o.value}>{o.label}</SelectItem>)}</SelectContent></Select>:f.type==='checkbox'?<Checkbox id={`f-${f.key}`} checked={Boolean(values[f.key])} onCheckedChange={v=>change(f.key,v===true)}/>:<Input id={`f-${f.key}`} required={f.required} type={f.type??'text'} min={f.min} max={f.max} step={f.type==='number'?'0.01':undefined} value={String(values[f.key]??'')} onChange={e=>change(f.key,e.target.value)}/>}
 </Field>)}</div>{error&&<p role="alert" className="text-sm text-destructive">{error}</p>}<Button type="submit" disabled={busy}>{busy?'Saving…':submitLabel}</Button>
 </form>;
}
