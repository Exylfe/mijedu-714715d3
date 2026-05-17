import { useRef, ReactNode } from 'react';
import { useVirtualizer } from '@tanstack/react-virtual';

interface Props<T> {
  items: T[];
  estimateSize: number;
  renderItem: (item: T, index: number) => ReactNode;
  className?: string;
  /** Pixel height of the scroll container. */
  height?: number | string;
  overscan?: number;
  onEndReached?: () => void;
  endThreshold?: number;
  getKey?: (item: T, index: number) => string | number;
}

/**
 * DOM-virtualized list: items outside the viewport are unmounted from the DOM,
 * keeping memory low on cheap devices. Single-column.
 */
export function VirtualList<T>({
  items,
  estimateSize,
  renderItem,
  className,
  height = '100%',
  overscan = 5,
  onEndReached,
  endThreshold = 3,
  getKey,
}: Props<T>) {
  const parentRef = useRef<HTMLDivElement>(null);
  const virtualizer = useVirtualizer({
    count: items.length,
    getScrollElement: () => parentRef.current,
    estimateSize: () => estimateSize,
    overscan,
  });

  const virtualItems = virtualizer.getVirtualItems();
  const last = virtualItems[virtualItems.length - 1];
  if (last && onEndReached && last.index >= items.length - endThreshold) {
    queueMicrotask(onEndReached);
  }

  return (
    <div
      ref={parentRef}
      className={className}
      style={{ height, overflowY: 'auto', contain: 'strict' }}
    >
      <div style={{ height: virtualizer.getTotalSize(), position: 'relative', width: '100%' }}>
        {virtualItems.map((v) => {
          const item = items[v.index];
          return (
            <div
              key={getKey ? getKey(item, v.index) : v.key}
              ref={virtualizer.measureElement}
              data-index={v.index}
              style={{ position: 'absolute', top: 0, left: 0, width: '100%', transform: `translateY(${v.start}px)` }}
            >
              {renderItem(item, v.index)}
            </div>
          );
        })}
      </div>
    </div>
  );
}

export default VirtualList;
