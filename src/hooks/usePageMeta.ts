import { useEffect } from 'react';

interface PageMeta {
  title: string;
  description?: string;
  canonical?: string;
}

/**
 * Lightweight per-route SEO for auth-gated pages where mounting Helmet
 * provider per page is overkill. Sets <title>, meta description and
 * canonical, and restores them on unmount.
 */
export function usePageMeta({ title, description, canonical }: PageMeta) {
  useEffect(() => {
    const prevTitle = document.title;
    document.title = title;

    const setMeta = (selector: string, attr: string, create: () => HTMLElement, value: string) => {
      let el = document.head.querySelector<HTMLElement>(selector);
      const existed = !!el;
      const prev = el?.getAttribute(attr) ?? null;
      if (!el) {
        el = create();
        document.head.appendChild(el);
      }
      el.setAttribute(attr, value);
      return () => {
        if (!existed) el?.remove();
        else if (prev !== null) el?.setAttribute(attr, prev);
      };
    };

    const restorers: Array<() => void> = [];
    if (description) {
      restorers.push(
        setMeta(
          'meta[name="description"]',
          'content',
          () => {
            const m = document.createElement('meta');
            m.setAttribute('name', 'description');
            return m;
          },
          description
        )
      );
    }
    if (canonical) {
      restorers.push(
        setMeta(
          'link[rel="canonical"]',
          'href',
          () => {
            const l = document.createElement('link');
            l.setAttribute('rel', 'canonical');
            return l;
          },
          canonical
        )
      );
    }

    return () => {
      document.title = prevTitle;
      restorers.forEach((r) => r());
    };
  }, [title, description, canonical]);
}
