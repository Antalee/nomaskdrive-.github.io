/* =========================================================
   無罩駕駛｜主要遊戲程式
   保留：Google Street View、鼻型讀取、噴嚏累積、Card、通知、音效
   影片輪替：每 4 次 Card 的 TV 雪花故障後，第 5 次 Card 播放影片
   互斥規則：每次 Card 觸發時，影片或 TV 雪花二選一，不會同時出現
========================================================= */

/* ---------------------------------------------------------
   1. Google Street View
--------------------------------------------------------- */
window.showMapLoadError = function showMapLoadError(message) {
  const mapElement = document.getElementById("map");
  const messageElement = document.getElementById("mapLoadMessage");

  console.error("Google Maps：", message);

  if (messageElement) {
    messageElement.textContent = message;
    messageElement.classList.add("is-visible");
  } else if (mapElement) {
    mapElement.textContent = message;
  }
};

window.gm_authFailure = function gm_authFailure() {
  window.showMapLoadError(
    "Google Maps API 驗證失敗。請確認 API Key 正確、已啟用 Maps JavaScript API，且網站網址符合金鑰的 HTTP Referrer 限制。",
  );
};

window.initStreetView = function initStreetView() {
  const mapElement = document.getElementById("map");
  if (!mapElement) {
    window.showMapLoadError("找不到 #map 地圖容器，請檢查 index.html。");
    return;
  }

  if (!window.google?.maps?.StreetViewPanorama) {
    window.showMapLoadError(
      "Google Maps API 已回呼，但 Street View 模組沒有載入。",
    );
    return;
  }

  const wenhuaRoad = { lat: 25.01917, lng: 121.46806 };

  try {
    const panorama = new google.maps.StreetViewPanorama(mapElement, {
      position: wenhuaRoad,
      pov: { heading: 165, pitch: 0 },
      zoom: 1,
      addressControl: true,
      linksControl: true,
      clickToGo: true,
      fullscreenControl: false,
      visible: true,
    });

    // 記錄初始位置，避免地圖第一次載入時誤觸發前進特效或隨機影片。
    let previousStreetViewPosition =
      panorama.getPosition()?.toUrlValue(6) || "";

    panorama.addListener("position_changed", () => {
      const currentPosition = panorama.getPosition()?.toUrlValue(6) || "";

      // 位置真的改變，代表玩家已經前進或切換街景。
      if (
        previousStreetViewPosition &&
        currentPosition &&
        currentPosition !== previousStreetViewPosition
      ) {
        // 街景位置改變只觸發原本的低飽和前進 CRT 特效。
        // 隨機影片不會由街景移動觸發，只能在 Card 抽選時出現。
        triggerForwardTvGlitch();
      }

      previousStreetViewPosition = currentPosition;
    });

    panorama.addListener("status_changed", () => {
      const status = panorama.getStatus();
      if (status !== google.maps.StreetViewStatus.OK) {
        window.showMapLoadError(
          `Google Maps 已載入，但這個座標沒有可用的街景影像（${status}）。請調整 wenhuaRoad 座標。`,
        );
      }
    });
  } catch (error) {
    window.showMapLoadError(`街景初始化失敗：${error.message || error}`);
  }
};

/* ---------------------------------------------------------
   2. 遊戲設定與全域狀態
--------------------------------------------------------- */
const MAX_SNEEZE_STACK = 4;

const SNEEZE_MESSAGES = [
  "最近天氣變化，流感大流行，請要去人多的地方一定要戴口罩，以避免感染。外出也多帶一件衣物，以應付天氣變化，特別是老人小孩請自行注意身體狀況",
  "連打了好幾個噴嚏還不戴口罩，影響別人不自知？",
  "打擊容貌焦慮很重要嗎？比起來你更重要的是別人健康，請反省！",
  "噴嚏一發不可收拾，空氣裡都是你的病毒，這趟無罩駕駛看起來不太妙！",
  "身體已經在抗議了還硬撐，再這樣下去不只會感冒，連路線都會看錯吧？",
  "別家孩子死不完，你是想用自己研製的生化武器減少競爭對手嗎？",
  "因為你的關係，有許多不能打疫苗的人感染流感，接著發燒演變成肺炎，請多替別人想想！",
  "「自私」、「害死別人家老人小孩」、「不負責任」這些字眼都可以形容你，請好好反省！",
];

let decayTimer = null;
let pointerDownPos = null;
let sneezeStack = 0;
let clickCount = 0;
let targetClicksForCard = getRandomThreshold(3, 4);
let lastMessageIndex = -1;

// Card 開啟期間的 TV 雜訊動畫與音效控制。
let tvStaticTimer = null;
let forwardTvStaticTimer = null;
let forwardTvStopTimer = null;
let tvAudioContext = null;
let tvNoiseSource = null;
let tvCrackleSource = null;
let tvNoiseGain = null;
let tvCrackleGain = null;
let tvAudioStopTimer = null;

