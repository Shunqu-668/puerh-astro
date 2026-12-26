// Editorial reading paths. Every new post needs two relevant published neighbours.
export interface ArticlePath {
  category: string;
  label: string;
  href: string;
  description: string;
  related: [string, string];
}

export const articlePaths: Record<string, ArticlePath> = {
  "gaba-izumrud-yantar-chaynaya-karta": {"category": "Чайная карта", "label": "Запросить «Изумруд» и «Янтарь» на пробу", "href": "/contact/?topic=gaba-tea&intent=sample&entry=article#inquiry-form", "description": "Укажите оба названия. Уточним, можно ли прислать пробы вместе, какой будет обжарка у «Янтаря» и сколько стоит каждый образец.", "related": ["gaba-sapfir-rubin-obzharka", "kak-vybrat-obraztsy-kitayskogo-chaya"]},
  "gaba-sapfir-rubin-obzharka": {"category": "ГАБА для чайной", "label": "Подобрать ГАБА для пробы", "href": "/contact/?topic=gaba-tea&intent=sample&entry=article#inquiry-form", "description": "Напишите, какой чай вы завариваете сейчас и что хотелось бы изменить. Мы сверим обжарку и предложим, какие образцы сравнить.", "related": ["gaba-rubin-tri-kategorii-dlya-magazina", "ulun-optom-prozharka-dlya-povtornoy-zakupki"]},
  "nomer-obraztsa-i-markirovka-partii-chaya": {"category": "Первая поставка", "label": "Сверить образец с упаковкой партии", "href": "/contact/?topic=documents&entry=article#inquiry-form", "description": "Укажите название чая и номер пробы. Мы уточним, где на упаковке искать отметку, по которой вы сможете проверить партию.", "related": ["ot-obraztsa-k-partii-puera", "zakaz-puera-neskolko-pozitsiy"]},
  "gaba-rubin-tri-kategorii-dlya-magazina": {"category": "ГАБА для магазина", "label": "Уточнить варианты «Рубина» для пробы", "href": "/contact/?topic=gaba-tea&intent=sample&entry=article#inquiry-form", "description": "Напишите название варианта или опишите вкус, который ищете. Мы уточним, какой образец можно подготовить, его вес и стоимость.", "related": ["kak-vybrat-obraztsy-kitayskogo-chaya", "ulun-optom-prozharka-dlya-povtornoy-zakupki"]},
  "rassypnoy-shu-dlya-dvuh-magazinov": {"category": "Пуэр на развес", "label": "Проверить фасовку для двух магазинов", "href": "/contact/?topic=loose-puerh&intent=quote&entry=article#inquiry-form", "description": "Напишите, сколько шу продаёт каждая точка за неделю, какой остаток свободен и как часто вы развозите чай. Уточним, можно ли разделить одну партию по вашему расчёту.", "related": ["povtornaya-zakupka-shu-puera", "rassypnoy-puer-zayavka-postavshchiku"]},
  "rassypnoy-shu-v-plitke-probnaya-pressovka": {"category": "Шу пуэр под своей маркой", "label": "Уточнить стоимость пробной прессовки", "href": "/contact/?topic=private-label&trade=private-label&intent=both&entry=article#inquiry-form", "description": "Пришлите название или фото чая и вес одной порции. Проверим, какие формы подойдут и сколько будет стоить пробная плитка, если её можно изготовить.", "related": ["proverka-pressovki-puera-na-obrazce", "privatnaya-marka-puera-rukovodstvo"]},
  "smola-shu-i-shen-puera-kak-proverit-sostav": {"category": "Ча гао для магазина", "label": "Запросить состав и цену пробы ча гао", "href": "/contact/?topic=tea-selection&intent=both&entry=article#inquiry-form", "description": "Напишите, нужен шу или шэн и что важно в составе. Уточним маркировку, вес и цену пробы, а также стоимость целой упаковки.", "related": ["cha-gao-dlya-chaynoy-odna-podacha", "kak-vybrat-obraztsy-kitayskogo-chaya"]},
  "chay-iz-kitaya-predelnaya-stoimost-dostavki": {"category": "Закупка чая из Китая", "label": "Запросить расчёт на свой объём", "description": "Напишите, какой чай нужен, в каком количестве и до какого города. Укажем, где заканчивается доставка и что входит в цену.", "href": "/contact/?topic=batch-quote#inquiry-form", "related": ["chay-so-sklada-v-rossii-ili-iz-kitaya", "dostavka-chaya-iz-kitaya-kak-proverit-raschetnyy-ves"]},
  "shu-puer-357-g-tsena-blina-i-korobki": {"category": "Шу пуэр для магазина", "label": "Узнать цену за блин и за коробку", "description": "Напишите название чая и сколько блинов вам нужно. Сравним цену на это количество с полной коробкой и уточним стоимость пробы.", "href": "/contact/?topic=batch-quote&intent=both&entry=article#inquiry-form", "related": ["stoimost-partii-puera", "puer-tselym-blinom-i-v-razlom-skolko-zakazat"]},
  "rassypnoy-guntin-s-notami-kakao": {"category": "Рассыпной шу пуэр для магазина", "label": "Подобрать Гунтин для магазина", "description": "Вариант для пробы, сведения о составе, цена за килограмм и стоимость платного образца.", "href": "/contact/?topic=loose-puerh&intent=both&entry=article#inquiry-form", "related": ["povtornaya-zakupka-shu-puera", "kak-sravnit-obraztsy-shu-puera"]},
  "lao-cha-tou-rossypyu-ili-v-kirpiche": {"category": "Рассыпной шу пуэр для магазина", "label": "Узнать цену Лао Ча Тоу для своей фасовки", "description": "Размер комочков и доступная форма, цена за килограмм и стоимость образца этой партии.", "href": "/contact/?topic=loose-puerh&intent=both&entry=article#inquiry-form", "related": ["proverka-pressovki-puera-na-obrazce", "rassypnoy-puer-zayavka-postavshchiku"]},
  "dostavka-chaya-iz-kitaya-kak-proverit-raschetnyy-ves": {"category": "Доставка чая из Китая", "label": "Запросить расчёт партии с доставкой", "href": "/contact/?topic=batch-quote#inquiry-form", "description": "Укажите чай, фасовку и город. Уточним, до какой точки нужен расчёт и какие данные о коробках ещё предстоит получить.", "related": ["stoimost-partii-puera", "zakaz-puera-neskolko-pozitsiy"]},
  "puer-tselym-blinom-i-v-razlom-skolko-zakazat": {"category": "Закупка шу пуэра для магазина", "label": "Узнать цену на нужное число блинов «Булан Цзинья»", "href": "/contact/?product=2023-ripe-puerh-cake-bulangjinya#inquiry-form", "description": "Сколько блинов оставить целыми и сколько открыть для фасовки? Укажите общее количество. Проверим выпуск, оптовую цену и возможность заказать платный образец.", "related": ["proverka-pressovki-puera-na-obrazce", "chay-na-razves-ili-v-pachkah"]},
  "da-hun-pao-optom-syryo-i-proiskhozhdenie": {"category": "Выбор улуна для магазина", "label": "Запросить подбор и цену Да Хун Пао", "href": "/contact/?topic=oolong-tea#inquiry-form", "description": "Пришлите название или ссылку и укажите, какие сведения о сырье или происхождении важны для вашей карточки. Проверим доступные варианты и обсудим платную пробу.", "related": ["ulun-optom-prozharka-dlya-povtornoy-zakupki", "kak-vybrat-obraztsy-kitayskogo-chaya"]},
  "paket-dlya-chaya-proverit-vmestimost-do-pechati": {"category": "Фасовка чая", "label": "Обсудить чай и пакет для фасовки", "href": "/contact/?topic=private-label#inquiry-form", "description": "Пришлите название чая и желаемую массу нетто. Если пакет уже выбран, укажите его модель или приложите фото. Уточним доступные варианты фасовки и условия платной пробы.", "related": ["chay-pod-svoey-markoy-etiketka-ili-pechat", "maket-upakovki-puera-pered-pechatyu"]},
  "te-guan-in-optom-s-cherenkami-ili-bez": {"category": "Выбор улуна для магазина", "label": "Запросить подбор Те Гуань Инь", "href": "/contact/?topic=oolong-tea#inquiry-form", "description": "Пришлите название или фото и укажите, нужны сохранённые черенки, сортированный вариант или сравнение. Проверим доступные предложения и обсудим платную пробу.", "related": ["ulun-optom-prozharka-dlya-povtornoy-zakupki", "listovoy-chay-dlya-chaynoy-filtr"]},
  "lapsang-sushong-optom-kopchenyy-ili-net": {"category": "Выбор красного чая", "label": "Запросить Лапсанг нужного стиля", "href": "/contact/?topic=red-tea#inquiry-form", "description": "Пришлите название, фото или ссылку на ориентир и напишите, нужен копчёный чай, некопчёный или оба для сравнения. Проверим предложения и доступные сведения об обработке, обсудим платный образец и цену на ваше количество.", "related": ["ulun-optom-prozharka-dlya-povtornoy-zakupki", "zhasminovyy-chay-optom-sostav"]},
  "cha-gao-dlya-chaynoy-odna-podacha": {"category": "Чайный экстракт для чайной", "label": "Уточнить экстракт и платный образец", "href": "/contact/?product=other-tea-gaba-gabachagao#inquiry-form", "description": "Напишите, какой напиток хотите подавать. Проверим сведения о составе, массе кубика и приготовлении для выбранного экстракта, затем обсудим возможность и условия платной пробы.", "related": ["puer-lunchzhu-ves-upakovka", "krasnyy-chay-dlya-kafe-s-molokom"]},
  "listovoy-chay-dlya-chaynoy-filtr": {"category": "Чай для чайной", "label": "Запросить чай для пробы в вашей посуде", "href": "/contact/?topic=other-tea#inquiry-form", "description": "Укажите чай, вашу заварочную посуду и что хотите проверить. Уточним доступные варианты и условия платного образца; работу фильтра оцените на месте.", "related": ["kak-vybrat-obraztsy-kitayskogo-chaya", "rassypnoy-puer-zayavka-postavshchiku"]},
  "zelenyy-chay-optom-razmer-paketa": {"category": "Зелёный чай для магазина", "label": "Уточнить зелёный чай и фасовку", "href": "/contact/?topic=green-tea#inquiry-form", "description": "Укажите зелёный чай, способ продажи и вес, который хотите открывать за раз. Проверим доступную фасовку и цену на ваш объём; условия платной пробы согласуем отдельно.", "related": ["chay-na-razves-ili-v-pachkah", "priemka-kitayskogo-chaya-upakovka-povrezhdeniya"]},
  "belyy-puer-kakoy-chay-zakazat": {"category": "Поиск белого чая", "label": "Уточнить чай и платный образец", "href": "/contact/?topic=other-tea#inquiry-form", "description": "Укажите прежнее название или ссылку и что хотите повторить. Согласуем, какой чай вы ищете, проверим варианты и условия платной пробы. Фото упаковки можно прислать в сообщения VK.", "formSupportsPhotos": false, "related": ["belyy-chay-optom-god-syrya-data-pressovki", "shu-i-shen-puer-raznica"]},
  "dyan-khun-optom-pochki-ili-list": {"category": "Выбор красного чая", "label": "Подобрать Дянь Хун для своего магазина", "href": "/contact/?topic=red-tea#inquiry-form", "description": "Расскажите, нужен ли почковый чай или вариант с листом и как будете продавать его. Проверим предложения, сведения о сырье и платный образец; после выбора рассчитаем чай на ваш объём.", "related": ["krasnyy-chay-dlya-kafe-s-molokom", "kak-vybrat-obraztsy-kitayskogo-chaya"]},
  "chaynyy-rynok-fantsun-guanchzhou": {"category": "Закупка в Гуанчжоу", "label": "Обсудить подбор чая в Гуанчжоу", "href": "/contact/?topic=other-tea#inquiry-form", "description": "Пришлите название или фото чая либо опишите нужную позицию для магазина. Проверим варианты и условия платной пробы, затем рассчитаем выбранный чай на согласованное количество.", "related": ["kak-vybrat-obraztsy-kitayskogo-chaya", "kak-vybrat-postavshika-puera-v-kitae"]},
  "krasnyy-chay-dlya-kafe-s-molokom": {"category": "Чай для кафе", "label": "Подобрать красный чай для напитка вашего кафе", "href": "/contact/?topic=red-tea#inquiry-form", "description": "Расскажите, какой напиток готовите и что хотите изменить. Уточним варианты красного чая и стоимость платных проб; выбранный после проверки чай рассчитаем на ваш объём.", "related": ["kak-vybrat-obraztsy-kitayskogo-chaya", "rashod-listovogo-chaya-za-smenu"]},
  "luntszin-optom-sortnost-v-predlozhenii": {"category": "Выбор зелёного чая", "label": "Уточнить Лунцзин и условия пробы", "href": "/contact/?topic=green-tea#inquiry-form", "description": "Пришлите название или фото упаковки с обозначением, которое хотите уточнить. Проверим варианты и сведения о выбранном чае, стоимость платной пробы и расчёт на ваш объём. Количество можно обсудить позже.", "related": ["kak-vybrat-obraztsy-kitayskogo-chaya", "chay-dlya-magazina-predel-zakupochnoy-tseny"]},
  "chay-optom-bez-minimalnogo-zakaza": {category:"Небольшая закупка чая",label:"Уточнить небольшой заказ чая",href:"/contact/?topic=other-tea#inquiry-form",description:"Пришлите чай или фото упаковки и напишите, нужна ли проба или партия для продажи. Если количество уже известно, добавьте его: проверим чай, фасовку и цену на ваш объём.",related:["kak-vybrat-obraztsy-kitayskogo-chaya","chay-pod-svoey-markoy-etiketka-ili-pechat"]},
  "chay-dlya-magazina-predel-zakupochnoy-tseny": {category:"Расчёт бюджета закупки",label:"Подобрать чай под закупочный бюджет",href:"/contact/?topic=other-tea#inquiry-form",description:"Напишите чай или пришлите референс и укажите допустимую цену за килограмм, если вы уже её рассчитали. Проверим варианты и цену под ваш объём.",related:["stoimost-partii-puera","chay-na-razves-ili-v-pachkah"]},
  "priemka-kitayskogo-chaya-upakovka-povrezhdeniya": {category:"Передача и приёмка",label:"Согласовать передачу и приёмку",href:"/contact/?topic=delivery-plan#inquiry-form",description:"Укажите чай, упаковку, место передачи и требования вашего склада к приёмке. Проверим, что можно согласовать по выбранному заказу.",related:["zakaz-puera-neskolko-pozitsiy","chay-so-sklada-v-rossii-ili-iz-kitaya"]},
  "belyy-chay-optom-god-syrya-data-pressovki": {"category": "Даты белого чая", "label": "Уточнить белый чай и его даты", "href": "/contact/?topic=other-tea#inquiry-form", "description": "Пришлите название белого чая или фото упаковки и напишите, какую строку хотите уточнить. Проверим доступные сведения о предлагаемом чае и возможность платного образца. Количество можно обсудить позже.", "related": ["podbor-puera-po-foto-upakovki", "kak-vybrat-obraztsy-kitayskogo-chaya"]},
  "ulun-optom-prozharka-dlya-povtornoy-zakupki": {"category": "Улун для повторной закупки", "label": "Уточнить улун для пополнения", "href": "/contact/?topic=repeat-order#inquiry-form", "description": "Пришлите название или фото упаковки прежнего улуна и расскажите, что хотите сохранить. Проверим предлагаемый вариант, сведения о его прожарке и возможность платной пробы. Количество можно уточнить позже.", "related": ["rashod-listovogo-chaya-za-smenu", "kak-vybrat-obraztsy-kitayskogo-chaya"]},
  "zhasminovyy-chay-optom-sostav": {"category": "Состав жасминового чая", "label": "Уточнить состав и цену жасминового чая", "href": "/contact/?topic=other-tea#inquiry-form", "description": "Пришлите название или фото упаковки и напишите, какой жасминовый чай ищете. Если количество уже известно, добавьте его. Проверим предлагаемый вариант, сведения о составе, возможность платной пробы и цену на ваш объём.", "related": ["probnyy-zakaz-chernogo-i-zelenogo-chaya", "kak-vybrat-obraztsy-kitayskogo-chaya"]},
  "skolko-podarochnyh-naborov-chaya-mozhno-sobrat": {"category": "Комплектация чайного набора", "label": "Проверить состав набора", "href": "/contact/?topic=mixed-order#inquiry-form", "description": "Пришлите названия или фото чаёв и опишите набор. Если число наборов и вес каждой позиции уже известны, добавьте их. Проверим чай по строкам, а фасовку, коробки и сборку согласуем отдельно.", "related": ["zakaz-puera-neskolko-pozitsiy", "maket-upakovki-puera-pered-pechatyu"]},
  "rashod-listovogo-chaya-za-smenu": {"category": "Пополнение запаса чайной", "label": "Узнать цену на объём пополнения", "href": "/contact/?topic=repeat-order#inquiry-form", "description": "Пришлите название чая или фото упаковки и напишите, что хотите пополнить. Если расход за смену и нужный вес уже известны, добавьте их. Проверим подходящий выпуск, доступное количество и цену.", "related": ["povtornaya-zakupka-shu-puera", "stoimost-partii-puera"]},
  "chay-pod-svoey-markoy-etiketka-ili-pechat": {"category": "Первая упаковка своей марки", "label": "Сравнить варианты упаковки", "href": "/contact/?topic=private-label#inquiry-form", "description": "Пришлите название чая или фото упаковки и опишите идею своей марки. Уточним фасовку, проверим подходящее оформление и расходы. Вес пачки и количество можно обсудить вместе.", "related": ["maket-upakovki-puera-pered-pechatyu", "privatnaya-marka-puera-rukovodstvo"]},
  "pervyy-shu-puer-dlya-chaynogo-magazina": {"category": "Первый шу в ассортименте", "label": "Подобрать шу пуэр для пробы", "href": "/contact/?topic=tea-selection#inquiry-form", "description": "Расскажите, какие чаи уже продаёте и для чего хотите добавить шу. Проверим подходящий вариант, стоимость платного образца и цену на пробное количество.", "related": ["kak-sravnit-obraztsy-shu-puera", "rassypnoy-puer-zayavka-postavshchiku"]},
  "kak-vybrat-obraztsy-kitayskogo-chaya": {"category": "Выбор платных образцов", "label": "Узнать стоимость образцов", "href": "/contact/?topic=other-tea#inquiry-form", "description": "Пришлите название или фото чая, напишите, что хотите проверить, и укажите город. Уточним, какие образцы можно подготовить, их вес, стоимость и пересылку.", "related": ["kak-sravnit-obraztsy-shu-puera", "ot-obraztsa-k-partii-puera"]},
  "kitayskiy-chay-dlya-magazina": {"category": "Подбор и оптовая цена", "label": "Написать, какой чай нужен", "href": "https://vk.ru/im/convo/-242419151", "description": "Пришлите название или фото упаковки. Уточним подходящие варианты, доступное количество и цену. Стоимость образца и пересылки согласуем до отправки.", "related": ["probnyy-zakaz-chernogo-i-zelenogo-chaya", "podbor-puera-po-foto-upakovki"]},
  "chay-so-sklada-v-rossii-ili-iz-kitaya": {"category": "Срок и место получения", "label": "Уточнить передачу и срок", "href": "/contact/?topic=delivery-plan#inquiry-form", "description": "Укажите чай, количество, нужную дату и место получения. Проверим, какую часть подготовки и передачи можно подтвердить, и что ещё нужно согласовать с перевозчиком.", "related": ["stoimost-partii-puera", "rezerv-puera-dlya-neskolkih-postavok"]},
  "chay-na-razves-ili-v-pachkah": {"category": "Количество для первой продажи", "label": "Посчитать чай и фасовку", "href": "/contact/?topic=marketplace-tea#inquiry-form", "description": "Напишите название чая, вес одной пачки и сколько пачек планируете продать. Рассчитаем чай на этот объём и отдельно уточним, какую фасовку можно предложить.", "related": ["stoimost-partii-puera", "zakaz-puera-neskolko-pozitsiy"]},
  "probnyy-zakaz-chernogo-i-zelenogo-chaya": {"category": "Первая закупка", "label": "Запросить цену на чай", "href": "/contact/?topic=other-tea#inquiry-form", "description": "Напишите, какой чай хотите взять на пробу и сколько примерно нужно: килограммы или число пачек с их весом. Проверим варианты и посчитаем цену на ваше количество.", "related": ["zakaz-puera-neskolko-pozitsiy", "ot-obraztsa-k-partii-puera"]},
  "rezerv-puera-dlya-neskolkih-postavok": {"category": "План закупок", "label": "Обсудить резерв и график поставок", "href": "/contact/?topic=repeat-order#inquiry-form", "description": "Укажите чай и сколько нужно к каждой дате. Проверим, какое количество поставщик может отложить, на какой срок и на каких условиях.", "related": ["povtornaya-zakupka-shu-puera", "zakaz-puera-neskolko-pozitsiy"]},
  "proverka-pressovki-puera-na-obrazce": {"category": "Проверка образцов", "label": "Подобрать чай и платные образцы", "href": "/contact/?topic=tea-selection#inquiry-form", "description": "Скажите, какой вес вы обычно отламываете от блина или кирпича. Уточним, какой платный образец можно подготовить, чтобы вы проверили чай привычным способом.", "related": ["kak-sravnit-obraztsy-shu-puera", "ot-obraztsa-k-partii-puera"]},
  "zakaz-puera-neskolko-pozitsiy": {"category": "Состав заказа", "label": "Проверить список чая", "href": "/contact/?topic=mixed-order#inquiry-form", "description": "Пришлите список с количеством по каждой позиции. Мы отметим, какие выпуски доступны и что нужно уточнить перед сборкой.", "related": ["ot-obraztsa-k-partii-puera", "stoimost-partii-puera"]},
  "foto-puera-dlya-prodazhi": {"category": "Материалы для продажи", "label": "Запросить фото для карточки чая", "href": "/contact/?topic=product-materials#inquiry-form", "description": "Укажите чай, упаковку и недостающий ракурс. Уточним, какие снимки доступны для публикации.", "related": ["dannye-dlya-kartochki-puera", "maket-upakovki-puera-pered-pechatyu"]},
  "podbor-puera-po-foto-upakovki": {"category": "Подбор чая", "label": "Обсудить поиск пуэра", "href": "/contact/?topic=tea-selection#inquiry-form", "description": "Начните с названия или ссылки на знакомый чай. Укажите, нужен ли тот же выпуск и какие отличия допустимы.", "related": ["povtornaya-zakupka-shu-puera", "rassypnoy-puer-zayavka-postavshchiku"]},
  "puer-lunchzhu-ves-upakovka": {"category": "Первая закупка", "label": "Уточнить чай и фасовку", "href": "/contact/?topic=tea-selection#inquiry-form", "description": "Напишите, какой чай хотите и как собираетесь его продавать: поштучно или целыми пачками. Перед расчётом уточним вес шарика и фасовку.", "related": ["dannye-dlya-kartochki-puera", "kak-sravnit-obraztsy-shu-puera"]},
  "rassypnoy-puer-zayavka-postavshchiku": {
    "category": "Закупка рассыпного чая",
    "label": "Запросить подбор и цену за кг",
    "href": "/contact/?topic=loose-puerh#inquiry-form",
    "description": "Укажите шу или шэн, примерный объём и фасовку. Предложим подходящие чаи, уточним цену за килограмм и стоимость образца.",
    "related": [
      "stoimost-partii-puera",
      "povtornaya-zakupka-shu-puera"
    ]
  },
  "maket-upakovki-puera-pered-pechatyu": {
    "category": "Упаковка",
    "label": "Обсудить макет и упаковку",
    "href": "/contact/?topic=private-label#inquiry-form",
    "description": "Укажите название выбранного чая и версию макета, которую собираетесь печатать. Обсудим, что нужно проверить до печати.",
    "related": [
      "privatnaya-marka-puera-rukovodstvo",
      "dannye-dlya-kartochki-puera"
    ]
  },
  "povtornaya-zakupka-shu-puera": {
    "category": "Повторная закупка",
    "label": "Проверить прежний выпуск шу",
    "href": "/contact/?topic=repeat-order#inquiry-form",
    "description": "Укажите прежний выпуск, нужное количество и дату пополнения. Проверим его доступность и отдельно обсудим образец, если потребуется замена.",
    "related": [
      "kak-sravnit-obraztsy-shu-puera",
      "khranenie-puera-usloviya-vyderzhki"
    ]
  },
  "stoimost-partii-puera": {
    "category": "Расчёт закупки",
    "label": "Запросить расчёт партии",
    "href": "/contact/?topic=batch-quote#inquiry-form",
    "description": "Укажите чай, количество и место передачи. Посчитаем стоимость на этот объём и отдельно укажем расходы, которые ещё нужно уточнить.",
    "related": [
      "rassypnoy-puer-zayavka-postavshchiku",
      "ot-obraztsa-k-partii-puera"
    ]
  },
  "dannye-dlya-kartochki-puera": {
    "category": "Для продавцов",
    "label": "Запросить данные для карточки",
    "href": "/contact/?topic=product-materials#inquiry-form",
    "description": "Укажите чай и площадку. Уточните, что вы продаёте по указанной цене: штуку, пачку или набор. Уточним, какие сведения и снимки этого выпуска можно предоставить для размещения.",
    "related": [
      "maket-upakovki-puera-pered-pechatyu",
      "privatnaya-marka-puera-rukovodstvo"
    ]
  },
  "kak-sravnit-obraztsy-shu-puera": {
    "category": "Выбор образцов",
    "label": "Выбрать платные образцы",
    "href": "/sample/",
    "description": "Выберите до пяти платных образцов из каталога. Стоимость и доставку согласуем до отправки.",
    "related": [
      "ot-obraztsa-k-partii-puera",
      "povtornaya-zakupka-shu-puera"
    ]
  },
  "ot-obraztsa-k-partii-puera": {
    "category": "Согласование поставки",
    "label": "Узнать, остался ли чай из той же партии",
    "href": "/contact/?topic=batch-quote#inquiry-form",
    "description": "Напишите, что указано на пакетике с образцом и сколько чая вам нужно. Проверим остаток и уточним цену с выбранной упаковкой.",
    "related": [
      "stoimost-partii-puera",
      "povtornaya-zakupka-shu-puera"
    ]
  },
  "shu-i-shen-puer-raznica": {
    "category": "Выбор чая",
    "label": "Сравнить чай в каталоге",
    "href": "/catalog/",
    "description": "Сравните шу и шэн по форме, году и описанию. Чтобы попробовать выбранный чай, можно запросить платный образец.",
    "related": [
      "kak-sravnit-obraztsy-shu-puera",
      "proizvodstvo-puera-ot-lista-do-blina"
    ]
  },
  "kak-vybrat-postavshika-puera-v-kitae": {
    "category": "Первая закупка",
    "label": "Запросить образец для проверки",
    "href": "/sample/",
    "description": "Выберите знакомую позицию из каталога. Уточним, какую пробу можно подготовить, сколько она стоит и во что обойдётся пересылка.",
    "related": [
      "kak-sravnit-obraztsy-shu-puera",
      "stoimost-partii-puera"
    ]
  },
  "privatnaya-marka-puera-rukovodstvo": {
    "category": "Свой бренд",
    "label": "Обсудить свой бренд",
    "href": "/contact/?topic=private-label#inquiry-form",
    "description": "Для обсуждения упаковки пригодятся фото выбранного чая и макет, если он уже есть.",
    "related": [
      "maket-upakovki-puera-pered-pechatyu",
      "dannye-dlya-kartochki-puera"
    ]
  },
  "proizvodstvo-puera-ot-lista-do-blina": {
    "category": "О чае",
    "label": "Подобрать форму пуэра",
    "href": "/contact/?topic=tea-selection#inquiry-form",
    "description": "Расскажите, как будете продавать чай: на развес, целым блином или порциями. Подберём форму для сравнения и уточним условия пробы.",
    "related": [
      "shu-i-shen-puer-raznica",
      "privatnaya-marka-puera-rukovodstvo"
    ]
  },
  "khranenie-puera-usloviya-vyderzhki": {
    "category": "После закупки",
    "label": "Уточнить выпуск перед пополнением",
    "href": "/contact/?topic=repeat-order#inquiry-form",
    "description": "Назовите чай с прошлой поставки и нужное количество. Уточним, какой выпуск доступен сейчас и что известно о его хранении.",
    "related": [
      "povtornaya-zakupka-shu-puera",
      "rassypnoy-puer-zayavka-postavshchiku"
    ]
  }
};
