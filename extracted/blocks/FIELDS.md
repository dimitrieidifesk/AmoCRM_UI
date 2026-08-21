# Поля карточки amoCRM

Живые примеры каждого типа: `blocks/fields.html` (разметка + стили + рабочее редактирование),
сама разметка — `blocks/fields.raw.html`, стили — `blocks/fields.css`.

## Общая схема

```html
<div class="linked-form__field linked-form__field-ТИП" data-id="ID_ПОЛЯ">
  <div class="linked-form__field__label" title="Подпись"><span>Подпись</span></div>
  <div class="linked-form__field__value">…контрол…</div>
</div>
```

Всё лежит внутри `.card-holder__fields` — большая часть правил написана через
этот контейнер, без него поля разъезжаются.

## Типы

| Класс | Тип | Контрол | Поведение |
|---|---|---|---|
| `linked-form__field-name` | Название | есть в наборе | Однострочный ввод, растёт по содержимому. |
| `linked-form__field_budget` | Бюджет | есть в наборе | Число с разделителями разрядов и символом валюты справа. |
| `linked-form__field-text` | Текст | есть в наборе | Базовый тип: input.text-input внутри значения поля. |
| `linked-form__field-numeric` | Число | есть в наборе | Тот же input, но с числовой валидацией. |
| `linked-form__field-url` | Ссылка | есть в наборе | В режиме просмотра — кликабельная ссылка, по клику превращается в поле. |
| `linked-form__field-textarea` | Многострочный текст | есть в наборе | textarea с авторастяжением по числу строк. |
| `linked-form__field-date` | Дата | есть в наборе | Маскированный ввод + календарь по иконке. |
| `linked-form__field-date_time` | Дата и время | есть в наборе | То же, плюс время в том же поле. |
| `linked-form__field-select` | Список | есть в наборе | Весь список лежит в DOM; открытие — класс control--select--list-opened. |
| `linked-form__field-checkbox` | Флаг | есть в наборе | Нативный input[type=checkbox], вид рисует span.control-checkbox__helper. |
| `linked-form__field-pei` | Телефон / e-mail | есть в наборе | Значение плюс выбор подтипа (Раб., Личный, Другой) и кнопка добавить ещё. |
| `linked-form__field_reassign` | Ответственный | есть в наборе | Подсказка по пользователям с аватаром. |
| `linked-form__field_status` | Этап сделки | есть в наборе | Скрытый input плюс отдельный виджет выбора этапа в шапке. |
| `linked-form__field-tracking-data` | Данные аналитики | есть в наборе | Только чтение: utm-метки и источник. |

## Поведение, которое пришлось переписать

Разметку и стили дамп сохраняет, а обработчики — нет. В `fields.html` заново написаны:

* клик по значению включает правку, `Enter` сохраняет, `Esc` возвращает прежнее значение,
  клик мимо — тоже сохранение (в amoCRM так же);
* список: вся `ul.control--select--list` лежит в DOM, открытие — добавление класса
  `control--select--list-opened`, выбранный пункт помечается `control--select--list--item-selected`;
* календарь: виджет Kalendae, `div.kalendae.k-floating` позиционируется под полем,
  дни — `span[data-date="ГГГГ-ММ-ДД"]` внутри `.k-days`;
* флаг — нативный `input[type=checkbox]`, вид рисует `span.control-checkbox__helper`.
