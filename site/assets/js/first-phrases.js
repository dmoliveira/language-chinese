const card = document.querySelector('.phrase-demo');
const phrases = [
  ['Your first greeting', '你好', 'nǐ hǎo', 'Hello'],
  ['In the morning', '早上好', 'zǎoshang hǎo', 'Good morning'],
  ['A little thanks', '谢谢', 'xièxie', 'Thank you'],
  ['A friendly reply', '不客气', 'bú kèqi', 'You’re welcome'],
  ['Until next time', '再见', 'zàijiàn', 'Goodbye'],
];
const turn = card.querySelector('.phrase-turn');
let index = 0;
function showPhrase(step) {
  index = (index + step + phrases.length) % phrases.length;
  const [label, text, pinyin, meaning] = phrases[index];
  card.querySelector('.eyebrow').textContent = label;
  card.querySelector('strong').textContent = text;
  card.querySelector('.pinyin-line').textContent = pinyin;
  card.querySelector('.pinyin-line + p').textContent = meaning;
  card.querySelectorAll('[data-audio-text]').forEach(button => button.dataset.audioText = text);
  card.querySelector('[data-audio-status]').textContent = '';
  turn.querySelector('span').textContent = `${index + 1} / ${phrases.length}`;
}
turn.querySelector('button:first-child').onclick = () => showPhrase(-1);
turn.querySelector('button:last-child').onclick = () => showPhrase(1);
turn.hidden = false;
