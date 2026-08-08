import { useContext } from 'react';
import { ViewAsContext } from '@/contexts/view-as-context';

export function useViewAs() {
  const context = useContext(ViewAsContext);
  if (context === undefined) {
    throw new Error('useViewAs must be used within a ViewAsProvider');
  }
  return context;
}
