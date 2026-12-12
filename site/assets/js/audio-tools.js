(function () {
  var playing;
  function getStatusNode(button) {
    var scope = button.closest(".audio-cluster, .phrase-item, .panel, .hero") || button.parentElement;
    if (!scope) {
      return null;
    }

    var status = scope.querySelector("[data-audio-status]");
    if (!status) {
      status = document.createElement("p");
      status.className = "audio-status";
      status.setAttribute("data-audio-status", "true");
      scope.appendChild(status);
    }
    status.setAttribute("aria-live", "polite");
    return status;
  }

  function setStatus(button, message) {
    var status = getStatusNode(button);
    if (status) {
      status.textContent = message;
    }
  }

  function stopCurrentUtterance() {
    playing = null;
    if (window.speechSynthesis) {
      window.speechSynthesis.cancel();
    }
  }

  function speakText(text, lang, button) {
    if (!window.speechSynthesis || !window.SpeechSynthesisUtterance) {
      return false;
    }

    stopCurrentUtterance();
    var utterance = new SpeechSynthesisUtterance(text);
    playing = utterance;
    utterance.lang = lang || "zh-CN";
    utterance.rate = button.hasAttribute("data-audio-slow") ? 0.58 : utterance.lang === "en-US" ? 0.95 : 0.82;
    utterance.pitch = 1;
    utterance.onend = function () {
      if (playing === utterance && button.dataset.audioText === text) setStatus(button, "Playback finished.");
    };
    utterance.onerror = function (event) {
      if (playing === utterance && event.error !== "canceled" && event.error !== "interrupted" && button.dataset.audioText === text) {
        setStatus(button, "No audio available. Check that your device has a voice for this language.");
      }
    };
    window.speechSynthesis.speak(utterance);
    return true;
  }

  function attachAudioButtons() {
    var buttons = document.querySelectorAll("[data-audio-text]");
    buttons.forEach(function (button) {
      button.addEventListener("click", function () {
        var text = button.getAttribute("data-audio-text") || "";
        var lang = button.getAttribute("data-audio-lang") || "zh-CN";
        var ok = speakText(text, lang, button);
        if (!ok) {
          setStatus(button, "Audio playback is not supported in this browser.");
        } else {
          setStatus(button, "Playing browser-generated audio. Voice quality may vary by device.");
        }
      });
    });

    var stopButtons = document.querySelectorAll("[data-audio-stop]");
    stopButtons.forEach(function (button) {
      button.addEventListener("click", function () {
        stopCurrentUtterance();
        setStatus(button, "Audio stopped.");
      });
    });
  }

  document.addEventListener("DOMContentLoaded", attachAudioButtons);
})();
