// Центральная колонка: активные задачи и лента событий.
//
// Состав события повторяет feed-note / feed-note-call / feed-note-task из
// дампов: иконка с направлением, шапка «дата · автор · кому», тело и
// контекстные действия «Изменить / Удалить» по наведению. Хвост ленты
// подгружается кнопкой «Загрузить еще», как .notes-wrapper__load-more.
import {
  state, setUi, completeTask, dropTask, rescheduleTask, editNote, deleteNote,
  restoreNote, showMoreFeed, activeTasks, emit,
} from './store.js';
import { findUser, findStatus, findTaskType, findChannel } from './data.js';
import {
  h, icon, avatar, clear, append, fmt, modal, menu, toast, nextTick, plural,
  toDateInput, toTimeInput, fromInputs,
} from './ui.js';

const FILTERS = [
  { id: 'all', name: 'Все' },
  { id: 'note', name: 'Примечания' },
  { id: 'call', name: 'Звонки' },
  { id: 'chat', name: 'Сообщения' },
  { id: 'mail', name: 'Письма' },
  { id: 'task', name: 'Задачи' },
  { id: 'system', name: 'Системные' },
];

const SYSTEM = ['lead_created', 'field_changed', 'status_changed', 'pipeline_changed', 'tag_event', 'robot'];
const EDITABLE = ['note', 'voice'];
const DELETABLE = ['note', 'voice', 'call', 'mail', 'chat', 'file', 'task_added', 'task_result'];

let loadingMore = false;

export function renderFeed(root) {
  const scroller = root.querySelector('.feed__scroll');
  const keepBottom = !scroller || scroller.scrollHeight - scroller.scrollTop - scroller.clientHeight < 120;
  const prevTop = scroller?.scrollTop ?? 0;
  const prevHeight = scroller?.scrollHeight ?? 0;

  clear(root);
  append(root, [
    feedToolbar(),
    h('div.feed__scroll.scroll', {}, h('div.feed__inner', {}, feedItems())),
  ]);

  const next = root.querySelector('.feed__scroll');
  // После «Загрузить еще» остаёмся на том же событии, а не прыгаем вверх.
  next.scrollTop = keepBottom ? next.scrollHeight : prevTop + (next.scrollHeight - prevHeight);
}

function feedToolbar() {
  const search = h('input.input.feed-search__input', {
    attrs: { placeholder: 'Поиск по ленте', value: state.ui.feedQuery, type: 'search' },
    oninput: (e) => {
      state.ui.feedQuery = e.target.value;
      document.dispatchEvent(new CustomEvent('ui:changed', { detail: ['feed'] }));
      nextTick(() => {
        const el = document.querySelector('.feed-search__input');
        el.focus();
        el.setSelectionRange(el.value.length, el.value.length);
      });
    },
  });

  // Порядок важен: поиск и счётчик задач образуют первую строку сетки,
  // фильтры растягиваются на всю ширину во второй.
  return h('div.feed__toolbar', {}, [
    h('div.feed-search', {}, [icon('common--filter-search', 'feed-search__icon'), search]),
    tasksButton(),
    h('div.feed-filters', {}, FILTERS.map((f) =>
      h('button.feed-filters__item', {
        class: state.ui.feedFilter === f.id ? 'is-active' : '',
        text: f.name,
        onclick: () => setUi({ feedFilter: f.id }, 'feed'),
      }))),
  ]);
}

function tasksButton() {
  const active = activeTasks();
  const overdue = active.filter((t) => new Date(t.due) < Date.now()).length;
  return h('button.feed__tasks-btn', {
    class: overdue ? 'is-overdue' : '',
    onclick: (e) => tasksMenu(e.currentTarget),
    attrs: { title: 'Активные задачи' },
  }, [
    icon('tasks--clock'),
    h('span', { text: active.length ? String(active.length) : 'нет задач' }),
  ]);
}

