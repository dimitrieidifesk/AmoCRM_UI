// Демо-сделка. Типы полей и их поведение — по extracted/blocks/FIELDS.md,
// состав ленты — по feed-note*, набор вкладок ввода — по lead-feed.
// Компания вымышленная: из репозитория берутся токены, иконки и логика, а не
// содержимое дампов.

const now = Date.now();
const H = 3600e3;
const D = 24 * H;
const iso = (ms) => new Date(ms).toISOString();

export const users = [
  { id: 'u1', name: 'Денис Дмитриев', short: 'Денис', initials: 'ДД', color: '#4c8bf7' },
  { id: 'u2', name: 'Марина Ковалёва', short: 'Марина', initials: 'МК', color: '#2f9e7c' },
  { id: 'u3', name: 'Артём Соколов', short: 'Артём', initials: 'АС', color: '#c08a1a' },
  { id: 'bot', name: 'Робот Digital Pipeline', short: 'Робот', initials: 'DP', color: '#7a6bbd' },
];

export const pipelines = [
  {
    id: 'p1',
    name: 'Продажи оборудования',
    statuses: [
      { id: 's1', name: 'Первичный контакт', color: '#99ccff' },
      { id: 's2', name: 'Переговоры', color: '#ffff99' },
      { id: 's3', name: 'Согласование КП', color: '#ffce5a' },
      { id: 's4', name: 'Договор и счёт', color: '#ccff66' },
      { id: 's5', name: 'Отгрузка', color: '#ccc8f9' },
      { id: 'won', name: 'Успешно реализовано', color: '#87f2c0', type: 'won' },
      { id: 'lost', name: 'Закрыто и не реализовано', color: '#ff8f92', type: 'lost' },
    ],
  },
  {
    id: 'p2',
    name: 'Сервис и поддержка',
    statuses: [
      { id: 'p2s1', name: 'Обращение', color: '#99ccff' },
      { id: 'p2s2', name: 'В работе', color: '#ffce5a' },
      { id: 'won', name: 'Успешно реализовано', color: '#87f2c0', type: 'won' },
      { id: 'lost', name: 'Закрыто и не реализовано', color: '#ff8f92', type: 'lost' },
    ],
  },
];

export const lossReasons = [
  'Не устроила цена',
  'Выбрали конкурента',
  'Нет бюджета в этом году',
  'Не дозвонились',
  'Не наш профиль',
  'Дубль сделки',
];

// Типы задач: в ленте и в строке задачи амо пишет «Связаться [источник]: текст».
export const taskTypes = [
  { id: 't-call', name: 'Связаться', icon: 'notes--feed-phone' },
  { id: 't-meet', name: 'Встреча', icon: 'card-calendar' },
  { id: 't-mail', name: 'Написать письмо', icon: 'common--mail' },
  { id: 't-doc', name: 'Подготовить документы', icon: 'common--attachment' },
];

export const chatChannels = [
  { id: 'wa', name: 'WhatsApp', icon: 'common--whatsapp', color: '#1faa53' },
  { id: 'tg', name: 'Telegram', icon: 'common--telegram-sm', color: '#2288c4' },
  { id: 'sms', name: 'SMS', icon: 'common--chat-bubble', color: '#6a7991' },
];

// Подтипы поля «Телефон / e-mail» — как в linked-form__field-pei.
export const peiSubtypes = {
  phone: ['Раб. тел.', 'Раб. прямой', 'Мобильный', 'Факс', 'Домашний', 'Другой'],
  email: ['Раб. почта', 'Личная', 'Другая'],
};

/**
 * Поле карточки. type — из набора amoCRM (blocks/FIELDS.md):
 * text · numeric · budget · url · textarea · date · date_time · select ·
 * multiselect · checkbox · pei · reassign · tracking-data
 */
