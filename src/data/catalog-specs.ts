import data from './catalog-specs.json';
import { products, typeLabels, type Product } from './products';
interface CatalogSpec {
  slug: string;
  grams: number | null;
  cartonUnits: number | null;
  packingOptionsGrams?: number[];
  gradeOptions?: string[];
  source: string;
  sourceDate: string;
}
export const catalogSpecs = new Map<string, CatalogSpec>((data.items as CatalogSpec[]).map(item => [item.slug, item]));
if (data.items.length !== products.length || catalogSpecs.size !== products.length || products.some(p => !catalogSpecs.has(p.slug))) {
  throw new Error('Catalogue specifications must match every product.');
}
for (const product of products) {
  const spec = catalogSpecs.get(product.slug)!;
  const positiveInteger = (value: unknown): value is number => typeof value === 'number' && Number.isInteger(value) && value > 0;
  const reviewedBox = product.slug === '2023-ripe-puerh-brick-jinzhenbailian-xinwen' && spec.source === 'review:20261214-xinwen-jzb'
    && spec.grams === 200 && spec.cartonUnits === null;
  if ((spec.grams !== null && !positiveInteger(spec.grams)) || (spec.cartonUnits !== null && !positiveInteger(spec.cartonUnits))
    || (product.type !== 'gaba' && !reviewedBox && (spec.grams === null || spec.cartonUnits === null))
    || (spec.packingOptionsGrams !== undefined && (!spec.packingOptionsGrams.length || !spec.packingOptionsGrams.every(positiveInteger) || new Set(spec.packingOptionsGrams).size !== spec.packingOptionsGrams.length))
    || (spec.gradeOptions !== undefined && (!spec.gradeOptions.length || spec.gradeOptions.some(value => typeof value !== 'string' || !value.trim())))
    || (!reviewedBox && spec.source !== `https://puerhdirect.com/catalog/${product.slug}/`) || !Number.isFinite(Date.parse(spec.sourceDate))) {
    throw new Error(`Invalid or untraceable catalogue specifications: ${product.slug}`);
  }
}

export function productPackingLabel(product: Product): string {
  const spec = catalogSpecs.get(product.slug)!;
  return product.unitWeightUnconfirmed || spec.grams === null ? 'фасовку уточним' : `${spec.grams} г`;
}

/** Buyer-visible inquiry context, from the same facts as the product page.
 * Carton size is deliberately not presented as a minimum order quantity.
 */
export function productInquiryLabel(product: Product): string {
  const spec = catalogSpecs.get(product.slug);
  if (!spec) throw new Error(`Missing inquiry specifications: ${product.slug}`);
  return [product.nameRu, product.year, typeLabels[product.type].ru, productPackingLabel(product)].filter(value => value !== undefined).join(' · ');
}
