import { createContext, useContext } from 'react';
import type { Database } from '@/integrations/supabase/types';

export type BrandRow = Database['public']['Tables']['brands']['Row'];

export interface BusinessCtx {
  brand: BrandRow;
  brands: BrandRow[];
  canManage: boolean;
  isSuperAdmin: boolean;
  selectBrand: (id: string) => void;
}

export const BusinessContext = createContext<BusinessCtx | null>(null);

export const useBusiness = () => {
  const ctx = useContext(BusinessContext);
  if (!ctx) throw new Error('useBusiness must be used within the Business Portal layout');
  return ctx;
};
