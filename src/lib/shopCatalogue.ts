import type { Category, ShopArticle, VehicleBrand, VehicleModel } from './shopTypes';

export type ShopCatalogueFilters = {
  search: string;
  categoryId: string;
  brand?: Pick<VehicleBrand, 'id' | 'name'>;
  model?: Pick<VehicleModel, 'id' | 'name'>;
  availableOnly: boolean;
};

type CategoryListItem = {
  category: Category;
  depth: number;
  ancestors: string;
};

type Compatibility = ShopArticle['compatibilities'][number] & {
  brand_id?: string | null;
  model_id?: string | null;
};

export function normalizeShopSearch(value: string | null | undefined): string {
  return (value ?? '')
    .normalize('NFD')
    .replace(/\p{M}/gu, '')
    .toLowerCase()
    .replace(/[^\p{L}\p{N}]+/gu, ' ')
    .trim();
}

function groupCategoryChildren(categories: readonly Category[]): Map<string | null, Category[]> {
  const categoryIds = new Set(categories.map(category => category.id));
  const children = new Map<string | null, Category[]>();
  for (const category of categories) {
    const parent = category.parent_id && categoryIds.has(category.parent_id) ? category.parent_id : null;
    const siblings = children.get(parent) ?? [];
    siblings.push(category);
    children.set(parent, siblings);
  }
  return children;
}

export function listShopCategories(categories: readonly Category[]): CategoryListItem[] {
  const children = groupCategoryChildren(categories);
  const visited = new Set<string>();
  const list: CategoryListItem[] = [];
  // Visit normal roots first, then retain categories from malformed cycles.
  for (const category of [...(children.get(null) ?? []), ...categories]) {
    const pending: CategoryListItem[] = [{ category, depth: 0, ancestors: '' }];
    while (pending.length) {
      const item = pending.pop()!;
      if (visited.has(item.category.id)) continue;
      visited.add(item.category.id);
      list.push(item);
      const ancestors = item.ancestors
        ? `${item.ancestors} › ${item.category.name}`
        : item.category.name;
      const descendants = children.get(item.category.id) ?? [];
      for (let index = descendants.length - 1; index >= 0; index -= 1) {
        pending.push({ category: descendants[index], depth: item.depth + 1, ancestors });
      }
    }
  }
  return list;
}

function categoryScope(categories: readonly Category[], selectedId: string): Set<string> {
  const children = groupCategoryChildren(categories);
  const selected = new Set([selectedId]);
  const pending = [selectedId];
  while (pending.length) {
    const category = pending.pop()!;
    for (const child of children.get(category) ?? []) {
      if (selected.has(child.id)) continue;
      selected.add(child.id);
      pending.push(child.id);
    }
  }
  return selected;
}

export function filterShopArticles(
  articles: readonly ShopArticle[],
  categories: readonly Category[],
  { search, categoryId, brand, model, availableOnly }: ShopCatalogueFilters,
): ShopArticle[] {
  const term = normalizeShopSearch(search);
  const tokens = term ? term.split(' ') : [];
  const compactTerm = tokens.join('');
  const selected = categoryId ? categoryScope(categories, categoryId) : null;

  return articles.filter(article => {
    if (availableOnly && !(article.stock_qty > 0)) return false;
    if (selected && (!article.category_id || !selected.has(article.category_id))) return false;

    if ((brand || model) && !article.compatibilities.some((compatibility: Compatibility) => {
      const matchesBrand = !brand || (compatibility.brand_id
        ? compatibility.brand_id === brand.id
        : compatibility.brand_name === brand.name);
      const matchesModel = !model || (compatibility.model_id
        ? compatibility.model_id === model.id
        : compatibility.model_name === model.name);
      return matchesBrand && matchesModel;
    })) return false;

    if (!term) return true;
    const searchable = normalizeShopSearch([
      article.name,
      article.internal_ref,
      article.oem_ref,
      article.brand,
      ...article.compatibilities.flatMap(item => [item.brand_name, item.model_name]),
    ].join(' '));
    return tokens.every(token => searchable.includes(token))
      || [article.internal_ref, article.oem_ref].some(reference =>
        normalizeShopSearch(reference).replace(/ /g, '').includes(compactTerm));
  });
}
