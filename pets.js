/* Компаньоны для сцены обоев. Хранят только выбор питомца и найденные секреты. */
(() => {
  "use strict";
  const mounted = new WeakMap();
  const storageKey = "pribor-pets-v1";
  const names = {cat: "Нори", fox: "Искра"};
  const secrets = ["stars", "train"];
  const svg = (content, viewBox) => '<svg viewBox="' + viewBox + '" fill="none" aria-hidden="true" focusable="false" xmlns="http://www.w3.org/2000/svg">' + content + '</svg>';
  const eyes = '<g class="pr-pet-eyes" fill="#24202c"><ellipse cx="46" cy="40" rx="2" ry="2.8"/><ellipse cx="65" cy="40" rx="2" ry="2.8"/></g>';
  const cat = svg(`
    <ellipse cx="55" cy="79" rx="34" ry="4" fill="#140e22" opacity=".52"/>
    <g stroke="#312638" stroke-width="2.35" stroke-linecap="round" stroke-linejoin="round">
      <path d="M66 71c8 1 13-3 12-10-1-6 1-11 6-12 4-1 7 3 5 7-2 5 3 10 0 16-3 8-14 10-24 6z" fill="#8b819a"/>
      <path d="M81 51q5-4 7 2" stroke="#eee2df" stroke-width="4"/>
      <path d="M45 49c-11 8-15 20-11 26 3 4 9 4 13 3q8 3 16 0c14 3 14-14 4-29z" fill="#b9acbc"/>
      <path d="M46 58q9 5 17-1l1 16q-9 7-20 0z" fill="#f1e3de" stroke="none"/>
      <path d="M42 69q-3 4-2 8m21-8q3 5 2 8" fill="none"/>
      <path d="M32 36 31 15q0-4 3-2l15 10q7-2 14 0l12-10q3-2 3 2l-1 21q3 12-7 17-13 7-26 2-15-5-12-19z" fill="#c9bfd0"/>
      <path d="m35 18 2 12 8-5zm38 0-8 8 8 3z" fill="#dfa9ac" stroke="none"/>
      <path d="m51 23 4 9 3-9m2 0 1 6 3-5" fill="#736682" stroke="none"/>
      <path d="M38 45q5 14 18 12 12 1 18-12-10 3-17-9-7 12-19 9z" fill="#f3e7df" stroke="none"/>
      ${eyes}
      <path d="m53 43 3 2 3-2" stroke="#71505c" stroke-width="1.7"/>
      <path d="M56 45q-1 4-4 2m4-2q1 4 4 2" fill="none" stroke-width="1.3"/>
      <path d="m39 44-8-1m9 4-8 2m37-5 8-1m-8 4 8 1" fill="none" stroke-width="1.1"/>
      <path d="M39 52q15 8 30 1l-2 6q-12 6-26-1z" fill="#d895a9"/>
      <circle cx="56" cy="59" r="3" fill="#fed187" stroke-width="1.45"/>
    </g>`, "17 8 80 76");
  const fox = svg(`
    <ellipse cx="54" cy="79" rx="35" ry="4" fill="#140e22" opacity=".52"/>
    <g stroke="#362732" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round">
      <path d="M48 63C34 66 21 60 22 47c-6 3-15 15-9 25 6 11 22 10 36 5z" fill="#ce724f"/>
      <path d="M22 47c-4 3-10 9-11 16l5-1 3 6 2-6 7 1q-6-7-6-16z" fill="#f6dfbe"/>
      <path d="M44 47c-9 7-13 25-8 29 5 5 17 3 21 3s14 2 17-2c4-7-5-24-11-29z" fill="#d88453"/>
      <path d="m45 53 10 7 10-7-4 13-5 5-5-4z" fill="#ffebc9" stroke="none"/>
      <path d="M41 68q-4 5-3 9m27-8q4 6 2 9" fill="none"/>
      <path d="m33 34 1-21q0-4 3-2l13 14q6-2 12 0l14-14q3-3 3 1l-1 22 7 10-10 1q-7 7-19 11-13-4-19-11l-10-1z" fill="#e2965d"/>
      <path d="m38 16 1 15 7-4zm36 0-8 11 9 3z" fill="#70474c" stroke="none"/>
      <path d="m31 42 10 2q7-1 15 4 8-5 14-4l12-2-7 4q-6 7-19 12-14-6-20-13z" fill="#f9e7c7" stroke="none"/>
      ${eyes}
      <path d="m53 47 6 0-3 3z" fill="#302332" stroke-width="1.2"/>
      <path d="M55 53q2 2 4 0" stroke-width="1.3"/>
      <path d="M41 54q11 8 25 3l-3 5-9 1-4 5-4-7z" fill="#83b1a7"/>
    </g>`, "5 6 85 78");
  const lantern = svg('<g stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"><path d="M9 7V5a3 3 0 0 1 6 0v2M6 8h12M8 9l-1 10h10L16 9M9 21h6"/><path d="M12 11c.5 2 2 3 2 4a2 2 0 0 1-4 0c0-1 1-2.5 2-4z" fill="currentColor" stroke="none"/></g>', "0 0 24 24");
  const stars = svg('<path d="m8 29 11-14 15 8 11-15" stroke="#f9d897" stroke-width="1" stroke-dasharray="2 3"/><g fill="#fff1bf"><path d="m8 25 1 3 3 1-3 1-1 3-1-3-3-1 3-1zM19 10l1 4 4 1-4 1-1 4-1-4-4-1 4-1zm15 9 1 3 3 1-3 1-1 3-1-3-3-1 3-1zM45 2l1.5 4.5L51 8l-4.5 1.5L45 14l-1.5-4.5L39 8l4.5-1.5z"/></g>', "0 0 54 36");
  const train = svg('<g stroke="#242235" stroke-width="2" stroke-linejoin="round"><path d="M4 21V9q0-3 3-3h38q5 0 8 4l8 10v3H4z" fill="#d7c8c8"/><path d="M4 18h54l3 3H4z" fill="#b36672" stroke="none"/><path d="M10 10h8v5h-8zm13 0h8v5h-8zm13 0h8v5h-8zm12 0 4 0 4 5h-8z" fill="#ffd38d" stroke-width="1"/><path d="M58 17h3" stroke="#fff0bf" stroke-width="3"/><circle cx="14" cy="24" r="3" fill="#494254"/><circle cx="48" cy="24" r="3" fill="#494254"/></g>', "0 0 66 29");

  function readPreferences() {
    try {
      const value = JSON.parse(localStorage.getItem(storageKey) || "{}");
      return {
        pet: ["cat", "fox", "off"].includes(value.pet) ? value.pet : "cat",
        found: secrets.filter(secret => Array.isArray(value.found) && value.found.includes(secret))
      };
    } catch {
      return {pet: "cat", found: []};
    }
  }

  window.initPriborPets = function initPriborPets(root) {
    if (!root) return;
    if (mounted.has(root)) return mounted.get(root);
    const ambient = root.querySelector(".pr-ambient");
    if (!ambient) return;
    const settings = document.createElement("fieldset");
    settings.className = "pr-panel pr-pet-settings";
    settings.innerHTML = '<legend>Питомец на обоях</legend><label>Компаньон<select name="pr-pet"><option value="cat">Нори · кот</option><option value="fox">Искра · лиса</option><option value="off">Без питомца</option></select></label><small data-pet-discoveries></small>';
    root.querySelector(".pr-appearance")?.append(settings);
    const stage = document.createElement("div");
    stage.className = "pr-pet-stage";
    stage.innerHTML = `<div class="pr-pet-prop" aria-hidden="true"></div>
      <button class="pr-pet" type="button" aria-expanded="false"><span class="pr-pet-art"></span></button>
      <div class="pr-pet-bubble" hidden><span class="pr-pet-reply"></span><button type="button" class="pr-pet-signal" aria-label="Подать сигнал фонариком" title="Подать сигнал фонариком">${lantern}</button></div>
      <span class="pr-pet-reader" role="status" aria-live="polite"></span>`;
    ambient.insertBefore(stage, ambient.querySelector(".pr-ambient-actions") || null);
    const button = stage.querySelector(".pr-pet");
    const art = stage.querySelector(".pr-pet-art");
    const bubble = stage.querySelector(".pr-pet-bubble");
    const reply = stage.querySelector(".pr-pet-reply");
    const status = stage.querySelector(".pr-pet-reader");
    const effects = stage.querySelector(".pr-pet-prop");
    const select = settings.querySelector("select");
    const discoveries = settings.querySelector("small");
    const controller = new AbortController();
    const options = {signal: controller.signal};
    let prefs = readPreferences();
    let strokes = 0;
    let signals = 0;
    let effectTimer;
    let gestureTimer;
    let handling = false;

    function syncDiscoveries() {
      const count = prefs.found.length;
      discoveries.textContent = count === 2 ? "Найдены звёздная тропа и ночной экспресс." : "Секреты станции · " + count + " из 2";
    }
    function persist() {
      try { localStorage.setItem(storageKey, JSON.stringify(prefs)); } catch { /* В режиме предпросмотра хранилище может быть недоступно. */ }
      syncDiscoveries();
    }
    function close() {
      bubble.hidden = true;
      button.setAttribute("aria-expanded", "false");
      signals = 0;
    }
    function draw() {
      stage.hidden = prefs.pet === "off";
      select.value = prefs.pet;
      art.innerHTML = prefs.pet === "fox" ? fox : cat;
      const label = "Погладить " + (names[prefs.pet] || names.cat);
      button.setAttribute("aria-label", label);
      button.title = label;
      close();
      clearTimeout(effectTimer);
      clearTimeout(gestureTimer);
      button.classList.remove("pr-pet-touched");
      effects.replaceChildren();
      status.textContent = "";
      strokes = 0;
      syncDiscoveries();
    }
    function say(message) {
      reply.textContent = message;
      status.textContent = names[prefs.pet] + ". " + message;
      bubble.hidden = false;
      button.setAttribute("aria-expanded", "true");
    }
    function discover(secret) {
      if (!prefs.found.includes(secret)) {
        prefs.found.push(secret);
        persist();
      }
      effects.dataset.effect = secret;
      effects.innerHTML = secret === "stars" ? stars : train;
      clearTimeout(effectTimer);
      effectTimer = setTimeout(() => effects.replaceChildren(), 1000);
      say(secret === "stars" ? "Нашлась звёздная тропа!" : "Ночной экспресс!");
    }
    function stroke() {
      if (handling) return;
      handling = true;
      setTimeout(() => { handling = false; }, 70);
      strokes++;
      clearTimeout(gestureTimer);
      button.classList.remove("pr-pet-touched");
      requestAnimationFrame(() => {
        if (!button.isConnected) return;
        button.classList.add("pr-pet-touched");
        gestureTimer = setTimeout(() => button.classList.remove("pr-pet-touched"), 190);
      });
      if (strokes % 3 === 0) discover("stars");
      else if (strokes % 3 === 2) say("Ещё разок?");
      else say(prefs.pet === "fox" ? "Виляет хвостом." : "Мурчит.");
    }
    button.addEventListener("click", stroke, options);
    stage.querySelector(".pr-pet-signal").addEventListener("click", () => {
      if (handling) return;
      handling = true;
      setTimeout(() => { handling = false; }, 70);
      signals++;
      if (signals === 2) {
        signals = 0;
        discover("train");
      } else say("Дай ещё один сигнал…");
    }, options);
    stage.addEventListener("keydown", event => {
      if (event.key === "Escape" && !bubble.hidden) {
        event.stopPropagation();
        close();
        button.focus({preventScroll: true});
      }
    }, options);
    root.addEventListener("pointerdown", event => {
      if (!stage.contains(event.target)) close();
    }, options);
    stage.addEventListener("focusout", event => {
      if (!stage.contains(event.relatedTarget)) close();
    }, options);
    select.addEventListener("change", () => {
      prefs.pet = select.value;
      persist();
      draw();
    }, options);
    window.addEventListener("storage", event => {
      if (event.key !== storageKey) return;
      prefs = readPreferences();
      draw();
    }, options);
    draw();
    const handle = {destroy() {
      controller.abort();
      clearTimeout(effectTimer);
      clearTimeout(gestureTimer);
      stage.remove();
      settings.remove();
      mounted.delete(root);
    }};
    mounted.set(root, handle);
    return handle;
  };
})();
