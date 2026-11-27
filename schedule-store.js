// A day can inherit its A/B template or contain a complete, older snapshot.
// Keep the original documents intact and apply calendar edits on top of them.
(() => {
  const DAY = 86400000;
  const dayNumber = date => Date.parse(date + 'T12:00:00Z') / DAY;
  const weekday = date => (new Date(date + 'T12:00:00Z').getUTCDay() + 6) % 7;
  const monday = date => dayNumber(date) - weekday(date);
  const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);
  const indexById = rows => new Map(rows.map(row => [row.id, row]));
  const minutes = time => Number(time.slice(0, 2)) * 60 + Number(time.slice(3));

  function matches(rule, date) {
    return date >= rule.date && (!rule.until || date <= rule.until) &&
      rule.days.includes(weekday(date)) && (rule.frequency === 'weekly' ||
        Math.round((monday(date) - monday(rule.date)) / 7) % 2 === 0);
  }

  function occurrence(rule, date) {
    return {...rule, date, id: rule.id + '@' + date, ruleId: rule.id, occurrenceDate: date};
  }

  function legacyFields(item, task) {
    return {title: item.title || '', start: item.start, end: item.end,
      category: item.kind || 'task', task: task ?? item.task ?? '', note: item.note || ''};
  }

  // Different templates and forked days may reuse the same original item ID.
  function nativeId(item) {
    const ruleKey = item.ruleId || item.id;
    const parts = ruleKey.split('/');
    if (parts[0] === 't' && (!item.occurrenceDate || item.occurrenceDate === item.date)) return decodeURIComponent(parts[3]);
    if (parts[0] === 'o' && parts[1] === item.date) return decodeURIComponent(parts[2]);
    return item.id;
  }

  function legacyRules(state) {
    const anchor = state.settings?.anchor || '2026-10-26';
    const firstMonday = '0001-01-01';
    const firstIsB = Math.abs(Math.round((monday(firstMonday) - dayNumber(anchor)) / 7)) % 2 === 1;
    return ['a', 'b'].flatMap(key => (state.plan?.[key]?.items || []).map(item => ({
      ...legacyFields(item),
      id: ['t', key, item.day, encodeURIComponent(item.id)].join('/'),
      frequency: 'alternate', days: [item.day],
      date: (key === 'b') === firstIsB ? firstMonday : '0001-01-08'
    })));
  }

  function dateIndex(calendar) {
    const byDate = new Map();
    const add = item => {
      const entries = byDate.get(item.date) || [];
      entries.push(item);
      byDate.set(item.date, entries);
    };
    calendar.once.forEach(add);
    Object.values(calendar.overrides).forEach(item => { if (item) add(item); });
    return byDate;
  }

  function itemsForDate(calendar, date, index = dateIndex(calendar)) {
    const inherited = calendar.rules.filter(rule => matches(rule, date)).map(rule => occurrence(rule, date));
    return [...(index.get(date) || []), ...inherited.filter(item => !(item.id in calendar.overrides))]
      .sort((a, b) => a.start.localeCompare(b.start));
  }

  function buildModel(state) {
    const rules = legacyRules(state);
    const docs = Object.entries(state.days || {});
    const once = new Map(), overrides = {};
    for (const [date, doc] of docs) {
      if (!doc.items && !doc.tasks) continue;
      const dailyRules = rules.filter(rule => matches(rule, date));
      const templates = new Map(dailyRules.map(rule => [nativeId(rule), occurrence(rule, date)]));
      if (Array.isArray(doc.items)) {
        // Only the legacy templates are suppressed by an old fork. New recurrences
        // can be added to any day, including a day that was edited in the old app.
        for (const recurring of templates.values()) overrides[recurring.id] = null;
        for (const item of doc.items) {
          const fields = legacyFields(item, doc.tasks?.[item.id]);
          const template = templates.get(String(item.id));
          if (template) {
            overrides[template.id] = {...template, ...fields};
          } else {
            const id = 'o/' + date + '/' + encodeURIComponent(item.id);
            once.set(id, {...fields, id, date});
          }
        }
      } else {
        for (const [id, task] of Object.entries(doc.tasks || {})) {
          const item = templates.get(id);
          if (item) overrides[item.id] = {...item, task};
        }
      }
    }
    const canonical = indexById(rules);
    for (const [id, rule] of Object.entries(state.plan?.a?.calendarRules || {})) {
      if (rule) canonical.set(id, rule);
      else canonical.delete(id);
    }
    for (const [,doc] of docs) {
      for (const [id, item] of Object.entries(doc.calendarOnce || {})) {
        if (item) once.set(id, item);
        else once.delete(id);
      }
      for (const [id, item] of Object.entries(doc.calendarOverrides || {})) {
        // null suppresses the occurrence. false clears a legacy per-day override.
        if (item === false) delete overrides[id];
        else overrides[id] = item;
      }
    }
    const calendar = {
      once: [...once.values()], rules: [...canonical.values()], overrides, done: [],
      notes: state.settings?.notes || ''
    };
    const index = dateIndex(calendar);
    for (const [date, doc] of docs) {
      if (!doc.done || !Object.keys(doc.done).length) continue;
      for (const item of itemsForDate(calendar, date, index)) {
        if (doc.done[nativeId(item)]) calendar.done.push(item.id);
      }
    }
    return calendar;
  }

  // The adapter accepts an edit against an earlier read. Only differences between
  // those snapshots are written, so independent data pulled in the meantime survives.
  function persist(previous, next) {
    const touched = new Set();
    const day = date => {
      touched.add('days/' + date);
      return S.days[date] ||= {};
    };
    function changes(before, after, writeEntry) {
      for (const key of new Set([...before.keys(), ...after.keys()])) {
        if (!same(before.get(key), after.get(key))) writeEntry(key, before.get(key), after.get(key));
      }
    }
    const previousRules = indexById(previous.rules);
    const nextRules = indexById(next.rules);
    changes(previousRules, nextRules, (id, before, after) => {
      touched.add('plan/a');
      const rules = S.plan.a.calendarRules ||= {};
      if (after) rules[id] = structuredClone(after);
      else if (id.startsWith('t/')) rules[id] = null;
      else delete rules[id];
    });
    const previousOnce = indexById(previous.once);
    const nextOnce = indexById(next.once);
    changes(previousOnce, nextOnce, (id, before, after) => {
      // Anchor a moved one-off to its original storage document. It may move
      // multiple times; look up the existing owner without duplicating records.
      const originalDate = id.startsWith('o/') ? id.split('/')[1] :
        Object.keys(S.days).find(date => Object.hasOwn(S.days[date].calendarOnce || {}, id));
      const entries = day(originalDate || (before || after).date).calendarOnce ||= {};
      if (after) entries[id] = structuredClone(after);
      else if (id.startsWith('o/')) entries[id] = null;
      else delete entries[id];
    });
    changes(new Map(Object.entries(previous.overrides)), new Map(Object.entries(next.overrides)), (id, before, after) => {
      const entries = day(id.slice(-10)).calendarOverrides ||= {};
      if (after !== undefined) entries[id] = after && structuredClone(after);
      else if (id.startsWith('t/')) entries[id] = false;
      else delete entries[id];
    });
    function completed(calendar, onceById, rulesById) {
      const entries = new Map();
      for (const id of calendar.done) {
        let item = onceById.get(id) || calendar.overrides[id];
        if (!item) {
          const rule = rulesById.get(id.slice(0, -11));
          if (rule && matches(rule, id.slice(-10))) item = occurrence(rule, id.slice(-10));
        }
        if (!item) continue;
        const key = nativeId(item);
        entries.set(JSON.stringify([item.date,key]), {date:item.date,key,k:item.category,m:minutes(item.end) - minutes(item.start)});
      }
      return entries;
    }
    changes(completed(previous,previousOnce,previousRules), completed(next,nextOnce,nextRules), (_, before, after) => {
      const {date,key} = after || before;
      const marks = day(date).done ||= {};
      if (after) marks[key] = {k:after.k, m:after.m};
      else delete marks[key];
    });
    if (previous.notes !== next.notes) {
      S.settings = {...cfg(), notes:next.notes};
      touched.add('settings/main');
    }
    invalidate();
    for (const path of touched) write(path);
  }

  let cached;
  function invalidate() { cached = undefined; }
  function resolveLegacy(state,date) {
    if (!cached || cached.days !== state.days || cached.plan !== state.plan || cached.settings !== state.settings) {
      const calendar = buildModel(state);
      cached = {days:state.days, plan:state.plan, settings:state.settings, calendar, index:dateIndex(calendar)};
    }
    return itemsForDate(cached.calendar,date,cached.index).map(item => ({
      id:nativeId(item), title:item.title, kind:item.category, start:item.start, end:item.end, task:item.task, note:item.note || ''
    }));
  }
  globalThis.PriborSchedule = {
    read:() => structuredClone(buildModel(S)), model:buildModel, persist, resolveLegacy, nativeId, itemsForDate, invalidate
  };
})();
