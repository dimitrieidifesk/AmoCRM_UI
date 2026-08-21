// Состояние страницы: одна сделка, черновик несохранённых правок и настройки
// интерфейса. Всё переживает перезагрузку через localStorage.
import { makeLead, findPipeline, findStatus, findUser } from './data.js';

const LS_LEAD = 'amo-ui-demo:lead:v2';
const LS_UI = 'amo-ui-demo:ui:v2';

const listeners = new Set();

const defaultUi = {
  theme: 'light',
  fieldsWidth: 360,
  widgetsOpen: true,
  cardTab: 'main',
  feedFilter: 'all',
  feedQuery: '',
  feedLimit: 14,
  collapsedGroups: ['g-tracking'],
  deleted: false,
};

function load(key, fallback) {
  try {
    const raw = localStorage.getItem(key);
    if (!raw) return fallback;
    return { ...fallback, ...JSON.parse(raw) };
  } catch {
    return fallback;
  }
}

export const state = {
  lead: localStorage.getItem(LS_LEAD) ? load(LS_LEAD, makeLead()) : makeLead(),
  ui: load(LS_UI, defaultUi),
  // Правки полей до нажатия «Сохранить»: { 'scope:fieldId': value }
  draft: new Map(),
};

let saveTimer = null;
function persist() {
  clearTimeout(saveTimer);
  saveTimer = setTimeout(() => {
    localStorage.setItem(LS_LEAD, JSON.stringify(state.lead));
    localStorage.setItem(LS_UI, JSON.stringify(state.ui));
  }, 120);
}

export function subscribe(fn) {
  listeners.add(fn);
  return () => listeners.delete(fn);
}

/** areas: fields | feed | tasks | header | widgets | all */
export function emit(...areas) {
  const set = new Set(areas.length ? areas : ['all']);
  persist();
  listeners.forEach((fn) => fn(set));
}

export function setUi(patch, ...areas) {
  Object.assign(state.ui, patch);
  emit(...(areas.length ? areas : ['all']));
}

const uid = (p) => p + '-' + Math.random().toString(36).slice(2, 9);

/* ---------- лента ---------- */

export function pushNote(note) {
  const item = { id: uid('n'), at: new Date().toISOString(), author: 'u1', ...note };
  state.lead.feed.push(item);
  // Новое событие всегда должно попасть в видимый хвост ленты.
  state.ui.feedLimit = Math.max(state.ui.feedLimit, 14);
  return item;
}

export function editNote(id, patch) {
  const note = state.lead.feed.find((n) => n.id === id);
  if (!note) return;
  Object.assign(note, patch, { editedAt: new Date().toISOString() });
  emit('feed');
}

export function deleteNote(id) {
  const note = state.lead.feed.find((n) => n.id === id);
  state.lead.feed = state.lead.feed.filter((n) => n.id !== id);
  emit('feed', 'widgets', 'fields');
  return note;
}

export function restoreNote(note) {
  if (!note) return;
  state.lead.feed.push(note);
  emit('feed', 'widgets', 'fields');
}

export function showMoreFeed(step = 14) {
  state.ui.feedLimit += step;
  emit('feed');
}

/* ---------- поля ---------- */

export const draftKey = (scope, fieldId) => scope + ':' + fieldId;

export function getFieldValue(scope, field) {
  const key = draftKey(scope, field.id);
  return state.draft.has(key) ? state.draft.get(key) : field.value;
}

export function isDirty(scope, fieldId) {
  return state.draft.has(draftKey(scope, fieldId));
}

/**
 * Тихая правка черновика — для полей, которые редактируются прямо в строке:
 * перерисовка на каждом нажатии сбивала бы фокус, поэтому событие шлём уже
 * по уходу фокуса. Возвращает true, если значение отличается от сохранённого.
 */
export function setDraftQuiet(scope, field, value) {
  const key = draftKey(scope, field.id);
  const dirty = JSON.stringify(value) !== JSON.stringify(field.value);
  if (dirty) state.draft.set(key, value);
  else state.draft.delete(key);
  persist();
  return dirty;
}

export function setDraft(scope, field, value) {
  const key = draftKey(scope, field.id);
  if (JSON.stringify(value) === JSON.stringify(field.value)) state.draft.delete(key);
  else state.draft.set(key, value);
  emit('fields', 'header');
}

export function allFields() {
  const out = [];
  state.lead.groups.forEach((g) => g.fields.forEach((f) => out.push({ scope: 'lead', field: f })));
  state.lead.contact.fields.forEach((f) => out.push({ scope: 'contact', field: f }));
  state.lead.company.fields.forEach((f) => out.push({ scope: 'company', field: f }));
  return out;
}

const nf = new Intl.NumberFormat('ru-RU');

