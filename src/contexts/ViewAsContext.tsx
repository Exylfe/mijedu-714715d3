import { useState, ReactNode } from 'react';
import { ViewAsContext, SimulatedRole } from './view-as-context';

export type { SimulatedRole };

export function ViewAsProvider({ children }: { children: ReactNode }) {
  const [isSimulating, setIsSimulating] = useState(false);
  const [simulatedRole, setSimulatedRole] = useState<SimulatedRole>(null);
  const [simulatedTribe, setSimulatedTribe] = useState<string | null>(null);

  const startSimulation = (role: SimulatedRole, tribe: string | null) => {
    setIsSimulating(true);
    setSimulatedRole(role);
    setSimulatedTribe(tribe);
  };

  const stopSimulation = () => {
    setIsSimulating(false);
    setSimulatedRole(null);
    setSimulatedTribe(null);
  };

  return (
    <ViewAsContext.Provider
      value={{
        isSimulating,
        simulatedRole,
        simulatedTribe,
        startSimulation,
        stopSimulation,
      }}
    >
      {children}
    </ViewAsContext.Provider>
  );
}
