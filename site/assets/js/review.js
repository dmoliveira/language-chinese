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

  for (const link of downloads.querySelectorAll('a[href$=".json"]')) {
    const title = link.parentElement.firstChild.textContent.split(" ·")[0];
    deck.add(new Option(title, link.getAttribute("href").slice(0, -5)));
  }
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
      : total ? `Round complete! You recalled all ${total} cards.` : "Nothing due in this deck.";
    byId("restart").textContent = due.checked ? "Open full deck" : "Review again";
    undo.hidden = !lastRating;
    reset.hidden = due.checked || !card || !rounds.get(roundKey());
    byId("prompt").hidden = !card;
    byId("restart").hidden = Boolean(card);
    byId("again").hidden = byId("known").hidden = byId("answer").hidden = true;
    byId("reveal").hidden = false;
    document.querySelector("[data-audio-status]").textContent = "";
    if (card) {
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

  async function start(focus = false) {
    request?.abort();
    lastRating = null;
    undo.hidden = reset.hidden = true;
    window.speechSynthesis?.cancel();
    const controller = new AbortController();
    request = controller;
    const id = deck.value;
    byId("prompt").hidden = byId("restart").hidden = byId("again").hidden = byId("known").hidden = true;
    byId("mastered").value = 0;
    byId("review-status").textContent = "Loading cards…";
    try {
      if (!cache.has(id)) {
        const response = await fetch(`${id}.json`, { signal: controller.signal });
        if (!response.ok) throw new Error("Deck unavailable");
        const data = await response.json();
        const cards = data.map(item => ({
          hanzi: item.hanzi ?? item.front,
          pinyin: item.pinyin ?? item.back_pinyin,
          english: item.english ?? item.back_english,
        }));
        if (!cards.length || cards.some(card => !card.hanzi || !card.pinyin || !card.english)) {
          throw new Error("Incomplete deck");
        }
        cache.set(id, cards);
      }
    } catch {
      if (controller.signal.aborted) return;
      byId("review-status").textContent = "Couldn’t load this deck. Retry or use the downloads below.";
      byId("restart").textContent = "Retry";
      byId("restart").hidden = false;
      downloads.open = true;
      return;
    }
    if (controller.signal.aborted) return;
    const cards = cache.get(id);
    const restored = !due.checked && savedQueue(cards);
    queue = restored || cards.filter(card => !due.checked || studyProgress.isDue(id, card.hanzi));
    total = due.checked ? queue.length : cards.length;
    showCard(focus);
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
  for (const control of [deck, due]) control.addEventListener("change", () => { syncUrl(); start(); });
  direction.addEventListener("change", () => { syncUrl(); if (!byId("prompt").hidden) showCard(false); });
  byId("reveal").addEventListener("click", () => {
    byId("reveal").hidden = true;
    byId("hanzi").hidden = false;
    if (direction.value === "listen") byId("cue").hidden = true;
    byId("again").hidden = byId("known").hidden = byId("answer").hidden = false;
    byId("again").focus();
  });
  function rate(correct) {
    lastRating = { queue: [...queue], revert: studyProgress.rate(deck.value, queue[0].hanzi, correct) };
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
    if (cache.has(deck.value)) due.checked = false;
    syncUrl();
    start(true);
  });
  start();
})();
