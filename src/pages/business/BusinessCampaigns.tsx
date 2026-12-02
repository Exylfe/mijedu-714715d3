import { Link, useNavigate, useParams, useSearchParams } from 'react-router-dom';
import { useQuery, useQueryClient, useMutation } from '@tanstack/react-query';
import { supabase } from '@/integrations/supabase/client';
import { toast } from 'sonner';
import { useBusiness } from '@/components/business/BrandContext';
import { PageHeader, Panel, StatusBadge, EmptyState, LoadingRows, errorMessage } from '@/components/business/ui';
import { Button } from '@/components/ui/button';
import { Checkbox } from '@/components/ui/checkbox';
import RecordForm, {type FormField} from '@/components/business/RecordForm';
import { useCampaigns, useAdProducts, useTribes, useCampaignStats, openPrivateFile, safeFileName } from '@/hooks/useBusinessData';
import { businessCampaignTransitions, formatDate, formatMoney, canTrade } from '@/lib/business';
import { useState } from 'react';
import type { Database } from '@/integrations/supabase/types';

export default function BusinessCampaigns(){
 const {brand,canManage}=useBusiness();const q=useCampaigns(brand.id);
 return <><PageHeader title="Campaign Manager" actions={canManage&&canTrade(brand.business_status)?<Button asChild size="sm"><Link to={`/business/campaigns/new?brand=${brand.id}`}>New campaign</Link></Button>:undefined}/>{q.isLoading?<LoadingRows/>:q.error?<EmptyState title={errorMessage(q.error)}/>:!q.data?.length?<EmptyState title="No campaigns yet"/>:<div className="divide-y divide-border border-y border-border">{q.data.map(c=><Link key={c.id} to={`/business/campaigns/${c.id}?brand=${brand.id}`} className="flex items-center justify-between gap-3 py-4"><div className="min-w-0"><h2 className="text-sm font-semibold truncate">{c.name}</h2><p className="text-xs text-muted-foreground mt-1">{c.ad_products?.name??'Custom campaign'} · {formatDate(c.start_date)} – {formatDate(c.end_date)}</p></div><StatusBadge status={c.status}/></Link>)}</div>}</>;
}

export function CampaignEditor(){
 const {brand,canManage}=useBusiness();const {id}=useParams();const [params]=useSearchParams();const qc=useQueryClient();const nav=useNavigate();const products=useAdProducts();const tribes=useTribes();const [targets,setTargets]=useState<string[]>([]);
 const q=useQuery({queryKey:['biz','campaign',brand.id,id],enabled:!!id,queryFn:async()=>{const r=await supabase.from('campaigns').select('*').eq('id',id??'').eq('brand_id',brand.id).single();if(r.error)throw r.error;return r.data;}});
 if(!canManage||!canTrade(brand.business_status))return <EmptyState title="Verification required" description="Only verified business managers can propose campaigns."/>;
 if(id&&q.isLoading)return <LoadingRows/>;
 if(id&&q.error)return <EmptyState title="Campaign not found"/>;
 const fields:FormField[]=[{key:'name',label:'Campaign name',required:true},{key:'ad_product_id',label:'Advertising product',type:'select',required:true,options:products.data?.map(p=>({value:p.id,label:p.name}))},{key:'objectives',label:'Campaign objectives',type:'textarea'},{key:'promoted_item',label:'Product or service'},{key:'target_audience',label:'Target audience (non-sensitive)'},{key:'description',label:'Description',type:'textarea'},{key:'start_date',label:'Start date',type:'date',required:true},{key:'end_date',label:'End date',type:'date',required:true},{key:'budget',label:'Budget (MWK)',type:'number',min:0},{key:'formats',label:'Advertising formats (comma separated)'},{key:'desired_outcomes',label:'Desired outcomes',type:'textarea'}];
 return <><PageHeader title={id?'Edit draft':'New campaign'}/><RecordForm fields={fields} initial={q.data?{...q.data,formats:q.data.formats.join(', ')}:{ad_product_id:params.get('product')}} submitLabel="Save draft" onSave={async v=>{
 if(String(v.end_date)<String(v.start_date))throw new Error('End date must be on or after start date');
 const payload={...v,brand_id:brand.id,target_tribe_ids:targets.length?targets:q.data?.target_tribe_ids??[],formats:String(v.formats??'').split(',').map(s=>s.trim()).filter(Boolean)} as Database['public']['Tables']['campaigns']['Insert'];
 const r=id?await supabase.from('campaigns').update(payload).eq('id',id).eq('brand_id',brand.id).select('id').single():await supabase.from('campaigns').insert(payload).select('id').single();if(r.error)throw r.error;
 qc.invalidateQueries({queryKey:['biz','campaigns']});toast.success('Draft saved');nav(`/business/campaigns/${r.data.id}?brand=${brand.id}`);
 }}/><fieldset className="mt-5"><legend className="text-sm font-medium mb-2">Target universities / colleges</legend><div className="grid sm:grid-cols-2 gap-2">{tribes.data?.map(t=><label key={t.id} className="flex gap-2 items-center text-sm min-h-11"><Checkbox checked={targets.includes(t.id)} onCheckedChange={checked=>setTargets(p=>checked?[...p,t.id]:p.filter(i=>i!==t.id))}/>{t.name}</label>)}</div></fieldset></>;
}