const groups = [
  {
    id: 'g-main',
    name: 'Основное',
    fields: [
      { id: 'f-budget', name: 'Бюджет', type: 'budget', value: 1240000 },
      { id: 'f-resp', name: 'Отв-ный', type: 'reassign', value: 'u1' },
      {
        id: 'f-source', name: 'Источник', type: 'select', value: 'Тендерная площадка',
        options: ['Выбрать', 'Сайт', 'Тендерная площадка', 'Входящий звонок', 'Рекомендация', 'Выставка'],
      },
      {
        id: 'f-probability', name: 'Вероятность', type: 'select', value: '70%',
        options: ['Выбрать', '10%', '30%', '50%', '70%', '90%'],
      },
    ],
  },
  {
    id: 'g-deal',
    name: 'Сделка',
    fields: [
      { id: 'f-spec', name: 'Спецификация', type: 'text', value: 'СП-1042/3' },
      {
        id: 'f-equipment', name: 'Оборудование', type: 'multiselect',
        value: ['Компрессоры', 'Насосное'],
        options: ['Компрессоры', 'Насосное', 'Запорная арматура', 'КИПиА', 'Монтаж'],
      },
      { id: 'f-delivery', name: 'Дата поставки', type: 'date', value: iso(now + 21 * D) },
      { id: 'f-visit', name: 'Замер на объекте', type: 'date_time', value: iso(now + 3 * D + 6 * H) },
      {
        id: 'f-payment', name: 'Форма оплаты', type: 'select', value: 'Постоплата 30 дней',
        options: ['Выбрать', 'Предоплата 100%', 'Предоплата 50%', 'Постоплата 30 дней', 'Аккредитив'],
      },
      { id: 'f-discount', name: 'Скидка, %', type: 'numeric', value: 7 },
      { id: 'f-contract', name: 'Договор подписан', type: 'checkbox', value: false },
      { id: 'f-offer', name: 'Ссылка на КП', type: 'url', value: 'https://example.com/kp-1042.pdf' },
      {
        id: 'f-comment', name: 'Комментарий', type: 'textarea',
        value: 'Нужен монтаж силами подрядчика. Смету по монтажу считаем отдельно.',
      },
    ],
  },
  {
    id: 'g-tracking',
    name: 'Данные аналитики',
    fields: [
      { id: 'f-utm-source', name: 'utm_source', type: 'tracking-data', value: 'tender-portal' },
      { id: 'f-utm-medium', name: 'utm_medium', type: 'tracking-data', value: 'referral' },
      { id: 'f-utm-campaign', name: 'utm_campaign', type: 'tracking-data', value: 'compressors-2026' },
      { id: 'f-utm-content', name: 'utm_content', type: 'tracking-data', value: 'lot-4417' },
      { id: 'f-referrer', name: 'Реферер', type: 'tracking-data', value: 'https://zakupki.example/lot/4417' },
    ],
  },
];

const contact = {
  id: 'c1',
  name: 'Игорь Величко',
  position: 'Главный инженер',
  initials: 'ИВ',
  color: '#4c8bf7',
  fields: [
    {
      id: 'c-phone', name: 'Телефон', type: 'pei', kind: 'phone',
      value: [
        { subtype: 'Раб. тел.', value: '+7 921 118-42-07' },
        { subtype: 'Мобильный', value: '+7 921 440-19-53' },
      ],
    },
    {
      id: 'c-email', name: 'Email', type: 'pei', kind: 'email',
      value: [{ subtype: 'Раб. почта', value: 'i.velichko@sevport.example' }],
    },
    { id: 'c-position', name: 'Должность', type: 'text', value: 'Главный инженер' },
  ],
};

const company = {
  id: 'co1',
  name: 'АО «Северный порт»',
  initials: 'СП',
  color: '#516570',
  fields: [
    { id: 'co-inn', name: 'ИНН', type: 'numeric', value: 7801556320 },
    { id: 'co-site', name: 'Web', type: 'url', value: 'https://sevport.example' },
    { id: 'co-address', name: 'Адрес', type: 'textarea', value: 'Санкт-Петербург, Двинская ул., 8, литера А' },
    {
      id: 'co-phone', name: 'Телефон', type: 'pei', kind: 'phone',
      value: [{ subtype: 'Раб. тел.', value: '+7 812 448-11-90' }],
    },
  ],
};

