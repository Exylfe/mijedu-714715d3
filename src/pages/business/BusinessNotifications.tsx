import { useNotifications } from '@/hooks/useNotifications';
import { PageHeader,EmptyState,LoadingRows } from '@/components/business/ui';
import { Button } from '@/components/ui/button';
import { formatDate } from '@/lib/business';
export default function BusinessNotifications(){const q=useNotifications();return <><PageHeader title="Notifications" actions={<Button size="sm" variant="outline" onClick={()=>q.markAllAsRead()}>Mark all as read</Button>}/>{q.isLoading?<LoadingRows/>:!q.notifications.length?<EmptyState title="No notifications yet"/>:<ul className="divide-y divide-border">{q.notifications.map(n=><li key={n.id} className="py-3 flex justify-between gap-3 text-sm"><div><p>{n.message||n.type}</p><p className="text-xs text-muted-foreground mt-1">{formatDate(n.created_at)}</p></div>{!n.is_read&&<Button size="sm" variant="ghost" onClick={()=>q.markAsRead(n.id)}>Mark read</Button>}</li>)}</ul>}</>;}
