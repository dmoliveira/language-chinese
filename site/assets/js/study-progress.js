(() => {
  const key = "mandarin-study-v1";
  const intervals = [1, 3, 7, 14, 30];
  const records = new Map();
  const milestones = new Set();
  const tasks = Array.from(document.querySelectorAll("#milestones input"));
  let temporary = false;
  function load() {
    if (temporary) return;
    let saved;
    try { saved = JSON.parse(localStorage.getItem(key)); } catch { return; }
    records.clear();
    milestones.clear();
    for (const card of Array.isArray(saved?.cards) ? saved.cards : []) {
      if (typeof card?.deck !== "string" || !/^[a-z0-9-]+$/.test(card.deck) || typeof card.hanzi !== "string" ||
          !Number.isInteger(card.level) || card.level < -1 || card.level >= intervals.length ||
          !Number.isSafeInteger(card.due) || !Number.isFinite(new Date(card.due).getTime())) continue;
      records.set(`${card.deck}:${card.hanzi}`, card);
    }
    for (const id of Array.isArray(saved?.milestones) ? saved.milestones : []) milestones.add(id);
  }
  load();
  function save() {
    try {
      localStorage.setItem(key, JSON.stringify({ cards: [...records.values()], milestones: [...milestones] }));
    } catch {
      temporary = true;
      document.querySelector("#storage-note").textContent = "Storage unavailable. Progress lasts until you leave this page.";
    }
  }

  function schedule(deck, hanzi, correct) {
    const prior = records.get(`${deck}:${hanzi}`);
    const now = Date.now();
    // Extra practice before a due date must not skip intervals.
    if (correct && prior?.due > now) return prior;
    const level = correct ? Math.min((prior?.level ?? -1) + 1, intervals.length - 1) : -1;
    const due = new Date(now);
    if (correct) due.setDate(due.getDate() + intervals[level]);
    return { deck, hanzi, level, due: due.getTime() };
  }
  function rate(deck, hanzi, correct) {
    load();
    const id = `${deck}:${hanzi}`;
    const prior = records.get(id);
    const next = schedule(deck, hanzi, correct);
    if (next === prior) return () => true;
    records.set(id, next);
    save();
    return () => {
      // A newer rating in another tab wins over a stale undo.
      load();
      const current = records.get(id);
      if (current?.due !== next.due || current.level !== next.level) return false;
      if (prior) records.set(id, prior);
      else records.delete(id);
      save();
      return true;
    };
  }

  const dueNow = card => card.due <= Date.now();
  const byDate = (a, b) => a.due - b.due;
  window.studyProgress = {
    rate,
    isNew: (deck, hanzi) => !records.has(`${deck}:${hanzi}`),
    nextReview: (deck, hanzi) => schedule(deck, hanzi, true).due,
    dueCards: () => [...records.values()].filter(dueNow).sort(byDate),
    isDue: (deck, hanzi) => {
      const card = records.get(`${deck}:${hanzi}`);
      return card && dueNow(card);
    }
  };

  window.addEventListener("storage", event => {
    if (event.key !== key && event.key !== null) return;
    load();
    if (tasks.length) renderDashboard();
    else document.dispatchEvent(new Event("schedulechange"));
  });
  window.addEventListener("pageshow", event => {
    if (!event.persisted) return;
    load();
    if (tasks.length) renderDashboard();
    else document.dispatchEvent(new Event("schedulechange"));
  });
  if (!tasks.length) return;
  function updateTasks() {
    const count = tasks.filter(task => task.checked).length;
    document.querySelector("#task-progress").value = count;
    document.querySelector("#task-count").textContent = `${count} of ${tasks.length} complete`;
  }
  for (const task of tasks) {
    task.onchange = () => {
      load();
      if (task.checked) milestones.add(task.value);
      else milestones.delete(task.value);
      save();
      updateTasks();
    };
  }
  const summary = document.querySelector("#review-summary");
  const list = document.querySelector("#due-decks");
  const intro = summary.textContent;
  const dateFormat = new Intl.DateTimeFormat(undefined, { weekday: "short", month: "short", day: "numeric" });
  let wakeUp;
  function renderDashboard() {
    clearTimeout(wakeUp);
    for (const task of tasks) task.checked = milestones.has(task.value);
    updateTasks();
    const active = document.activeElement;
    const focusedDeck = list.contains(active) ? active.dataset.deck : null;
    const now = Date.now();
    const cards = [...records.values()].sort(byDate);
    const due = cards.filter(card => card.due <= now);
    const next = cards[due.length];
    if (next && !document.hidden) {
      // Wake once when the next card is due, even if the dashboard stays open.
      wakeUp = setTimeout(renderDashboard, Math.min(next.due - now, 2147483647));
    }
    const reviewAll = document.querySelector("#review-all");
    const quick = document.querySelector("#review-five");
    quick.hidden = due.length <= 5;
    reviewAll.hidden = !due.length;
    reviewAll.textContent = `Review all due (${due.length})`;
    summary.textContent = cards.length ? `${cards.length} cards practiced · ${due.length} due now` : intro;
    if (cards.length && !due.length) summary.textContent += ` · Next review: ${new Date(cards[0].due).toLocaleString()}`;
    const groups = new Map();
    for (const card of due) groups.set(card.deck, (groups.get(card.deck) || 0) + 1);
    list.replaceChildren();
    for (const [deck, count] of groups) {
      const link = document.createElement("a");
      link.dataset.deck = deck;
      link.href = `../flashcards/?deck=${encodeURIComponent(deck)}&due=1`;
      link.textContent = `${deck.replace(/-core-set$/, "").replaceAll("-", " ")} · ${count} due →`;
      list.append(link);
    }
    const upcoming = document.querySelector("#upcoming");
    const dates = new Map();
    for (const card of cards.slice(due.length)) {
      const day = dateFormat.format(card.due);
      dates.set(day, (dates.get(day) || 0) + 1);
    }
    upcoming.hidden = !dates.size;
    if (focusedDeck || (active === reviewAll && reviewAll.hidden) || (active === quick && quick.hidden) || (upcoming.contains(active) && upcoming.hidden)) {
      const target = [...list.children].find(link => link.dataset.deck === focusedDeck)
        || (reviewAll.hidden ? document.querySelector('a.button[href="../flashcards/"]') : reviewAll);
      target.focus({ preventScroll: true });
    }
    upcoming.querySelector("ul").replaceChildren(...[...dates].slice(0, 5).map(([day, count]) => {
      const item = document.createElement("li");
      item.textContent = `${day} · ${count} ${count === 1 ? "card" : "cards"}`;
      return item;
    }));
  }
  renderDashboard();
  document.addEventListener("visibilitychange", () => {
    if (document.hidden) clearTimeout(wakeUp);
    else renderDashboard();
  });
})();
