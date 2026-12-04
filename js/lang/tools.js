/* tools.js — словарь перевода инструментов, меню и шаблонов. */
(function (PNS) {
  'use strict';
  PNS.i18n.add({
    ru: {
      /* инструменты 0–9: имена (Group, Check, Preview — общие ключи) */
      'Select': 'Выделение',
      'Node': 'Нод',
      'Link': 'Связь',
      'Sticky note': 'Стикер',
      'Voice': 'Голос',
      'Status': 'Статус',
      'Read order': 'Порядок чтения',
      /* инструменты 0–9: подсказки */
      'Click — select, drag from empty space — frame; right-click — move; drag from node edge — link':
        'ЛКМ — выбрать, от пустого места — рамка; ПКМ — переместить; от края нода — связь',
      'Drag a rectangle; click/right-click — default node':
        'Протяните прямоугольник; клик/ПКМ — нод по умолчанию',
      'Drag from object to object; the arrow next to the icon — list of types':
        'Тяните от объекта к объекту; стрелка у иконки — список типов',
      'Drag a frame; right-click — default frame; arrow — Window':
        'Протяните рамку; ПКМ — рамка по умолчанию; стрелка — Окно',
      'Click — place a sticky note (checkmark — AI reads it)':
        'Клик — поставить стикер (голочка — читает нейросеть)',
      'Speak — the text is copied; paste it into a node':
        'Говорите — текст скопируется; вставьте в нод',
      'Click a node — colored status mark':
        'Клик по ноду — цветная метка статуса',
      'Clicks on nodes set numbers 1, 2, 3…; click a numbered node — remove the number':
        'Клики по нодам ставят номера 1, 2, 3…; клик по нумерованному — снять',
      'Diagram check: list of problems and highlighting':
        'Проверка схемы: список проблем и подсветка',
      'The final PNS document in real time':
        'Итоговый PNS-документ в реальном времени',
      /* контекстные меню */
      'Create node here': 'Создать нод здесь',
      'Select all': 'Выделить всё',
      'Label…': 'Подпись…',
      'Remove reroute points': 'Убрать reroute-точки',
      'Delete link': 'Удалить связь',
      'Edit': 'Редактировать',
      'Duplicate selection': 'Дублировать',
      'Child node + link': 'Дочерний нод + связь',
      'Clear status': 'Снять статус',
      'Expand': 'Развернуть',
      'Unlock': 'Разблокировать',
      'Lock': 'Заблокировать',
      'Include in prompt': 'Включить в промпт',
      'Remove from prompt': 'Убрать из промпта',
      'Remove': 'Удалить',
      /* сообщения и подсказки */
      'Cannot link an object to its own contents': 'Нельзя связывать объект с его же содержимым',
      'This link already exists': 'Такая связь уже есть',
      'Default link type: ': 'Тип связи по умолчанию: ',
      'Select a single node': 'Выберите один нод',
      'Click a node': 'Кликните по ноду',
      'Click the nodes': 'Кликайте по нодам',
      'Delete all nodes, links and sticky notes inside the window':
        'Удалить все ноды, связи и стикеры внутри окна',
      'The window stays. Undo — Ctrl+Z.': 'Окно останется. Отмена — Ctrl+Z.',
      'Window contents deleted (Ctrl+Z to undo)': 'Содержимое окна удалено (Ctrl+Z — вернуть)',
      /* метки истории (tools.js) */
      'Node creation': 'Создание нода',
      'Window creation': 'Создание окна',
      'Frame creation': 'Создание рамки',
      'Sticky note creation': 'Создание стикера',
      'Link creation': 'Создание связи',
      'Route clearing': 'Очистка маршрута',
      'Link deletion': 'Удаление связи',
      'Link type': 'Тип связи',
      'Collapsing': 'Сворачивание',
      'Window collapsing': 'Сворачивание окна',
      'Locking': 'Блокировка',
      'AI reads it': 'Читает нейросеть',
      'Child node': 'Дочерний нод',
      'Link label': 'Подпись связи',
      'Window rename': 'Переименование окна',
      'Sticky note: AI reads it': 'Стикер: читает нейросеть',
      'Window clearing': 'Очистка окна',
      'Window closing': 'Закрытие окна',
      /* features.js — шаблоны нод */
      'Context': 'Контекст',
      'Rules': 'Правила',
      'Answer format': 'Формат ответа',
      'Checklist': 'Чек-лист',
      'Known errors': 'Ошибки',
      'Template': 'Шаблон',
      /* features.js — снимки версий */
      'Snapshot ': 'Снимок ',
      'Snapshot name': 'Имя снимка',
      'e.g.: before refactor': 'например: до рефакторинга',
      'Version snapshot': 'Снимок версии',
      'Snapshot saved': 'Снимок сохранён',
      'Nodes': 'Ноды',
      'Frames and windows': 'Рамки и окна',
      'Sticky notes': 'Стикеры',
      'Links': 'Связи',
      'added': 'новых',
      'removed': 'удалено',
      'changed': 'изменено',
      'new: ': 'новые: ',
      'deleted: ': 'удалённые: ',
      'edited: ': 'изменённые: ',
      'Snapshot from ': 'Снимок от ',
      'compared with the current state.': 'сравнение с текущим состоянием.',
      'Project description: ': 'Описание проекта: ',
      'Glossary: ': 'Словарь: ',
      'unchanged': 'без изменений',
      'modified': 'изменён',
      'Comparison — ': 'Сравнение — ',
      'Restore state': 'Вернуть состояние',
      'Current changes will be replaced (undo — Ctrl+Z).':
        'Текущие изменения будут заменены (отмена — Ctrl+Z).',
      'Restore snapshot': 'Восстановить снимок',
      'Snapshot restore': 'Восстановление снимка',
      'Snapshot restored': 'Снимок восстановлен',
      /* features.js — вставка ответа */
      'Link [[...]]': 'Ссылка [[...]]',
      'Text is empty': 'Текст пуст',
      'Answer insertion': 'Вставка ответа',
      'Answer added to ': 'Ответ добавлен в ',
      'AI answer': 'Ответ нейросети',
      'Node from answer': 'Нод из ответа',
      'Paste the AI answer…': 'Вставьте ответ нейросети…',
      '«Insert» appends the text to the end of object':
        '«Вставить» добавит текст в конец объекта',
      '«Create node» turns it into a new node with a link.':
        '«Создать нод» сделает из него новый нод со связью.',
      'Insert AI answer': 'Вставить ответ нейросети',
      'Create node': 'Создать нод',
      'Insert': 'Вставить'
    },
    hy: {
      /* գործիքներ 0–9 */
      'Select': 'Ընտրում',
      'Node': 'Նոդ',
      'Link': 'Կապ',
      'Sticky note': 'Նշում',
      'Voice': 'Ձայն',
      'Status': 'Կարգավիճակ',
      'Read order': 'Ընթերցման կարգ',
      'Click — select, drag from empty space — frame; right-click — move; drag from node edge — link':
        'Սեղմում — ընտրել, դատարկ տարածքից քաշելով — շրջանակ, աջ սեղմում — տեղափոխել, նոդի եզրից — կապ',
      'Drag a rectangle; click/right-click — default node':
        'Քաշեք ուղղանկյուն, սեղմում/աջ սեղմում — լռելյայն նոդ',
      'Drag from object to object; the arrow next to the icon — list of types':
        'Քաշեք օբյեկտից դեպի օբյեկտ, պատկերիկի սլաքը — տեսակների ցանկ',
      'Drag a frame; right-click — default frame; arrow — Window':
        'Քաշեք շրջանակ, աջ սեղմում — լռելյայն շրջանակ, սլաքը — Պատուհան',
      'Click — place a sticky note (checkmark — AI reads it)':
        'Սեղմում — դնել նշում (նշիչը — այն կկարդա AI-ն)',
      'Speak — the text is copied; paste it into a node':
        'Խոսեք — տեքստը կպատճենվի, տեղադրեք նոդում',
      'Click a node — colored status mark':
        'Նոդի վրա սեղմեք — գունավոր կարգավիճակի նշան',
      'Clicks on nodes set numbers 1, 2, 3…; click a numbered node — remove the number':
        'Նոդերի վրա սեղմելով դրվում են 1, 2, 3… համարները, համարակալվածի վրա սեղմելով՝ հանել համարը',
      'Diagram check: list of problems and highlighting':
        'Սխեմայի ստուգում՝ խնդիրների ցանկ և ընդգծում',
      'The final PNS document in real time':
        'Վերջնական PNS-փաստաթուղթը իրական ժամանակում',
      /* համատեքստային ցանկեր */
      'Create node here': 'Ստեղծել նոդ այստեղ',
      'Select all': 'Ընտրել ամենը',
      'Label…': 'Պիտակ…',
      'Remove reroute points': 'Հեռացնել շրջանցիկ կետերը',
      'Delete link': 'Ջնջել կապը',
      'Edit': 'Խմբագրել',
      'Duplicate selection': 'Կրկնօրինակել',
      'Child node + link': 'Դուստր նոդ + կապ',
      'Clear status': 'Հանել կարգավիճակը',
      'Expand': 'Բացել',
      'Unlock': 'Ապակողափակել',
      'Lock': 'Կողափակել',
      'Include in prompt': 'Ներառել պրոմպտում',
      'Remove from prompt': 'Հեռացնել պրոմպտից',
      'Remove': 'Ջնջել',
      /* հաղորդագրություններ */
      'Cannot link an object to its own contents':
        'Չի կարելի կապել օբյեկտը իր իսկ պարունակության հետ',
      'This link already exists': 'Այսպիսի կապ արդեն կա',
      'Default link type: ': 'Լռելյայն կապի տեսակ՝ ',
      'Select a single node': 'Ընտրեք մեկ նոդ',
      'Click a node': 'Սեղմեք նոդի վրա',
      'Click the nodes': 'Սեղմեք նոդերի վրա',
      'Delete all nodes, links and sticky notes inside the window':
        'Ջնջել պատուհանի ներսում գտնվող բոլոր նոդերը, կապերը և նշումները',
      'The window stays. Undo — Ctrl+Z.': 'Պատուհանը կմնա։ Վերականգնելու համար՝ Ctrl+Z։',
      'Window contents deleted (Ctrl+Z to undo)':
        'Պատուհանի պարունակությունը ջնջվեց (Ctrl+Z — վերականգնել)',
      /* պատմության պիտակներ */
      'Node creation': 'Նոդի ստեղծում',
      'Window creation': 'Պատուհանի ստեղծում',
      'Frame creation': 'Շրջանակի ստեղծում',
      'Sticky note creation': 'Նշման ստեղծում',
      'Link creation': 'Կապի ստեղծում',
      'Route clearing': 'Ուղու մաքրում',
      'Link deletion': 'Կապի ջնջում',
      'Link type': 'Կապի տեսակ',
      'Collapsing': 'Ծալում',
      'Window collapsing': 'Պատուհանի ծալում',
      'Locking': 'Կողափակում',
      'AI reads it': 'Կկարդում է AI-ն',
      'Child node': 'Դուստր նոդ',
      'Link label': 'Կապի պիտակ',
      'Window rename': 'Պատուհանի վերանվանում',
      'Sticky note: AI reads it': 'Նշում՝ կկարդում է AI-ն',
      'Window clearing': 'Պատուհանի մաքրում',
      'Window closing': 'Պատուհանի փակում',
      /* features.js — նոդերի կաղապարներ */
      'Context': 'Համատեքստ',
      'Rules': 'Կանոններ',
      'Answer format': 'Պատասխանի ձևաչափ',
      'Checklist': 'Ստուգման ցուցակ',
      'Known errors': 'Սխալներ',
      'Template': 'Կաղապար',
      /* features.js — տարբերակի պատկերակներ */
      'Snapshot ': 'Պատկերակ ',
      'Snapshot name': 'Պատկերակի անուն',
      'e.g.: before refactor': 'օրինակ՝ ռեֆակտորինգից առաջ',
      'Version snapshot': 'Տարբերակի պատկերակ',
      'Snapshot saved': 'Պատկերակը պահվեց',
      'Nodes': 'Նոդեր',
      'Frames and windows': 'Շրջանակներ և պատուհաններ',
      'Sticky notes': 'Նշումներ',
      'Links': 'Կապեր',
      'added': 'ավելացված',
      'removed': 'հեռացված',
      'changed': 'փոխված',
      'new: ': 'նորեր՝ ',
      'deleted: ': 'ջնջվածներ՝ ',
      'edited: ': 'փոխվածներ՝ ',
      'Snapshot from ': 'Պատկերակ՝ ',
      'compared with the current state.': 'համեմատում ներկա վիճակի հետ։',
      'Project description: ': 'Նախագծի նկարագրություն՝ ',
      'Glossary: ': 'Բառարան՝ ',
      'unchanged': 'առանց փոփոխության',
      'modified': 'փոխված է',
      'Comparison — ': 'Համեմատում — ',
      'Restore state': 'Վերականգնել վիճակը',
      'Current changes will be replaced (undo — Ctrl+Z).':
        'Ներկա փոփոխությունները կփոխարինվեն (չեղարկել՝ Ctrl+Z)։',
      'Restore snapshot': 'Վերականգնել պատկերակը',
      'Snapshot restore': 'Պատկերակի վերականգնում',
      'Snapshot restored': 'Պատկերակը վերականգնվեց',
      /* features.js — պատասխանի տեղադրում */
      'Link [[...]]': 'Հղում [[...]]',
      'Text is empty': 'Տեքստը դատարկ է',
      'Answer insertion': 'Պատասխանի տեղադրում',
      'Answer added to ': 'Պատասխանը ավելացվեց ',
      'AI answer': 'AI-ի պատասխան',
      'Node from answer': 'Նոդ պատասխանից',
      'Paste the AI answer…': 'Տեղադրեք AI-ի պատասխանը…',
      '«Insert» appends the text to the end of object':
        '«Տեղադրելը» տեքստը կավելացնի օբյեկտի վերջում',
      '«Create node» turns it into a new node with a link.':
        '«Ստեղծել նոդը» նրանից կստեծծի նոր նոդ կապով։',
      'Insert AI answer': 'Տեղադրել AI-ի պատասխանը',
      'Create node': 'Ստեղծել նոդ',
      'Insert': 'Տեղադրել'
    },
    zh: {
      /* 工具 0–9 */
      'Select': '选择',
      'Node': '节点',
      'Link': '连线',
      'Sticky note': '便签',
      'Voice': '语音',
      'Status': '状态',
      'Read order': '阅读顺序',
      'Click — select, drag from empty space — frame; right-click — move; drag from node edge — link':
        '单击 — 选择，从空白处拖出 — 分组框；右键 — 移动；从节点边缘拖出 — 连线',
      'Drag a rectangle; click/right-click — default node':
        '拖出矩形；单击/右键 — 默认节点',
      'Drag from object to object; the arrow next to the icon — list of types':
        '从对象拖到对象；图标旁的箭头 — 类型列表',
      'Drag a frame; right-click — default frame; arrow — Window':
        '拖出分组框；右键 — 默认分组框；箭头 — 窗口',
      'Click — place a sticky note (checkmark — AI reads it)':
        '单击 — 放置便签（勾选 — AI 会读取）',
      'Speak — the text is copied; paste it into a node':
        '说话 — 文本会被复制；粘贴到节点中',
      'Click a node — colored status mark':
        '单击节点 — 彩色状态标记',
      'Clicks on nodes set numbers 1, 2, 3…; click a numbered node — remove the number':
        '依次单击节点标注 1、2、3…；再次单击已编号的节点 — 取消编号',
      'Diagram check: list of problems and highlighting':
        '图表检查：问题列表与高亮',
      'The final PNS document in real time':
        '实时呈现的最终 PNS 文档',
      /* 右键菜单 */
      'Create node here': '在此创建节点',
      'Select all': '全选',
      'Label…': '标签…',
      'Remove reroute points': '移除绕行点',
      'Delete link': '删除连线',
      'Edit': '编辑',
      'Duplicate selection': '创建副本',
      'Child node + link': '子节点 + 连线',
      'Clear status': '取消状态',
      'Expand': '展开',
      'Unlock': '解锁',
      'Lock': '锁定',
      'Include in prompt': '计入提示词',
      'Remove from prompt': '不计入提示词',
      'Remove': '删除',
      /* 提示信息 */
      'Cannot link an object to its own contents': '不能将对象与它自身的内容相连',
      'This link already exists': '该连线已存在',
      'Default link type: ': '默认连线类型：',
      'Select a single node': '请选择一个节点',
      'Click a node': '请单击一个节点',
      'Click the nodes': '请单击节点',
      'Delete all nodes, links and sticky notes inside the window':
        '删除窗口内的所有节点、连线和便签',
      'The window stays. Undo — Ctrl+Z.': '窗口会保留。按 Ctrl+Z 撤销。',
      'Window contents deleted (Ctrl+Z to undo)': '窗口内容已删除（Ctrl+Z 恢复）',
      /* 历史标签 */
      'Node creation': '创建节点',
      'Window creation': '创建窗口',
      'Frame creation': '创建分组框',
      'Sticky note creation': '创建便签',
      'Link creation': '创建连线',
      'Route clearing': '清除路径',
      'Link deletion': '删除连线',
      'Link type': '连线类型',
      'Collapsing': '折叠',
      'Window collapsing': '折叠窗口',
      'Locking': '锁定',
      'AI reads it': 'AI 会读取',
      'Child node': '子节点',
      'Link label': '连线标签',
      'Window rename': '重命名窗口',
      'Sticky note: AI reads it': '便签：AI 会读取',
      'Window clearing': '清空窗口',
      'Window closing': '关闭窗口',
      /* features.js — 节点模板 */
      'Context': '上下文',
      'Rules': '规则',
      'Answer format': '回答格式',
      'Checklist': '检查清单',
      'Known errors': '已知错误',
      'Template': '模板',
      /* features.js — 版本快照 */
      'Snapshot ': '快照 ',
      'Snapshot name': '快照名称',
      'e.g.: before refactor': '例如：重构之前',
      'Version snapshot': '版本快照',
      'Snapshot saved': '快照已保存',
      'Nodes': '节点',
      'Frames and windows': '分组框与窗口',
      'Sticky notes': '便签',
      'Links': '连线',
      'added': '新增',
      'removed': '删除',
      'changed': '变更',
      'new: ': '新增：',
      'deleted: ': '删除：',
      'edited: ': '修改：',
      'Snapshot from ': '快照时间 ',
      'compared with the current state.': '与当前状态的对比。',
      'Project description: ': '项目描述：',
      'Glossary: ': '术语表：',
      'unchanged': '无改动',
      'modified': '已修改',
      'Comparison — ': '对比 — ',
      'Restore state': '恢复状态',
      'Current changes will be replaced (undo — Ctrl+Z).':
        '当前更改将被替换（按 Ctrl+Z 撤销）。',
      'Restore snapshot': '恢复快照',
      'Snapshot restore': '快照恢复',
      'Snapshot restored': '快照已恢复',
      /* features.js — 粘贴回答 */
      'Link [[...]]': '链接 [[...]]',
      'Text is empty': '文本为空',
      'Answer insertion': '插入回答',
      'Answer added to ': '回答已添加到 ',
      'AI answer': 'AI 回答',
      'Node from answer': '由回答创建的节点',
      'Paste the AI answer…': '粘贴 AI 的回答…',
      '«Insert» appends the text to the end of object':
        '«插入»会把文本追加到对象末尾',
      '«Create node» turns it into a new node with a link.':
        '«创建节点»会把它变成一个带连线的新节点。',
      'Insert AI answer': '粘贴 AI 回答',
      'Create node': '创建节点',
      'Insert': '插入'
    }
  });
})(window.PNS);
