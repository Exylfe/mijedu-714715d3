import { useContext } from 'react';
import { ProfileCardContext } from '@/contexts/profile-card-context';

export function useProfileCard() {
  const context = useContext(ProfileCardContext);
  if (!context) throw new Error('useProfileCard must be used within ProfileCardProvider');
  return context;
}
