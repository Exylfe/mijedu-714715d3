import { createContext } from 'react';

export interface ProfileCardState {
  userId: string | null;
  isOpen: boolean;
}

export interface ProfileCardContextType {
  state: ProfileCardState;
  openProfileCard: (userId: string) => void;
  closeProfileCard: () => void;
}

export const ProfileCardContext = createContext<ProfileCardContextType | undefined>(undefined);