// Card 特效輪替：每連續出現 4 次 TV 雪花，第 5 次 Card 改播影片。
// Card 本身仍由隨機 3～4 次點擊觸發，因此影片會在遊戲流程中自然、非固定時間出現。
const CARD_SNOWFLAKE_BEFORE_VIDEO = 1;
const RANDOM_VIDEO_FADE_MS = 190; // 配合 CSS 淡出時間，淡出結束前仍視為播放中

let cardSnowflakeCount = 0;
let randomVideoPlaying = false;
let randomVideoStopTimer = null;
let randomVideoFailureHandled = false;

function getRandomThreshold(min, max) {
  return Math.floor(Math.random() * (max - min + 1)) + min;
}

function pickNextSneezeMessage() {
  if (SNEEZE_MESSAGES.length <= 1) {
    return SNEEZE_MESSAGES[0] || "";
  }

  let nextIndex = Math.floor(Math.random() * SNEEZE_MESSAGES.length);
  if (nextIndex === lastMessageIndex) {
    nextIndex = (nextIndex + 1) % SNEEZE_MESSAGES.length;
  }

  lastMessageIndex = nextIndex;
  return SNEEZE_MESSAGES[nextIndex];
}

/* ---------------------------------------------------------
   2-1. Street View 前進時：觸發輕微 CRT 故障
--------------------------------------------------------- */
function triggerForwardTvGlitch() {
  const gameStage = document.getElementById("gameStage");
  const sneezeCard = document.getElementById("sneezeCard");

  if (!gameStage) return;

  // Card 或隨機影片已出現時，不再疊加前進用的低飽和版本。
  if (
    sneezeCard?.classList.contains("is-open") ||
    document.body.classList.contains("is-tv-damaged") ||
    randomVideoPlaying
  ) {
    return;
  }

  startForwardTvStaticVisual();
}

/* ---------------------------------------------------------
   2-2. 隨機影片：只允許在 Card 觸發時抽選
--------------------------------------------------------- */

function stopForwardTvStaticVisual() {
  const layer = document.getElementById("forwardTvGlitchLayer");
  const gameStage = document.getElementById("gameStage");
  const canvas = document.getElementById("forwardTvStaticCanvas");
  const context = canvas?.getContext("2d");

  window.clearInterval(forwardTvStaticTimer);
  window.clearTimeout(forwardTvStopTimer);
  forwardTvStaticTimer = null;
  forwardTvStopTimer = null;

  layer?.classList.remove("is-active");
  gameStage?.classList.remove("is-forward-tv-glitch");
  window.removeEventListener("resize", handleForwardTvStaticResize);

  if (canvas && context) {
    context.clearRect(0, 0, canvas.width, canvas.height);
  }
}

function startRandomVideo() {
  const layer = document.getElementById("randomVideoLayer");
  const video = document.getElementById("randomEventVideo");

  if (!layer || !video) {
    console.warn(
      "找不到隨機影片圖層，請確認 index.html 已加入 #randomVideoLayer。",
    );
    return false;
  }

  // 影片只由 Card 的輪替規則呼叫；若已有影片或 TV 雪花效果，則禁止播放。
  // 不設額外冷卻時間，影片出現頻率由「4 次雪花後第 5 次影片」控制。
  if (randomVideoPlaying || document.body.classList.contains("is-tv-damaged")) {
    return false;
  }

  window.clearTimeout(randomVideoStopTimer);
  randomVideoStopTimer = null;

  // 影片與前進用的低飽和 CRT 效果也不重疊。
  stopForwardTvStaticVisual();

  randomVideoPlaying = true;
  randomVideoFailureHandled = false;

  // 清除累積點擊，避免影片結束後立刻再次跳出 Card。
  clickCount = 0;

  layer.classList.add("is-active");

  // 隨機影片只播放一次，不循環。
  video.loop = false;
  video.muted = true;

  try {
    video.currentTime = 0;
  } catch (error) {
    // metadata 尚未載入時，忽略重設時間的錯誤。
  }

  const playPromise = video.play();
  if (playPromise && typeof playPromise.catch === "function") {
    playPromise.catch((error) => {
      fallbackToTvAfterVideoFailure(error);
    });
  }

  return true;
}

function stopRandomVideo() {
  const layer = document.getElementById("randomVideoLayer");
  const video = document.getElementById("randomEventVideo");

  // 先讓影片停止並開始淡出，但保留互斥鎖直到淡出完成。
  layer?.classList.remove("is-active");

  if (video) {
    video.pause();
    try {
      video.currentTime = 0;
    } catch (error) {
      // 影片尚未載入 metadata 時，忽略重設時間的錯誤。
    }
  }

  window.clearTimeout(randomVideoStopTimer);
  randomVideoStopTimer = window.setTimeout(() => {
    randomVideoPlaying = false;
    randomVideoStopTimer = null;
  }, RANDOM_VIDEO_FADE_MS);
}