export function CampaignDetail(){
 const {brand,canManage}=useBusiness();const {id}=useParams();const qc=useQueryClient();
 const q=useQuery({queryKey:['biz','campaign',brand.id,id],enabled:!!id,queryFn:async()=>{const r=await supabase.from('campaigns').select('*, ad_products(name)').eq('id',id??'').eq('brand_id',brand.id).single();if(r.error)throw r.error;return r.data;}});
 const materials=useQuery({queryKey:['biz','materials',id],enabled:!!id,queryFn:async()=>{const r=await supabase.from('campaign_materials').select('*').eq('campaign_id',id??'');if(r.error)throw r.error;return r.data;}});
 const stats=useCampaignStats(brand.id,id);
 const change=useMutation({mutationFn:async(status:Database['public']['Enums']['campaign_status'])=>{const r=await supabase.from('campaigns').update({status}).eq('id',id??'').eq('brand_id',brand.id);if(r.error)throw r.error;},onSuccess:()=>{qc.invalidateQueries({queryKey:['biz']});toast.success('Campaign updated');},onError:e=>toast.error(errorMessage(e))});
 if(q.isLoading)return <LoadingRows/>;if(!q.data)return <EmptyState title="Campaign not found"/>;const c=q.data;
 const upload=async(file:File)=>{try{const path=`${brand.id}/campaigns/${c.id}/${Date.now()}-${safeFileName(file.name)}`;const r=await supabase.storage.from('campaign-materials').upload(path,file);if(r.error)throw r.error;const m=await supabase.from('campaign_materials').insert({campaign_id:c.id,brand_id:brand.id,file_path:path,file_name:file.name});if(m.error)throw m.error;qc.invalidateQueries({queryKey:['biz','materials',id]});toast.success('Material uploaded');}catch(e){toast.error(errorMessage(e));}};
 return <><PageHeader title={c.name} actions={<><StatusBadge status={c.status}/>{canManage&&c.status==='draft'&&<Button variant="outline" size="sm" asChild><Link to={`edit?brand=${brand.id}`}>Edit draft</Link></Button>}{canManage&&businessCampaignTransitions(c.status).map(s=><Button key={s} variant={s==='cancelled'?'outline':'default'} size="sm" disabled={change.isPending} onClick={()=>change.mutate(s)}>{s==='submitted'?'Submit for review':'Cancel campaign'}</Button>)}</>}/><Panel title="Proposal"><dl className="grid sm:grid-cols-2 gap-4 text-sm">{[['Product',c.ad_products?.name],['Budget',formatMoney(c.budget,c.currency)],['Dates',`${formatDate(c.start_date)} – ${formatDate(c.end_date)}`],['Target audience',c.target_audience],['Objectives',c.objectives],['Description',c.description],['Promoted item',c.promoted_item],['Formats',c.formats.join(', ')],['Desired outcomes',c.desired_outcomes]].map(([k,v])=><div key={k}><dt className="text-xs text-muted-foreground">{k}</dt><dd className="whitespace-pre-line">{v||'—'}</dd></div>)}</dl>{c.admin_notes&&<p className="mt-4 text-sm border-t border-border pt-3">MIJEDU: {c.admin_notes}</p>}</Panel><Panel title="Promotional materials" className="mt-4"><ul className="space-y-2">{materials.data?.map(m=><li key={m.id}><Button variant="link" className="px-0 max-w-full truncate" onClick={()=>openPrivateFile('campaign-materials',m.file_path).catch(e=>toast.error(errorMessage(e)))}>{m.file_name}</Button></li>)}</ul>{canManage&&c.status==='draft'&&<label className="inline-flex items-center min-h-11 text-primary text-sm cursor-pointer">Upload material<input type="file" className="sr-only" onChange={e=>e.target.files?.[0]&&upload(e.target.files[0])}/></label>}{!materials.data?.length&&<p className="text-sm text-muted-foreground">No materials uploaded</p>}</Panel><Panel title="Campaign results" className="mt-4"><div className="grid grid-cols-3 gap-3 text-sm">{[['Impressions',stats.data?.impressions],['Measured views',stats.data?.views],['Clicks',stats.data?.clicks]].map(([k,v])=><div key={k}><p className="text-xs text-muted-foreground">{k}</p><p className="text-lg font-semibold">{v??'—'}</p></div>)}</div></Panel></>;
}
