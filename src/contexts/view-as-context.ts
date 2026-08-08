import { createContext } from 'react';

export type SimulatedRole = 'user' | 'tribe_admin' | 'vip_brand' | null;

export interface ViewAsContextType {
  isSimulating: boolean;
  simulatedRole: SimulatedRole;
  simulatedTribe: string | null;
  startSimulation: (role: SimulatedRole, tribe: string | null) => void;
  stopSimulation: () => void;
}

export const ViewAsContext = createContext<ViewAsContextType | undefined>(undefined);
