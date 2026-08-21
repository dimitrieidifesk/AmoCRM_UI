// Сборка страницы: каркас, шапка, шкала этапов, перерисовка по событиям стора.
import {
  state, subscribe, emit, setUi, setStatus, toggleFavorite, resetDemo,
  saveDraft, daysInStatus, pushNote, activeTasks, overdueTasks,
} from './store.js';
import { findPipeline, findStatus, findUser, findTaskType, findChannel, lossReasons } from './data.js';
import { renderFields } from './fields.js';
import { renderFeed, renderTasks } from './feed.js';
import { renderCompose } from './compose.js';
import { renderWidgets } from './widgets.js';
import { h, icon, avatar, clear, append, fmt, menu, modal, toast, daysWord, closeLayer } from './ui.js';

const $ = (sel) => document.querySelector(sel);

const els = {
  rail: $('#rail'),
  topbar: $('#topbar'),
  fields: $('#fields'),
  stagebar: $('#stagebar'),
  tasks: $('#tasks'),
  feed: $('#feed'),
  compose: $('#compose'),
  widgets: $('#widgets'),
  lead: $('#lead'),
};

/* ---------- левый навигационный рельс ---------- */

const NAV = [
  { id: 'leads', name: 'Сделки', icon: 'dashboard--open-pipeline', active: true },
  { id: 'tasks', name: 'Задачи', icon: 'common--calendar', badge: 2 },
  { id: 'inbox', name: 'Почта', icon: 'common--mail' },
  { id: 'chats', name: 'Чаты', icon: 'common--chats', badge: 5 },
  { id: 'lists', name: 'Списки', icon: 'common--list' },
  { id: 'stats', name: 'Аналитика', icon: 'common--timeline' },
];

function renderRail() {
  clear(els.rail);
  append(els.rail, [
    h('div.rail__logo', { text: 'CRM', attrs: { title: 'Демо-CRM на дизайн-системе amoCRM' } }),
    h('nav.rail__nav', {}, NAV.map((item) =>
      h('button.rail__item', {
        class: item.active ? 'is-active' : '',
        attrs: { title: item.name },
        onclick: () => item.active
          ? toast('Вы уже здесь: карточка сделки')
          : toast('В демо собран только раздел «Сделки»'),
      }, [
        icon(item.icon),
        h('span.rail__label', { text: item.name }),
        item.badge ? h('i.rail__badge', { text: String(item.badge) }) : null,
      ]))),
    h('div.rail__bottom', {}, [
      h('button.rail__item', {
        attrs: { title: 'Настройки' },
        onclick: () => toast('Раздел настроек в демо не собран'),
      }, [icon('common--settings'), h('span.rail__label', { text: 'Настройки' })]),
      h('button.rail__avatar', {
        attrs: { title: 'Профиль' },
        onclick: (e) => menu(e.currentTarget, [
          { label: 'Денис Дмитриев', hint: 'вы' },
          '-',
          { label: 'Сбросить демо-данные', icon: 'dashboard--refresh', onClick: askReset },
        ], { width: 240 }),
      }, avatar(findUser('u1'), 30)),
    ]),
  ]);
}

/* ---------- шапка ---------- */

