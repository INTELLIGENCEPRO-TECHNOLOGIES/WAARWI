import { useEffect, useState } from 'react';
import { parseShopPresentation, type ShopPresentation } from '../../lib/shopPresentation';
import { supabase } from '../../lib/supabase';

export function useShopTrackingPresentation(slug?: string) {
  const [loaded, setLoaded] = useState<{ slug: string; presentation: ShopPresentation }>();

  useEffect(() => {
    if (!slug) return;
    const controller = new AbortController();
    const load = async () => {
      try {
        const { data, error } = await supabase.rpc('get_public_shop_presentation', { p_slug: slug })
          .abortSignal(controller.signal);
        if (error || controller.signal.aborted) return;
        const presentation = parseShopPresentation(data);
        if (presentation?.themedOrderFlow) setLoaded({ slug, presentation });
      } catch {
        // Order search stays available when the shop's presentation cannot load.
      }
    };
    void load();
    return () => controller.abort();
  }, [slug]);

  return loaded && loaded.slug === slug ? loaded.presentation : null;
}