function fallbackToTvAfterVideoFailure(error) {
  if (randomVideoFailureHandled) return;
  randomVideoFailureHandled = true;

  console.error(
    "Card 抽中影片，但影片無法播放。請確認 ./video/card-loop.mp4 路徑、檔案是否存在，以及影片是否為瀏覽器支援的 MP4 編碼。",
    error || "影片載入錯誤",
  );

  stopRandomVideo();

  // 影片播放失敗並改以雪花呈現時，保留「下一次 Card 優先重試影片」的狀態。
  cardSnowflakeCount = CARD_SNOWFLAKE_BEFORE_VIDEO;

  // 影片無法播放時，延遲到影片圖層淡出後改播 TV 雪花，避免兩者重疊。
  window.setTimeout(() => {
    randomVideoFailureHandled = false;
    const card = document.getElementById("sneezeCard");

    if (
      card?.classList.contains("is-open") &&
      !randomVideoPlaying &&
      !document.body.classList.contains("is-tv-damaged")
    ) {
      startTvStaticVisual();
      startTvStaticSound();
    }
  }, RANDOM_VIDEO_FADE_MS + 40);
}

/* ---------------------------------------------------------
   3. 鼻型圖片讀取
--------------------------------------------------------- */
function initializeNoseImage() {
  const params = new URLSearchParams(window.location.search);

  let storedNose = "nose_01";
  let storedImage = "";

  try {
    storedNose = localStorage.getItem("selectedNose") || "nose_01";
    storedImage = localStorage.getItem("selectedNextImg") || "";
  } catch (error) {
    console.warn("無法讀取 localStorage：", error);
  }

  const noseId = params.get("nose") || storedNose;
  const nextImgSrc = params.get("img") || storedImage;
  const noseImgEl = document.getElementById("noseResultImg");

  if (!noseImgEl) return;

  if (nextImgSrc) {
    noseImgEl.src = nextImgSrc;
  } else if (!noseId.includes("/")) {
    noseImgEl.src = `./img/${noseId}_next.png`;
  }

  noseImgEl.alt = `選中的鼻型：${noseId}`;
}

/* ---------------------------------------------------------
   4. 共用動畫工具
--------------------------------------------------------- */
function restartAnim(element, className, duration) {
  if (!element) return;

  element.classList.remove(className);
  void element.offsetWidth;
  element.classList.add(className);

  clearTimeout(element._animationTimer);
  element._animationTimer = window.setTimeout(() => {
    element.classList.remove(className);
  }, duration);
}

/* ---------------------------------------------------------
   5. 每次點擊：鼻涕水滴噴射
--------------------------------------------------------- */
function getNoseOrigin() {
  const noseImg = document.getElementById("noseResultImg");
  const fallback = {
    x: window.innerWidth / 2,
    y: window.innerHeight * 0.78,
  };

  if (!noseImg) return fallback;

  const rect = noseImg.getBoundingClientRect();
  if (!rect.width || !rect.height) return fallback;

  return {
    x: rect.left + rect.width / 2,
    y: rect.top + rect.height * 0.56,
  };
}

function spawnMucusBurst() {
  const layer = document.getElementById("mucusFxLayer");
  if (!layer) return;

  const { x: originX, y: originY } = getNoseOrigin();
  const screenDiagonal = Math.hypot(window.innerWidth, window.innerHeight);
  const dropCount = 60 + Math.floor(Math.random() * 21);

  for (let i = 0; i < dropCount; i += 1) {
    const drop = document.createElement("span");
    drop.className = "mucus-droplet";

    const angle = Math.PI + Math.random() * Math.PI;
    const distance = screenDiagonal * (0.24 + Math.random() * 0.48);
    const dx = Math.cos(angle) * distance;
    const dy = Math.sin(angle) * distance;
    const isLargeDrop = Math.random() < 0.16;
    const size = isLargeDrop ? 24 + Math.random() * 24 : 8 + Math.random() * 19;

    drop.style.left = `${originX}px`;
    drop.style.top = `${originY}px`;
    drop.style.setProperty("--dx", `${dx}px`);
    drop.style.setProperty("--dy", `${dy}px`);
    drop.style.setProperty("--fall", `${45 + Math.random() * 190}px`);
    drop.style.setProperty("--drop-size", `${size}px`);
    drop.style.setProperty(
      "--drop-height",
      `${size * (1.25 + Math.random() * 0.55)}px`,
    );
    drop.style.setProperty("--duration", `${0.75 + Math.random() * 0.75}s`);
    drop.style.setProperty("--rotation", `${Math.random() * 720 - 360}deg`);

    layer.appendChild(drop);
    drop.addEventListener("animationend", () => drop.remove(), { once: true });
  }

  // 額外細小飛沫，增加爆發感。
  for (let i = 0; i < 18; i += 1) {
    const mist = document.createElement("span");
    mist.className = "mucus-mist";

    const angle = Math.PI + Math.random() * Math.PI;
    const distance = screenDiagonal * (0.18 + Math.random() * 0.55);

    mist.style.left = `${originX}px`;
    mist.style.top = `${originY}px`;
    mist.style.setProperty("--dx", `${Math.cos(angle) * distance}px`);
    mist.style.setProperty("--dy", `${Math.sin(angle) * distance}px`);
    mist.style.setProperty("--duration", `${0.55 + Math.random() * 0.55}s`);

    layer.appendChild(mist);
    mist.addEventListener("animationend", () => mist.remove(), { once: true });
  }
}