function tasksMenu(anchor) {
  const active = activeTasks();
  const add = {
    label: 'Поставить задачу',
    icon: 'tasks--clock-add',
    onClick: () => document.dispatchEvent(new CustomEvent('compose:open', { detail: { tab: 'task' } })),
  };
  if (!active.length) return menu(anchor, [add], { align: 'right', width: 240 });

  menu(anchor, [
    ...active.map((t) => ({
      label: findTaskType(t.typeId).name + ': ' + t.text,
      hint: fmt.dateTime(t.due),
      icon: findTaskType(t.typeId).icon,
      onClick: () => completeDialog(t),
    })),
    '-',
    add,
  ], { align: 'right', width: 340 });
}

/* ---------- активные задачи ---------- */

export function renderTasks(root) {
  clear(root);
  const active = activeTasks();
  root.classList.toggle('is-empty', !active.length);
  if (!active.length) return;

  append(root, active.map((task) => {
    const overdue = new Date(task.due) < Date.now();
    const today = fmt.dayLabel(task.due) === 'Сегодня';
    const type = findTaskType(task.typeId);
    const author = findUser(task.author)?.short || 'Робот';
    const responsible = findUser(task.responsible);

    return h('div.task-row', {
      class: overdue ? 'task-row_overdue' : today ? 'task-row_today' : '',
    }, [
      h('div.task-row__icon', {}, icon(type.icon)),
      h('div.task-row__main', {}, [
        h('div.task-row__text', {}, [h('b.task-row__type', { text: type.name + ': ' }), task.text]),
        h('div.task-row__meta', {}, [
          h('span.task-row__due', { text: fmt.dayLabel(task.due) + ', ' + fmt.time(task.due) }),
          h('span.task-row__rel', { text: fmt.relative(task.due) }),
          h('span.task-row__who', {}, [
            'от ' + author + ' для ',
            avatar(responsible, 18),
            responsible?.short || '',
          ]),
        ]),
      ]),
      h('button.btn.btn_sm.btn_primary', { text: 'Выполнить', onclick: () => completeDialog(task) }),
      h('button.icon-btn.icon-btn_sm', {
        attrs: { title: 'Перенести' },
        onclick: (e) => rescheduleMenu(e.currentTarget, task),
      }, icon('tasks--clock')),
      h('button.icon-btn.icon-btn_sm', {
        attrs: { title: 'Удалить задачу' },
        onclick: () => {
          const removed = dropTask(task.id);
          toast('Задача удалена', {
            action: 'Вернуть',
            onAction: () => { state.lead.tasks.push(removed); emit('tasks', 'widgets'); },
          });
        },
      }, icon('common--trash')),
    ]);
  }));
}

function rescheduleMenu(anchor, task) {
  const presets = [
    ['Через час', 3600e3],
    ['Завтра в 10:00', null],
    ['Через неделю', 7 * 86400e3],
  ];
  menu(anchor, [
    ...presets.map(([label, ms]) => ({
      label,
      onClick: () => {
        const due = ms
          ? new Date(Date.now() + ms).toISOString()
          : fromInputs(toDateInput(Date.now() + 86400e3), '10:00');
        rescheduleTask(task.id, due);
        toast('Задача перенесена на ' + fmt.dateTime(due));
      },
    })),
    '-',
    { label: 'Выбрать дату…', icon: 'card-calendar', onClick: () => rescheduleDialog(task) },
  ], { align: 'right', width: 220 });
}

function rescheduleDialog(task) {
  const date = h('input.input', { attrs: { type: 'date' } });
  const time = h('input.input', { attrs: { type: 'time' } });
  date.value = toDateInput(task.due);
  time.value = toTimeInput(task.due);
  modal({
    title: 'Перенести задачу',
    body: [h('p.modal__lead', { text: task.text }), h('div.modal__row', {}, [date, time])],
    submitText: 'Перенести',
    onSubmit: () => {
      const due = fromInputs(date.value, time.value);
      rescheduleTask(task.id, due);
      toast('Задача перенесена на ' + fmt.dateTime(due));
    },
  });
}