function renderTopbar() {
  const lead = state.lead;
  const pipeline = findPipeline(lead.pipelineId);

  clear(els.topbar);
  append(els.topbar, [
    h('button.icon-btn', {
      attrs: { title: 'Назад к списку' },
      onclick: () => toast('Список сделок в демо не собран — открыта только карточка'),
    }, icon('common--arrow-left')),

    h('div.topbar__title', {}, [
      h('div.topbar__crumbs', {}, [
        h('button.link-btn', { text: 'Сделки', onclick: () => toast('Список сделок в демо не собран') }),
        h('span.topbar__sep', { text: '/' }),
        h('span', { text: pipeline.name }),
      ]),
      h('div.topbar__name', {}, [
        h('span.topbar__id', { text: '#' + lead.id }),
        h('span.topbar__lead-name', { text: lead.name }),
      ]),
    ]),

    h('div.topbar__actions', {}, [
      h('button.icon-btn', {
        class: lead.favorite ? 'is-on' : '',
        attrs: { title: lead.favorite ? 'Убрать из избранного' : 'В избранное' },
        onclick: () => toast(toggleFavorite() ? 'Сделка в избранном' : 'Убрали из избранного'),
      }, icon(lead.favorite ? 'common--star' : 'common--star-border')),

      (() => {
        const items = notifications();
        return h('button.icon-btn', {
          attrs: { title: 'Уведомления' },
          onclick: (e) => menu(e.currentTarget, items.length ? items : [{ label: 'Новых уведомлений нет' }], {
            align: 'right', width: 320,
          }),
        }, [icon('tasks--notification-bell'), items.length ? h('i.badge-dot') : null]);
      })(),

      h('button.icon-btn.theme-btn', {
        attrs: { title: state.ui.theme === 'dark' ? 'Светлая тема' : 'Тёмная тема' },
        onclick: toggleTheme,
        text: state.ui.theme === 'dark' ? '☀' : '☾',
      }),

      h('button.btn', { onclick: () => window.print() }, [icon('common--print'), 'Печать']),

      h('button.icon-btn', {
        attrs: { title: 'Ещё' },
        onclick: (e) => menu(e.currentTarget, [
          { label: 'Сохранить изменения', icon: 'controls--select-checked', hint: 'Ctrl+S', onClick: doSave },
          { label: 'Скопировать ссылку', icon: 'common--copy', onClick: () => {
            navigator.clipboard?.writeText(location.href);
            toast('Ссылка скопирована');
          } },
          { label: 'Горячие клавиши', icon: 'common--list', onClick: showHotkeys },
          { label: 'Сбросить демо-данные', icon: 'common--settings', onClick: askReset },
          '-',
          { label: 'Удалить сделку', icon: 'common--trash', danger: true, onClick: askDelete },
        ], { align: 'right', width: 260 }),
      }, icon('controls--button-more')),
    ]),
  ]);
}

function toggleTheme() {
  const next = state.ui.theme === 'dark' ? 'light' : 'dark';
  document.documentElement.setAttribute('data-color-scheme', next);
  setUi({ theme: next }, 'header');
  toast(next === 'dark' ? 'Тёмная тема' : 'Светлая тема');
}

/* ---------- шкала этапов ---------- */

function renderStageBar() {
  const lead = state.lead;
  const pipeline = findPipeline(lead.pipelineId);
  const current = pipeline.statuses.findIndex((s) => s.id === lead.statusId);
  const status = findStatus(lead.pipelineId, lead.statusId);

  clear(els.stagebar);
  append(els.stagebar, [
    h('div.stages', {}, pipeline.statuses.filter((s) => !s.type).map((s, i) =>
      h('button.stage', {
        class: [
          s.id === lead.statusId ? 'is-current' : '',
          current > -1 && i < current ? 'is-passed' : '',
        ].filter(Boolean).join(' '),
        style: { '--stage': s.color },
        attrs: { title: 'Перевести на этап «' + s.name + '»' },
        onclick: () => pickStage(s.id),
      }, [
        h('span.stage__name', { text: s.name }),
        s.id === lead.statusId ? h('span.stage__days', { text: daysWord(daysInStatus()) }) : null,
      ]))),

    h('div.stages__final', {}, pipeline.statuses.filter((s) => s.type).map((s) =>
      h('button.stage-final', {
        class: [s.type, s.id === lead.statusId ? 'is-current' : ''].filter(Boolean).join(' '),
        onclick: () => pickStage(s.id),
      }, [
        icon(s.type === 'won' ? 'leads--win' : 'leads--loss'),
        h('span', { text: s.type === 'won' ? 'Успешно' : 'Отказ' }),
      ]))),

    status?.type === 'lost' && lead.lossReason
      ? h('div.loss-reason', {}, [icon('leads--loss'), 'Причина: ' + lead.lossReason])
      : null,
  ]);
}

function pickStage(statusId) {
  const status = findStatus(state.lead.pipelineId, statusId);
  if (status?.type === 'lost') return askLossReason(statusId);
  const prev = state.lead.statusId;
  if (prev === statusId) return;
  setStatus(statusId);
  toast('Этап: ' + status.name, {
    action: 'Отменить',
    onAction: () => {
      // Откат снимает и запись о переносе — сделка возвращается как было.
      state.lead.feed.pop();
      setStatus(prev);
      toast('Этап возвращён');
    },
  });
}

