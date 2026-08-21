// Нижняя панель ввода. Набор вкладок — как у переключателя ленты в amoCRM
// (blocks/lead-feed: Чат · E-mail · Примечание · Задача · Запись).
//
// Панель живёт отдельно от перерисовок ленты: иначе набранный текст терялся бы
// на каждом событии стора.
import { state, pushNote, addTask, addFile, emit, contactValue } from './store.js';
import { users, taskTypes, chatChannels, findUser, findTaskType } from './data.js';
import {
  h, icon, avatar, clear, append, fmt, menu, toast,
  toDateInput, toTimeInput, fromInputs, nextTick,
} from './ui.js';

const TABS = [
  { id: 'chat', name: 'Чат', icon: 'common--chat-bubble' },
  { id: 'mail', name: 'E-mail', icon: 'common--mail' },
  { id: 'note', name: 'Примечание', icon: 'common--edit-pencil' },
  { id: 'task', name: 'Задача', icon: 'tasks--clock-add' },
  { id: 'voice', name: 'Запись', icon: 'common--chats' },
];

const draft = {
  tab: 'note',
  note: '',
  task: { text: '', typeId: 't-call', date: null, time: '12:00', responsible: 'u1' },
  mail: { to: '', subject: '', text: '' },
  chat: { channel: 'wa', text: '' },
};

let root = null;
let recorder = null; // { startedAt, timer }

export function renderCompose(el) {
  root = el;
  draw();
  document.addEventListener('compose:open', (e) => {
    const { tab, to, subject, channel } = e.detail || {};
    if (tab) draft.tab = tab;
    if (to) draft.mail.to = to;
    if (subject) draft.mail.subject = subject;
    if (channel) draft.chat.channel = channel;
    draw();
    root.querySelector('textarea, input:not([type=hidden])')?.focus();
  });
}

function draw() {
  clear(root);
  append(root, [
    h('div.compose__tabs', {}, TABS.map((t) =>
      h('button.compose__tab', {
        class: draft.tab === t.id ? 'is-active' : '',
        onclick: () => { stopRecording(false); draft.tab = t.id; draw(); },
      }, [icon(t.icon), h('span', { text: t.name })]))),
    h('div.compose__body', {}, bodyFor(draft.tab)),
  ]);
}

function bodyFor(tab) {
  if (tab === 'task') return taskBody();
  if (tab === 'mail') return mailBody();
  if (tab === 'chat') return chatBody();
  if (tab === 'voice') return voiceBody();
  return noteBody();
}

function textarea(value, onInput, placeholder, onSend) {
  const ta = h('textarea.compose__text', {
    attrs: { placeholder, rows: 1 },
    oninput: (e) => { onInput(e.target.value); autosize(e.target); },
    onkeydown: (e) => {
      if (e.key === 'Enter' && (e.ctrlKey || e.metaKey)) { e.preventDefault(); onSend(); }
    },
  });
  ta.value = value;
  nextTick(() => autosize(ta));
  return ta;
}

function autosize(el) {
  el.style.height = 'auto';
  el.style.height = Math.min(el.scrollHeight, 200) + 'px';
}

function sendRow(children, sendLabel, onSend, hint = 'Ctrl + Enter — отправить') {
  return h('div.compose__actions', {}, [
    h('div.compose__actions-left', {}, children),
    h('span.compose__hint', { text: hint }),
    h('button.btn.btn_primary', { text: sendLabel, onclick: onSend }),
  ]);
}

/* ---------- примечание ---------- */