function completeDialog(task) {
  const input = h('textarea.input.input_area', { attrs: { rows: 3, placeholder: 'Что сделано?' } });
  modal({
    title: 'Результат задачи',
    body: [
      h('p.modal__lead', { text: findTaskType(task.typeId).name + ': ' + task.text }),
      input,
      h('div.modal__hint', { text: 'Результат уйдёт в ленту событием «Задача завершена».' }),
    ],
    submitText: 'Завершить',
    onSubmit: () => {
      completeTask(task.id, input.value.trim() || 'Задача выполнена');
      toast('Задача завершена');
    },
  });
}

/* ---------- лента ---------- */

function matches(note) {
  const f = state.ui.feedFilter;
  const q = state.ui.feedQuery.trim().toLowerCase();
  if (q) {
    const hay = [note.text, note.result, note.taskText, note.subject, note.field, note.value, note.phone, note.file?.name]
      .filter(Boolean).join(' ').toLowerCase();
    if (!hay.includes(q)) return false;
  }
  if (f === 'all') return true;
  if (f === 'system') return SYSTEM.includes(note.type);
  if (f === 'task') return note.type === 'task_added' || note.type === 'task_result';
  if (f === 'note') return note.type === 'note' || note.type === 'voice';
  return note.type === f;
}

function feedItems() {
  const all = [...state.lead.feed].sort((a, b) => new Date(a.at) - new Date(b.at)).filter(matches);
  if (!all.length) {
    return h('div.empty.empty_feed', {
      text: state.ui.feedQuery ? 'По запросу ничего не нашлось' : 'В этом фильтре событий нет',
    });
  }

  const shown = all.slice(-state.ui.feedLimit);
  const hidden = all.length - shown.length;
  const out = [];

  if (loadingMore) out.push(skeletonBlock());
  else if (hidden) {
    out.push(h('div.feed-more', {}, h('button.feed-more__btn', {
      text: 'Загрузить еще · ' + hidden + ' ' + plural(hidden, ['событие', 'события', 'событий']),
      onclick: () => {
        loadingMore = true;
        document.dispatchEvent(new CustomEvent('ui:changed', { detail: ['feed'] }));
        setTimeout(() => { loadingMore = false; showMoreFeed(); }, 320);
      },
    })));
  }

  let lastDay = null;
  shown.forEach((note) => {
    const day = fmt.dayLabel(note.at);
    if (day !== lastDay) {
      out.push(h('div.feed-day', {}, h('span.feed-day__label', { text: day })));
      lastDay = day;
    }
    out.push(noteEl(note));
  });
  return out;
}

// Заглушка загрузки — как notifications__animation__loader в блоке уведомлений.
function skeletonBlock() {
  return h('div.skeletons', {}, [1, 2, 3].map(() =>
    h('div.skeleton-note', {}, [
      h('div.skeleton__avatar'),
      h('div.skeleton__lines', {}, [
        h('span.skeleton__line', { style: { width: '45%' } }),
        h('span.skeleton__line', { style: { width: '75%' } }),
      ]),
    ])));
}

function noteEl(note) {
  const author = findUser(note.author);
  const who = author?.short || state.lead.contact.name;

  const builders = {
    note: () => card(note, who, 'common--edit-pencil', 'Примечание', [
      h('div.note__text', { text: note.text }),
      note.editedAt ? h('div.note__edited', { text: 'изменено ' + fmt.relative(note.editedAt) }) : null,
    ]),
    voice: () => card(note, who, 'common--chat-bubble', 'Голосовое сообщение', [
      player(note.duration || 0, ''),
      note.text ? h('div.note__text', { text: note.text }) : null,
    ]),
    call: () => callCard(note, who),
    mail: () => mailCard(note, who),
    chat: () => chatCard(note),
    file: () => card(note, who, 'common--attachment', 'Файл', fileBody(note)),
    task_added: () => card(note, who, 'tasks--clock-add', 'Задача поставлена', [
      h('div.note__text', {}, [
        h('b.note__task-type', { text: findTaskType(note.typeId).name + ': ' }),
        note.taskText,
      ]),
      h('div.note__muted', {
        text: 'до ' + fmt.dateTime(note.due) + ', для ' + (findUser(note.responsible)?.short || '—'),
      }),
    ]),
    task_result: () => card(note, who, 'controls--select-checked', 'Задача завершена', [
      h('div.note__text', {}, [
        h('b.note__task-type', { text: (note.typeName || findTaskType(note.typeId).name) + ': ' }),
        note.taskText,
      ]),
      h('div.note__result', { text: note.result }),
    ]),
    robot: () => card(note, 'Робот', 'common--settings', 'Digital Pipeline', h('div.note__text', { text: note.text })),
  };

  return (builders[note.type] || (() => systemEl(note, who)))();
}