const feed = [
  {
    id: 'n1', type: 'lead_created', at: iso(now - 34 * D), author: 'u1',
    text: 'Сделка создана из заявки с тендерной площадки',
  },
  {
    id: 'n2', type: 'field_changed', at: iso(now - 34 * D + 12 * 60e3), author: 'u1',
    field: 'Источник', value: 'Тендерная площадка',
  },
  {
    id: 'n3', type: 'call', at: iso(now - 33 * D), author: 'u1', direction: 'out',
    phone: '+7 921 118-42-07', duration: 214, status: 'answered',
    text: 'Уточнили состав оборудования, договорились прислать опросный лист.',
  },
  { id: 'n4', type: 'status_changed', at: iso(now - 31 * D), author: 'u1', from: 's1', to: 's2' },
  {
    id: 'n5', type: 'mail', at: iso(now - 30 * D), author: 'u1', direction: 'out',
    to: 'i.velichko@sevport.example', subject: 'Опросный лист по компрессорам',
    text: 'Игорь, добрый день! Отправляю опросный лист — заполните, пожалуйста, разделы 2 и 4, по ним считаем подбор.',
  },
  {
    id: 'n6', type: 'call', at: iso(now - 29 * D), author: 'u2', direction: 'in',
    phone: '+7 921 440-19-53', duration: 0, status: 'missed',
  },
  {
    id: 'n7', type: 'chat', at: iso(now - 27 * D), author: 'c1', direction: 'in', channel: 'wa',
    text: 'Лист заполнили, отправил на почту. Когда будет расчёт?',
  },
  {
    id: 'n8', type: 'chat', at: iso(now - 27 * D + 20 * 60e3), author: 'u1', direction: 'out', channel: 'wa',
    text: 'Спасибо! Расчёт будет завтра к обеду.',
  },
  {
    id: 'n9', type: 'file', at: iso(now - 26 * D), author: 'u1',
    file: { name: 'КП-1042-Северный-порт.pdf', size: 428512 },
  },
  { id: 'n10', type: 'status_changed', at: iso(now - 26 * D + 5 * 60e3), author: 'u1', from: 's2', to: 's3' },
  { id: 'n11', type: 'tag_event', at: iso(now - 25 * D), author: 'u1', added: ['тендер'] },
  {
    id: 'n12', type: 'note', at: iso(now - 21 * D), author: 'u2',
    text: 'Со стороны клиента подключилась закупка. Просят коммерческое с разбивкой по позициям и сроками поставки.',
  },
  {
    id: 'n13', type: 'voice', at: iso(now - 18 * D), author: 'u1', duration: 37,
    text: 'Голосовая заметка после встречи',
  },
  {
    id: 'n14', type: 'task_result', at: iso(now - 14 * D), author: 'u1',
    typeName: 'Связаться', taskText: 'Связаться после согласования КП',
    result: 'Созвонились, КП на согласовании у финансового директора.',
  },
  {
    id: 'n15', type: 'call', at: iso(now - 6 * D), author: 'u2', direction: 'in',
    phone: '+7 921 440-19-53', duration: 96, status: 'answered',
    text: 'Спросили про сроки отгрузки, если подпишем в этом месяце.',
  },
  {
    id: 'n16', type: 'field_changed', at: iso(now - 5 * D), author: 'u2',
    field: 'Скидка, %', value: '7',
  },
  { id: 'n17', type: 'status_changed', at: iso(now - 5 * D + 10 * 60e3), author: 'u2', from: 's3', to: 's4' },
  {
    id: 'n18', type: 'mail', at: iso(now - 4 * D), author: 'c1', direction: 'in',
    to: 'sales@example.com', subject: 'Re: Договор на поставку',
    text: 'Договор передали юристам. Ориентируемся на подписание до конца недели.',
  },
  {
    id: 'n19', type: 'note', at: iso(now - 2 * D + 4 * H), author: 'u1',
    text: 'Финдиректор согласовал бюджет. Ждём договор от юристов — обещали к пятнице.',
  },
  {
    id: 'n20', type: 'robot', at: iso(now - 1 * D), author: 'bot',
    text: 'Digital Pipeline: сделка сутки без задачи — задача поставлена ответственному.',
  },
];

const tasks = [
  {
    id: 'tk1', text: 'Получить подписанный договор от юристов', typeId: 't-doc',
    due: iso(now - 3 * H), responsible: 'u1', author: 'bot', done: false,
  },
  {
    id: 'tk2', text: 'Согласовать дату отгрузки со складом', typeId: 't-call',
    due: iso(now + 1 * D + 2 * H), responsible: 'u2', author: 'u1', done: false,
  },
];

const files = [
  { id: 'fl1', name: 'КП-1042-Северный-порт.pdf', size: 428512, at: iso(now - 26 * D), author: 'u1' },
  { id: 'fl2', name: 'Опросный лист (заполненный).xlsx', size: 96320, at: iso(now - 27 * D), author: 'c1' },
  { id: 'fl3', name: 'Спецификация v3.pdf', size: 214004, at: iso(now - 12 * D), author: 'u2' },
];

// Похожие сделки для правой колонки — рисуются мини-карточками канбана.
export const similarLeads = [
  {
    id: 1017, name: 'Компрессорная станция — «Балтик Логистик»', price: 890000,
    status: 'Переговоры', color: '#ffff99', tags: ['B2B'], taskDays: 2, contact: 'Пётр Ким',
  },
  {
    id: 964, name: 'Насосное оборудование — «Северный порт»', price: 410000,
    status: 'Успешно реализовано', color: '#87f2c0', tags: ['повтор'], taskDays: null, contact: 'Игорь Величко',
  },
];

export function makeLead() {
  return {
    id: 1042,
    name: 'Поставка компрессорного оборудования — «Северный порт»',
    pipelineId: 'p1',
    statusId: 's4',
    statusSince: iso(now - 5 * D),
    createdAt: iso(now - 34 * D),
    favorite: false,
    lossReason: null,
    tags: ['тендер', 'B2B', 'СПб'],
    groups: structuredClone(groups),
    hiddenFields: [],
    contact: structuredClone(contact),
    company: structuredClone(company),
    feed: structuredClone(feed),
    tasks: structuredClone(tasks),
    files: structuredClone(files),
  };
}

export const findUser = (id) => users.find((u) => u.id === id);
export const findPipeline = (id) => pipelines.find((p) => p.id === id) || pipelines[0];
export const findStatus = (pipelineId, statusId) =>
  findPipeline(pipelineId).statuses.find((s) => s.id === statusId);
export const findTaskType = (id) => taskTypes.find((t) => t.id === id) || taskTypes[0];
export const findChannel = (id) => chatChannels.find((c) => c.id === id) || chatChannels[0];