/* ---------------------------------------------------------
   6. Card 開啟期間：TV 雪花雜訊、掃描線與音效
   Card 不再播放影片，影片只由隨機事件控制。
--------------------------------------------------------- */
function resizeForwardTvStaticCanvas() {
  const canvas = document.getElementById("forwardTvStaticCanvas");
  if (!canvas) return;

  const pixelRatio = 6;
  canvas.width = Math.max(160, Math.ceil(window.innerWidth / pixelRatio));
  canvas.height = Math.max(90, Math.ceil(window.innerHeight / pixelRatio));
}

function drawForwardTvStaticNoise() {
  drawTvStaticNoise("forwardTvStaticCanvas", true);
}

function startForwardTvStaticVisual() {
  const layer = document.getElementById("forwardTvGlitchLayer");
  const gameStage = document.getElementById("gameStage");
  if (!layer || !gameStage) return;

  window.clearInterval(forwardTvStaticTimer);
  window.clearTimeout(forwardTvStopTimer);

  resizeForwardTvStaticCanvas();
  drawForwardTvStaticNoise();

  layer.classList.remove("is-active");
  gameStage.classList.remove("is-forward-tv-glitch");
  void layer.offsetWidth;
  layer.classList.add("is-active");
  gameStage.classList.add("is-forward-tv-glitch");

  window.removeEventListener("resize", handleForwardTvStaticResize);
  window.addEventListener("resize", handleForwardTvStaticResize);
  forwardTvStaticTimer = window.setInterval(drawForwardTvStaticNoise, 45);

  forwardTvStopTimer = window.setTimeout(() => {
    window.clearInterval(forwardTvStaticTimer);
    forwardTvStaticTimer = null;

    layer.classList.remove("is-active");
    gameStage.classList.remove("is-forward-tv-glitch");
    window.removeEventListener("resize", handleForwardTvStaticResize);

    const canvas = document.getElementById("forwardTvStaticCanvas");
    const context = canvas?.getContext("2d");
    if (canvas && context) {
      context.clearRect(0, 0, canvas.width, canvas.height);
    }

    forwardTvStopTimer = null;
  }, 540);
}

function resizeTvStaticCanvas() {
  const canvas = document.getElementById("tvStaticCanvas");
  if (!canvas) return;

  const pixelRatio = 6;
  canvas.width = Math.max(160, Math.ceil(window.innerWidth / pixelRatio));
  canvas.height = Math.max(90, Math.ceil(window.innerHeight / pixelRatio));
}

function handleForwardTvStaticResize() {
  const layer = document.getElementById("forwardTvGlitchLayer");
  if (!layer?.classList.contains("is-active")) return;
  resizeForwardTvStaticCanvas();
  drawForwardTvStaticNoise();
}

function handleTvStaticResize() {
  if (!document.body.classList.contains("is-tv-damaged")) return;
  resizeTvStaticCanvas();
  drawTvStaticNoise();
}

