import { supabase } from './supabase';
import { parseShopPresentation } from './shopPresentation';
import { SHOP_ARTICLE_ID } from './shopRoutes';
import type { Category, Compat, ShopArticle, ShopCatalogueSort, ShopSettings, ShopTenant, VehicleBrand, VehicleModel } from './shopTypes';

export const SHOP_PAGE_SIZE = 20;
const ARTICLE_LOOKUP_LIMIT = 200;

export type ShopCatalogueQuery = {
  page: number;
  search: string;
  category: string;
  brand: string;
  model: string;
  available: boolean;
  sort: ShopCatalogueSort;
};

export const INITIAL_SHOP_QUERY: ShopCatalogueQuery = {
  page: 1, search: '', category: '', brand: '', model: '', available: false, sort: 'default',
};

type CataloguePayload = {
  tenant: ShopTenant;
  settings: ShopSettings;
  site: { id: string };
  presentation?: unknown;
  preview?: boolean;
  articles: ShopArticle[];
  categories?: Category[];
  brands?: VehicleBrand[];
  models?: VehicleModel[];
  featured_ids?: string[];
  compatibilities?: { article_id: string; brand_id: string; model_id: string; year_start: number | null; year_end: number | null }[];
  total?: number;
  page?: number;
};

function decodeCatalogue(data: unknown) {
  if (data === null) return null;
  const payload = data as CataloguePayload;
  if (!payload?.tenant?.id || !payload.site?.id || !payload.settings || !Array.isArray(payload.articles)) {
    throw new Error('Invalid shop catalogue response');
  }

  const brands = payload.brands ?? [];
  const models = payload.models ?? [];
  const brandNames = new Map(brands.map(brand => [brand.id, brand.name]));
  const modelNames = new Map(models.map(model => [model.id, model.name]));
  const compatibilities = new Map<string, Compat[]>();
  for (const item of payload.compatibilities ?? []) {
    const entries = compatibilities.get(item.article_id) ?? [];
    entries.push({
      brand_id: item.brand_id,
      model_id: item.model_id,
      brand_name: brandNames.get(item.brand_id) ?? '',
      model_name: modelNames.get(item.model_id) ?? '',
      year_start: item.year_start ?? 0,
      year_end: item.year_end ?? 0,
    });
    compatibilities.set(item.article_id, entries);
  }

  return {
    tenant: payload.tenant,
    settings: payload.settings,
    siteId: payload.site.id,
    presentation: parseShopPresentation(payload.presentation),
    preview: payload.preview === true,
    articles: payload.articles.map(article => ({
      ...article,
      internal_ref: article.internal_ref || '',
      stock_qty: Math.max(0, Math.floor(Number(article.stock_qty) || 0)),
      compatibilities: compatibilities.get(article.id) ?? [],
    })),
    categories: payload.categories ?? [],
    brands,
    models,
    featuredIds: payload.featured_ids ?? [],
    total: payload.total ?? payload.articles.length,
    page: payload.page ?? 1,
  };
}

export type ShopCatalogue = NonNullable<ReturnType<typeof decodeCatalogue>>;

export async function loadShopCatalogue(slug: string, query: ShopCatalogueQuery, signal: AbortSignal, useLegacy: boolean, articleId?: string) {
  if (!useLegacy) {
    const result = await supabase.rpc('get_shop_catalog_page', {
      p_slug: slug,
      p_page: query.page,
      p_page_size: SHOP_PAGE_SIZE,
      p_search: query.search.trim().slice(0, 160),
      p_category_id: query.category || null,
      p_brand_id: query.brand || null,
      p_model_id: query.model || null,
      p_available_only: query.available,
      p_sort: query.sort,
      p_article_ids: articleId ? [articleId] : null,
    }).abortSignal(signal);
    if (!result.error) return { catalogue: decodeCatalogue(result.data), legacy: false };
    if (result.error.code !== 'PGRST202' && result.error.code !== '42883') throw result.error;
  }

  const { data, error } = await supabase.rpc('get_public_shop_catalog', { p_slug: slug }).abortSignal(signal);
  if (error) throw error;
  return { catalogue: decodeCatalogue(data), legacy: true };
}

export async function resolveShopArticles(slug: string, siteId: string, tenantId: string, ids: string[], signal: AbortSignal) {
  const uniqueIds = [...new Set(ids.filter(id => SHOP_ARTICLE_ID.test(id)))];
  const articles: ShopArticle[] = [];
  for (let offset = 0; offset < uniqueIds.length; offset += ARTICLE_LOOKUP_LIMIT) {
    const { data, error } = await supabase.rpc('get_shop_catalog_page', {
      p_slug: slug,
      p_article_ids: uniqueIds.slice(offset, offset + ARTICLE_LOOKUP_LIMIT),
    }).abortSignal(signal);
    if (error) throw error;
    const catalogue = decodeCatalogue(data);
    if (catalogue?.siteId !== siteId || catalogue.tenant.id !== tenantId) {
      throw new Error('Shop catalogue scope changed');
    }
    articles.push(...catalogue.articles);
  }
  return articles;
}
