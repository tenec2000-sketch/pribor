(() => {
  const root = document.getElementById("pribor-redesign");
  const ui = key => root.querySelector('[data-ui="' + key + '"]');
  const editor = root.querySelector(".pr-editor");
  const editing = root.querySelector('[data-form="editor"]');
  const appearance = root.querySelector('[data-form="appearance"]');
  const notes = root.querySelector('[data-form="notes"]');
  const video = root.querySelector(".pr-video");
  const picture = root.querySelector(".pr-upload-picture");
  const motion = matchMedia("(prefers-reduced-motion: reduce)");
  const query = new URLSearchParams(location.search);
  const classic = document.getElementById("classic-shell");
  const normalUrl = new URL(location.href);
  normalUrl.searchParams.delete("classic");
  if (classicMode) {
    root.hidden = true;
    classic.hidden = false;
    const section = query.get("classic");
    setView(["day","week","stats","info"].includes(section) ? section : "day");
    window.render();
    classic.querySelector(".classic-return").onclick = () => location.assign(normalUrl.href);
    return;
  }
  for (const link of root.querySelectorAll("[data-classic]")) {
    const target = new URL(normalUrl);
    target.searchParams.set("classic",link.dataset.classic);
    link.href = target.href;
  }
  let today = ymd(new Date());
  const weekdays = ["Пн", "Вт", "Ср", "Чт", "Пт", "Сб", "Вс"];
  const sections = {
    day: "Планы на день", week: "Неделя", series: "Повторы",
    stats: "Приборы", info: "Важное", appearance: "Оформление"
  };
  const categories = {
    edit: ["Монтаж", "clapperboard"], english: ["Английский", "languages"],
    code: ["Код без ИИ", "code-xml"], sport: ["Спорт", "dumbbell"],
    class: ["Учёба", "book-open"], duty:["ВУЦ","flag"], people: ["Встреча", "users"], task: ["Дело", "list-checks"]
  };
  const defaults = {
    background: "scene", fit: "cover", position: "center", dim: 18,
    playing: !motion.matches, pointer: true, rain: 45, pin:false,
    side: "left", density: "regular", panel: 93, accent: "#ffd0bc", base: "#171323"
  };
  let baseline = PriborSchedule.read();
  let data = structuredClone(baseline);
  let prefs = {...defaults};
  try { Object.assign(prefs, JSON.parse(localStorage.getItem("pribor-appearance") || "{}")); } catch {}
  let page = "day";
  let date = today;
  let context;
  let editorReturn;
  let undo;
  let toastTimer;
  let mediaUrl;
  let activeMedia;
  let returnFromClean;
  const pad = number => String(number).padStart(2, "0");
  const dayMs = 86400000;
  const stamp = day => Date.parse(day + "T12:00:00Z");
  const shift = (day, count) => new Date(stamp(day) + dayMs * count).toISOString().slice(0,10);
  const weekday = day => (new Date(stamp(day)).getUTCDay() + 6) % 7;
  const monday = day => shift(day, -weekday(day));
  const minutes = time => Number(time.slice(0,2)) * 60 + Number(time.slice(3));
  const clock = value => pad(Math.floor(value / 60)) + ":" + pad(value % 60);
  const now = () => { const time = new Date(); return time.getHours() * 3600 + time.getMinutes() * 60 + time.getSeconds(); };
  const format = (day, options) => new Intl.DateTimeFormat("ru-RU", {...options, timeZone:"UTC"}).format(stamp(day));
  const headline = day => {
    const text = format(day, {weekday:"long", day:"numeric", month:"long"});
    return text[0].toUpperCase() + text.slice(1);
  };
  const shortDay = day => format(day, {day:"numeric", month:"short"});
  const span = day => shortDay(monday(day)) + " — " + shortDay(shift(monday(day),6));
  const id = () => globalThis.crypto?.randomUUID?.() || Math.random().toString(36).slice(2);
  const escape = text => String(text ?? "").replace(/[&<>"']/g, char => ({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[char]));
  const icon = (name, classes = "") => '<i data-lucide="' + name + '" class="' + classes + '" aria-hidden="true"></i>';
  const icons = paintPriborIcons;
  const formField = name => editing.elements.namedItem(name);
  const hasDone = item => data.done.includes(item.id);
  function occurs(rule, day) {
    if (day < rule.date || (rule.until && day > rule.until) || !rule.days.includes(weekday(day))) return false;
    return rule.frequency === "weekly" || Math.round((stamp(monday(day)) - stamp(monday(rule.date))) / (7 * dayMs)) % 2 === 0;
  }
  function occurrence(rule, day) {
    return {...rule, id: rule.id + "@" + day, ruleId: rule.id, occurrenceDate: day, date: day};
  }
  function items(day) { return PriborSchedule.itemsForDate(data, day); }
  function saveState() {
    PriborSchedule.persist(baseline, data);
    baseline = PriborSchedule.read();
    data = structuredClone(baseline);
    try { localStorage.setItem("pribor-appearance", JSON.stringify(prefs)); }
    catch { toast("Браузер не смог сохранить оформление."); }
  }
  function refresh() {
    if (editor.open) return;
    const latest = PriborSchedule.read();
    if (JSON.stringify(latest) !== JSON.stringify(baseline)) {
      baseline = latest;
      data = structuredClone(latest);
      undo = null;
      root.querySelector(".pr-toast").hidden = true;
    }
    if (!notes.contains(document.activeElement)) render();
  }
  function toast(message, snapshot = null) {
    undo = snapshot;
    const container = root.querySelector(".pr-toast");
    ui("toast").textContent = message;
    container.querySelector('[data-action="undo"]').hidden = !snapshot;
    container.hidden = false;
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => {
      container.hidden = true;
      undo = null;
    }, snapshot ? 8500 : 3300);
  }
  function taskButton(item, options = {}) {
    const action = options.series ? "series-edit" : "edit";
    const [, kindIcon] = categories[item.category] || categories.task;
    const subtitle = options.subtitle ?? item.task;
    const suffix = item.ruleId || options.series ? icon("repeat-2", "pr-suffix") : "";
    return '<button class="pr-task" type="button"' + (page === "day" ? ' draggable="true"' : '') + ' data-action="' + action + '" data-id="' + escape(item.id) + '" data-date="' + escape(item.date) + '">'
      + '<span class="pr-kind" data-kind="' + escape(item.category) + '">' + icon(kindIcon) + '</span>'
      + '<span class="pr-task-copy"><strong>' + escape(item.title) + '</strong>' + (subtitle ? '<small>' + escape(subtitle) + '</small>' : "") + '</span>' + suffix + '</button>';
  }
  function focusBlock(list) {
    const current = date === today ? Math.floor(now() / 60) : -1;
    const running = list.find(item => !hasDone(item) && minutes(item.start) <= current && current < minutes(item.end));
    const upcoming = list.find(item => !hasDone(item) && minutes(item.start) > current);
    const item = running || upcoming;
    const node = ui("focus");
    if (!item) {
      const pending = list.some(task => !hasDone(task));
      node.innerHTML = '<div><p class="pr-overline">' + (list.length ? "Итоги дня" : "Свободный день") + '</p><h2>' + (pending ? "Остались незавершённые блоки" : list.length ? "Всё сделано" : "Пока без планов") + '</h2></div>';
      return null;
    }
    const tag = running ? "Сейчас" : date === today ? "Дальше" : "По плану";
    const info = item.task || (categories[item.category] || categories.task)[0];
    node.innerHTML = '<div><p class="pr-overline">' + tag + ' · ' + item.start + '–' + item.end + '</p><h2>' + escape(item.title) + '</h2><p>' + escape(info) + '</p></div>'
      + '<div class="pr-focus-time"><strong data-ui="countdown">' + item.start + '</strong><small>' + (running ? "до конца блока" : "начало блока") + '</small></div>'
      + (running ? '<div class="pr-focus-foot"><div class="pr-meter" data-ui="focus-meter" role="progressbar" aria-label="Прогресс текущего блока" aria-valuemin="0" aria-valuemax="100"><i></i></div><button class="pr-button" type="button" data-action="done" data-id="' + escape(item.id) + '" data-date="' + date + '">' + icon("check") + 'Завершить</button></div>' : "");
    return running;
  }
  let runningItem;
  function tick() {
    const second = now();
    const pinned = ui("pinned");
    pinned.hidden = !prefs.pin;
    if (prefs.pin) {
      const minute = Math.floor(second/60);
      const live = items(today).find(item => !hasDone(item) && minutes(item.start) <= minute && minutes(item.end) > minute);
      const left = live && minutes(live.end)*60 - second;
      pinned.textContent = live ? live.title + " · " + pad(Math.floor(left/60)) + ":" + pad(left%60) : "Сейчас свободно";
    }
    ui("wall-time").textContent = clock(Math.floor(second / 60) % 1440);
    const currentDay = ymd(new Date());
    if (today !== currentDay) {
      if (date === today) date = currentDay;
      today = currentDay;
      ui("wall-date").textContent = headline(today);
      render();
      return;
    }
    if (!runningItem || page !== "day") return;
    const remain = Math.max(0, minutes(runningItem.end) * 60 - second);
    const total = (minutes(runningItem.end) - minutes(runningItem.start)) * 60;
    ui("countdown").textContent = pad(Math.floor(remain / 60)) + ":" + pad(remain % 60);
    const progress = Math.max(0, Math.min(100, Math.round(100 - remain * 100 / total)));
    const meter = ui("focus-meter");
    meter.setAttribute("aria-valuenow", progress);
    meter.firstElementChild.style.width = progress + "%";
    if (remain === 0) renderDay();
  }
  function renderDay() {
    const list = items(date);
    runningItem = focusBlock(list);
    ui("days").innerHTML = weekdays.map((name, index) => {
      const day = shift(monday(date),index);
      return '<button type="button" data-action="date" data-date="' + day + '" aria-label="' + headline(day) + '" aria-pressed="' + (day === date) + '"><span>' + name + '</span>' + Number(day.slice(-2)) + '</button>';
    }).join("");
    ui("day-count").textContent = list.filter(hasDone).length + " из " + list.length + " готово";
    ui("timeline").innerHTML = list.map(item => {
      const done = hasDone(item);
      return '<div class="pr-slot" data-active="' + (item.id === runningItem?.id) + '"><time datetime="' + item.start + '">' + item.start + '<small>' + item.end + '</small></time>'
        + taskButton(item) + '<button class="pr-icon" type="button" data-action="done" data-id="' + escape(item.id) + '" data-date="' + date + '" aria-label="' + (done ? "Снять отметку" : "Отметить готовым") + ' · ' + escape(item.title) + '" aria-pressed="' + done + '">' + icon(done ? "circle-check" : "circle") + '</button></div>';
    }).join("") || '<p class="pr-empty">На этот день пока ничего нет.</p>';
    tick();
    icons();
  }
  function renderWeek() {
    ui("week-range").textContent = span(date);
    ui("week").innerHTML = weekdays.map((name, index) => {
      const day = shift(monday(date),index);
      return '<div class="pr-week-day" data-selected="' + (day === date) + '"><button type="button" data-action="open-day" data-date="' + day + '">' + name + ' · ' + shortDay(day) + '</button>'
        + (items(day).map(item => taskButton(item, {subtitle:item.start + "–" + item.end})).join("") || '<p>Свободно</p>') + '</div>';
    }).join("");
  }
  function renderSeries() {
    const rules = data.rules.filter(rule => !rule.until || rule.until >= date);
    ui("series-count").textContent = String(rules.length);
    ui("series").innerHTML = rules.map(rule => taskButton(rule, {series:true, subtitle:
      rule.days.map(day => weekdays[day]).join(", ") + " · " + rule.start + "–" + rule.end + " · " + (rule.frequency === "weekly" ? "каждую неделю" : "через неделю")
    })).join("") || '<p class="pr-empty">Добавь блок с повтором, чтобы он появился здесь.</p>';
  }
  function renderStats() {
    const list = weekdays.flatMap((_, index) => items(shift(monday(date),index)));
    const done = list.filter(hasDone);
    const time = done.reduce((sum,item) => sum + minutes(item.end) - minutes(item.start),0);
    ui("stats-period").textContent = span(date);
    ui("metrics").innerHTML = [[list.length,"По плану"],[done.length,"Готово"],[Math.floor(time/60) + " ч " + (time%60) + " м","Выполнено по времени"]].map(([value,label]) => '<div><strong>' + value + '</strong><small>' + label + '</small></div>').join("");
    ui("stats").innerHTML = Object.entries(categories).map(([key,[label]]) => {
      const count = list.filter(item => item.category === key).length;
      if (!count) return "";
      const finished = done.filter(item => item.category === key).length;
      return '<div class="pr-statline"><span>' + label + '</span><span>' + finished + ' / ' + count + '</span><div class="pr-meter" aria-hidden="true"><i style="width:' + (finished / count * 100) + '%"></i></div></div>';
    }).join("") || '<p class="pr-empty">За эту неделю пока нет блоков.</p>';
  }
  function renderInfo() {
    const inbox = cfg().inbox || [];
    ui("inbox").innerHTML = inbox.map(item => '<div class="pr-tools"><button class="pr-task" data-action="inbox-plan" data-id="' + escape(item.id) + '" type="button">' + icon("calendar-days") + '<span class="pr-task-copy"><strong>' + escape(item.title) + '</strong><small>В расписание</small></span></button><button type="button" class="pr-icon" data-action="inbox-remove" data-id="' + escape(item.id) + '" aria-label="Убрать задачу">' + icon("x") + '</button></div>').join("");
    const deadlines = [...(cfg().deadlines || [])].sort((a,b) => a.date.localeCompare(b.date));
    ui("deadline-count").textContent = String(deadlines.length);
    ui("deadlines").innerHTML = deadlines.map(({title:label, date:day, id}) => '<button class="pr-button pr-deadline" type="button" data-id="' + escape(id) + '" data-action="deadline-edit" data-date="' + day + '">'
      + icon("flag") + '<span>' + escape(label) + '</span><time datetime="' + day + '">' + shortDay(day) + '</time></button>').join("");
    notes.elements.notes.value = data.notes;
  }
  function render() {
    root.dataset.page = page;
    root.querySelectorAll("[data-view]").forEach(node => { node.hidden = node.dataset.view !== page; });
    root.querySelectorAll("[data-go]").forEach(button => {
      if (button.dataset.go === page) button.setAttribute("aria-current","page");
      else button.removeAttribute("aria-current");
    });
    root.querySelector('[data-action="add"]').hidden = !["day","week","series"].includes(page);
    ui("heading").textContent = sections[page];
    ui("heading-label").textContent = ["day","week","stats"].includes(page) ? headline(date) : "Приборка";
    if (page === "day") renderDay();
    if (page === "week") renderWeek();
    if (page === "series") renderSeries();
    if (page === "stats") renderStats();
    if (page === "info") renderInfo();
    if (page === "appearance") applyAppearance();
    icons();
  }
  function setSidebar(open) {
    root.dataset.nav = open ? "open" : "closed";
    const trigger = root.querySelector('[data-action="sidebar"]');
    const label = open ? "Свернуть панель" : "Раскрыть панель";
    trigger.setAttribute("aria-expanded", String(open));
    trigger.setAttribute("aria-label", label);
    trigger.title = label;
    trigger.dataset.tooltip = label;
  }
  function setClean(clean, trigger) {
    root.dataset.clean = String(clean);
    setSidebar(false);
    const control = root.querySelector('[data-action="clean"]');
    const label = clean ? "Показать интерфейс" : "Скрыть интерфейс";
    control.setAttribute("aria-pressed",String(clean));
    control.setAttribute("aria-label",label);
    control.title = label;
    control.dataset.tooltip = label;
    control.innerHTML = icon(clean ? "minimize" : "maximize");
    if (clean) returnFromClean = trigger;
    if (!clean && returnFromClean?.isConnected) returnFromClean.focus({preventScroll:true});
    icons();
  }
  function playVideo() {
    if (prefs.background === "video" && activeMedia?.kind === "video" && prefs.playing && !document.hidden) video.play().catch(() => {});
    else video.pause();
  }
  function applyAppearance() {
    Object.assign(root.dataset, {background:prefs.background, side:prefs.side, density:prefs.density, playing:String(prefs.playing)});
    const style = root.style;
    style.setProperty("--pr-dim", prefs.dim / 100);
    style.setProperty("--pr-rain", prefs.rain / 100);
    style.setProperty("--pr-panel-opacity", prefs.panel / 100);
    style.setProperty("--pr-fit", prefs.fit);
    style.setProperty("--pr-position", prefs.position);
    style.setProperty("--pr-accent", prefs.accent);
    const rgb = /^#[\da-f]{6}$/i.test(prefs.accent) ? prefs.accent.slice(1).match(/.{2}/g).map(hex => {
      const channel = parseInt(hex,16) / 255;
      return channel <= .04045 ? channel / 12.92 : ((channel + .055) / 1.055) ** 2.4;
    }) : [1,1,1];
    style.setProperty("--pr-on-accent", rgb[0] * .2126 + rgb[1] * .7152 + rgb[2] * .0722 > .18 ? "#121014" : "#fffafc");
    style.setProperty("--pr-base", prefs.base);
    if (!prefs.playing || !prefs.pointer || prefs.background !== "scene") resetPointer();
    for (const [key,value] of Object.entries(prefs)) {
      const field = appearance.elements.namedItem(key);
      if (field instanceof HTMLInputElement && field.type === "checkbox") field.checked = value;
      else if (field) field.value = value;
    }
    for (const key of ["dim","rain","panel"]) ui(key + "-number").value = prefs[key] + "%";
    const live = prefs.background === "scene";
    const fileMode = ["image","video"].includes(prefs.background);
    appearance.querySelector(".pr-file").hidden = !fileMode;
    appearance.elements.media.accept = prefs.background === "video" ? "video/*" : "image/*";
    ui("file-label").textContent = prefs.background === "video" ? "Видео с компьютера" : "Картинка с компьютера";
    const shownMedia = activeMedia?.kind === prefs.background;
    ui("filename").textContent = shownMedia ? activeMedia.name : "Выбери файл с устройства.";
    ui("rain-row").hidden = ui("pointer-row").hidden = !live;
    appearance.elements.playing.disabled = !live && prefs.background !== "video";
    appearance.elements.fit.disabled = appearance.elements.position.disabled = prefs.background === "plain";
    picture.hidden = !(shownMedia && prefs.background === "image");
    video.hidden = !(shownMedia && prefs.background === "video");
    const pause = root.querySelector('[data-action="pause"]');
    const label = prefs.playing ? "Пауза фона" : "Запустить движение фона";
    pause.setAttribute("aria-pressed", String(!prefs.playing));
    pause.setAttribute("aria-label", label);
    pause.title = label;
    pause.dataset.tooltip = label;
    pause.disabled = !live && !(shownMedia && prefs.background === "video");
    pause.innerHTML = icon(prefs.playing ? "pause" : "play");
    ui("scene-name").textContent = live ? "Дождь у станции" :
      prefs.background === "plain" ? "Однотонный фон" : shownMedia ?
      (prefs.background === "video" ? "Моё видео" : "Моя картинка") : "Выбери файл";
    playVideo();
    icons();
  }
  function resetPointer() {
    root.style.setProperty("--pr-x","0px");
    root.style.setProperty("--pr-y","0px");
  }
  root.addEventListener("pointermove", event => {
    if (event.pointerType === "touch" || motion.matches || !prefs.playing || !prefs.pointer || prefs.background !== "scene") return;
    const bounds = root.getBoundingClientRect();
    root.style.setProperty("--pr-x", ((event.clientX - bounds.left) / bounds.width - .5) * 12 + "px");
    root.style.setProperty("--pr-y", ((event.clientY - bounds.top) / bounds.height - .5) * 12 + "px");
  });
  root.addEventListener("pointerleave", resetPointer);
  document.addEventListener("visibilitychange", playVideo);
  function clearMedia() {
    video.pause();
    video.removeAttribute("src");
    picture.removeAttribute("src");
    if (mediaUrl) URL.revokeObjectURL(mediaUrl);
    mediaUrl = null;
    activeMedia = null;
  }
  appearance.addEventListener("input", event => {
    const field = event.target;
    if (!Object.hasOwn(prefs, field.name)) return;
    if (field.name === "background") appearance.elements.media.value = "";
    prefs[field.name] = field.type === "checkbox" ? field.checked : field.type === "range" ? Number(field.value) : field.value;
    applyAppearance();
  });
  let mediaVersion = 0;
  async function loadSavedMedia() {
    const version = ++mediaVersion;
    const kind = prefs.background;
    if (!["image","video"].includes(kind)) return;
    try {
      const file = await PriborMedia.read(kind);
      if (!file || version !== mediaVersion || prefs.background !== kind) return;
      displayFile(kind,file);
    } catch { if (version === mediaVersion) toast("Не удалось прочитать сохранённый фон."); }
  }
  function displayFile(kind,file) {
    clearMedia();
    mediaUrl = URL.createObjectURL(file);
    activeMedia = {kind, name:file.name || "Фон"};
    (kind === "video" ? video : picture).src = mediaUrl;
    applyAppearance();
  }
  appearance.addEventListener("change", async event => {
    if (event.target.name === "media") {
      const file = event.target.files[0];
      if (!file) return;
      const kind = prefs.background;
      if (!file.type.startsWith(kind + "/")) {
        toast(kind === "video" ? "Выбери видеофайл." : "Выбери файл изображения.");
        return;
      }
      const version = ++mediaVersion;
      displayFile(kind,file);
      try { await PriborMedia.put(kind,file); }
      catch { if (version === mediaVersion) toast("Фон открыт до закрытия страницы. В хранилище браузера не хватило места."); }
      return;
    }
    if (Object.hasOwn(prefs,event.target.name)) {
      saveState();
      if (event.target.name === "background") loadSavedMedia();
    }
  });
  for (const element of [picture, video]) element.addEventListener("error", () => {
    const kind = element === video ? "video" : "image";
    if (activeMedia?.kind !== kind || !element.getAttribute("src")) return;
    clearMedia();
    applyAppearance();
    toast("Файл не открылся. Попробуй другой формат.");
  });
  function setFocusTarget(trigger) {
    if (trigger?.isConnected) trigger.focus({preventScroll:true});
  }
  function nextOccurrence(rule, start) {
    const first = start > rule.date ? start : rule.date;
    for (let offset = 0; offset < 14; offset++) {
      const candidate = shift(first, offset);
      if (occurs(rule,candidate)) return candidate;
    }
    return null;
  }
  function openEditor(trigger, original = null, series = false) {
    editorReturn = trigger;
    const rule = original?.ruleId ? data.rules.find(candidate => candidate.id === original.ruleId) : null;
    context = {original, rule, customDays:Boolean(rule)};
    editing.reset();
    ui("editor-slots").hidden = true;
    const isRecurring = Boolean(rule);
    const startDay = original?.date || date;
    formField("scope").value = series ? "future" : "one";
    formField("frequency").value = rule?.frequency || (page === "series" ? "weekly" : "once");
    formField("date").value = startDay;
    formField("title").value = original?.title || "";
    formField("category").value = original?.category || "task";
    formField("start").value = original?.start || "18:00";
    formField("end").value = original?.end || "19:00";
    formField("until").value = rule?.until || "";
    formField("task").value = original?.task || "";
    formField("note").value = original?.note || "";
    const selectedDays = rule?.days || [weekday(startDay)];
    editing.querySelectorAll('[name="weekday"]').forEach(box => { box.checked = selectedDays.includes(Number(box.value)); });
    editing.querySelector(".pr-details").open = false;
    ui("scope").hidden = !isRecurring || series;
    ui("editor-kicker").textContent = series ? "Постоянное расписание" : "Расписание";
    editor.querySelector("h2").textContent = series ? "Редактировать повтор" : original ? "Редактировать блок" : "Новый блок";
    editing.querySelector('[data-action="delete"]').hidden = !original;
    updateEditor();
    editor.showModal();
    formField("title").focus({preventScroll:true});
  }
  function draft() {
    const fields = new FormData(editing);
    const repeating = (!context.rule || fields.get("scope") === "future") && fields.get("frequency") !== "once";
    return {
      fields, repeating, scope:fields.get("scope"), frequency:fields.get("frequency"),
      days:fields.getAll("weekday").map(Number), until:fields.get("until"),
      item:{date:fields.get("date"), title:fields.get("title").trim(), start:fields.get("start"), end:fields.get("end"),
        category:fields.get("category"), task:fields.get("task").trim(), note:fields.get("note").trim()}
    };
  }
  function conflicts(entry) {
    const {item, repeating, scope, frequency, days, until} = entry;
    if (!item.date || !item.start || !item.end || item.start >= item.end) return null;
    const future = {...item, frequency, days, until};
    const skipId = context.original?.id;
    for (let offset = 0; offset < (repeating ? 14 : 1); offset++) {
      const day = shift(item.date, offset);
      if (repeating && !occurs(future, day)) continue;
      const collision = items(day).find(other => other.id !== skipId && !(scope === "future" && other.ruleId === context.rule?.id) && other.start < item.end && item.start < other.end);
      if (collision) return {collision, day};
    }
    return null;
  }
  function editorMessage(text, warn = false) {
    ui("form-status").textContent = text;
    ui("form-status").dataset.conflict = String(warn);
  }
  function updateEditor() {
    const entry = draft();
    ui("editor-slots").hidden = true;
    const {scope, repeating} = entry;
    const onlyOccurrence = context.rule && scope === "one";
    ui("repeat").hidden = Boolean(onlyOccurrence);
    ui("repeat-days").hidden = !repeating;
    ui("date-label").textContent = repeating ? "Дата начала" : "Дата";
    ui("task-label").textContent = repeating ? "Задача по умолчанию" : "Задача на этот блок";
    editing.querySelector('[data-action="delete"]').textContent = context.rule && scope === "future" ? "Удалить будущие" : "Удалить блок";
    const clash = conflicts(entry);
    if (clash) {
      editorMessage("Пересечение " + shortDay(clash.day) + " с блоком «" + clash.collision.title + "» (" + clash.collision.start + "–" + clash.collision.end + ").", true);
    } else if (repeating && entry.item.date && entry.days.length) {
      const first = nextOccurrence({...entry.item, frequency:entry.frequency, days:entry.days, until:entry.until}, entry.item.date);
      const text = first ? "Первый блок · " + shortDay(first) : "В этом периоде нет выбранных дней.";
      editorMessage(text, !first);
    } else {
      editorMessage(onlyOccurrence ? "Изменение относится к выбранной дате." : "");
    }
  }
  editing.addEventListener("input", updateEditor);
  editing.addEventListener("change", event => {
    if (event.target.name === "weekday") context.customDays = true;
    if (event.target.name === "date" && !context.customDays && formField("date").value) {
      editing.querySelectorAll('[name="weekday"]').forEach(box => {box.checked = Number(box.value) === weekday(formField("date").value);});
    }
    updateEditor();
  });
  editor.addEventListener("close", () => {
    if (editorReturn?.isConnected) setFocusTarget(editorReturn);
    else setFocusTarget(root.querySelector('[data-action="add"]:not([hidden])'));
  });
  function cutRule(rule, first, replacement = null) {
    const last = shift(first,-1);
    if (last < rule.date) data.rules = data.rules.filter(candidate => candidate.id !== rule.id);
    else data.rules = data.rules.map(candidate => candidate.id === rule.id ? {...candidate, until:last} : candidate);
    for (const [key, item] of Object.entries(data.overrides)) {
      const [ruleId, day] = key.split("@");
      if (ruleId !== rule.id || day < first) continue;
      delete data.overrides[key];
      if (replacement && occurs(replacement,day)) {
        const newKey = replacement.id + "@" + day;
        data.overrides[newKey] = item ? {...item, id:newKey, ruleId:replacement.id} : null;
      }
    }
    data.done = [...new Set(data.done.flatMap(key => {
      const [ruleId, day] = key.split("@");
      if (ruleId !== rule.id || day < first) return [key];
      return replacement && occurs(replacement,day) ? [replacement.id + "@" + day] : [];
    }))];
  }
  function validate(entry) {
    const {item, repeating, scope, days, until, frequency} = entry;
    if (!item.title) return "Введи название блока.";
    if (!item.date || !item.start || !item.end) return "Укажи дату и время.";
    if (item.start >= item.end) return "Конец должен быть позже начала.";
    if (context.rule && scope === "future" && item.date < context.original.occurrenceDate) return "Для серии выбери дату этого блока или более позднюю.";
    if (repeating && !days.length) return "Выбери хотя бы один день недели.";
    if (repeating && until && until < item.date) return "Последний день должен быть не раньше даты начала.";
    if (repeating && !nextOccurrence({...item, frequency, days, until}, item.date)) return "В этом периоде нет выбранных дней.";
    return "";
  }
  function saveBlock() {
    if (!editing.reportValidity()) return;
    const entry = draft();
    const error = validate(entry);
    if (error) return editorMessage(error,true);
    const before = structuredClone(data);
    const {item, scope, repeating, frequency, days, until} = entry;
    const {original, rule} = context;
    if (rule && scope === "one") {
      data.overrides[original.id] = {...item, id:original.id, ruleId:rule.id, occurrenceDate:original.occurrenceDate};
    } else {
      const replacement = repeating ? {...item, id:id(), frequency, days, until} : null;
      if (rule) {
        delete data.overrides[original.id];
        cutRule(rule,original.occurrenceDate,replacement);
      }
      else if (original) {
        data.once = data.once.filter(candidate => candidate.id !== original.id);
        if (replacement && hasDone(original)) {
          data.done = data.done.filter(key => key !== original.id);
          if (occurs(replacement,item.date)) data.done.push(replacement.id + "@" + item.date);
        }
      }
      if (replacement) data.rules.push(replacement);
      else data.once.push({...item, id:rule ? id() : original?.id || id()});
    }
    if (page === "day" || page === "week") date = item.date;
    editor.close();
    saveState();
    if (context.inboxId) {
      const inboxItem = (cfg().inbox || []).find(item => item.id === context.inboxId);
      if (inboxItem) {
        setSettings(settings => { settings.inbox = settings.inbox.filter(item => item.id !== inboxItem.id); });
        before.restoreInbox = inboxItem;
      }
    }
    render();
    toast(repeating ? "Повтор сохранён" : "Блок сохранён", before);
  }
  editing.addEventListener("keydown", event => {
    if (event.key !== "Enter" || event.isComposing || !event.target.matches('input[type="text"]')) return;
    event.preventDefault();
    saveBlock();
  });
  function deleteBlock() {
    const {original, rule} = context;
    if (!original) return;
    const before = structuredClone(data);
    const future = rule && formField("scope").value === "future";
    if (future) cutRule(rule,original.occurrenceDate);
    else if (rule) data.overrides[original.id] = null;
    else {
      data.once = data.once.filter(item => item.id !== original.id);
      data.done = data.done.filter(key => key !== original.id);
    }
    editor.close();
    saveState();
    render();
    toast(future ? "Будущие блоки удалены" : "Блок удалён", before);
  }
  function saveNotes() {
    data.notes = notes.elements.notes.value;
    saveState();
    toast("Заметки сохранены");
  }
  root.querySelector('[data-form="inbox"]').addEventListener("submit", event => {
    event.preventDefault();
    const input = event.currentTarget.elements.inboxTitle;
    const title = input.value.trim();
    if (!title) return;
    setSettings(settings => { (settings.inbox ||= []).push({id:id(),title}); });
    input.value = "";
    renderInfo();
    icons();
  });
  function slotButtons(day, duration, original) {
    if (!day || !Number.isFinite(duration) || duration <= 0) return "Сначала укажи время начала и конца.";
    const slots = [];
    const from = day < today ? today : day;
    for (let i=0; i<8 && slots.length<3; i++) {
      const target = shift(from,i);
      let start = target === today ? Math.max(480, Math.ceil(now()/900)*15) : 480;
      const busy = items(target).filter(item => item.id !== original?.id);
      for (const item of [...busy,{start:"23:59",end:"23:59"}]) {
        if (original?.date === target && clock(start) === original.start) start += 15;
        if (start + duration <= minutes(item.start)) {
          slots.push({day:target,start:clock(start),end:clock(start+duration)});
          break;
        }
        start = Math.max(start,minutes(item.end));
      }
    }
    return slots.map(slot => '<button type="button" class="pr-button" data-action="slot" data-date="' + slot.day + '" data-start="' + slot.start + '" data-end="' + slot.end + '">' + shortDay(slot.day) + ' · ' + slot.start + '–' + slot.end + '</button>').join("") || "На ближайшие восемь дней подходящего окна нет.";
  }
  function setSlot(target) {
    formField("date").value = target.date;
    formField("start").value = target.start;
    formField("end").value = target.end;
    formField("date").dispatchEvent(new Event("change",{bubbles:true}));
  }
  let dragged;
  root.addEventListener("dragstart", event => {
    const target = event.target.closest('.pr-task[draggable="true"]');
    if (!target) return;
    dragged = items(date).find(item => item.id === target.dataset.id);
    if (!dragged) return;
    event.dataTransfer.effectAllowed = "move";
    event.dataTransfer.setData("text/plain",dragged.title);
    ui("drop-slots").innerHTML = slotButtons(date,minutes(dragged.end)-minutes(dragged.start),dragged);
    ui("drop-slots").hidden = false;
  });
  ui("drop-slots").addEventListener("dragover", event => {
    if (dragged && event.target.closest("[data-start]")) event.preventDefault();
  });
  ui("drop-slots").addEventListener("drop", event => {
    const slot = event.target.closest("[data-start]");
    if (!dragged || !slot) return;
    event.preventDefault();
    openEditor(root.querySelector('[data-action="add"]'),dragged);
    setSlot(slot.dataset);
    saveBlock();
    ui("drop-slots").hidden = true;
    dragged = null;
  });
  root.addEventListener("dragend", () => { dragged = null; ui("drop-slots").hidden = true; });
  root.addEventListener("click", event => {
    const button = event.target.closest("button");
    if (!button || button.disabled) return;
    const {action, go, id:targetId, date:targetDate, duration} = button.dataset;
    if (go) {
      page = go;
      setSidebar(false);
      render();
      return;
    }
    if (duration) {
      const start = formField("start").value;
      if (!start) return editorMessage("Сначала укажи начало блока.",true);
      const end = minutes(start) + Number(duration);
      if (end >= 1440) return editorMessage("Выбери время окончания в пределах дня.",true);
      formField("end").value = clock(end);
      updateEditor();
      return;
    }
    switch (action) {
      case "slots": {
        const {item} = draft();
        const output = ui("editor-slots");
        output.innerHTML = slotButtons(item.date,minutes(item.end)-minutes(item.start),context.original);
        output.hidden = false;
        break;
      }
      case "slot": if (editor.open) setSlot(button.dataset); break;
      case "inbox-plan": {
        const item = (cfg().inbox || []).find(task => task.id === targetId);
        if (!item) break;
        openEditor(button);
        context.inboxId = item.id;
        formField("title").value = item.title;
        break;
      }
      case "inbox-remove": {
        const found = (cfg().inbox || []).find(task => task.id === targetId);
        if (!found) break;
        setSettings(settings => { settings.inbox = settings.inbox.filter(item => item.id !== found.id); });
        toast("Задача убрана", {...structuredClone(data),restoreInbox:found});
        break;
      }
      case "sync": connectForm(); break;
      case "deadline-add": deadlineForm(); break;
      case "deadline-edit": deadlineForm(cfg().deadlines.find(item => item.id === targetId)); break;
      case "sidebar": setSidebar(root.dataset.nav !== "open"); break;
      case "clean": setClean(root.dataset.clean !== "true", button); break;
      case "pause": prefs.playing = !prefs.playing; applyAppearance(); saveState(); break;
      case "reset-appearance": ++mediaVersion; prefs = {...defaults}; clearMedia(); applyAppearance(); saveState(); break;
      case "add": openEditor(button); break;
      case "edit": {
        const item = items(targetDate).find(candidate => candidate.id === targetId);
        if (item) openEditor(button,item);
        break;
      }
      case "series-edit": {
        const rule = data.rules.find(candidate => candidate.id === targetId);
        const first = rule && nextOccurrence(rule,date);
        if (first) openEditor(button,occurrence(rule,first),true);
        else toast("У этого повтора больше нет будущих дат.");
        break;
      }
      case "close": editor.close(); break;
      case "save-block": saveBlock(); break;
      case "save-notes": saveNotes(); break;
      case "delete": deleteBlock(); break;
      case "done": {
        const before = structuredClone(data);
        const done = data.done.includes(targetId);
        data.done = done ? data.done.filter(key => key !== targetId) : [...data.done,targetId];
        render(); saveState(); toast(done ? "Отметка снята" : "Блок завершён",before);
        const next = Array.from(root.querySelectorAll('.pr-timeline [data-action="done"]')).find(control => control.dataset.id === targetId);
        setFocusTarget(next);
        break;
      }
      case "undo": {
        if (!undo) break;
        const snapshot = undo;
        data = snapshot;
        const restoreInbox = snapshot.restoreInbox;
        delete snapshot.restoreInbox;
        saveState();
        if (restoreInbox) setSettings(settings => {
          if (!(settings.inbox ||= []).some(item => item.id === restoreInbox.id)) settings.inbox.push(restoreInbox);
        });
        render();
        toast("Изменение отменено");
        break;
      }
      case "previous": date = shift(date,-1); render(); break;
      case "next": date = shift(date,1); render(); break;
      case "previous-week": date = shift(date,-7); render(); break;
      case "next-week": date = shift(date,7); render(); break;
      case "today": date = today; render(); break;
      case "open-day": page = "day"; date = targetDate; render(); break;
      case "date": {
        date = targetDate;
        render();
        setFocusTarget(ui("days").querySelector('[aria-pressed="true"]'));
        break;
      }
    }
  });
  root.addEventListener("keydown", event => {
    if (event.key !== "Escape" || editor.open) return;
    if (root.dataset.clean === "true") setClean(false);
    else if (root.dataset.nav === "open") {
      setSidebar(false);
      setFocusTarget(root.querySelector('[data-action="sidebar"]'));
    }
  });
  ui("wall-date").textContent = headline(today);
  root.querySelectorAll("[data-tooltip]").forEach(control => { control.title = control.dataset.tooltip; });
  root.dataset.wall = String(query.has("wall"));
  applyAppearance();
  render();
  window.addEventListener("pribor:data",refresh);
  document.getElementById("sheet").addEventListener("close", refresh);
  editor.addEventListener("close",refresh);
  window.initPriborPets?.(root);
  const editDate = query.get("editDate");
  if (editDate && /^\d{4}-\d{2}-\d{2}$/.test(editDate) && Number.isFinite(stamp(editDate))) {
    date = editDate;
    render();
    const block = query.get("block");
    const original = block && items(date).find(item => PriborSchedule.nativeId(item) === block);
    if (!block || original) {
      openEditor(root.querySelector('[data-action="add"]'),original);
      const start = query.get("start");
      if (!original && /^([01]\d|2[0-3]):[0-5]\d$/.test(start || "")) {
        formField("start").value = start;
        formField("end").value = clock(Math.min(1439,minutes(start)+60));
      } else if (original && query.has("move")) {
        const slot = findSlot(minutes(original.end) - minutes(original.start));
        for (const key of ["date","start","end"]) formField(key).value = slot[key];
      }
      updateEditor();
    }
    const target = new URL(location.href);
    ["editDate","block","start","move"].forEach(key => target.searchParams.delete(key));
    history.replaceState(null,"",target);
  }
  loadSavedMedia();
  let lastMinute = Math.floor(now() / 60);
  setInterval(() => {
    const minute = Math.floor(now() / 60);
    if (minute !== lastMinute && !editor.open && page === "day") renderDay();
    lastMinute = minute;
  },1000);
  setInterval(tick,1000);
})();
