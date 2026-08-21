// Левая колонка карточки: имя, теги, этап, вкладки и поля.
//
// Набор типов полей и их поведение — из extracted/blocks/FIELDS.md: клик по
// значению включает правку, Enter сохраняет, Esc возвращает прежнее значение,
// клик мимо — тоже сохранение. Правки копятся в черновик, панель
// «Сохранить / Отмена» применяет их разом (как .card-fields__button-block).
import {
  state, setDraft, setDraftQuiet, getFieldValue, isDirty, saveDraft, cancelDraft,
  setName, fieldText, addTag, removeTag, setPipeline, toggleFieldHidden, toggleGroup,
  addFile, dropFile, daysInStatus,
} from './store.js';
import { users, pipelines, peiSubtypes, findUser, findPipeline, findStatus } from './data.js';
import {
  h, icon, avatar, clear, append, fmt, menu, popover, calendarPopover, toast,
  daysWord, plural, nextTick,
} from './ui.js';

const TABS = [
  { id: 'main', name: 'Основное' },
  { id: 'stats', name: 'Статистика' },
  { id: 'files', name: 'Файлы' },
  { id: 'setup', name: 'Настроить' },
];

const emitFields = (...areas) =>
  document.dispatchEvent(new CustomEvent('ui:changed', { detail: areas.length ? areas : ['fields'] }));

export function renderFields(root) {
  const scrolled = root.querySelector('.card-panel__scroll')?.scrollTop || 0;
  clear(root);
  append(root, [
    topBlock(),
    tabsRow(),
    h('div.card-panel__scroll.scroll.card-holder__fields', {}, tabContent()),
    saveBar(),
  ]);
  root.querySelector('.card-panel__scroll').scrollTop = scrolled;
}

/* ---------- шапка панели ---------- */

function topBlock() {
  const lead = state.lead;
  const name = h('textarea.lead-name', {
    attrs: { rows: 1, spellcheck: 'false', 'aria-label': 'Название сделки' },
    oninput: (e) => autosize(e.target),
    onkeydown: (e) => {
      if (e.key === 'Enter') { e.preventDefault(); e.target.blur(); }
      if (e.key === 'Escape') { e.target.value = lead.name; e.target.blur(); }
    },
    onblur: (e) => {
      if (!setName(e.target.value)) e.target.value = lead.name;
      else toast('Название сделки обновлено');
    },
  });
  name.value = lead.name;
  nextTick(() => autosize(name));

  return h('div.card-panel__top', {}, [
    h('div.card-panel__top-row', {}, [
      name,
      h('button.icon-btn', {
        attrs: { title: 'Действия со сделкой' },
        onclick: (e) => leadMenu(e.currentTarget),
      }, icon('controls--button-more')),
    ]),
    tagsRow(),
    statusSummary(),
  ]);
}

function tagsRow() {
  const row = h('div.tags');
  state.lead.tags.forEach((tag) => {
    row.append(h('span.tag', {}, [
      icon('common--tag', 'tag__icon'),
      h('span', { text: tag }),
      h('button.tag__remove', {
        attrs: { title: 'Убрать тег', type: 'button' },
        onclick: () => removeTag(tag),
      }, icon('common--cross-close')),
    ]));
  });
  row.append(h('button.tag.tag_add', {
    onclick: (e) => tagInput(e.currentTarget),
  }, [icon('cards--plus', 'tag__icon'), h('span', { text: 'Тег' })]));
  return row;
}

function tagInput(anchor) {
  const input = h('input.input', { attrs: { placeholder: 'Название тега', maxlength: 24 } });
  const submit = () => {
    if (addTag(input.value)) toast('Тег «' + input.value.trim() + '» добавлен');
    input.value = '';
  };
  const box = popover(anchor, h('div.popover__pad', {}, [
    input,
    h('div.popover__hint', { text: 'Enter — добавить' }),
    h('div.popover__suggest', {}, ['срочно', 'повтор', 'крупный клиент'].map((t) =>
      h('button.tag.tag_ghost', { text: t, onclick: () => { input.value = t; submit(); } }))),
  ]), { width: 240 });
  box.querySelector('input').focus();
  input.addEventListener('keydown', (e) => { if (e.key === 'Enter') submit(); });
}