function drawTvStaticNoise(canvasId = "tvStaticCanvas", lowSaturation = false) {
  const canvas = document.getElementById(canvasId);
  const context = canvas?.getContext("2d", { alpha: true });
  if (!canvas || !context) return;

  const image = context.createImageData(canvas.width, canvas.height);
  const pixels = image.data;

  for (let i = 0; i < pixels.length; i += 4) {
    const noise = Math.random();
    let alpha;

    if (lowSaturation) {
      // 前進版本：灰綠／灰白低彩度雪花。
      let shade;
      if (noise < 0.58) {
        shade = 12 + Math.floor(Math.random() * 22);
        alpha = 72;
      } else if (noise < 0.88) {
        shade = 28 + Math.floor(Math.random() * 48);
        alpha = 92;
      } else {
        shade = 78 + Math.floor(Math.random() * 66);
        alpha = 132;
      }

      pixels[i] = Math.floor(shade * 0.88);
      pixels[i + 1] = Math.floor(shade * 0.94);
      pixels[i + 2] = Math.floor(shade * 0.86);
    } else {
      // Card 版本維持原本的黑綠與螢光綠雪花效果。
      if (noise < 0.58) {
        const shade = Math.floor(Math.random() * 20);
        pixels[i] = Math.floor(shade * 0.55);
        pixels[i + 1] = shade;
        pixels[i + 2] = Math.floor(shade * 0.45);
        alpha = 75;
      } else if (noise < 0.88) {
        const shade = 18 + Math.floor(Math.random() * 48);
        pixels[i] = Math.floor(shade * 0.55);
        pixels[i + 1] = Math.floor(shade * 0.9);
        pixels[i + 2] = Math.floor(shade * 0.38);
        alpha = 105;
      } else {
        pixels[i] = 18 + Math.floor(Math.random() * 38);
        pixels[i + 1] = 145 + Math.floor(Math.random() * 110);
        pixels[i + 2] = Math.floor(Math.random() * 28);
        alpha = 190;
      }
    }

    pixels[i + 3] = alpha;
  }

  context.putImageData(image, 0, 0);
}

function startTvStaticVisual() {
  const layer = document.getElementById("tvGlitchLayer");
  const nose = document.getElementById("noseResultImg");

  // 影片播放或淡出期間，絕不啟動 TV 雪花故障圖層。
  if (randomVideoPlaying) return;

  if (!layer) {
    console.error(
      "找不到 #tvGlitchLayer，請確認 index.html 已加入電視特效圖層。",
    );
    return;
  }

  window.clearInterval(tvStaticTimer);
  resizeTvStaticCanvas();
  drawTvStaticNoise();

  layer.classList.add("is-active");
  document.body.classList.add("is-tv-damaged");

  // Card 開啟期間鼻子保持靜止；是否播放影片已在 Card 觸發時先行抽選。
  nose?.classList.remove("is-tiny-shaking", "is-card-shaking");

  window.removeEventListener("resize", handleTvStaticResize);
  window.addEventListener("resize", handleTvStaticResize);
  tvStaticTimer = window.setInterval(drawTvStaticNoise, 45);
}

function stopTvStaticVisual() {
  const layer = document.getElementById("tvGlitchLayer");

  window.clearInterval(tvStaticTimer);
  tvStaticTimer = null;
  layer?.classList.remove("is-active");
  document.body.classList.remove("is-tv-damaged");
  window.removeEventListener("resize", handleTvStaticResize);

  const canvas = document.getElementById("tvStaticCanvas");
  const context = canvas?.getContext("2d");
  if (context && canvas) {
    context.clearRect(0, 0, canvas.width, canvas.height);
  }
}

