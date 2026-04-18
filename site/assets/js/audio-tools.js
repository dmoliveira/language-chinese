(function () {
  function stopCurrentUtterance() {
    if ("speechSynthesis" in window) {
      window.speechSynthesis.cancel();
    }
  }

  function speakText(text, lang) {
    if (!("speechSynthesis" in window)) {
      return false;
    }

    stopCurrentUtterance();
    var utterance = new SpeechSynthesisUtterance(text);
    utterance.lang = lang || "zh-CN";
    utterance.rate = utterance.lang === "en-US" ? 0.95 : 0.82;
    utterance.pitch = 1;
    window.speechSynthesis.speak(utterance);
    return true;
  }

  function attachAudioButtons() {
    var buttons = document.querySelectorAll("[data-audio-text]");
    buttons.forEach(function (button) {
      button.addEventListener("click", function () {
        var text = button.getAttribute("data-audio-text") || "";
        var lang = button.getAttribute("data-audio-lang") || "zh-CN";
        var ok = speakText(text, lang);
        if (!ok) {
          button.setAttribute("aria-live", "polite");
          button.textContent = "Audio not supported in this browser";
        }
      });
    });

    var stopButtons = document.querySelectorAll("[data-audio-stop]");
    stopButtons.forEach(function (button) {
      button.addEventListener("click", stopCurrentUtterance);
    });
  }

  document.addEventListener("DOMContentLoaded", attachAudioButtons);
})();
