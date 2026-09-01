// Lightweight registry so full-screen overlays (onboarding, viewers) can claim
// the Android hardware back press before the global navigation handler runs.
type Handler = () => boolean; // return true if the press was consumed

const handlers: Handler[] = [];

export const registerBackHandler = (handler: Handler) => {
  handlers.push(handler);
  return () => {
    const i = handlers.indexOf(handler);
    if (i >= 0) handlers.splice(i, 1);
  };
};

// Runs the most recently registered handler first.
export const consumeBackPress = (): boolean => {
  for (let i = handlers.length - 1; i >= 0; i--) {
    try {
      if (handlers[i]()) return true;
    } catch {
      /* ignore */
    }
  }
  return false;
};
