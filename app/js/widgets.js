// Правая колонка: сводка по сделке, каналы связи, ближайшая задача, файлы и
// похожие сделки — мини-карточками канбана (blocks/kanban-lead-card).
import { state, setUi, daysInStatus, activeTasks, contactValue } from './store.js';
import { findUser, findPipeline, findStatus, findTaskType, chatChannels, similarLeads } from './data.js';
import { h, icon, avatar, clear, append, fmt, toast, daysWord } from './ui.js';

export function renderWidgets(root) {
  clear(root);
  root.classList.toggle('is-collapsed', !state.ui.widgetsOpen);

  if (!state.ui.widgetsOpen) {
    append(root, h('button.widgets__toggle', {
      attrs: { title: 'Показать виджеты' },
      onclick: () => setUi({ widgetsOpen: true }, 'widgets'),
    }, icon('common--arrow-left')));
    return;
  }

  append(root, [
    h('div.widgets__head', {}, [
      h('span.widgets__caption', { text: 'Виджеты' }),
      h('button.icon-btn.icon-btn_sm', {
        attrs: { title: 'Свернуть колонку' },
        onclick: () => setUi({ widgetsOpen: false }, 'widgets'),
      }, icon('common--close')),
    ]),
    h('div.widgets__list.scroll', {}, [
      progressWidget(),
      channelsWidget(),
      taskWidget(),
      filesWidget(),
      similarWidget(),
      h('div.widgets__cap', {}, [
        h('span', { text: 'Место под интеграции' }),
        h('button.link-btn', { text: 'Добавить виджет', onclick: () => toast('Каталог виджетов в демо не подключён') }),
      ]),
    ]),
  ]);
}

function widget(title, content, extra) {
  return h('section.widget', {}, [
    h('div.widget__head', {}, [h('h4.widget__title', { text: title }), extra]),
    h('div.widget__body', {}, content),
  ]);
}

function leadField(id) {
  for (const g of state.lead.groups) {
    const f = g.fields.find((x) => x.id === id);
    if (f) return f;
  }
  return null;
}

function progressWidget() {
  const lead = state.lead;
  const pipeline = findPipeline(lead.pipelineId);
  const status = findStatus(lead.pipelineId, lead.statusId);
  const index = pipeline.statuses.findIndex((s) => s.id === lead.statusId);
  const total = pipeline.statuses.filter((s) => !s.type).length;
  const done = status?.type === 'won' ? total : Math.min(index + 1, total);
  const responsible = findUser(leadField('f-resp')?.value);

  return widget('Ход сделки', [
    h('div.progress', {}, h('i.progress__fill', {
      style: {
        width: Math.round((done / total) * 100) + '%',
        background: status?.color || 'var(--app-accent)',
      },
    })),
    h('div.widget__row', {}, [h('span', { text: 'Этап' }), h('b', { text: status?.name || '—' })]),
    h('div.widget__row', {}, [h('span', { text: 'На этапе' }), h('b', { text: daysWord(daysInStatus()) })]),
    h('div.widget__row', {}, [
      h('span', { text: 'Бюджет' }),
      h('b', { text: fmt.money(leadField('f-budget')?.value || 0) }),
    ]),
    h('div.widget__row', {}, [
      h('span', { text: 'Ответственный' }),
      h('span.widget__user', {}, [avatar(responsible, 20), responsible?.short || '—']),
    ]),
    lead.lossReason
      ? h('div.widget__note', { text: 'Причина отказа: ' + lead.lossReason })
      : null,
  ]);
}

function channelsWidget() {
  const phone = contactValue('phone');
  const email = contactValue('email');
  const open = (tab, detail) =>
    document.dispatchEvent(new CustomEvent('compose:open', { detail: { tab, ...detail } }));

  return widget('Каналы связи', [
    h('div.channels', {}, [
      h('button.channel-tile', {
        onclick: () => document.dispatchEvent(new CustomEvent('call:start', { detail: { phone } })),
      }, [icon('notes--feed-phone'), h('span', { text: 'Позвонить' })]),
      h('button.channel-tile', { onclick: () => open('mail', { to: email }) },
        [icon('common--mail'), h('span', { text: 'E-mail' })]),
      ...chatChannels.map((c) =>
        h('button.channel-tile', {
          style: { '--channel': c.color },
          onclick: () => open('chat', { channel: c.id }),
        }, [icon(c.icon), h('span', { text: c.name })])),
      h('button.channel-tile', { onclick: () => open('voice') },
        [icon('common--chats'), h('span', { text: 'Запись' })]),
    ]),
    h('div.widget__note', { text: phone ? 'Основной номер: ' + phone : 'У контакта нет телефона' }),
  ]);
}

function taskWidget() {
  const active = activeTasks();
  const next = active[0];

  return widget('Ближайшая задача', next
    ? [
        h('div.widget__task', { class: new Date(next.due) < Date.now() ? 'is-overdue' : '' }, [
          h('div.widget__task-text', {}, [
            h('b', { text: findTaskType(next.typeId).name + ': ' }),
            next.text,
          ]),
          h('div.widget__task-due', {}, [
            icon('tasks--clock'),
            fmt.dayLabel(next.due) + ', ' + fmt.time(next.due),
            h('span.widget__task-rel', { text: fmt.relative(next.due) }),
          ]),
        ]),
        active.length > 1 ? h('div.widget__note', { text: 'Ещё задач: ' + (active.length - 1) }) : null,
      ]
    : [
        h('div.widget__empty', { text: 'Активных задач нет' }),
        h('button.btn.btn_sm', {
          text: 'Поставить задачу',
          onclick: () => document.dispatchEvent(new CustomEvent('compose:open', { detail: { tab: 'task' } })),
        }),
      ]);
}

function filesWidget() {
  const files = state.lead.files.slice(0, 3);
  return widget('Файлы',
    files.length
      ? files.map((f) => h('button.widget__file', {
          onclick: () => toast('В демо файлы не хранятся — только имя и размер'),
        }, [
          icon('common--attachment'),
          h('span.widget__file-name', { text: f.name, attrs: { title: f.name } }),
          h('span.widget__file-size', { text: fmt.size(f.size) }),
        ]))
      : h('div.widget__empty', { text: 'Файлов нет' }),
    h('button.link-btn', { text: 'Все', onclick: () => setUi({ cardTab: 'files' }, 'fields') }));
}

/** Мини-карточка канбана: заголовок, бюджет, теги и индикатор задачи. */
function similarWidget() {
  return widget('Похожие сделки', similarLeads.map((lead) =>
    h('button.mini-lead', { onclick: () => toast('В демо открыта одна сделка — переход не работает') }, [
      h('div.mini-lead__top', {}, [
        h('span.mini-lead__id', { text: '#' + lead.id }),
        h('span.mini-lead__status', { style: { background: lead.color }, text: lead.status }),
      ]),
      h('div.mini-lead__name', { text: lead.name, attrs: { title: lead.name } }),
      h('div.mini-lead__bottom', {}, [
        h('span.mini-lead__price', { text: fmt.money(lead.price) }),
        h('div.mini-lead__tags', {}, lead.tags.map((t) => h('span.mini-lead__tag', { text: t }))),
        lead.taskDays != null
          ? h('span.mini-lead__task', { attrs: { title: 'Задача через ' + daysWord(lead.taskDays) } },
            [icon('tasks--clock'), String(lead.taskDays)])
          : null,
      ]),
      h('div.mini-lead__contact', {}, [icon('common--contacts'), lead.contact]),
    ])));
}