function noteBody() {
  const send = () => {
    const text = draft.note.trim();
    if (!text) return toast('Пустое примечание не отправляется');
    pushNote({ type: 'note', text });
    draft.note = '';
    emit('feed', 'widgets');
    draw();
    toast('Примечание добавлено');
  };

  const fileInput = h('input', {
    attrs: { type: 'file', multiple: true, hidden: true },
    onchange: (e) => {
      const list = [...e.target.files];
      list.forEach((f) => addFile({ name: f.name, size: f.size }));
      if (list.length) toast('Файл прикреплён к сделке');
    },
  });

  return [
    textarea(draft.note, (v) => { draft.note = v; }, 'Примечание к сделке…', send),
    sendRow([
      h('button.icon-btn', { attrs: { title: 'Прикрепить файл' }, onclick: () => fileInput.click() }, icon('notes--feed-attach')),
      fileInput,
      h('button.icon-btn', {
        attrs: { title: 'Подставить шаблон' },
        onclick: (e) => menu(e.currentTarget, [
          'Клиент просил перезвонить позже',
          'Отправили КП, ждём обратной связи',
          'Согласование затянулось, напомнить через неделю',
        ].map((t) => ({ label: t, onClick: () => { draft.note = t; draw(); } })), { width: 320 }),
      }, icon('common--list')),
    ], 'Добавить', send),
  ];
}

/* ---------- задача ---------- */

function taskBody() {
  const t = draft.task;
  if (!t.date) t.date = toDateInput(Date.now() + 86400e3);

  function save() {
    if (!t.text.trim()) return toast('Опишите задачу');
    const due = fromInputs(t.date, t.time);
    addTask({ text: t.text.trim(), typeId: t.typeId, due, responsible: t.responsible });
    t.text = '';
    draw();
    toast(findTaskType(t.typeId).name + ' — задача на ' + fmt.dateTime(due));
  }

  const type = findTaskType(t.typeId);
  const user = findUser(t.responsible);

  return [
    textarea(t.text, (v) => { t.text = v; }, 'Что нужно сделать?', save),
    h('div.compose__row', {}, [
      h('button.select-btn', {
        onclick: (e) => menu(e.currentTarget, taskTypes.map((x) => ({
          label: x.name, icon: x.icon, checked: x.id === t.typeId,
          onClick: () => { t.typeId = x.id; draw(); },
        })), { width: 240 }),
      }, [icon(type.icon), h('span', { text: type.name }), icon('common--arrow-down', 'select-btn__caret')]),

      dateInput(t),
      timeInput(t),
      quickDue(t),

      h('button.select-btn', {
        onclick: (e) => menu(e.currentTarget, users.filter((u) => u.id !== 'bot').map((u) => ({
          label: u.name, checked: u.id === t.responsible,
          onClick: () => { t.responsible = u.id; draw(); },
        })), { width: 240 }),
      }, [avatar(user, 20), h('span', { text: user.short }), icon('common--arrow-down', 'select-btn__caret')]),
    ]),
    sendRow([], 'Поставить задачу', save),
  ];
}

function dateInput(t) {
  const input = h('input.input.input_inline', {
    attrs: { type: 'date' },
    onchange: (e) => { t.date = e.target.value; },
  });
  input.value = t.date;
  return input;
}

function timeInput(t) {
  const input = h('input.input.input_inline.input_time', {
    attrs: { type: 'time' },
    onchange: (e) => { t.time = e.target.value; },
  });
  input.value = t.time;
  return input;
}

function quickDue(t) {
  const presets = [
    { name: 'Сегодня', ms: 0 },
    { name: 'Завтра', ms: 86400e3 },
    { name: 'Через неделю', ms: 7 * 86400e3 },
  ];
  return h('div.quick-due', {}, presets.map((p) =>
    h('button.chip-btn.chip-btn_sm', {
      text: p.name,
      onclick: () => {
        t.date = toDateInput(Date.now() + p.ms);
        t.time = p.ms === 0 ? toTimeInput(Date.now() + 3600e3) : '10:00';
        draw();
      },
    })));
}

/* ---------- письмо ---------- */