function startTvStaticSound() {
  // 影片事件不播放 TV 雜訊音效，確保兩種事件完全分開。
  if (randomVideoPlaying) return;

  const AudioContextClass = window.AudioContext || window.webkitAudioContext;
  if (!AudioContextClass) {
    console.warn("此瀏覽器不支援 Web Audio API，電視雜訊音效無法播放。");
    return;
  }

  try {
    if (!tvAudioContext) {
      tvAudioContext = new AudioContextClass();
    }

    if (tvAudioContext.state === "suspended") {
      tvAudioContext.resume().catch((error) => {
        console.warn("電視雜訊音效無法啟動：", error);
      });
    }

    // 避免重複建立多組持續播放的噪音。
    if (tvNoiseSource || tvCrackleSource) return;

    if (tvAudioStopTimer) {
      window.clearTimeout(tvAudioStopTimer);
      tvAudioStopTimer = null;
    }

    const sampleRate = tvAudioContext.sampleRate;
    const noiseBuffer = tvAudioContext.createBuffer(
      1,
      sampleRate * 2,
      sampleRate,
    );
    const noiseData = noiseBuffer.getChannelData(0);

    for (let i = 0; i < noiseData.length; i += 1) {
      noiseData[i] = (Math.random() * 2 - 1) * 0.72;
    }

    const noiseFilterHigh = tvAudioContext.createBiquadFilter();
    noiseFilterHigh.type = "highpass";
    noiseFilterHigh.frequency.value = 420;

    const noiseFilterLow = tvAudioContext.createBiquadFilter();
    noiseFilterLow.type = "lowpass";
    noiseFilterLow.frequency.value = 6200;

    tvNoiseGain = tvAudioContext.createGain();
    tvNoiseGain.gain.setValueAtTime(0.0001, tvAudioContext.currentTime);
    tvNoiseGain.gain.linearRampToValueAtTime(
      0.065,
      tvAudioContext.currentTime + 0.2,
    );

    tvNoiseSource = tvAudioContext.createBufferSource();
    tvNoiseSource.buffer = noiseBuffer;
    tvNoiseSource.loop = true;
    tvNoiseSource.connect(noiseFilterHigh);
    noiseFilterHigh.connect(noiseFilterLow);
    noiseFilterLow.connect(tvNoiseGain);
    tvNoiseGain.connect(tvAudioContext.destination);
    tvNoiseSource.start();

    // 第二層低音量脈衝雜訊，增加訊號不穩定時的細碎爆音感。
    const crackleBuffer = tvAudioContext.createBuffer(
      1,
      sampleRate,
      sampleRate,
    );
    const crackleData = crackleBuffer.getChannelData(0);

    for (let i = 0; i < crackleData.length; i += 1) {
      crackleData[i] =
        Math.random() < 0.012
          ? (Math.random() * 2 - 1) * 0.85
          : (Math.random() * 2 - 1) * 0.018;
    }

    const crackleFilter = tvAudioContext.createBiquadFilter();
    crackleFilter.type = "bandpass";
    crackleFilter.frequency.value = 2100;
    crackleFilter.Q.value = 0.7;

    tvCrackleGain = tvAudioContext.createGain();
    tvCrackleGain.gain.setValueAtTime(0.0001, tvAudioContext.currentTime);
    tvCrackleGain.gain.linearRampToValueAtTime(
      0.026,
      tvAudioContext.currentTime + 0.2,
    );

    tvCrackleSource = tvAudioContext.createBufferSource();
    tvCrackleSource.buffer = crackleBuffer;
    tvCrackleSource.loop = true;
    tvCrackleSource.connect(crackleFilter);
    crackleFilter.connect(tvCrackleGain);
    tvCrackleGain.connect(tvAudioContext.destination);
    tvCrackleSource.start();
  } catch (error) {
    console.warn("建立電視雜訊音效時發生問題：", error);
  }
}

function stopTvStaticSound() {
  if (!tvAudioContext || (!tvNoiseSource && !tvCrackleSource)) return;

  const now = tvAudioContext.currentTime;
  [tvNoiseGain, tvCrackleGain].forEach((gainNode) => {
    if (!gainNode) return;
    gainNode.gain.cancelScheduledValues(now);
    gainNode.gain.setValueAtTime(Math.max(gainNode.gain.value, 0.0001), now);
    gainNode.gain.linearRampToValueAtTime(0.0001, now + 0.18);
  });

  const noiseSourceToStop = tvNoiseSource;
  const crackleSourceToStop = tvCrackleSource;
  tvNoiseSource = null;
  tvCrackleSource = null;
  tvNoiseGain = null;
  tvCrackleGain = null;

  tvAudioStopTimer = window.setTimeout(() => {
    [noiseSourceToStop, crackleSourceToStop].forEach((source) => {
      if (!source) return;
      try {
        source.stop();
        source.disconnect();
      } catch (error) {
        // 音源已停止或中斷時，不需要額外處理。
      }
    });
    tvAudioStopTimer = null;
  }, 240);
}

/* ---------------------------------------------------------
   7. Card 開啟與關閉
--------------------------------------------------------- */
function openNextSneezeCard() {
  const card = document.getElementById("sneezeCard");
  const cardText = document.getElementById("sneezeCardText");

  // 若影片仍在播放或淡出，先不重複觸發 Card，避免事件重疊。
  if (randomVideoPlaying) return;
  if (!card) return;

  // Card 出現前先結束前進用的低飽和 CRT 效果。
  stopForwardTvStaticVisual();

  if (cardText) {
    cardText.textContent = pickNextSneezeMessage();
  }

  card.classList.remove("is-open");
  void card.offsetWidth;
  card.classList.add("is-open");

  // 輪替規則：前 4 次 Card 顯示 TV 雪花，第 5 次 Card 改播影片。
  // 影片成功啟動後重新計數；若影片無法啟動，保留計數，下一次 Card 會再次優先嘗試影片。
  if (cardSnowflakeCount >= CARD_SNOWFLAKE_BEFORE_VIDEO) {
    console.info("[Card 特效輪替] 已連續出現 4 次 TV 雪花，本次改播影片。");

    const cardVideoStarted = startRandomVideo();

    if (cardVideoStarted) {
      cardSnowflakeCount = 0;
      return;
    }

    console.warn(
      "[Card 特效輪替] 影片未能啟動，本次改播 TV 雪花；下一次 Card 仍會優先嘗試影片。",
    );
  } else {
    cardSnowflakeCount += 1;
    console.info(
      `[Card 特效輪替] TV 雪花第 ${cardSnowflakeCount}/${CARD_SNOWFLAKE_BEFORE_VIDEO} 次；下一次達到第 5 次時播放影片。`,
    );
  }

  // 影片沒有啟動時，才播放 TV 雪花及其雜訊音效。
  startTvStaticVisual();
  startTvStaticSound();
}

