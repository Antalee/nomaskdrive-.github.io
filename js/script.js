(() => {
  const page = document.body.dataset.page;

  if (page !== "start") return;

  const screen = document.querySelector(".start-screen");
  if (!screen) return;

  const GLITCH_DURATION = 450;
  let glitchTimer = null;
  let isLeaving = false;

  // 建立電視故障特效圖層
  const glitchOverlay = document.createElement("div");
  glitchOverlay.className = "tv-glitch-overlay";
  glitchOverlay.setAttribute("aria-hidden", "true");
  screen.appendChild(glitchOverlay);

  function triggerGlitch() {
    screen.classList.remove("is-glitching");
    glitchOverlay.classList.remove("is-active");

    window.clearTimeout(glitchTimer);

    // 強制瀏覽器重新計算，讓連續點擊也能重新播放動畫
    void screen.offsetWidth;

    screen.classList.add("is-glitching");
    glitchOverlay.classList.add("is-active");

    glitchTimer = window.setTimeout(() => {
      screen.classList.remove("is-glitching");
      glitchOverlay.classList.remove("is-active");
    }, GLITCH_DURATION);
  }

  screen.addEventListener("click", (event) => {
    const startButton = event.target.closest("a.glow-button");

    if (startButton) {
      event.preventDefault();
      if (isLeaving) return;

      isLeaving = true;
      triggerGlitch();

      window.setTimeout(() => {
        window.location.href = startButton.href;
      }, GLITCH_DURATION);

      return;
    }

    triggerGlitch();
  });
})();
