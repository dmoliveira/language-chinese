(() => {
  const byId = id => document.getElementById(id);
  const deck = byId("deck");
  const downloads = byId("downloads");
  const cache = new Map();
  const direction = byId("direction");
  const due = byId("due");
  const undo = byId("undo");
  const reset = byId("reset-round");
  const rounds = new Map();
  const params = new URLSearchParams(location.search);
  due.checked = params.get("due") === "1";
  if (["english", "listen"].includes(params.get("prompt"))) direction.value = params.get("prompt");
  let queue = [];
  let total = 0;
  let request;
  let lastRating;
  let loadFailed = false;
  const titles = new Map();

  for (const link of downloads.querySelectorAll('a[href$=".json"]')) {
    const title = link.parentElement.firstChild.textContent.split(" ·")[0];
    const id = link.getAttribute("href").slice(0, -5);
    titles.set(id, title);
    deck.add(new Option(title, id));
  }
  deck.add(new Option("All due cards · mixed decks", "all"));
  const initial = params.get("deck");
  if (Array.from(deck.options).some(option => option.value === initial)) deck.value = initial;
  byId("practice").hidden = false;
  downloads.open = false;

  // Due reviews always start from the current schedule. Full rounds keep their
  // retry order in this tab only; challenge URLs never include learner progress.
  const roundKey = () => `mandarin-round-v1:${deck.value}`;
  function rememberRound() {
    if (due.checked) return;
    const key = roundKey();
    const pending = queue.length && (lastRating || total !== queue.length ||
      queue.some((card, i) => card !== cache.get(deck.value)[i]));
    const round = pending ? {
      deck: cache.get(deck.value).map(card => card.hanzi),
      remaining: queue.map(card => card.hanzi)
    } : null;
    rounds.set(key, round);
    try {
      if (round) sessionStorage.setItem(key, JSON.stringify(round));
      else sessionStorage.removeItem(key);
    } catch { /* In-memory rounds still work when switching decks. */ }
  }

  function savedQueue(cards) {
    const key = roundKey();
    if (!rounds.has(key)) {
      try { rounds.set(key, JSON.parse(sessionStorage.getItem(key))); } catch { return null; }
    }
    const round = rounds.get(key);
    if (!Array.isArray(round?.deck) || round.deck.length !== cards.length ||
        cards.some((card, i) => card.hanzi !== round.deck[i]) ||
        !Array.isArray(round.remaining) || !round.remaining.length ||
        new Set(round.remaining).size !== round.remaining.length) return null;
    const index = new Map(cards.map(card => [card.hanzi, card]));
    const pending = round.remaining.map(hanzi => index.get(hanzi));
    return pending.every(Boolean) ? pending : null;
  }

  function showCard(focus) {
    window.speechSynthesis?.cancel();
    const card = queue[0];
    byId("mastered").max = total || 1;
    byId("mastered").value = total - queue.length;
    byId("review-status").textContent = card
      ? `${total - queue.length} of ${total} learned · ${queue.length} left`
      : total ? `Round complete! You recalled all ${total} cards.` : deck.value === "all" ? "Nothing due right now." : "Nothing due in this deck.";
    byId("restart").textContent = loadFailed ? "Retry missing decks" : deck.value === "all" ? "Practice greetings" : due.checked ? "Open full deck" : "Review again";
    undo.hidden = !lastRating;
    reset.hidden = due.checked || !card || !rounds.get(roundKey());
    byId("prompt").hidden = !card;
    byId("restart").hidden = Boolean(card);
    byId("again").hidden = byId("known").hidden = byId("answer").hidden = true;
    byId("reveal").hidden = false;
    document.querySelector("[data-audio-status]").textContent = "";
    if (card) {
      byId("source-deck").hidden = deck.value !== "all";
      byId("source-deck").textContent = titles.get(card.deck);
      byId("hanzi").textContent = card.hanzi;
      byId("hanzi").hidden = direction.value !== "hanzi";
      byId("cue").hidden = direction.value === "hanzi";
      byId("cue").textContent = direction.value === "listen" ? "Listen, then repeat what you hear." : card.english;
      byId("english").hidden = direction.value === "english";
      byId("listen").dataset.audioText = card.hanzi;
      byId("pinyin").textContent = card.pinyin;
      byId("english").textContent = card.english;
    }
    if (focus) byId(card ? direction.value === "listen" ? "listen" : "reveal" : "restart").focus();
  }

  async function loadDeck(id, signal) {
    if (cache.has(id)) return;
    const response = await fetch(`${id}.json`, { signal });
    if (!response.ok) throw new Error("Deck unavailable");
    const data = await response.json();
    const cards = data.map(item => ({
      deck: id,
      hanzi: item.hanzi ?? item.front,
      pinyin: item.pinyin ?? item.back_pinyin,
      english: item.english ?? item.back_english,
    }));
    if (!cards.length || cards.some(card => [card.hanzi, card.pinyin, card.english].some(
      value => typeof value !== "string" || !value.trim()
    )) || new Set(cards.map(card => card.hanzi)).size !== cards.length) {
      throw new Error("Incomplete deck");
    }
    cache.set(id, cards);
  }

  async function start(focus = false) {
    request?.abort();
    loadFailed = false;
    byId("missing-decks").hidden = true;
    lastRating = null;
    undo.hidden = reset.hidden = true;
    window.speechSynthesis?.cancel();
    const controller = new AbortController();
    request = controller;
    const id = deck.value;
    const mixed = id === "all";
    due.disabled = mixed;
    if (mixed) due.checked = true;
    // Only fetch decks on the due list, using the published download list as an allowlist.
    const scheduled = mixed ? studyProgress.dueCards().filter(card => titles.has(card.deck)) : [];
    const ids = mixed ? [...new Set(scheduled.map(card => card.deck))] : [id];
    byId("prompt").hidden = byId("restart").hidden = byId("again").hidden = byId("known").hidden = true;
    byId("mastered").value = 0;
    byId("review-status").textContent = "Loading cards…";
    const loads = await Promise.allSettled(ids.map(name => loadDeck(name, controller.signal)));
    if (controller.signal.aborted) return;
    const missing = ids.filter((_, i) => loads[i].status === "rejected");
    loadFailed = missing.length > 0;
    if (loadFailed && missing.length === ids.length) {
      byId("review-status").textContent = "Couldn’t load this deck. Retry or use the downloads below.";
      byId("restart").textContent = "Retry";
      byId("restart").hidden = false;
      downloads.open = true;
      if (focus) byId("restart").focus();
      return;
    }
    if (loadFailed) {
      byId("missing-decks").hidden = false;
      byId("missing-decks").textContent = `Unavailable: ${missing.map(name => titles.get(name)).join(", ")}. Review the available cards now, then retry the missing decks.`;
    }
    const cards = mixed
      ? scheduled.map(item => cache.get(item.deck)?.find(card => card.hanzi === item.hanzi)).filter(Boolean)
      : cache.get(id);
    const restored = !due.checked && savedQueue(cards);
    queue = restored || cards.filter(card => !due.checked || studyProgress.isDue(card.deck, card.hanzi));
    total = due.checked ? queue.length : cards.length;
    showCard(focus);
    if (!queue.length && loadFailed) byId("review-status").textContent = "No other cards are due.";
    if (restored) byId("review-status").prepend("Resumed · ");
  }

  function syncUrl() {
    const url = new URL(location.href);
    url.searchParams.set("deck", deck.value);
    if (due.checked) url.searchParams.set("due", "1");
    else url.searchParams.delete("due");
    if (direction.value === "hanzi") url.searchParams.delete("prompt");
    else url.searchParams.set("prompt", direction.value);
    history.replaceState(history.state, "", url);
  }
  for (const control of [deck, due]) control.addEventListener("change", () => {
    if (control === deck && due.disabled) due.checked = false;
    start();
    syncUrl();
  });
  direction.addEventListener("change", () => { syncUrl(); if (!byId("prompt").hidden) showCard(false); });
  byId("reveal").addEventListener("click", () => {
    byId("reveal").hidden = true;
    byId("hanzi").hidden = false;
    if (direction.value === "listen") byId("cue").hidden = true;
    byId("again").hidden = byId("known").hidden = byId("answer").hidden = false;
    byId("again").focus();
  });
  function rate(correct) {
    lastRating = { queue: [...queue], revert: studyProgress.rate(queue[0].deck, queue[0].hanzi, correct) };
    const rated = queue.shift();
    if (!correct) queue.push(rated);
    rememberRound();
    showCard(true);
  }
  byId("again").addEventListener("click", () => rate(false));
  byId("known").addEventListener("click", () => rate(true));
  undo.addEventListener("click", () => {
    const restored = lastRating.revert();
    queue = lastRating.queue;
    lastRating = null;
    rememberRound();
    showCard(false);
    byId("reveal").click();
    byId("review-status").prepend(restored ? "Rating undone · " : "Kept a newer rating from another tab · ");
  });
  reset.addEventListener("click", () => {
    lastRating = null;
    queue = [...cache.get(deck.value)];
    rememberRound();
    showCard(true);
  });
  byId("restart").addEventListener("click", () => {
    if (!loadFailed) {
      if (deck.value === "all") deck.selectedIndex = 0;
      due.checked = false;
    }
    syncUrl();
    start(true);
  });
  byId("practice").addEventListener("keydown", event => {
    if (event.repeat || event.metaKey || event.ctrlKey || event.altKey || event.target.tagName !== "BUTTON") return;
    const id = { l: "listen", r: "reveal", 1: "again", 2: "known", u: "undo" }[event.key.toLowerCase()];
    if (!id || byId(id).closest("[hidden]")) return;
    event.preventDefault();
    byId(id).click();
  });
  start();
})();