/** Значение поля строкой — для записи в ленту, экспорта и заголовков. */
export function fieldText(field, value = field.value) {
  switch (field.type) {
    case 'budget': return nf.format(Number(value) || 0) + ' ₽';
    case 'numeric': return value == null || value === '' ? '' : nf.format(Number(value));
    case 'checkbox': return value ? 'да' : 'нет';
    case 'reassign': return findUser(value)?.name || '';
    case 'date': return value ? new Date(value).toLocaleDateString('ru-RU') : '';
    case 'date_time': return value
      ? new Date(value).toLocaleString('ru-RU', { day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit' })
      : '';
    case 'pei': return (value || []).filter((i) => i.value).map((i) => i.subtype + ': ' + i.value).join(', ');
    case 'multiselect': return (value || []).join(', ');
    default: return value == null ? '' : String(value);
  }
}

/** Применяет черновик: значения уезжают в поля, каждое изменение — событие ленты. */
export function saveDraft() {
  const changed = [];
  allFields().forEach(({ scope, field }) => {
    const key = draftKey(scope, field.id);
    if (!state.draft.has(key)) return;
    const value = state.draft.get(key);
    field.value = value;
    changed.push({ field, value });
  });
  state.draft.clear();
  changed.forEach(({ field, value }) => {
    pushNote({ type: 'field_changed', field: field.name, value: fieldText(field, value) || '—' });
  });
  emit('all');
  return changed.length;
}

export function cancelDraft() {
  state.draft.clear();
  emit('fields', 'header');
}

export function toggleGroup(groupId) {
  const list = state.ui.collapsedGroups;
  const i = list.indexOf(groupId);
  if (i === -1) list.push(groupId);
  else list.splice(i, 1);
  emit('fields');
}

/* ---------- этап, имя, теги ---------- */

export function setName(name) {
  const next = name.trim();
  if (!next || next === state.lead.name) return false;
  state.lead.name = next;
  pushNote({ type: 'field_changed', field: 'Название сделки', value: next });
  emit('all');
  return true;
}

export function setStatus(statusId, lossReason = null) {
  const lead = state.lead;
  if (lead.statusId === statusId && lead.lossReason === lossReason) return;
  const from = lead.statusId;
  lead.statusId = statusId;
  lead.statusSince = new Date().toISOString();
  lead.lossReason = findStatus(lead.pipelineId, statusId)?.type === 'lost' ? lossReason : null;
  pushNote({ type: 'status_changed', from, to: statusId, lossReason: lead.lossReason });
  emit('all');
}

export function setPipeline(pipelineId) {
  const pipeline = findPipeline(pipelineId);
  state.lead.pipelineId = pipelineId;
  state.lead.statusId = pipeline.statuses[0].id;
  state.lead.statusSince = new Date().toISOString();
  pushNote({ type: 'pipeline_changed', pipeline: pipeline.name, to: pipeline.statuses[0].id });
  emit('all');
}

export function addTag(tag) {
  const value = tag.trim();
  if (!value || state.lead.tags.includes(value)) return false;
  state.lead.tags.push(value);
  pushNote({ type: 'tag_event', added: [value] });
  emit('fields', 'feed');
  return true;
}

export function removeTag(tag) {
  state.lead.tags = state.lead.tags.filter((t) => t !== tag);
  pushNote({ type: 'tag_event', removed: [tag] });
  emit('fields', 'feed');
}

export function toggleFavorite() {
  state.lead.favorite = !state.lead.favorite;
  emit('header');
  return state.lead.favorite;
}

export function toggleFieldHidden(fieldId) {
  const hidden = state.lead.hiddenFields;
  const i = hidden.indexOf(fieldId);
  if (i === -1) hidden.push(fieldId);
  else hidden.splice(i, 1);
  emit('fields');
}

/* ---------- задачи ---------- */

export function addTask({ text, typeId, due, responsible }) {
  const task = { id: uid('tk'), text, typeId, due, responsible, author: 'u1', done: false };
  state.lead.tasks.push(task);
  pushNote({ type: 'task_added', taskText: text, typeId, due, responsible });
  emit('all');
  return task;
}

export function completeTask(taskId, result) {
  const task = state.lead.tasks.find((t) => t.id === taskId);
  if (!task) return;
  task.done = true;
  task.result = result;
  task.completedAt = new Date().toISOString();
  pushNote({ type: 'task_result', taskText: task.text, typeId: task.typeId, result });
  emit('all');
}

export function rescheduleTask(taskId, due) {
  const task = state.lead.tasks.find((t) => t.id === taskId);
  if (!task) return;
  task.due = due;
  emit('tasks', 'widgets', 'feed', 'header');
}

export function dropTask(taskId) {
  const task = state.lead.tasks.find((t) => t.id === taskId);
  state.lead.tasks = state.lead.tasks.filter((t) => t.id !== taskId);
  emit('tasks', 'widgets', 'feed', 'header');
  return task;
}

/* ---------- файлы ---------- */

export function addFile({ name, size }) {
  const file = { id: uid('fl'), name, size, at: new Date().toISOString(), author: 'u1' };
  state.lead.files.unshift(file);
  pushNote({ type: 'file', file: { name, size } });
  emit('all');
  return file;
}

export function dropFile(fileId) {
  state.lead.files = state.lead.files.filter((f) => f.id !== fileId);
  emit('fields', 'widgets');
}

/* ---------- сброс и производные ---------- */

export function resetDemo() {
  localStorage.removeItem(LS_LEAD);
  state.lead = makeLead();
  state.draft.clear();
  state.ui.feedLimit = defaultUi.feedLimit;
  state.ui.deleted = false;
  emit('all');
}

export function daysInStatus() {
  return Math.max(0, Math.floor((Date.now() - new Date(state.lead.statusSince)) / 86400e3));
}

export function activeTasks() {
  return state.lead.tasks
    .filter((t) => !t.done)
    .sort((a, b) => new Date(a.due) - new Date(b.due));
}

export function overdueTasks() {
  return activeTasks().filter((t) => new Date(t.due) < Date.now());
}

/** Первое непустое значение поля нужного типа — для звонков, писем, чатов. */
export function contactValue(kind) {
  for (const field of state.lead.contact.fields) {
    if (field.type !== 'pei' || field.kind !== kind) continue;
    const item = (field.value || []).find((i) => i.value);
    if (item) return item.value;
  }
  return null;
}
