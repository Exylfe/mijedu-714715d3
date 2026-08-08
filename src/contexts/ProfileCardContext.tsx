import { useState, ReactNode, useCallback } from 'react';
import { ProfileCardContext, ProfileCardState } from './profile-card-context';

export function ProfileCardProvider({ children }: { children: ReactNode }) {
  const [state, setState] = useState<ProfileCardState>({ userId: null, isOpen: false });

  const openProfileCard = useCallback((userId: string) => {
    setState({ userId, isOpen: true });
  }, []);

  const closeProfileCard = useCallback(() => {
    setState({ userId: null, isOpen: false });
  }, []);

  return (
    <ProfileCardContext.Provider value={{ state, openProfileCard, closeProfileCard }}>
      {children}
    </ProfileCardContext.Provider>
  );
}