function card(note, who, iconName, caption, content, opts = {}) {
  return h('div.note', { class: opts.class || '', dataset: { noteType: note.type } }, [
    h('div.note__icon', {}, [
      icon(iconName),
      note.direction
        ? h('i.note__direction', {
            class: 'note__direction_' + note.direction,
            attrs: { title: note.direction === 'in' ? 'Входящее' : 'Исходящее' },
          }, icon('common--arrow-left'))
        : null,
    ]),
    h('div.note__box', {}, [
      h('div.note__head', {}, [
        h('b.note__caption', { text: caption }),
        h('span.note__author', { text: who }),
        h('time.note__time', { text: fmt.time(note.at), attrs: { title: fmt.dateTime(note.at) } }),
      ]),
      h('div.note__body', {}, content),
      noteContext(note),
    ]),
  ]);
}

/** Контекстные действия события — .feed-note__context из дампа. */
function noteContext(note) {
  const items = [];
  if (EDITABLE.includes(note.type)) {
    items.push(h('button.note__context-item', { onclick: () => editDialog(note) },
      [icon('common--edit-pencil'), 'Изменить']));
  }
  if (DELETABLE.includes(note.type)) {
    items.push(h('button.note__context-item.note__context-item_danger', {
      onclick: () => {
        const removed = deleteNote(note.id);
        toast('Событие удалено', { action: 'Вернуть', onAction: () => restoreNote(removed) });
      },
    }, [icon('common--trash'), 'Удалить']));
  }
  return items.length ? h('div.note__context', {}, items) : null;
}

function editDialog(note) {
  const input = h('textarea.input.input_area', { attrs: { rows: 4 } });
  input.value = note.text || '';
  modal({
    title: 'Изменить событие',
    body: input,
    onSubmit: () => {
      editNote(note.id, { text: input.value.trim() });
      toast('Событие изменено');
    },
  });
}

function fileBody(note) {
  return h('button.file-chip', {
    attrs: { title: 'В демо файл не хранится' },
    onclick: () => toast('В демо сохраняются только имя и размер файла'),
  }, [
    icon('common--attachment'),
    h('span.file-chip__name', { text: note.file.name }),
    h('span.file-chip__size', { text: fmt.size(note.file.size) }),
  ]);
}

/** Плеер: та же связка «кнопка · дорожка · время», что у js-call-play. */
function player(total, label) {
  const fill = h('i.player__fill');
  const time = h('span.player__time', { text: fmt.duration(total) });
  const playBtn = h('button.player__play', { attrs: { title: 'Прослушать' } }, icon('analytics--play'));
  let timer = null;
  let played = 0;

  const stop = () => {
    clearInterval(timer);
    timer = null;
    clear(playBtn).append(icon('analytics--play'));
  };

  playBtn.addEventListener('click', () => {
    if (timer) return stop();
    if (!total) return toast('Записи нет');
    clear(playBtn).append(icon('analytics--pause'));
    timer = setInterval(() => {
      played += 0.25;
      if (played >= total) {
        played = 0;
        fill.style.width = '0%';
        time.textContent = fmt.duration(total);
        return stop();
      }
      fill.style.width = (played / total) * 100 + '%';
      time.textContent = fmt.duration(played);
    }, 250);
  });

  return h('div.player', {}, [
    playBtn,
    h('div.player__track', {}, fill),
    time,
    label ? h('span.player__label', { text: label }) : null,
  ]);
}