function askLossReason(statusId) {
  let picked = lossReasons[0];
  const list = h('div.choice', {}, lossReasons.map((reason, i) =>
    h('label.choice__row', {}, [
      h('input', {
        attrs: { type: 'radio', name: 'loss', checked: i === 0, class: 'radio' },
        onchange: () => { picked = reason; },
      }),
      h('span', { text: reason }),
    ])));
  const other = h('input.input', { attrs: { placeholder: 'Своя причина' }, oninput: (e) => { if (e.target.value) picked = e.target.value; } });

  modal({
    title: 'Причина отказа',
    body: [list, other],
    submitText: 'Закрыть сделку',
    onSubmit: () => {
      setStatus(statusId, picked);
      toast('Сделка закрыта: ' + picked);
    },
  });
}

/* ---------- действия над сделкой ---------- */

function doSave() {
  if (!state.draft.size) return toast('Несохранённых изменений нет');
  const n = saveDraft();
  toast('Сохранено полей: ' + n);
}

function showHotkeys() {
  const keys = [
    ['N', 'примечание'],
    ['T', 'задача'],
    ['/', 'поиск по ленте'],
    ['Ctrl + Enter', 'отправить из панели ввода'],
    ['Ctrl + S', 'сохранить правки полей'],
    ['Esc', 'закрыть список или модалку'],
    ['Двойной клик по разделителю', 'вернуть ширину панели'],
  ];
  modal({
    title: 'Горячие клавиши',
    body: h('div.hotkeys', {}, keys.map(([key, what]) => h('div.hotkeys__row', {}, [
      h('kbd.hotkeys__key', { text: key }),
      h('span', { text: what }),
    ]))),
    submitText: 'Понятно',
    cancelText: 'Закрыть',
  });
}

function askReset() {
  modal({
    title: 'Сбросить демо-данные?',
    body: h('p.modal__lead', { text: 'Карточка вернётся к исходному состоянию: поля, лента, задачи и файлы.' }),
    submitText: 'Сбросить',
    onSubmit: () => { resetDemo(); toast('Демо-данные восстановлены'); },
  });
}

function askDelete() {
  modal({
    title: 'Удалить сделку?',
    body: h('p.modal__lead', { text: 'Сделка «' + state.lead.name + '» будет удалена вместе с лентой и задачами.' }),
    submitText: 'Удалить',
    onSubmit: () => { setUi({ deleted: true }, 'all'); },
  });
}

// Экран удаления кладётся поверх карточки, сама разметка остаётся на месте —
// поэтому «Восстановить» возвращает страницу без перезагрузки.
function renderDeleted() {
  els.lead.classList.add('is-deleted');
  if (els.lead.querySelector('.deleted')) return;
  els.lead.append(h('div.deleted', {}, [
    icon('common--trash', 'deleted__icon'),
    h('h2', { text: 'Сделка удалена' }),
    h('p', { text: 'В демо удаление обратимо — карточку можно вернуть.' }),
    h('button.btn.btn_primary', {
      text: 'Восстановить сделку',
      onclick: () => { setUi({ deleted: false }, 'all'); toast('Сделка восстановлена'); },
    }),
  ]));
}

/* ---------- изменение ширины колонки полей ---------- */

function initResizer() {
  const resizer = $('#resizer');
  let startX = 0;
  let startWidth = 0;

  const move = (e) => {
    const width = Math.min(560, Math.max(280, startWidth + (e.clientX - startX)));
    document.documentElement.style.setProperty('--fields-width', width + 'px');
  };
  const up = () => {
    document.removeEventListener('mousemove', move);
    document.removeEventListener('mouseup', up);
    document.body.classList.remove('is-resizing');
    const width = parseInt(getComputedStyle(document.documentElement).getPropertyValue('--fields-width'), 10);
    setUi({ fieldsWidth: width }, 'header');
  };

  resizer.addEventListener('mousedown', (e) => {
    startX = e.clientX;
    startWidth = els.fields.getBoundingClientRect().width;
    document.body.classList.add('is-resizing');
    document.addEventListener('mousemove', move);
    document.addEventListener('mouseup', up);
    e.preventDefault();
  });
  resizer.addEventListener('dblclick', () => {
    document.documentElement.style.setProperty('--fields-width', '340px');
    setUi({ fieldsWidth: 340 }, 'header');
  });
}

/* ---------- горячие клавиши ---------- */

