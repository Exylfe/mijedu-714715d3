import { useQuery, useQueryClient, useMutation } from '@tanstack/react-query';
import { supabase } from '@/integrations/supabase/client';
import { useAuth } from '@/hooks/useAuth';
import { Button } from '@/components/ui/button';
import { toast } from 'sonner';
import { errorMessage } from './ui';
export default function BusinessAccountEntry() {
  const { user, profile } = useAuth();
  const qc = useQueryClient();
  const pages = useQuery({ queryKey: ['business-pages',user?.id], enabled:!!user, queryFn: async()=>{
    if (!user) return [];
    const [p,m] = await Promise.all([supabase.from('pages').select('id,name').eq('user_id',user.id),supabase.from('entity_members').select('entity_id').eq('entity_type','page').eq('user_id',user.id)]);
    if(p.error) throw p.error;
    const ids=(m.data??[]).map(x=>x.entity_id);
    const other=ids.length ? await supabase.from('pages').select('id,name').in('id',ids):{data:[]};
    return [...new Map([...(p.data??[]),...(other.data??[])].map(x=>[x.id,x])).values()];
  }});
  const open=useMutation({mutationFn: async(pageId:string|null)=>{const r=await supabase.rpc('business_open_account',{_page_id:pageId});if(r.error)throw r.error;},onSuccess:()=>qc.invalidateQueries({queryKey:['business-brands']}),onError:e=>toast.error(errorMessage(e))});
  const pending=profile?.entity_application==='brand_pending'||profile?.entity_application==='media_pending';
  return <div className="space-y-2 mb-4">{pending&&<Button className="w-full" disabled={open.isPending} onClick={()=>open.mutate(null)}>Complete business registration</Button>}{pages.data?.map(p=><Button key={p.id} className="w-full" variant="outline" disabled={open.isPending} onClick={()=>open.mutate(p.id)}>Open {p.name} business account</Button>)}</div>;
}
