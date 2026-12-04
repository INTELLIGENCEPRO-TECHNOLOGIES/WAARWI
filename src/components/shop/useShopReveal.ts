import { useEffect, type RefObject } from 'react';

export function useShopReveal(grid: RefObject<HTMLDivElement>, articles: readonly unknown[], enabled: boolean) {
  useEffect(() => {
    if (!enabled || !grid.current || typeof IntersectionObserver === 'undefined' ||
      window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;

    const observer = new IntersectionObserver(entries => {
      for (const entry of entries) {
        if (!entry.isIntersecting) continue;
        entry.target.classList.add('shop-revealed');
        observer.unobserve(entry.target);
      }
    }, { threshold: 0.12 });

    for (const card of grid.current.children) {
      if (!card.classList.contains('shop-revealed')) observer.observe(card);
    }
    return () => observer.disconnect();
  }, [grid, articles, enabled]);
}