// Поле linked-form__field_status: воронка, этап и полоска цветов этапов.
function statusSummary() {
  const lead = state.lead;
  const pipeline = findPipeline(lead.pipelineId);
  const status = findStatus(lead.pipelineId, lead.statusId);
  return h('div.status-summary', {
    dataset: { fxType: 'status' },
    onclick: (e) => pipelineMenu(e.currentTarget),
    attrs: { role: 'button', tabindex: 0, title: 'Сменить воронку или этап' },
  }, [
    h('div.status-summary__text', {}, [
      h('div.status-summary__pipeline', { text: pipeline.name }),
      h('div.status-summary__status', {}, [
        h('b', { text: status?.name || '—' }),
        h('span.status-summary__days', { text: ' · ' + daysWord(daysInStatus()) }),
      ]),
    ]),
    h('div.status-summary__colors', {}, pipeline.statuses.map((s) =>
      h('i.status-summary__chip', {
        class: s.id === lead.statusId ? 'is-current' : '',
        style: { background: s.color },
        attrs: { title: s.name },
      }))),
  ]);
}

function pipelineMenu(anchor) {
  const lead = state.lead;
  const statuses = findPipeline(lead.pipelineId).statuses.map((s) => ({
    label: s.name,
    checked: s.id === lead.statusId,
    onClick: () => document.dispatchEvent(new CustomEvent('stage:pick', { detail: { statusId: s.id } })),
  }));
  const others = pipelines.map((p) => ({
    label: p.name,
    hint: 'воронка',
    checked: p.id === lead.pipelineId,
    onClick: () => { if (p.id !== lead.pipelineId) setPipeline(p.id); },
  }));
  menu(anchor, [...statuses, '-', ...others], { width: 280 });
}

function leadMenu(anchor) {
  menu(anchor, [
    { label: 'Скопировать ссылку', icon: 'common--copy', onClick: copyLink },
    { label: 'Открыть в новом окне', icon: 'common--in-new-window', onClick: () => window.open(location.href, '_blank') },
    { label: 'Печать карточки', icon: 'common--print', onClick: () => window.print() },
    { label: 'Экспорт в CSV', icon: 'common--export-excel', onClick: exportCsv },
    '-',
    {
      label: 'Удалить сделку', icon: 'common--trash', danger: true,
      onClick: () => document.dispatchEvent(new CustomEvent('lead:delete')),
    },
  ], { align: 'right', width: 240 });
}

function copyLink() {
  navigator.clipboard?.writeText(location.href).then(
    () => toast('Ссылка на сделку скопирована'),
    () => toast('Скопировать не вышло — браузер запретил доступ к буферу'),
  );
}