function mailBody() {
  const m = draft.mail;
  if (!m.to) m.to = contactValue('email') || '';

  const send = () => {
    if (!m.to.trim()) return toast('Укажите адресата');
    if (!m.text.trim()) return toast('Письмо пустое');
    pushNote({ type: 'mail', direction: 'out', to: m.to.trim(), subject: m.subject.trim(), text: m.text.trim() });
    m.subject = ''; m.text = '';
    emit('feed', 'widgets');
    draw();
    toast('Письмо отправлено (демо — наружу ничего не уходит)');
  };

  const to = h('input.input.input_inline', { attrs: { placeholder: 'Кому', type: 'email' }, oninput: (e) => { m.to = e.target.value; } });
  to.value = m.to;
  const subject = h('input.input.input_inline.input_grow', { attrs: { placeholder: 'Тема' }, oninput: (e) => { m.subject = e.target.value; } });
  subject.value = m.subject;

  return [
    h('div.compose__row', {}, [
      h('span.compose__label', { text: 'Кому' }), to,
      h('span.compose__label', { text: 'Тема' }), subject,
    ]),
    textarea(m.text, (v) => { m.text = v; }, 'Текст письма…', send),
    sendRow([], 'Отправить', send),
  ];
}

/* ---------- чат ---------- */

function chatBody() {
  const c = draft.chat;
  const send = () => {
    if (!c.text.trim()) return toast('Сообщение пустое');
    pushNote({ type: 'chat', direction: 'out', channel: c.channel, text: c.text.trim() });
    c.text = '';
    emit('feed', 'widgets');
    draw();
  };

  return [
    h('div.compose__row', {}, chatChannels.map((ch) =>
      h('button.channel-btn', {
        class: c.channel === ch.id ? 'is-active' : '',
        style: { '--channel': ch.color },
        onclick: () => { c.channel = ch.id; draw(); },
      }, [icon(ch.icon), h('span', { text: ch.name })]))),
    textarea(c.text, (v) => { c.text = v; }, 'Сообщение клиенту…', send),
    sendRow([
      h('span.compose__to', {}, [avatar(state.lead.contact, 20), state.lead.contact.name]),
      c.channel === 'sms'
        ? h('span.compose__counter', { text: Math.max(0, 160 - c.text.length) + ' символов' })
        : null,
    ], 'Отправить', send),
  ];
}

/* ---------- запись ---------- */

function voiceBody() {
  const timerEl = h('span.voice__timer', { text: '0:00' });
  const wave = h('div.voice__wave', {}, Array.from({ length: 28 }, (_, i) =>
    h('i.voice__bar', { style: { animationDelay: (i % 7) * 90 + 'ms' } })));

  const startBtn = h('button.btn.btn_primary', {}, [icon('common--chats'), 'Начать запись']);
  const stopBtn = h('button.btn.btn_primary', {}, [icon('common--check'), 'Отправить']);
  const cancelBtn = h('button.btn', { text: 'Отменить' });

  const box = h('div.voice', { class: recorder ? 'is-recording' : '' }, [
    h('div.voice__row', {}, [
      recorder ? stopBtn : startBtn,
      wave,
      timerEl,
      recorder ? cancelBtn : null,
    ]),
    h('div.compose__hint', {
      text: recorder
        ? 'Идёт запись. «Отправить» положит голосовое в ленту.'
        : 'Микрофон в демо не используется — записывается только длительность.',
    }),
  ]);

  startBtn.addEventListener('click', () => {
    recorder = { startedAt: Date.now(), timer: null };
    draw();
    const el = root.querySelector('.voice__timer');
    recorder.timer = setInterval(() => {
      el.textContent = fmt.duration((Date.now() - recorder.startedAt) / 1000);
    }, 200);
  });

  stopBtn.addEventListener('click', () => {
    const seconds = stopRecording(true);
    if (seconds < 1) return toast('Слишком коротко — запись не сохранена');
    pushNote({ type: 'voice', duration: Math.round(seconds) });
    emit('feed', 'widgets');
    draw();
    toast('Голосовое добавлено в ленту');
  });

  cancelBtn.addEventListener('click', () => {
    stopRecording(false);
    draw();
    toast('Запись отменена');
  });

  return box;
}

function stopRecording(returnLength) {
  if (!recorder) return 0;
  const seconds = (Date.now() - recorder.startedAt) / 1000;
  clearInterval(recorder.timer);
  recorder = null;
  return returnLength ? seconds : 0;
}