function initHotkeys() {
  document.addEventListener('keydown', (e) => {
    const typing = /^(INPUT|TEXTAREA)$/.test(document.activeElement?.tagName);
    if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 's') {
      e.preventDefault();
      doSave();
      return;
    }
    if (e.key === 'Escape') closeLayer();
    if (typing) return;
    if (e.key === '/') {
      e.preventDefault();
      $('.feed-search__input')?.focus();
    }
    if (e.key.toLowerCase() === 'n') {
      e.preventDefault();
      document.dispatchEvent(new CustomEvent('compose:open', { detail: { tab: 'note' } }));
    }
    if (e.key.toLowerCase() === 't') {
      e.preventDefault();
      document.dispatchEvent(new CustomEvent('compose:open', { detail: { tab: 'task' } }));
    }
  });
}

/* ---------- звонок ---------- */

// Уведомления собираются из состояния сделки, а не выдуманы: просроченные
// задачи и последние входящие события.
function notifications() {
  const items = [];
  overdueTasks().forEach((t) => items.push({
    label: findTaskType(t.typeId).name + ': ' + t.text,
    hint: 'просрочена ' + fmt.relative(t.due),
    icon: 'tasks--notification-bell',
    onClick: () => document.dispatchEvent(new CustomEvent('ui:changed', { detail: ['tasks'] })),
  }));

  const lastIn = [...state.lead.feed]
    .filter((n) => n.direction === 'in')
    .sort((a, b) => new Date(b.at) - new Date(a.at))[0];
  if (lastIn) {
    items.push({
      label: lastIn.type === 'chat'
        ? findChannel(lastIn.channel).name + ': ' + lastIn.text
        : lastIn.type === 'mail' ? 'Письмо: ' + lastIn.subject : 'Входящий звонок ' + lastIn.phone,
      hint: fmt.relative(lastIn.at),
      icon: lastIn.type === 'chat' ? findChannel(lastIn.channel).icon
        : lastIn.type === 'mail' ? 'common--mail' : 'notes--feed-phone',
    });
  }
  return items;
}

function initCalls() {
  document.addEventListener('call:start', (e) => {
    const phone = e.detail?.phone;
    if (!phone) return toast('У контакта нет телефона');
    const t = toast('Звоним ' + phone + '…', { timeout: 2600 });
    setTimeout(() => {
      t.remove();
      // Каждый пятый звонок в демо остаётся без ответа — чтобы в ленте был и
      // такой вариант события, как в feed-note-call.
      const answered = Math.random() > 0.2;
      const duration = answered ? 40 + Math.floor(Math.random() * 200) : 0;
      pushNote({
        type: 'call', direction: 'out', phone, duration,
        status: answered ? 'answered' : 'missed',
        text: answered ? 'Разговор ' + fmt.duration(duration) + '.' : '',
      });
      emit('feed', 'widgets', 'header');
      toast(answered ? 'Звонок записан в ленту' : 'Не дозвонились — событие в ленте');
    }, 2400);
  });
}

/* ---------- перерисовка ---------- */

function render(areas = new Set(['all'])) {
  const need = (a) => areas.has('all') || areas.has(a);

  if (state.ui.deleted) {
    renderTopbar();
    renderDeleted();
    return;
  }
  els.lead.classList.remove('is-deleted');
  els.lead.querySelector('.deleted')?.remove();

  if (need('header')) { renderTopbar(); renderStageBar(); }
  if (need('fields')) renderFields(els.fields);
  if (need('feed')) { renderFeed(els.feed); renderStageBar(); }
  if (need('tasks') || need('feed')) renderTasks(els.tasks);
  if (need('widgets')) renderWidgets(els.widgets);
}

function restoreLayout() {
  const els2 = document.documentElement;
  els2.setAttribute('data-color-scheme', state.ui.theme);
  els2.style.setProperty('--fields-width', (state.ui.fieldsWidth || 340) + 'px');
}

function boot() {
  restoreLayout();
  renderRail();
  renderCompose(els.compose);
  initResizer();
  initHotkeys();
  initCalls();

  document.addEventListener('lead:delete', askDelete);
  document.addEventListener('stage:pick', (e) => pickStage(e.detail.statusId));
  document.addEventListener('ui:changed', (e) => render(new Set(e.detail || ['all'])));

  subscribe((areas) => render(areas));
  render();
  document.body.classList.add('is-ready');
}

boot();
