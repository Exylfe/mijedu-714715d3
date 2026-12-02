import { useState } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import type { Database } from '@/integrations/supabase/types';
import { supabase } from '@/integrations/supabase/client';
import { useBusiness } from '@/components/business/BrandContext';
import RecordForm from '@/components/business/RecordForm';
import { PageHeader, EmptyState, StatusBadge, LoadingRows, Panel } from '@/components/business/ui';
import { Button } from '@/components/ui/button';
import { useEvents,useTribes } from '@/hooks/useBusinessData';
import { canTrade, EVENT_TYPES, formatMoney, formatDate } from '@/lib/business';
export default function BusinessEvents(){
 const {brand,canManage}=useBusiness();const q=useEvents(brand.id);const tribes=useTribes();const qc=useQueryClient();const [creating,setCreating]=useState(false);
 return <><PageHeader title="Campus Events & Activations" actions={canManage&&canTrade(brand.business_status)?<Button size="sm" onClick={()=>setCreating(!creating)}>{creating?'Close':'Request event'}</Button>:undefined}/>{creating&&<div className="mb-6"><RecordForm fields={[{key:'title',label:'Event name',required:true},{key:'event_type',label:'Event type',type:'select',required:true,options:EVENT_TYPES.map(x=>({value:x,label:x}))},{key:'tribe_id',label:'University / college',type:'select',required:true,options:tribes.data?.map(x=>({value:x.id,label:x.name}))},{key:'preferred_dates',label:'Preferred dates',required:true},{key:'estimated_attendance',label:'Estimated attendance',type:'number',min:0},{key:'budget',label:'Budget (MWK)',type:'number',min:0},{key:'sponsorship_requirements',label:'Sponsorship requirements',type:'textarea'},{key:'branding_requirements',label:'Branding requirements',type:'textarea'},{key:'notes',label:'Additional notes',type:'textarea'}]} submitLabel="Submit event request" onSave={async v=>{const r=await supabase.from('campus_event_requests').insert({...v,brand_id:brand.id} as Database['public']['Tables']['campus_event_requests']['Insert']);if(r.error)throw r.error;qc.invalidateQueries({queryKey:['biz','events']});setCreating(false);toast.success('Event request submitted');}}/></div>}{q.isLoading?<LoadingRows/>:!q.data?.length?<EmptyState title="No event requests yet"/>:<div className="space-y-4">{q.data.map(e=><Panel key={e.id} title={e.title} actions={<StatusBadge status={e.status}/>}><dl className="grid sm:grid-cols-2 gap-3 text-sm">{[['Event type',e.event_type],['Campus',e.tribes?.name],['Preferred dates',e.preferred_dates],['Scheduled date',formatDate(e.scheduled_date)],['Attendance',e.estimated_attendance?.toLocaleString()],['Budget',formatMoney(e.budget,e.currency)],['Sponsorship requirements',e.sponsorship_requirements],['Branding requirements',e.branding_requirements],['Notes',e.notes],['MIJEDU notes',e.admin_notes]].map(([k,v])=><div key={k}><dt className="text-xs text-muted-foreground">{k}</dt><dd>{v||'—'}</dd></div>)}</dl></Panel>)}</div>}</>;
}