function closeSneezeCard() {
  const card = document.getElementById("sneezeCard");
  if (card) card.classList.remove("is-open");

  stopRandomVideo();
  stopTvStaticVisual();
  stopTvStaticSound();
}

/* ---------------------------------------------------------
   8. 原本的綠色累積濾鏡與衰減機制
--------------------------------------------------------- */
function applyFilterStack(pixelFilter) {
  if (!pixelFilter) return;

  pixelFilter.style.setProperty("--sneeze-lv", String(sneezeStack));

  if (sneezeStack <= 0) {
    pixelFilter.classList.remove("is-active");
    pixelFilter.style.opacity = "0";
    return;
  }

  pixelFilter.style.opacity = "";
  pixelFilter.classList.remove("is-active");
  void pixelFilter.offsetWidth;
  pixelFilter.classList.add("is-active");
}

function scheduleFilterDecay(pixelFilter) {
  window.clearTimeout(decayTimer);

  decayTimer = window.setTimeout(() => {
    if (sneezeStack > 0) {
      sneezeStack -= 1;
      applyFilterStack(pixelFilter);
      scheduleFilterDecay(pixelFilter);
    }
  }, 4000);
}

/* ---------------------------------------------------------
   9. 每次有效點擊：鼻子小抖動、濾鏡與隨機 Card
--------------------------------------------------------- */
function triggerSneezeVisuals() {
  const gameStage = document.getElementById("gameStage");
  const noseResultImg = document.getElementById("noseResultImg");
  const pixelFilter = document.getElementById("pixelFilter");
  const sneezeCard = document.getElementById("sneezeCard");

  // Card、隨機影片播放或淡出期間，不產生一般鼻涕噴射與點擊累積。
  if (sneezeCard?.classList.contains("is-open") || randomVideoPlaying) {
    return;
  }

  spawnMucusBurst();
  restartAnim(gameStage, "is-shaking", 660);
  restartAnim(noseResultImg, "is-tiny-shaking", 360);

  sneezeStack = Math.min(MAX_SNEEZE_STACK, sneezeStack + 1);
  applyFilterStack(pixelFilter);
  scheduleFilterDecay(pixelFilter);

  clickCount += 1;
  if (clickCount >= targetClicksForCard) {
    clickCount = 0;
    targetClicksForCard = getRandomThreshold(3, 4);
    openNextSneezeCard();
  }
}

/* ---------------------------------------------------------
   10. 系統通知：每 8 秒出現 1～3 則，單則停留 5 秒
--------------------------------------------------------- */
const SYSTEM_NOTIFICATIONS = [
  "【快訊】便利商店口罩庫存已全數售罄，現場民眾情緒激動。",
  "【系統提示】附近空氣品質不佳，未配戴口罩可能增加呼吸道不適。",
  "【路況快訊】前方路段車流密集，頭暈分心容易影響行車判斷。",
  "【健康提醒】流感流行期間，公共場所建議落實個人防護措施。",
  "【最新消息】咳嗽怪客出行，請保持社交距離並注意個人衛生。",
];

const toastControllerState = {
  intervalMs: 8000,
  staggerMs: 450,
  durationMs: 5000,
  maxVisible: 3,
  lastIndex: -1,
  loopTimer: null,
  firstBatchTimer: null,
  spawnTimers: [],
};

function pickUniqueToastMessage() {
  if (SYSTEM_NOTIFICATIONS.length <= 1) {
    return SYSTEM_NOTIFICATIONS[0] || "";
  }

  let index = Math.floor(Math.random() * SYSTEM_NOTIFICATIONS.length);
  if (index === toastControllerState.lastIndex) {
    index = (index + 1) % SYSTEM_NOTIFICATIONS.length;
  }

  toastControllerState.lastIndex = index;
  return SYSTEM_NOTIFICATIONS[index];
}

function dismissToastItem(toastElement) {
  if (!toastElement || toastElement.dataset.dismissing === "1") return;

  toastElement.dataset.dismissing = "1";
  window.clearTimeout(toastElement._hideTimer);
  toastElement.classList.remove("is-entering");
  toastElement.classList.add("is-leaving");

  window.setTimeout(() => toastElement.remove(), 470);
}

