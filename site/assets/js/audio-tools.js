(function () {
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
      status.setAttribute("aria-live", "polite");
      scope.appendChild(status);
    }
    return status;
  }

  function setStatus(button, message) {
    var status = getStatusNode(button);
    if (status) {
      status.textContent = message;
    }
  }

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
