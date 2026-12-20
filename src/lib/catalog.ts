import { getCollection, type CollectionEntry } from 'astro:content';

export type Product = CollectionEntry<'apps'>;
export type Locale = 'en' | 'zh';
export const labels = {
  en: { all: 'All', tools: 'Tools', visual: 'Visual', efficiency: 'Productivity', puzzle: 'Puzzle', life: 'Lifestyle' },
  zh: { all: '全部', tools: '工具', visual: '视觉', efficiency: '效率', puzzle: '解谜', life: '生活' }
};
export const prefix = (lang: Locale) => lang === 'en' ? '/' : '/zh-cn/';
export const pathFor = (lang: Locale, id: string) => prefix(lang) + 'apps/' + id + '/';
export type Category = Product['data']['category'];
export const categoryPath = (id: Category | 'all') => id === 'all' ? '' : 'category/'+id+'/';
export async function categoryPaths() {
  const ids = new Set((await catalog()).map(app => app.data.category));
  return [...ids].map(category => ({ params:{ category }, props:{ category } }));
}
export const storeNames = { googlePlay: 'Google Play', harmonyOS: 'HarmonyOS' };
export type Store = keyof typeof storeNames;
export function stores(product: Product) {
  return (Object.keys(storeNames) as Store[]).flatMap(key => {
    const info = product.data.platforms[key];
    return info ? [{ ...info, key, label: storeNames[key] }] : [];
  });
}
export async function catalog() {
  const apps = await getCollection('apps', ({ data }) => data.visible);
  return apps.sort((a, b) =>
    Number(b.data.featured) - Number(a.data.featured)
    || (a.data.featured ? a.data.order - b.data.order : 0)
    || (b.data.publishedAt ?? '').localeCompare(a.data.publishedAt ?? '')
    // A version date only orders products whose first publication date is unknown.
    || (!a.data.publishedAt && !b.data.publishedAt
      ? (b.data.platforms.harmonyOS?.versionReleasedAt ?? '').localeCompare(a.data.platforms.harmonyOS?.versionReleasedAt ?? '') : 0)
    || a.id.localeCompare(b.id, 'en')
  );
}
