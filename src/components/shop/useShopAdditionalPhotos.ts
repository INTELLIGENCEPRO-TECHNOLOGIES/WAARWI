import { useEffect, useState } from 'react';
import { supabase } from '../../lib/supabase';
import { SHOP_ARTICLE_ID } from '../../lib/shopRoutes';

export function publicPhotoUrls(value: unknown): string[] {
  if (!Array.isArray(value)) return [];
  return [...new Set(value.flatMap(url => {
    if (typeof url !== 'string' || url.length > 2048) return [];
    try {
      const parsed = new URL(url);
      return parsed.protocol === 'https:' && !parsed.username && !parsed.password ? [parsed.href] : [];
    } catch {
      return [];
    }
  }))].slice(0, 5);
}

export function useShopAdditionalPhotos(slug: string | undefined, articleId: string, enabled: boolean) {
  const [result, setResult] = useState<{ key: string; images: string[] }>();
  const key = enabled && slug && SHOP_ARTICLE_ID.test(articleId) ? `${slug}:${articleId}` : null;

  useEffect(() => {
    if (!key) return;
    const controller = new AbortController();
    const timeout = window.setTimeout(() => {
      setResult({ key, images: [] });
      controller.abort();
    }, 2500);
    const load = async () => {
      try {
        const { data, error } = await supabase.rpc('get_public_shop_article_images', { p_slug: slug, p_article_id: articleId })
          .abortSignal(controller.signal);
        if (!controller.signal.aborted) setResult({ key, images: error ? [] : publicPhotoUrls(data) });
      } catch {
        if (!controller.signal.aborted) setResult({ key, images: [] });
      } finally {
        window.clearTimeout(timeout);
      }
    };
    void load();
    return () => {
      controller.abort();
      window.clearTimeout(timeout);
    };
  }, [articleId, key, slug]);

  return { images: key && result?.key === key ? result.images : [], pending: Boolean(key && result?.key !== key) };
}