function spawnSingleToast() {
  const stack = document.getElementById("systemToastStack");
  if (!stack) return;

  const activeItems = Array.from(
    stack.querySelectorAll('.system_toast:not([data-dismissing="1"])'),
  );

  if (activeItems.length >= toastControllerState.maxVisible) {
    dismissToastItem(activeItems[0]);
  }

  const toast = document.createElement("div");
  toast.className = "system_toast is-entering";
  toast.setAttribute("role", "status");

  const paragraph = document.createElement("p");
  paragraph.className = "system_toast_text";
  paragraph.textContent = pickUniqueToastMessage();
  toast.appendChild(paragraph);
  stack.appendChild(toast);

  toast._hideTimer = window.setTimeout(() => {
    dismissToastItem(toast);
  }, toastControllerState.durationMs);
}

function triggerRandomToastBatch() {
  toastControllerState.spawnTimers.forEach((timerId) => {
    window.clearTimeout(timerId);
  });
  toastControllerState.spawnTimers = [];

  const count = Math.floor(Math.random() * 3) + 1;
  for (let i = 0; i < count; i += 1) {
    const timerId = window.setTimeout(
      () => spawnSingleToast(),
      i * toastControllerState.staggerMs,
    );
    toastControllerState.spawnTimers.push(timerId);
  }
}

function startSystemToastLoop() {
  window.clearInterval(toastControllerState.loopTimer);
  window.clearTimeout(toastControllerState.firstBatchTimer);
  toastControllerState.spawnTimers.forEach((timerId) => {
    window.clearTimeout(timerId);
  });
  toastControllerState.spawnTimers = [];

  toastControllerState.firstBatchTimer = window.setTimeout(
    triggerRandomToastBatch,
    2000,
  );

  toastControllerState.loopTimer = window.setInterval(
    triggerRandomToastBatch,
    toastControllerState.intervalMs,
  );
}

/* ---------------------------------------------------------
   11. 咳嗽音效：點擊畫面隨機播放一支
--------------------------------------------------------- */
const coughList = [
  "./audio/cough_01.mp3",
  "./audio/cough_02.mp3",
  "./audio/cough_03.mp3",
  "./audio/cough_04.mp3",
  "./audio/sneeze_01.mp3",
  "./audio/sneeze_02.mp3",
].map((source) => {
  const audio = new Audio(source);
  audio.preload = "auto";
  return audio;
});

coughList.forEach((audio) => {
  audio.addEventListener("error", () => {
    console.warn("音效載入失敗：", audio.src, audio.error?.code);
  });
});

function playRandomCough() {
  if (!coughList.length) return;

  const randomIndex = Math.floor(Math.random() * coughList.length);
  const sound = coughList[randomIndex];

  sound.currentTime = 0;
  sound.play().catch((error) => {
    console.warn("音效播放未成功：", error);
  });
}

/* ---------------------------------------------------------
   12. 初始化與點擊判斷
--------------------------------------------------------- */
document.addEventListener("DOMContentLoaded", () => {
  initializeNoseImage();
  startSystemToastLoop();

  // 隨機影片預先載入；播放完畢自動淡出，載入或播放失敗時改播 TV 雪花。
  const randomVideo = document.getElementById("randomEventVideo");

  if (randomVideo) {
    randomVideo.preload = "auto";
    randomVideo.loop = false;
    randomVideo.muted = true;
    randomVideo.playsInline = true;

    randomVideo.addEventListener(
      "loadeddata",
      () => {
        console.info(
          "隨機影片已載入：",
          randomVideo.currentSrc || randomVideo.src,
        );
      },
      { once: true },
    );

    randomVideo.addEventListener("ended", stopRandomVideo);
    randomVideo.addEventListener("error", (event) => {
      fallbackToTvAfterVideoFailure(event);
    });

    // 讓瀏覽器提早確認影片路徑與格式；不會因此直接播放。
    randomVideo.load();
  } else {
    console.error("找不到 #randomEventVideo，請確認 index.html 影片元素。");
  }

  const closeButton = document.getElementById("closeSneezeCardBtn");
  closeButton?.addEventListener("click", (event) => {
    event.stopPropagation();
    closeSneezeCard();
  });

  // 按下 Card 內部時不記錄成街景點擊。
  document.addEventListener(
    "pointerdown",
    (event) => {
      const card = document.getElementById("sneezeCard");
      if (card?.contains(event.target)) {
        pointerDownPos = null;
        return;
      }

      pointerDownPos = {
        x: event.clientX,
        y: event.clientY,
      };
    },
    true,
  );

  // 移動距離小於 6px 才視為點擊，避免拖曳街景時觸發噴嚏。
  document.addEventListener(
    "pointerup",
    (event) => {
      if (!pointerDownPos) return;

      const deltaX = event.clientX - pointerDownPos.x;
      const deltaY = event.clientY - pointerDownPos.y;
      pointerDownPos = null;

      if (Math.hypot(deltaX, deltaY) < 6) {
        triggerSneezeVisuals();
      }
    },
    true,
  );

  // 保留原本的點擊咳嗽音效。
  document.addEventListener("click", playRandomCough);
});
