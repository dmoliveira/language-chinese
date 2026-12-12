(() => {
  const byId = id => document.getElementById(id);
  const deck = byId("deck");
  const downloads = byId("downloads");
  const cache = new Map();
  const direction = byId("direction");
  const spelling = byId("spelling");
  const attempt = byId("attempt");
  const feedback = byId("feedback");
  const due = byId("due");
  const fresh = byId("new-only");
  const batch = byId("batch");
  const undo = byId("undo");
  const reset = byId("reset-round");
  const rounds = new Map();
  const params = new URLSearchParams(location.search);
  due.checked = params.get("due") === "1";
  fresh.checked = !due.checked && params.get("new") === "1";
  batch.checked = params.get("batch") === "5";
  if (["english", "listen", "pinyin"].includes(params.get("prompt"))) direction.value = params.get("prompt");
  let queue = [];
  let total = 0;
  let request;
  let lastRating;
  let loadFailed = false;
  let more = 0;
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
    if (due.checked || fresh.checked) return;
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

  const tones = ["", "\u0304", "\u0301", "\u030c", "\u0300", ""];
  function normalizePinyin(value) {
    // Tone numbers end a syllable. Mark a/e first, then the o of ou,
    // otherwise the last vowel (including iu and ui).
    return value.normalize("NFKC").toLowerCase().replace(/u:|v/g, "ü")
      .replace(/([a-zü]+)([0-5])/g, (match, syllable, tone) => {
        let i = syllable.search(/[ae]|ou/);
        if (i < 0) i = syllable.search(/[iouü](?!.*[iouü])/);
        if (i < 0) return match;
        return syllable.slice(0, i + 1) + tones[tone] + syllable.slice(i + 1);
      })
      .replace(/[\s.,!?…'’。，！？-]/gu, "").normalize("NFC");
  }
  const withoutTones = value => value.normalize("NFD").replace(/[\u0300\u0301\u0304\u030c]/g, "");

  function showCard(focus) {
    window.speechSynthesis?.cancel();
    const card = queue[0];
    byId("mastered").max = total || 1;
    byId("mastered").value = total - queue.length;
    byId("review-status").textContent = card
      ? `${total - queue.length} of ${total} learned · ${queue.length} left`
      : total ? `Round complete! You recalled all ${total} ${total === 1 ? "card" : "cards"}.`
      : fresh.checked ? "You’ve practiced every card in this deck." : deck.value === "all" ? "Nothing due right now." : "Nothing due in this deck.";
    if (!card && more) byId("review-status").append(` ${more} more due.`);
    byId("restart").textContent = loadFailed ? "Retry missing decks" : more ? `Review next ${Math.min(5, more)}`
      : deck.value === "all" ? "Practice greetings" : due.checked || fresh.checked ? "Open full deck" : "Review again";
    undo.hidden = !lastRating;
    reset.hidden = due.checked || fresh.checked || !card || !rounds.get(roundKey());
    byId("prompt").hidden = !card;
    byId("restart").hidden = Boolean(card);
    byId("again").hidden = byId("known").hidden = byId("answer").hidden = true;
    byId("reveal").hidden = false;
    const typing = direction.value === "pinyin";
    spelling.hidden = !typing;
    attempt.value = feedback.textContent = "";
    attempt.removeAttribute("aria-invalid");
    document.querySelector("[data-audio-status]").textContent = "";
    if (card) {
      byId("source-deck").hidden = deck.value !== "all";
      byId("source-deck").textContent = titles.get(card.deck);
      byId("hanzi").textContent = card.hanzi;
      byId("hanzi").hidden = direction.value !== "hanzi" && !typing;
      byId("cue").hidden = !byId("hanzi").hidden;
      byId("cue").textContent = direction.value === "listen" ? "Listen, then repeat what you hear." : card.english;
      byId("english").hidden = direction.value === "english";
      byId("slow").dataset.audioText = byId("listen").dataset.audioText = card.hanzi;
      byId("pinyin").textContent = card.pinyin;
      byId("english").textContent = card.english;
    }
    if (focus) byId(!card ? "restart" : typing ? "attempt" : direction.value === "listen" ? "listen" : "reveal").focus();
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
    for (const card of cards) card.spelling = normalizePinyin(card.pinyin);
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
    fresh.parentElement.hidden = mixed;
    batch.parentElement.hidden = !mixed;
    if (mixed) {
      due.checked = true;
      fresh.checked = false;
    }
    // Only fetch decks on the due list, using the published download list as an allowlist.
    const dueNow = mixed ? studyProgress.dueCards().filter(card => titles.has(card.deck)) : [];
    const scheduled = mixed && batch.checked ? dueNow.slice(0, 5) : dueNow;
    more = dueNow.length - scheduled.length;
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
    // Don't loop on a stale schedule if an old card disappeared from the deck.
    if (!cards.length && more && !loadFailed) {
      batch.checked = false;
      syncUrl();
      return start(focus);
    }
    const restored = !due.checked && !fresh.checked && savedQueue(cards);
    queue = restored || cards.filter(card => fresh.checked
      ? studyProgress.isNew(card.deck, card.hanzi)
      : !due.checked || studyProgress.isDue(card.deck, card.hanzi));
    total = due.checked || fresh.checked ? queue.length : cards.length;
    showCard(focus);
    if (!queue.length && loadFailed) byId("review-status").textContent = "No other cards are due.";
    if (restored) byId("review-status").prepend("Resumed · ");
  }

  function syncUrl() {
    const url = new URL(location.href);
    url.searchParams.set("deck", deck.value);
    if (due.checked) url.searchParams.set("due", "1");
    else url.searchParams.delete("due");
    if (fresh.checked) url.searchParams.set("new", "1");
    else url.searchParams.delete("new");
    if (deck.value === "all" && batch.checked) url.searchParams.set("batch", "5");
    else url.searchParams.delete("batch");
    if (direction.value === "hanzi") url.searchParams.delete("prompt");
    else url.searchParams.set("prompt", direction.value);
    history.replaceState(history.state, "", url);
  }
  for (const control of [deck, due, batch, fresh]) control.addEventListener("change", () => {
    if (control === deck && due.disabled) due.checked = false;
    if (control === fresh && fresh.checked) due.checked = false;
    if (control === due && due.checked) fresh.checked = false;
    start();
    syncUrl();
  });
  direction.addEventListener("change", () => { syncUrl(); if (!byId("prompt").hidden) showCard(direction.value === "pinyin"); });
  const dateFormat = new Intl.DateTimeFormat(undefined, { dateStyle: "medium", timeStyle: "short" });
  function previewRating() {
    const card = queue[0];
    if (!card || byId("answer").hidden) return;
    const when = studyProgress.nextReview(card.deck, card.hanzi);
    byId("next-review").textContent = `Got it → review ${dateFormat.format(when)} · Again → repeat this round`;
  }
  document.addEventListener("schedulechange", previewRating);
  function reveal(matched) {
    spelling.hidden = true;
    feedback.textContent = matched ? "Correct spelling and tones. Choose a rating." : "";
    byId("reveal").hidden = true;
    byId("hanzi").hidden = false;
    if (direction.value === "listen") byId("cue").hidden = true;
    byId("again").hidden = byId("known").hidden = byId("answer").hidden = false;
    previewRating();
    byId(matched ? "known" : "again").focus();
  }
  byId("reveal").addEventListener("click", () => reveal(false));
  attempt.addEventListener("input", () => {
    attempt.removeAttribute("aria-invalid");
    feedback.textContent = "";
  });
  spelling.addEventListener("submit", event => {
    event.preventDefault();
    if (spelling.hidden || byId("prompt").hidden) return;
    const actual = normalizePinyin(attempt.value);
    const expected = queue[0].spelling;
    if (actual === expected) return reveal(true);
    const tonesOnly = withoutTones(actual) === withoutTones(expected);
    attempt.setAttribute("aria-invalid", "true");
    feedback.textContent = tonesOnly ? "The letters match. Check the tones and try again." : "Check the spelling or listen again.";
    attempt.focus();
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
    if (restored) queue = lastRating.queue;
    lastRating = null;
    rememberRound();
    showCard(!restored);
    if (restored) byId("reveal").click();
    byId("review-status").prepend(restored ? "Rating undone · " : "Kept a newer rating from another tab · ");
  });
  reset.addEventListener("click", () => {
    lastRating = null;
    queue = [...cache.get(deck.value)];
    rememberRound();
    showCard(true);
  });
  byId("restart").addEventListener("click", () => {
    if (!loadFailed && !more) {
      if (deck.value === "all") deck.selectedIndex = 0;
      due.checked = false;
      fresh.checked = false;
    }
    syncUrl();
    start(true);
  });
  byId("practice").addEventListener("keydown", event => {
    if (event.repeat && event.key === "Enter") event.preventDefault();
    if (event.repeat || event.metaKey || event.ctrlKey || event.altKey || event.target.tagName !== "BUTTON") return;
    const id = { l: "listen", s: "slow", r: "reveal", 1: "again", 2: "known", u: "undo" }[event.key.toLowerCase()];
    if (!id || byId(id).closest("[hidden]")) return;
    event.preventDefault();
    byId(id).click();
  });
  start();
})();