function callCard(note, who) {
  const dirIn = note.direction === 'in';
  const missed = note.status === 'missed';

  return card(note, who, 'notes--feed-phone', (dirIn ? 'Входящий' : 'Исходящий') + ' звонок', [
    h('div.call__line', {}, [
      h('span.call__meta', { text: (dirIn ? 'от: ' : 'кому: ') + note.phone }),
      missed
        ? h('span.call__status', { text: 'Не дозвонился · пропущенный вызов' })
        : h('span.call__duration', { text: 'длительность ' + fmt.duration(note.duration || 0) }),
    ]),
    missed ? null : player(note.duration || 0, ''),
    missed ? null : h('div.note__links', {}, [
      h('button.link-btn', { text: 'Скачать', onclick: () => toast('Записи в демо не хранятся') }),
      h('button.link-btn', { text: 'Расшифровка', onclick: () => toast('Расшифровка — работа интеграции, в демо её нет') }),
    ]),
    note.text ? h('div.note__text', { text: note.text }) : null,
    missed
      ? h('button.btn.btn_sm', {
          text: 'Перезвонить',
          onclick: () => document.dispatchEvent(new CustomEvent('call:start', { detail: { phone: note.phone } })),
        })
      : null,
  ], { class: missed ? 'note_missed' : '' });
}

function mailCard(note, who) {
  const dirIn = note.direction === 'in';
  return card(note, who, 'common--mail', dirIn ? 'Входящее письмо' : 'Исходящее письмо', [
    h('div.mail__subject', { text: note.subject || '(без темы)' }),
    h('div.mail__to', { text: (dirIn ? 'от: ' : 'кому: ') + (note.to || '') }),
    h('div.note__text', { text: note.text }),
    h('div.note__links', {}, h('button.link-btn', {
      text: 'Ответить',
      onclick: () => document.dispatchEvent(new CustomEvent('compose:open', {
        detail: {
          tab: 'mail',
          to: note.to,
          subject: /^Re:/i.test(note.subject || '') ? note.subject : 'Re: ' + (note.subject || ''),
        },
      })),
    })),
  ]);
}

function chatCard(note) {
  const channel = findChannel(note.channel);
  const out = note.direction === 'out';
  const who = out ? (findUser(note.author)?.short || 'Мы') : state.lead.contact.name;
  return h('div.chat-note', { class: out ? 'chat-note_out' : '', dataset: { noteType: 'chat' } }, [
    avatar(out ? findUser(note.author) : state.lead.contact, 26),
    h('div.chat-note__bubble', {}, [
      h('div.chat-note__head', {}, [
        h('span.chat-note__channel', { style: { color: channel.color } }, [icon(channel.icon), channel.name]),
        h('span.note__author', { text: who }),
        h('time.note__time', { text: fmt.time(note.at), attrs: { title: fmt.dateTime(note.at) } }),
      ]),
      h('div.chat-note__text', { text: note.text }),
      noteContext(note),
    ]),
  ]);
}

function systemEl(note, who) {
  const lead = state.lead;
  let text;
  if (note.type === 'lead_created') text = note.text || 'Сделка создана';
  else if (note.type === 'field_changed') text = 'Для поля «' + note.field + '» установлено значение «' + note.value + '»';
  else if (note.type === 'tag_event') {
    const parts = [];
    if (note.added?.length) parts.push('добавлен тег «' + note.added.join(', ') + '»');
    if (note.removed?.length) parts.push('удалён тег «' + note.removed.join(', ') + '»');
    text = parts.join(', ');
  } else if (note.type === 'pipeline_changed') text = 'Сделка перенесена в воронку «' + note.pipeline + '»';
  else if (note.type === 'status_changed') {
    const from = findStatus(lead.pipelineId, note.from)?.name;
    const to = findStatus(lead.pipelineId, note.to)?.name || note.to;
    text = 'Этап: ' + (from ? from + ' → ' : '') + to + (note.lossReason ? ' (причина: ' + note.lossReason + ')' : '');
  } else text = note.text || note.type;

  return h('div.sys-note', { dataset: { noteType: note.type } }, [
    h('time.sys-note__time', { text: fmt.time(note.at), attrs: { title: fmt.dateTime(note.at) } }),
    h('span.sys-note__author', { text: who }),
    h('span.sys-note__text', { text }),
  ]);
}
