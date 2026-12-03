import { useBusiness } from '@/components/business/BrandContext';
import { useAuth } from '@/hooks/useAuth';
import TeamPanel from '@/components/TeamPanel';
import { PageHeader, Panel } from '@/components/business/ui';
import { Button } from '@/components/ui/button';
import { Link } from 'react-router-dom';
export default function BusinessProducts(){const {brand,isSuperAdmin}=useBusiness();const {user}=useAuth();return <><PageHeader title="Products & Promotions" description="Your existing Bwalo products, promoted posts and team tools." actions={<Button size="sm" variant="outline" asChild><Link to="/brand-hub">Open Brand Office</Link></Button>}/>{user&&<Panel title="Team"><TeamPanel entityType="brand" entityId={brand.id} currentUserId={user.id} isSuperAdmin={isSuperAdmin}/></Panel>}</>;}
