// Shared by the catalogue and inquiry pickers. These are ways of asking for
// a product, not alternative claims about its grade, ingredients or origin.
const forms = new Map<string, string>();
for (const group of [
  'пуэр пуэра пуэры пуэров пуэром пуэру пуэре пуэрами пуэрах пуер пуера пуеры пуеров puer puerh 普洱',
  'шу shu shou ripe 熟普', 'шэн шен шэна шена шэны шены шэнов шенов шэном шеном sheng raw 生普',
  'габа габы габу габой габе габба габбы gaba',
  'чай чая чаи чаев чаю чаем чайный чайная чайное чайного чайной чайные чайных tea',
  'блин блина блины блинов блине блинах блином блинами блинчик блинчики cake cakes 饼',
  'кирпич кирпича кирпичи кирпичей кирпиче кирпичах кирпичом кирпичами кирпичик кирпичики brick bricks 砖',
  'точа точи точу точе точей точах туоча tuocha 沱',
  'шарик шарики шарика шариков шариках шариками шары шарах шар ball balls',
  'лунчжу longzhu 龙珠', 'жемчужина жемчужины жемчужин', 'дракона дракон драконьи',
  'прессованный прессованного прессованных прессованная прессованные прессовка pressed',
  'порционный порционные порционного порциях порционно',
  'рассыпной рассыпного рассыпные рассыпуха россыпь россыпью loose',
  'улун улуны улуна улунов оолонг oolong wulong',
  'смола смолы смолу смоле смолой паста пасты пасту концентрат концентрата экстракт экстракта extract resin чагао chagao 茶膏',
  'кубик кубики кубика кубиках кубиков кубиками cubes',
  'легкая легкой легкий легкую слабая слабой слабообжаренный',
  'сильная сильной сильный сильную сильнообжаренный',
  'средняя средней среднюю средний', 'обжарка обжарки обжаркой обжарку прожарка прожарки прожаркой прожарку',
  'изумруд изумруда', 'сапфир сапфира', 'рубин рубина', 'янтарь янтаря',
  'гунтин гунтина гунтины gongting', 'цзяе jiaye',
  'гушу gushu', 'лаочатоу laochatou 老茶头', 'головы голов головами', 'комочки комочков',
  'чэньпи ченпи chenpi 陈皮', 'цедра цедрой цедры кожура кожурой кожуры',
  'мандарина мандариновой мандариновый мандариновая мандариновые',
  'медовый медовая медовые медовыми медовым медом мед', 'аромат ароматом аромата',
  'мягкий мягким мягкая мягкие мягкостью', 'сладкий сладким сладкая сладкие сладость сладостью',
  'плотный плотная плотным плотные', 'настой настоем настоя',
]) {
  const variants = group.split(' ');
  for (const word of variants) forms.set(word, variants[0]);
}

const compounds = new Map([
  ['ча гао', 'чагао'], ['cha gao', 'chagao'], ['цзя е', 'цзяе'], ['jia ye', 'jiaye'],
  ['лун чжу', 'лунчжу'], ['long zhu', 'longzhu'], ['гун тин', 'гунтин'], ['гонг тин', 'гунтин'],
  ['гу шу', 'гушу'], ['gu shu', 'gushu'], ['лао чатоу', 'лаочатоу'], ['лаоча тоу', 'лаочатоу'],
  ['пу эр', 'пуэр'], ['пу ер', 'пуэр'], ['pu erh', 'puerh'],
  ['чэнь пи', 'чэньпи'], ['чен пи', 'чэньпи'], ['chen pi', 'chenpi'],
  ['на развес', 'рассыпной'], ['на вес', 'рассыпной'],
]);
const filler = new Set(['в', 'во', 'на', 'из', 'по', 'с', 'для', 'оптом', 'купить', 'цена', 'цены', 'китайский', 'китайского', 'китая', 'год', 'года', 'г']);
const grams = /^(?:г|гр|грамм|грамма|граммов|g|gr)$/;
const kilos = /^(?:кг|килограмм|килограмма|килограммов|kg)$/;

export function teaSearchTerms(text: string): string[] {
  const words = text.normalize('NFKC').toLowerCase().replaceAll('ё', 'е')
    .replace(/(шу|ш[еэ]н)(пу[еэ]р)/g, '$1 $2')
    .replaceAll('熟普洱', '熟普 普洱').replaceAll('生普洱', '生普 普洱')
    .replace(/габ[аы](чай|улун)/g, 'габа $1')
    .replace(/(\d),(\d)/g, '$1.$2')
    .match(/\d+(?:\.\d+)?|[\p{L}]+/gu) || [];
  const terms = new Set<string>();
  for (let i = 0; i < words.length; i++) {
    const word = words[i];
    const next = words[i + 1] || '';
    if (/^\d/.test(word) && (grams.test(next) || kilos.test(next))) {
      // A year or recipe code is not a weight. '2017 г.' usually denotes the year.
      const year = /^(?:19|20)\d\d$/.test(word) && next === 'г';
      terms.add(year ? word : String(Number(word) * (kilos.test(next) ? 1000 : 1)) + 'г');
      i++;
      continue;
    }
    const pair = compounds.get(word + ' ' + next);
    if (pair) i++;
    const key = pair || word;
    if (!filler.has(key)) terms.add(forms.get(key) || key);
  }
  return [...terms];
}

