import { useLayoutEffect, useRef, useState, ReactNode } from 'react';
import { useWindowVirtualizer } from '@tanstack/react-virtual';

interface Props<T> {
  items: T[];
  estimateSize: number;
  renderItem: (item: T, index: number) => ReactNode;
  className?: string;
  overscan?: number;
  onEndReached?: () => void;
  endThreshold?: number;
  getKey?: (item: T, index: number) => string | number;
  /** Vertical gap in px inserted between items. Match it to the layout's spacing (e.g. 16 for `space-y-4`). */
  itemGap?: number;
}

/**
 * Window-virtualized list for pages that scroll the DOCUMENT (no inner scroll
 * container) — the pattern the feed/market pages use (ImmersiveHeader collapse,
 * PullToRefresh and safe-area spacing all depend on document-level scrolling).
 * Items outside the viewport are unmounted; `scrollMargin` keeps positions
 * correct when the list starts below other content (tabs, banners, headers).
 * Single-column, dynamic item heights via `measureElement`.
 */
export function WindowVirtualList<T>({
  items,
  estimateSize,
  renderItem,
  className,
  overscan = 5,
  onEndReached,
  endThreshold = 3,
  getKey,
  itemGap = 0,
}: Props<T>) {
  const listRef = useRef<HTMLDivElement>(null);
  const [scrollMargin, setScrollMargin] = useState(0);

  // Distance from the document top to the list container — needed by the
  // window virtualizer to position items correctly when content sits above.
  useLayoutEffect(() => {
    const update = () => {
      const el = listRef.current;
      if (!el) return;
      setScrollMargin(el.getBoundingClientRect().top + window.scrollY);
    };
    update();
    window.addEventListener('resize', update);
    return () => window.removeEventListener('resize', update);
  }, []);

  const virtualizer = useWindowVirtualizer({
    count: items.length,
    scrollMargin,
    estimateSize: () => estimateSize,
    overscan,
  });

  const virtualItems = virtualizer.getVirtualItems();
  const last = virtualItems[virtualItems.length - 1];
  if (last && onEndReached && last.index >= items.length - endThreshold) {
    queueMicrotask(onEndReached);
  }

  return (
    <div ref={listRef} className={className}>
      <div style={{ height: virtualizer.getTotalSize(), position: 'relative', width: '100%' }}>
        {virtualItems.map((v) => {
          const item = items[v.index];
          return (
            <div
              key={getKey ? getKey(item, v.index) : v.key}
              ref={virtualizer.measureElement}
              data-index={v.index}
              style={{
                position: 'absolute',
                top: 0,
                left: 0,
                width: '100%',
                transform: `translateY(${v.start - scrollMargin}px)`,
                paddingBottom: itemGap,
              }}
            >
              {renderItem(item, v.index)}
            </div>
          );
        })}
      </div>
    </div>
  );
}

export default WindowVirtualList;
