import { build } from 'esbuild';
import assert from 'node:assert/strict';
import { fileURLToPath } from 'node:url';

const { outputFiles: [module] } = await build({
  stdin: {
    contents: `
      export { products } from './src/data/products';
      export { catalogSpecs } from './src/data/catalog-specs';
      export { catalogSearchText } from './src/lib/catalog-search';
      export { catalogAssistance, teaSearchMatcher, teaSearchMatches } from './src/scripts/tea-search';
    `,
    resolveDir: fileURLToPath(new URL('..', import.meta.url)), loader: 'ts',
  },
  platform: 'node', bundle: true, write: false, format: 'esm',
});
const { products, catalogSpecs, catalogSearchText, catalogAssistance, teaSearchMatcher, teaSearchMatches } =
  await import('data:text/javascript;base64,' + Buffer.from(module.contents).toString('base64'));
const catalog = products.map(p => ({ ...p, index: catalogSearchText(p) }));
const counts = {};
function check(queries, expected) {
  const wanted = catalog.filter(expected).map(p => p.slug);
  assert.ok(wanted.length, queries[0] + ' fixture');
  for (const query of queries) {
    const match = teaSearchMatcher(query);
    const results = catalog.filter(p => match(p.index)).map(p => p.slug);
    assert.deepEqual(results, wanted, query);
    counts[query] = results.length;
  }
}
const extract = p => p.shape === 'extract' && p.type === 'gaba';
const shuCake = p => p.type === 'ripe' && p.shape === 'cake';
check(['смола габы', 'смола габа', 'Ча Гао', 'Ча Гао Габа', 'чайная смола', 'экстракт ГАБА',
  'чайная паста', 'чагао', 'GABA Cha Gao', 'ГАБА в кубиках', 'чайный концентрат габа', '茶膏'], extract);
check(['ГАБА', 'Габа-чай', 'габа чай', 'GABA', 'ГАБА‑чай', 'габба'], p => p.type === 'gaba');
check(['улун габа', 'Цзяе', 'Цзя Е', 'Jiaye', 'Цзяе Хайленд'], p => p.slug.endsWith('jiayewulong'));
check(['блины шу пуэр', 'блин шу пуэра', 'шу пуэр блин', 'шу пуэр в блинах', 'ШУ-ПУЭР блинами', 'shu puerh cake'], shuCake);
check(['шу пуер', 'шу пуэр', 'шупуэр', 'шу', '熟普洱'], p => p.type === 'ripe');
check(['шен пуэр', 'шэн пуэр', 'шэна', 'шенпуер', '生普洱'], p => p.type === 'raw');
const byGrams = grams => p => {
  const spec = catalogSpecs.get(p.slug);
  return !p.unitWeightUnconfirmed && (spec.grams === grams || spec.packingOptionsGrams?.includes(grams));
};
check(['357г', '357 г', '357 гр.', '357g', '357 граммов'], byGrams(357));
check(['1 кг', '1000 г'], byGrams(1000));
check(['0,5 кг', '500 г'], byGrams(500));
check(['2017 г.', '2017 года'], p => p.year === 2017);
check(['7571'], p => p.slug.includes('7571'));
check(['старые чайные головы', 'Лао Ча Тоу', 'чайные головы', '老茶头'], p => p.slug.includes('laochatou'));
check(['шу с цедрой', 'пуэр с мандариновой кожурой', 'Чэнь Пи', 'Ченпи', '陈皮'], p => p.slug.includes('chenyunchenpi'));
check(['лун чжу', 'шэн в шариках', 'порционный пуэр', 'жемчужина дракона'], p => p.shape === 'longzhu');
check(['冰岛·宫廷贡茶', '冰岛宫廷贡茶', '永发茶厂'], p => p.slug.endsWith('bandaogongcha'));
check(['шу пуэр в кирпичах'], p => p.type === 'ripe' && p.shape === 'brick');
check(['чЕРный'], p => p.slug.includes('black-pearl'));
check(['ГАБА лёгкой обжарки'], p => /lvbaoshi|lanbaoshi/.test(p.slug));
check(['Xinwen 2024'], p => p.year === 2024 && (p.slug.includes('xinwen') || p.slug.endsWith('pandabing')));
assert.ok(catalog.filter(p => teaSearchMatches(p.index, 'медов')).length > 3);
assert.ok(!catalog.some(p => p.unitWeightUnconfirmed && teaSearchMatches(p.index, '500')));
for (const p of catalog) {
  assert.ok(teaSearchMatches(p.index, p.nameRu), 'name: ' + p.nameRu);
  assert.ok(teaSearchMatches(p.index, p.nameEn), 'name: ' + p.nameEn);
}
const services = {
  'loose-puerh': ['рассыпной шу пуэр', 'рассыпной шэн', 'шу пуэр на развес', 'Лао Ча Тоу на развес'],
  'oolong-tea': ['Да Хун Пао', 'Дахунпао', 'Те Гуань Инь'],
  'red-tea': ['красный чай', 'Дянь Хун', 'Лапсанг Сушонг'],
  'other-tea': ['белый чай', 'белый пуэр', 'Чёрный чай', 'жасминовый чай'],
  'green-tea': ['зелёный чай', 'Би Ло Чунь', 'Лунцзин'],
  teaware: ['чайник с кнопкой', 'типод', 'типот', 'сливник', 'чахай', 'гайвани', 'чайная доска', 'пиалы'],
};
for (const [topic, phrases] of Object.entries(services)) {
  for (const phrase of phrases) {
    assert.ok(!catalog.some(p => teaSearchMatches(p.index, phrase)), 'service not SKU: ' + phrase);
    assert.equal(catalogAssistance(phrase)?.topic, topic, phrase);
    counts[phrase] = topic;
  }
}
for (const phrase of ['смола пуэра', 'шэн шу', 'чай 7571 г', 'шу пуэр 2018', 'шу пуэр 35 г', 'пуэр 123456789', 'Габа улун Изумруд', 'шу пуэр в мандарине', 'Сяо Цин Гань']) {
  assert.ok(!catalog.some(p => teaSearchMatches(p.index, phrase)), 'unsupported product: ' + phrase);
}
console.log(JSON.stringify({ products: catalog.length, verifiedQueries: counts }, null, 2));