export function teaSearchMatcher(query: string) {
  const terms = teaSearchTerms(query);
  // «Чёрный Жемчуг» is the name of a shu brick. It should not be returned
  // in response to a buyer asking for a category of loose black tea.
  if (terms.length === 2 && terms.includes('черный') && terms.includes('чай')) return () => false;
  return (index: string): boolean => {
    if (!terms.length) return true;
    const fields = index.split(' ');
    // Never match «шу» inside «гушу», «шэн» inside «Шэнтай», or 50 inside 250.
    // Keep word-prefix search for a flavour, factory or incomplete proper name.
    return terms.every(term => fields.includes(term) ||
      (term.length >= 3 && !forms.has(term) && !/^\d/.test(term) &&
        fields.some(field => field.startsWith(term))));
  };
}

export const teaSearchMatches = (index: string, query: string) => teaSearchMatcher(query)(index);

// Refer non-SKU requests to a relevant service. Never count these as a match.
export function catalogAssistance(query: string) {
  const terms = teaSearchTerms(query);
  const compact = terms.join('');
  if (/(?:гайван|пиал|чайник|заварник|чаха[ий]|сливник|чабан|чахэ|ситечк|типо[тд]|гунфу|посуд|чайдоск|чашк|проливник|нож.*пуэр)/.test(compact)) {
    return { label: 'Чайная посуда', page: '/catalog/teaware/', topic: 'teaware', action: 'Запросить цену на посуду',
      hint: /(?:чайник|типо[тд]|гунфу|заварник|проливник)/.test(compact)
        ? 'Пришлите модель или фото чайника. Для чайника с кнопкой уточните общий объём и объём заварочной колбы.'
        : 'Укажите, какая посуда нужна и сколько штук. Для подбора пригодятся материал, размер или фото.' };
  }
  if (terms.includes('рассыпной') && /(?:лаочатоу|головы)/.test(compact)) {
    return { label: 'Рассыпной пуэр', page: '/catalog/loose-puerh/', topic: 'loose-puerh', action: 'Спросить о рассыпном Лао Ча Тоу',
      hint: 'В каталоге Лао Ча Тоу спрессован в кирпичи. Если ищете отдельные комочки, уточним, можно ли подобрать такой чай на развес.' };
  }
  if (terms.includes('рассыпной') && terms.some(t => ['шу', 'шэн', 'пуэр'].includes(t))) {
    return { label: 'Рассыпной пуэр', page: '/catalog/loose-puerh/', topic: 'loose-puerh', action: 'Узнать цену за кг',
      hint: 'Шу или шэн на развес подбираем по запросу. Для начала хватит названия или описания вкуса.' };
  }
  if (/(?:бел(?:ый|ого|ые|ых)|баймудань|юэгуанбай|жасмин|молихуача|черн(?:ый|ого|ые|ых)чай|чайчерный)/.test(compact)) {
    return { label: 'Китайский листовой чай', page: '/catalog/other-tea/', topic: 'other-tea', action: 'Уточнить сорт и цену',
      hint: 'Пришлите название или фото старой пачки. Если чай нужен на развес, спросите цену за килограмм без розничной фасовки.' };
  }
  if (/(?:дахунпао|красныйхалат|т[еи]гуань?инь?|улун)/.test(compact) && !terms.includes('габа')) {
    return { label: 'Улуны', page: '/catalog/oolong-tea/', topic: 'oolong-tea', action: 'Запросить цену на улун',
      hint: 'Улуны подбираем и по запросу. Укажите название и, если знаете, степень обжарки.' };
  }
  if (/(?:красн(?:ый|ого|ые|ых)|дянь?хун|цзинь?цзюнь?мэй|лапсанг|сяочжун)/.test(compact)) {
    return { label: 'Китайский красный чай', page: '/catalog/red-tea/', topic: 'red-tea', action: 'Запросить цену на красный чай',
      hint: 'Ищете Дянь Хун или другой красный чай? Напишите, какой чай уже берёте и что хотите изменить.' };
  }
  if (/(?:зелен(?:ый|ого|ые|ых)|лунцзин|билочун)/.test(compact)) {
    return { label: 'Зелёный чай', page: '/catalog/green-tea/', topic: 'green-tea', action: 'Запросить цену на зелёный чай',
      hint: 'Для подбора зелёного чая укажите название, сезон сбора или ориентир по цене за кг.' };
  }
  return null;
}
