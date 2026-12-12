(() => {
  const byId = id => document.getElementById(id);
  const deck = byId("deck");
  const downloads = byId("downloads");
  const cache = new Map();
  let queue = [];
  let request;

  for (const link of downloads.querySelectorAll('a[href$=".json"]')) {
    const title = link.parentElement.firstChild.textContent.split(" ·")[0];
    deck.add(new Option(title, link.getAttribute("href").slice(0, -5)));
  }
  const initial = new URLSearchParams(location.search).get("deck");
  if (Array.from(deck.options).some(option => option.value === initial)) deck.value = initial;
  byId("practice").hidden = false;
  downloads.open = false;

  function showCard(focus) {
    const total = cache.get(deck.value).length;
    const card = queue[0];
    byId("mastered").max = total;
    byId("mastered").value = total - queue.length;
    byId("review-status").textContent = card
      ? `${total - queue.length} of ${total} learned · ${queue.length} left`
      : `Round complete! You recalled all ${total} cards.`;
    byId("prompt").hidden = !card;
    byId("restart").hidden = Boolean(card);
    byId("again").hidden = byId("known").hidden = byId("answer").hidden = true;
    byId("reveal").hidden = false;
    document.querySelector("[data-audio-status]").textContent = "";
    if (card) {
      byId("hanzi").textContent = card.hanzi;
      byId("listen").dataset.audioText = card.hanzi;
      byId("pinyin").textContent = card.pinyin;
      byId("english").textContent = card.english;
    }
    if (focus) byId(card ? "reveal" : "restart").focus();
  }

  async function start(focus = false) {
    request?.abort();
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
    byId("restart").textContent = "Review again";
    queue = cache.get(id).slice();
    showCard(focus);
  }

  deck.addEventListener("change", () => {
    const url = new URL(location.href);
    url.searchParams.set("deck", deck.value);
    history.replaceState(history.state, "", url);
    start();
  });
  byId("reveal").addEventListener("click", () => {
    byId("reveal").hidden = true;
    byId("again").hidden = byId("known").hidden = byId("answer").hidden = false;
    byId("again").focus();
  });
  byId("again").addEventListener("click", () => {
    queue.push(queue.shift());
    showCard(true);
  });
  byId("known").addEventListener("click", () => {
    queue.shift();
    showCard(true);
  });
  byId("restart").addEventListener("click", () => start(true));
  start();
})();