function exportCsv() {
  const lead = state.lead;
  const rows = [
    ['Поле', 'Значение'],
    ['Название', lead.name],
    ['Этап', findStatus(lead.pipelineId, lead.statusId)?.name || ''],
    ['Теги', lead.tags.join(', ')],
  ];
  lead.groups.forEach((g) => g.fields.forEach((f) => rows.push([f.name, fieldText(f)])));
  lead.contact.fields.forEach((f) => rows.push(['Контакт · ' + f.name, fieldText(f)]));
  lead.company.fields.forEach((f) => rows.push(['Компания · ' + f.name, fieldText(f)]));

  const csv = '﻿' + rows.map((r) => r.map((c) => '"' + String(c).replaceAll('"', '""') + '"').join(';')).join('\n');
  const url = URL.createObjectURL(new Blob([csv], { type: 'text/csv' }));
  const a = h('a', { attrs: { href: url, download: 'lead-' + lead.id + '.csv' } });
  document.body.append(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
  toast('Карточка выгружена в CSV');
}

/* ---------- вкладки ---------- */

function tabsRow() {
  return h('div.card-tabs', {}, TABS.map((t) =>
    h('button.card-tabs__item', {
      class: state.ui.cardTab === t.id ? 'is-active' : '',
      text: t.name,
      onclick: () => { state.ui.cardTab = t.id; emitFields(); },
    })));
}

function tabContent() {
  switch (state.ui.cardTab) {
    case 'stats': return statsTab();
    case 'files': return filesTab();
    case 'setup': return setupTab();
    default: return mainTab();
  }
}

/* ---------- вкладка «Основное» ---------- */

function mainTab() {
  const lead = state.lead;
  return [
    ...lead.groups.map(fieldGroup),
    entityBlock(lead.contact, 'contact', 'Контакт', 'common--contacts'),
    entityBlock(lead.company, 'company', 'Компания', 'common--company'),
  ];
}

function fieldGroup(group) {
  const collapsed = state.ui.collapsedGroups.includes(group.id);
  const rows = group.fields.flatMap((f) => fieldRows('lead', f));
  return h('section.field-group', {}, [
    h('button.field-group__head', {
      class: collapsed ? 'is-collapsed' : '',
      onclick: () => toggleGroup(group.id),
    }, [
      icon('common--collapser--closed', 'field-group__caret'),
      h('span', { text: group.name }),
      h('span.field-group__count', { text: String(group.fields.length) }),
    ]),
    collapsed
      ? null
      : h('div.field-group__body', {}, rows.length ? rows : h('div.empty', { text: 'Все поля группы скрыты' })),
  ]);
}

function entityBlock(entity, scope, caption, iconName) {
  const phone = firstPei(entity, 'phone');
  const email = firstPei(entity, 'email');
  const actions = [
    phone && h('button.chip-btn', { attrs: { title: 'Позвонить' }, onclick: () => call(phone) },
      [icon('notes--feed-phone'), 'Позвонить']),
    email && h('button.chip-btn', { attrs: { title: 'Написать письмо' }, onclick: () => openCompose('mail', { to: email }) },
      [icon('common--mail'), 'E-mail']),
    phone && h('button.chip-btn', { attrs: { title: 'Написать в WhatsApp' }, onclick: () => openCompose('chat', { channel: 'wa' }) },
      [icon('common--whatsapp'), 'WhatsApp']),
  ].filter(Boolean);

  return h('section.entity-card', {}, [
    h('div.entity-card__head', {}, [
      avatar(entity, 34),
      h('div.entity-card__title', {}, [
        h('div.entity-card__name', { text: entity.name }),
        h('div.entity-card__sub', {}, [icon(iconName, 'entity-card__icon'), entity.position || caption]),
      ]),
      h('button.icon-btn', {
        attrs: { title: 'Открыть карточку' },
        onclick: () => toast('В демо собрана только карточка сделки'),
      }, icon('common--in-new-window')),
    ]),
    actions.length ? h('div.entity-card__actions', {}, actions) : null,
    h('div.entity-card__fields.card-holder__fields', {}, entity.fields.flatMap((f) => fieldRows(scope, f))),
  ]);
}

function firstPei(entity, kind) {
  for (const f of entity.fields) {
    if (f.type !== 'pei' || f.kind !== kind) continue;
    const item = (f.value || []).find((i) => i.value);
    if (item) return item.value;
  }
  return null;
}

/* ---------- строка поля ---------- */

/* Разметка и классы — родные, из blocks/fields.raw.html, стили к ним приезжают
   из app/css/fields-kit.css (собран из blocks/fields.css). Поведение своё:
   правка идёт прямо в строке, Enter сохраняет, Esc возвращает прежнее, уход
   фокуса тоже сохраняет — как описано в blocks/FIELDS.md. Пока идёт набор,
   стор трогаем тихо, иначе перерисовка съедала бы фокус. */

const ROW_CLASS = {
  text: 'linked-form__field-text',
  numeric: 'linked-form__field-numeric',
  url: 'linked-form__field-url',
  textarea: 'linked-form__field-textarea',
  date: 'linked-form__field-date',
  date_time: 'linked-form__field-date_time',
  select: 'linked-form__field-select',
  multiselect: 'linked-form__field-multiselect',
  checkbox: 'linked-form__field-checkbox',
  pei: 'linked-form__field-pei',
  budget: 'linked-form__field_budget',
  reassign: 'linked-form__field_reassign',
  'tracking-data': 'linked-form__field-tracking-data',
};

/** Одно поле — одна строка; у pei строка на каждое значение плюс «добавить». */
function fieldRows(scope, field) {
  if (state.lead.hiddenFields.includes(field.id)) return [];
  if (field.type === 'pei') return peiRows(scope, field);

  const tracking = field.type === 'tracking-data';
  return [row(scope, field, [
    h('div.linked-form__field__label', {
      class: tracking ? 'linked-form__field__label_disabled' : '',
      attrs: { title: field.name },
    }, h('span', { text: field.name })),
    valueCell(scope, field, control(scope, field)),
  ])];
}

function row(scope, field, children, extraClass = '') {
  return h('div.linked-form__field', {
    class: [ROW_CLASS[field.type] || '', isDirty(scope, field.id) ? 'fx-dirty' : '', extraClass]
      .filter(Boolean).join(' '),
    dataset: { fxType: field.type, id: field.id },
  }, children);
}

function valueCell(scope, field, content) {
  const cls = [];
  if (field.type === 'tracking-data') cls.push('linked-form__field__value_disabled', 'linked-form__field__value_api');
  if (field.type === 'budget') cls.push('card-budget', 'linked-form__field-text');
  return h('div.linked-form__field__value', { class: cls.join(' ') }, content);
}

function control(scope, field) {
  switch (field.type) {
    case 'tracking-data': return trackingControl(field);
    case 'checkbox': return checkboxControl(scope, field);
    case 'select': return selectControl(scope, field);
    case 'multiselect': return multiselectControl(scope, field);
    case 'reassign': return reassignControl(scope, field);
    case 'date':
    case 'date_time': return dateControl(scope, field);
    case 'budget': return budgetControl(scope, field);
    case 'textarea': return textareaControl(scope, field);
    default: return textControl(scope, field);
  }
}

/** Подсветка изменённой строки и панель сохранения — без перерисовки панели. */
function markDirty(el, dirty) {
  el.closest('.linked-form__field')?.classList.toggle('fx-dirty', dirty);
  syncSaveBar();
}

function syncSaveBar() {
  const bar = document.querySelector('.save-bar');
  if (!bar) return;
  const count = state.draft.size;
  bar.classList.toggle('is-visible', count > 0);
  bar.querySelector('.save-bar__text').textContent = count
    ? count + ' ' + plural(count, ['изменение', 'изменения', 'изменений'])
    : '';
}

/** Живое поле ввода: значение сразу в input-е, без режима просмотра. */
function liveField(scope, field, {
  tag = 'input', cls = 'linked-form__cf text-input', attrs = {},
  parse = (v) => v.trim(), format = (v) => (v == null ? '' : String(v)), oninput,
} = {}) {
  const el = h(tag, {
    class: cls,
    attrs,
    oninput: (e) => {
      oninput?.(e);
      markDirty(el, setDraftQuiet(scope, field, parse(el.value)));
    },
    onkeydown: (e) => {
      if (e.key === 'Enter' && tag === 'input') { e.preventDefault(); el.blur(); }
      if (e.key === 'Escape') {
        el.value = format(field.value);
        markDirty(el, setDraftQuiet(scope, field, field.value));
        el.blur();
      }
    },
    onblur: () => setDraft(scope, field, parse(el.value)),
  });
  el.value = format(getFieldValue(scope, field));
  return el;
}

function textControl(scope, field) {
  const numeric = field.type === 'numeric';
  const input = liveField(scope, field, {
    attrs: {
      type: field.type === 'url' ? 'url' : 'text',
      inputmode: numeric ? 'numeric' : null,
      placeholder: '...',
      spellcheck: 'false',
      autocomplete: 'off',
    },
    parse: (v) => (numeric ? (v.trim() === '' ? null : Number(v.replace(/\s/g, '').replace(',', '.'))) : v.trim()),
  });

  if (field.type !== 'url') return input;

  const href = () => String(getFieldValue(scope, field) || '');
  return withActions(input, [
    ['common--in-new-window', 'Перейти', () => href() && window.open(href(), '_blank')],
    ['common--copy', 'Копировать', () => copyValue(href())],
  ]);
}

function textareaControl(scope, field) {
  const ta = liveField(scope, field, {
    tag: 'textarea',
    cls: 'text-input text-input-textarea linked-form__cf',
    attrs: { placeholder: '...', spellcheck: 'false', rows: 1 },
    oninput: (e) => autosize(e.target, 240),
  });
  nextTick(() => autosize(ta, 240));
  return h('div', {}, ta);
}

/** Бюджет: control-price — число с разрядами и валютой справа. */
function budgetControl(scope, field) {
  const input = h('input', {
    class: 'text-input js-control-pretty-price',
    attrs: { type: 'text', inputmode: 'numeric', placeholder: '0', autocomplete: 'off' },
    onfocus: () => { input.value = String(getFieldValue(scope, field) ?? ''); },
    oninput: () => {
      input.value = input.value.replace(/[^\d]/g, '');
      markDirty(input, setDraftQuiet(scope, field, input.value === '' ? null : Number(input.value)));
    },
    onkeydown: (e) => {
      if (e.key === 'Enter') { e.preventDefault(); input.blur(); }
      if (e.key === 'Escape') {
        input.value = fmt.number(field.value || 0);
        markDirty(input, setDraftQuiet(scope, field, field.value));
        input.blur();
      }
    },
    onblur: () => setDraft(scope, field, input.value === '' ? null : Number(input.value)),
  });
  input.value = fmt.number(getFieldValue(scope, field) || 0);
  return h('div.control-price.card-budget__input.control-price_autosized', {}, [
    input,
    h('span.currency-symbol', { text: ' ₽ ' }),
  ]);
}

/** Дата: маскированный ввод плюс календарь по иконке — как date_field_wrapper. */
function dateControl(scope, field) {
  const withTime = field.type === 'date_time';
  const mask = withTime ? /(\d{2})\.(\d{2})\.(\d{4})(?:[\s,]+(\d{1,2}):(\d{2}))?/ : /(\d{2})\.(\d{2})\.(\d{4})/;

  const parse = (v) => {
    const m = v.match(mask);
    if (!m) return v.trim() ? getFieldValue(scope, field) : null;
    const [, d, mo, y, hh = '00', mm = '00'] = m;
    return new Date(+y, +mo - 1, +d, +hh, +mm).toISOString();
  };

  const input = liveField(scope, field, {
    cls: 'date_field linked-form__cf' + (withTime ? ' military date_field_with-time' : ''),
    attrs: {
      type: 'text',
      maxlength: withTime ? 16 : 10,
      placeholder: withTime ? 'дд.мм.гггг чч:мм' : 'дд.мм.гггг',
      autocomplete: 'off',
    },
    parse,
    format: (v) => fieldText(field, v),
  });

  return h('span.date_field_wrapper', {
    class: withTime ? 'js-control-date-time' : 'js-control-date',
  }, [
    input,
    h('div.date_field_wrapper--calendar', {
      attrs: { title: 'Календарь' },
      onclick: () => calendarPopover(input, {
        value: getFieldValue(scope, field),
        withTime,
        onPick: (date) => setDraft(scope, field, date ? date.toISOString() : null),
      }),
    }, icon('card-calendar')),
  ]);
}

/* ---------- список ---------- */

// В amoCRM открытие списка — не добавление класса, а подмена:
// control--select--list уходит, вместо него control--select--list-opened.
function openList(list) {
  closeAllLists(list);
  list.classList.remove('control--select--list');
  list.classList.add('control--select--list-opened');
  list.style.zIndex = '30';
}

function closeList(list) {
  list.classList.remove('control--select--list-opened');
  list.classList.add('control--select--list');
  list.style.zIndex = '';
}

function closeAllLists(except) {
  document.querySelectorAll('.control--select--list-opened').forEach((l) => {
    if (l !== except) closeList(l);
  });
}

function toggleList(list) {
  if (list.classList.contains('control--select--list-opened')) closeList(list);
  else openList(list);
}

function listItem(text, selected, onClick, extra = []) {
  return h('li.control--select--list--item', {
    class: selected ? 'control--select--list--item-selected' : '',
    dataset: { value: text },
    onclick: onClick,
  }, [h('span.control--select--list--item-inner', { attrs: { title: text } }, [...extra, text])]);
}

function selectControl(scope, field) {
  const value = getFieldValue(scope, field);
  const options = field.options || [];

  const list = h('ul.control--select--list', {}, options.map((o) =>
    listItem(o, o === value, () => {
      closeList(list);
      setDraft(scope, field, o === 'Выбрать' ? '' : o);
    })));

  const button = h('button.control--select--button', {
    attrs: { type: 'button' },
    text: value || 'Выбрать',
    onclick: () => toggleList(list),
  });

  return h('div.control--select.linked-form__select', {}, [list, button]);
}

function multiselectControl(scope, field) {
  const picked = new Set(getFieldValue(scope, field) || []);
  const options = field.options || [];

  const list = h('ul.control--select--list', {}, options.map((o) =>
    listItem(o, picked.has(o), (e) => {
      e.stopPropagation();
      if (picked.has(o)) picked.delete(o);
      else picked.add(o);
      setDraft(scope, field, options.filter((x) => picked.has(x)));
    })));

  const button = h('button.control--select--button', {
    attrs: { type: 'button' },
    text: [...picked].join(', ') || 'Выбрать',
    onclick: () => toggleList(list),
  });

  return h('div.control--select.linked-form__select', {}, [list, button]);
}

/** Ответственный: чип multisuggest, под ним тот же список. */
function reassignControl(scope, field) {
  const value = getFieldValue(scope, field);
  const people = users.filter((u) => u.id !== 'bot');

  const list = h('ul.control--select--list', {}, people.map((u) =>
    listItem(u.name, u.id === value, () => {
      closeList(list);
      setDraft(scope, field, u.id);
    }, [avatar(u, 18)])));

  const chip = h('div.multisuggest.users_select-select_one.card-fields__fields-block__users-select', {
    onclick: () => toggleList(list),
  }, h('ul.multisuggest__list', {}, h('li.multisuggest__list-item', {
    dataset: { title: findUser(value)?.name || '' },
  }, [avatar(findUser(value), 18), h('span', { text: findUser(value)?.name || 'Не назначен' })])));

  return h('div.control--select.linked-form__select.fx-reassign', {}, [list, chip]);
}

/** Флаг: нативный input, вид рисует span.control-checkbox__helper. */
function checkboxControl(scope, field) {
  const value = !!getFieldValue(scope, field);
  return h('label.control-checkbox', {}, h('div.control-checkbox__body', {}, [
    h('input', {
      attrs: { type: 'checkbox', checked: value },
      onchange: (e) => setDraft(scope, field, e.target.checked),
    }),
    h('span.control-checkbox__helper'),
  ]));
}

/** Данные аналитики: только чтение, как utm-поля у них. */
function trackingControl(field) {
  const input = h('input', {
    class: 'linked-form__cf text-input',
    attrs: {
      type: 'text', disabled: true, readonly: true, spellcheck: 'false',
      autocomplete: 'off', placeholder: '...',
    },
  });
  input.value = field.value || '';
  return input;
}

/* ---------- телефон / e-mail (pei) ---------- */

function peiRows(scope, field) {
  const items = getFieldValue(scope, field) || [];
  const subtypes = peiSubtypes[field.kind] || peiSubtypes.phone;
  const setItems = (next) => setDraft(scope, field, next);

  const rows = items.map((item, index) => {
    const replace = (patch) => items.map((it, i) => (i === index ? { ...it, ...patch } : it));

    const list = h('ul.control--select--list', {}, subtypes.map((s) =>
      listItem(s, s === item.subtype, () => {
        closeList(list);
        setItems(replace({ subtype: s }));
      })));

    const label = h('div.linked-form__field__label.linked-form__field__label-multiple', {},
      h('div.control--select.linked-form__select', {}, [
        list,
        h('button.control--select--button', {
          attrs: { type: 'button' },
          text: item.subtype,
          onclick: () => toggleList(list),
        }),
      ]));

    const input = h('input', {
      class: 'linked-form__cf text-input',
      attrs: {
        type: field.kind === 'email' ? 'email' : 'tel',
        placeholder: '...', autocomplete: 'off',
      },
      oninput: () => markDirty(input, setDraftQuiet(scope, field, replace({ value: input.value.trim() }))),
      onkeydown: (e) => {
        if (e.key === 'Enter') { e.preventDefault(); input.blur(); }
        if (e.key === 'Escape') { input.value = item.value || ''; input.blur(); }
      },
      onblur: () => setItems(replace({ value: input.value.trim() })),
    });
    input.value = item.value || '';

    const actions = field.kind === 'phone'
      ? [
          ['notes--feed-phone', 'Позвонить', () => call(input.value)],
          ['common--whatsapp', 'Написать в WhatsApp', () => openCompose('chat', { channel: 'wa' })],
          ['common--copy', 'Копировать', () => copyValue(input.value)],
        ]
      : [
          ['common--mail', 'Написать письмо', () => openCompose('mail', { to: input.value })],
          ['common--copy', 'Копировать', () => copyValue(input.value)],
        ];

    const value = valueCell(scope, field, withActions(input, actions, items.length > 1
      ? h('button.fx-pei-remove', {
          attrs: { title: 'Удалить значение', type: 'button' },
          onclick: () => setItems(items.filter((_, i) => i !== index)),
        }, icon('common--cross-close'))
      : null));

    return row(scope, field, [label, value]);
  });

  rows.push(h('div.linked-form__field.linked-form__field-pei.fx-pei-add', {}, [
    h('div.linked-form__field__label'),
    h('div.linked-form__field__value', {}, h('button.fx-add-link', {
      attrs: { type: 'button' },
      onclick: () => setItems([...items, { subtype: subtypes[0], value: '' }]),
    }, [icon('cards--plus'), field.kind === 'phone' ? 'Ещё телефон' : 'Ещё e-mail'])),
  ]));

  return rows;
}

/* ---------- действия у значения (tips) ---------- */

/**
 * Подсказка с действиями — разметка .tips из карточки: по фокусу в поле под
 * ним появляется список «Позвонить / Написать / Копировать».
 */
function withActions(input, actions, extra = null) {
  const tip = h('div.tips.card-cf-actions-tip', {}, h('div.tips__inner.custom-scroll', {},
    actions.map(([iconName, label, fn]) => h('div.tips-item', {
      // mousedown, а не click: click не успевает — поле теряет фокус раньше.
      onmousedown: (e) => { e.preventDefault(); holder.classList.remove('fx-tip-shown'); fn(); },
    }, [
      h('span.tips-icon-container', {}, h('span.tips-icon.tips-svg-icon', {}, icon(iconName))),
      label,
    ]))));

  const holder = h('div.js-linked-with-actions.fx-with-actions', {}, [
    input,
    extra,
    h('div.js-tip-holder', {}, tip),
  ]);

  input.addEventListener('focus', () => holder.classList.add('fx-tip-shown'));
  input.addEventListener('blur', () => setTimeout(() => holder.classList.remove('fx-tip-shown'), 120));
  return holder;
}

/* ---------- мелкие действия ---------- */

function copyValue(value) {
  navigator.clipboard?.writeText(value).then(
    () => toast('Скопировано: ' + value),
    () => toast('Браузер запретил доступ к буферу'),
  );
}

const call = (phone) => document.dispatchEvent(new CustomEvent('call:start', { detail: { phone } }));
const openCompose = (tab, detail = {}) =>
  document.dispatchEvent(new CustomEvent('compose:open', { detail: { tab, ...detail } }));

/* ---------- вкладка «Статистика» ---------- */

function statsTab() {
  const lead = state.lead;
  const pipeline = findPipeline(lead.pipelineId);
  const byType = (...types) => lead.feed.filter((n) => types.includes(n.type)).length;
  const daysTotal = Math.max(1, Math.round((Date.now() - new Date(lead.createdAt)) / 86400e3));

  const probability = Number(String(findField('f-probability')?.value || '0').replace('%', ''));
  const budget = Number(findField('f-budget')?.value || 0);

  // Время на этапах считаем по событиям смены статуса.
  const stageTime = new Map();
  let prev = { at: lead.createdAt, status: pipeline.statuses[0].id };
  lead.feed
    .filter((n) => n.type === 'status_changed')
    .sort((a, b) => new Date(a.at) - new Date(b.at))
    .forEach((n) => {
      const key = n.from ?? prev.status;
      stageTime.set(key, (stageTime.get(key) || 0) + (new Date(n.at) - new Date(prev.at)));
      prev = { at: n.at, status: n.to };
    });
  stageTime.set(prev.status, (stageTime.get(prev.status) || 0) + (Date.now() - new Date(prev.at)));
  const maxSpent = Math.max(...stageTime.values(), 1);

  const calls = lead.feed.filter((n) => n.type === 'call');
  const missed = calls.filter((n) => n.status === 'missed').length;
  const doneTasks = lead.tasks.filter((t) => t.done).length;

  return [
    h('div.stats-grid', {}, [
      statTile('В работе', daysWord(daysTotal)),
      statTile('На этапе', daysWord(daysInStatus())),
      statTile('Прогноз', fmt.money(budget * probability / 100), 'при вероятности ' + probability + '%'),
      statTile('Событий', String(lead.feed.length)),
    ]),
    h('h4.side-title', { text: 'Время по этапам' }),
    h('div.stat-bars', {}, [...stageTime.entries()].map(([statusId, ms]) => {
      const status = pipeline.statuses.find((s) => s.id === statusId);
      if (!status) return null;
      const days = Math.max(1, Math.round(ms / 86400e3));
      return h('div.stat-bar', {}, [
        h('div.stat-bar__name', { text: status.name, attrs: { title: status.name } }),
        h('div.stat-bar__track', {}, h('i.stat-bar__fill', {
          style: { width: Math.max(6, (ms / maxSpent) * 100) + '%', background: status.color },
        })),
        h('div.stat-bar__value', { text: daysWord(days) }),
      ]);
    })),
    h('h4.side-title', { text: 'Активность' }),
    h('div.counters', {}, [
      counter('notes--feed-phone', 'Звонки', calls.length, missed ? missed + ' без ответа' : ''),
      counter('common--mail', 'Письма', byType('mail')),
      counter('common--chat-bubble', 'Сообщения', byType('chat')),
      counter('common--edit-pencil', 'Примечания', byType('note', 'voice')),
      counter('card-calendar', 'Задачи', lead.tasks.length, doneTasks ? doneTasks + ' выполнено' : ''),
      counter('common--attachment', 'Файлы', lead.files.length),
    ]),
  ];
}

function findField(id) {
  for (const g of state.lead.groups) {
    const f = g.fields.find((x) => x.id === id);
    if (f) return f;
  }
  return null;
}

function statTile(label, value, hint) {
  return h('div.stat-tile', {}, [
    h('div.stat-tile__value', { text: value }),
    h('div.stat-tile__label', { text: label }),
    hint ? h('div.stat-tile__hint', { text: hint }) : null,
  ]);
}

function counter(iconName, label, value, hint = '') {
  return h('div.counter', {}, [
    icon(iconName, 'counter__icon'),
    h('span.counter__label', { text: label }),
    hint ? h('span.counter__hint', { text: hint }) : null,
    h('b.counter__value', { text: String(value) }),
  ]);
}

/* ---------- вкладка «Файлы» ---------- */

function filesTab() {
  const input = h('input', {
    attrs: { type: 'file', multiple: true, hidden: true },
    onchange: (e) => {
      const list = [...e.target.files];
      list.forEach((f) => addFile({ name: f.name, size: f.size }));
      if (list.length) toast('Добавлено файлов: ' + list.length + ' (в демо сохраняются имя и размер)');
    },
  });

  return [
    h('div.files-head', {}, [
      h('button.btn.btn_primary', { onclick: () => input.click() }, [icon('common--download-files'), 'Загрузить файл']),
      input,
    ]),
    h('div.files', {}, state.lead.files.length
      ? state.lead.files.map((f) => h('div.file-row', {}, [
          h('div.file-row__icon', {}, icon('common--attachment')),
          h('div.file-row__main', {}, [
            h('div.file-row__name', { text: f.name, attrs: { title: f.name } }),
            h('div.file-row__meta', {
              text: fmt.size(f.size) + ' · ' + fmt.date(f.at) + ' · ' + (findUser(f.author)?.short || state.lead.contact.name),
            }),
          ]),
          h('button.icon-btn.icon-btn_sm', {
            attrs: { title: 'Убрать из карточки' },
            onclick: () => { dropFile(f.id); toast('Файл убран из карточки'); },
          }, icon('common--trash')),
        ]))
      : h('div.empty', { text: 'Файлов пока нет' })),
  ];
}

/* ---------- вкладка «Настроить» ---------- */

function setupTab() {
  const lead = state.lead;
  const rows = [];
  lead.groups.forEach((g) => {
    rows.push(h('h4.side-title', { text: g.name }));
    g.fields.forEach((f) => rows.push(setupRow(f)));
  });
  rows.push(h('h4.side-title', { text: 'Контакт и компания' }));
  [...lead.contact.fields, ...lead.company.fields].forEach((f) => rows.push(setupRow(f)));
  return [
    h('p.hint', { text: 'Снимите галочку, чтобы убрать поле из вкладки «Основное». Настройка хранится вместе со сделкой.' }),
    ...rows,
  ];
}

function setupRow(field) {
  const visible = !state.lead.hiddenFields.includes(field.id);
  return h('label.setup-row', {}, [
    h('input.checkbox', {
      attrs: { type: 'checkbox', checked: visible },
      onchange: () => toggleFieldHidden(field.id),
    }),
    h('span.setup-row__name', { text: field.name }),
    h('span.setup-row__type', { text: field.type }),
  ]);
}

/* ---------- «Сохранить / Отмена» ---------- */

function saveBar() {
  const count = state.draft.size;
  return h('div.save-bar', { class: count ? 'is-visible' : '' }, [
    h('span.save-bar__text', {
      text: count ? count + ' ' + plural(count, ['изменение', 'изменения', 'изменений']) : '',
    }),
    h('button.btn.btn_primary', {
      text: 'Сохранить',
      onclick: () => {
        const n = saveDraft();
        toast('Сохранено: ' + n + ' ' + plural(n, ['поле', 'поля', 'полей']));
      },
    }),
    h('button.btn', { text: 'Отмена', onclick: cancelDraft }),
  ]);
}

function autosize(el, max = 400) {
  el.style.height = 'auto';
  el.style.height = Math.min(el.scrollHeight, max) + 'px';
}
