import { type Product, shapeLabels, typeLabels } from '../data/products';
import { catalogSpecs } from '../data/catalog-specs';
import { teaProfiles } from '../data/tea-profiles';
import { teaSearchTerms } from '../scripts/tea-search';

// All aliases below point to existing catalogue items. Do not infer that all
// GABA is oolong or that the tea extract is a puerh resin.
const labels: Record<string, string> = {
  '1996-ripe-puerh-tuocha-yiwulaoshuqingua': 'тыква',
  '2009-ripe-puerh-tuocha-longfengchengxiang': 'золотая тыква',
  '2006-ripe-puerh-brick-laochatou': 'лаочатоу старые чайные головы чайные комочки',
  '2019-ripe-puerh-brick-laochatou-yongfeng': 'лаочатоу старые чайные головы чайные комочки',
  '2016-ripe-puerh-cake-chenyunchenpi-fuguiyuan': 'цедра мандарина мандариновая кожура',
  '2012-ripe-puerh-cake-bandaogongcha': '冰岛 宫廷贡茶 冰岛宫廷贡茶 永发茶厂',
  '2017-raw-puerh-tuocha-bulanglongzhu': 'лунчжу порционный шарики жемчужина дракона',
  '2006-ripe-puerh-brick-puerzicha': 'фиолетовый чай цзыча',
  'other-tea-gaba-lvbaoshigaba': 'легкая обжарка',
  'other-tea-gaba-lanbaoshigaba': 'легкая средняя обжарка',
  'other-tea-gaba-hupogaba': 'средняя умеренно сильная обжарка',
  'other-tea-gaba-hongbaoshigaba': 'сильная обжарка',
  'other-tea-gaba-gabachagao': 'ча гао смола чайная паста концентрат',
};

export function catalogSearchText(p: Product): string {
  const spec = catalogSpecs.get(p.slug)!;
  const profile = teaProfiles[p.slug];
  const weights = p.unitWeightUnconfirmed ? [] : [
    ...(spec.grams ? [spec.grams] : []), ...(spec.packingOptionsGrams || []),
  ];
  // Index only the published unit/packing options, never carton counts or a
  // guessed piece weight. Do not conflate an offer to source tea with stock.
  const fields = [
    p.nameRu, p.nameEn, p.year, p.origin, typeLabels[p.type].ru, shapeLabels[p.shape].ru,
    'чай', p.type !== 'gaba' ? 'прессованный' : undefined,
    ...weights.flatMap(weight => [weight, String(weight) + 'г']),
    ...(spec.gradeOptions || []), profile.maker, ...profile.notes, profile.occasion, labels[p.slug],
  ];
  return [...new Set(fields.flatMap(value => value ? teaSearchTerms(String(value)) : []))].join(' ');
}
