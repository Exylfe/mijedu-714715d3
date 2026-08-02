// Standalone browser fixture for the WindowVirtualList e2e test
// (e2e/virtual-list.spec.ts bundles this with esbuild and injects it into a
// blank Playwright page). It deliberately imports nothing besides React and
// the component under test — the esbuild step has no @/ alias configured, so
// relative imports only.
import { useCallback, useEffect, useRef, useState } from 'react';
import { createRoot } from 'react-dom/client';
import WindowVirtualList from '../components/WindowVirtualList';

declare global {
  interface Window {
    __mijeduVirtualCount?: number;
    __mijeduVirtualEndFired?: number;
  }
}

interface MockItem {
  id: string;
  text: string;
}

const INITIAL_COUNT = 120;
const APPEND_COUNT = 30;
const MAX_COUNT = 400;

// Variable text length → variable rendered height, which exercises
// `measureElement` dynamic sizing (the whole point of using a virtualizer).
function makeItems(count: number, start = 0): MockItem[] {
  return Array.from({ length: count }, (_, i) => {
    const n = start + i;
    const repeat = 6 + ((n * 7) % 40);
    return {
      id: `item-${n}`,
      text: `Item ${n} — ` + 'lorem ipsum dolor sit amet consectetur adipiscing elit sed do eiusmod tempor. '.repeat(repeat),
    };
  });
}

export function VirtualListFixture() {
  const [items, setItems] = useState<MockItem[]>(() => makeItems(INITIAL_COUNT));
  const appendingRef = useRef(false);

  useEffect(() => {
    window.__mijeduVirtualCount = items.length;
  }, [items.length]);

  const handleEndReached = useCallback(() => {
    if (appendingRef.current) return;
    appendingRef.current = true;
    window.__mijeduVirtualEndFired = (window.__mijeduVirtualEndFired ?? 0) + 1;
    // Simulate a fetch: append a page of items after a short delay, capped.
    window.setTimeout(() => {
      setItems((prev) =>
        prev.length >= MAX_COUNT ? prev : prev.concat(makeItems(APPEND_COUNT, prev.length)),
      );
      appendingRef.current = false;
    }, 50);
  }, []);

  return (
    <div>
      {/* Leading content so the list's scrollMargin is non-zero. */}
      <div
        style={{
          height: 160,
          background: '#0f172a',
          color: '#e2e8f0',
          padding: 24,
          fontFamily: 'sans-serif',
        }}
      >
        Fixture header — content above the virtual list
      </div>
      <WindowVirtualList
        items={items}
        estimateSize={120}
        overscan={5}
        itemGap={16}
        onEndReached={handleEndReached}
        getKey={(item) => item.id}
        renderItem={(item) => (
          <div
            style={{
              background: '#f8fafc',
              border: '1px solid #cbd5e1',
              borderRadius: 8,
              padding: 16,
              fontFamily: 'sans-serif',
            }}
          >
            <div style={{ fontWeight: 600 }}>{item.id}</div>
            <div style={{ marginTop: 8, color: '#334155' }}>{item.text}</div>
          </div>
        )}
      />
    </div>
  );
}

createRoot(document.getElementById('root')!).render(<VirtualListFixture />);
