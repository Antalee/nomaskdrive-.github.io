// googlemap //
function initStreetView() {
  const wenhuaRoad = { lat: 25.01917, lng: 121.46806 };

  const panorama = new google.maps.StreetViewPanorama(
    document.getElementById("map"),
    {
      position: wenhuaRoad,
      pov: { heading: 165, pitch: 0 },
      zoom: 1,
      addressControl: true,
      linksControl: true,
    },
  );
}

// nose勿動 //
document.addEventListener("DOMContentLoaded", () => {
  const params = new URLSearchParams(window.location.search);

  const noseId =
    params.get("nose") || localStorage.getItem("selectedNose") || "nose_01";

  const nextImgSrc =
    params.get("img") || localStorage.getItem("selectedNextImg") || "";

  const noseImgEl = document.getElementById("noseResultImg");
  if (noseImgEl) {
    if (nextImgSrc) {
      noseImgEl.src = nextImgSrc;
    } else if (!noseId.includes("/")) {
      noseImgEl.src = `./img/${noseId}_next.png`;
    }
    noseImgEl.alt = `選中的鼻型：${noseId}`;
  }

  const closeBtn = document.getElementById("closeSneezeCardBtn");
  closeBtn?.addEventListener("click", (e) => {
    e.stopPropagation();
    closeSneezeCard();
  });
});

// 震動、復古累積濾鏡與「累積 3~4 次彈出 Card」 //
let decayTimer = null;
let pointerDownPos = null;
let sneezeStack = 0;
const MAX_SNEEZE_STACK = 4;

// 每次彈出 Card 需要的點擊次數門檻（3 或 4 次）
let clickCount = 0;
let targetClicksForCard = getRandomThreshold(3, 4);

const SNEEZE_MESSAGES = [
  "最近天氣變化，流感大流行，請要去人多的地方一定要戴口罩，以避免感染。外出也多帶一件衣物，以應付天氣變化，特別是老人小孩請自行注意身體狀況",
  "連打了好幾個噴嚏還不戴口罩，影響別人不自知？",
  "打擊容貌焦慮很重要嗎？比起來你更重要的是別人健康，請反省！",
  "噴嚏一發不可收拾，空氣裡都是你的病毒，這趟無罩駕駛看起來不太妙！",
  "身體已經在抗議了還硬撐，再這樣下去不只會感冒，連路線都會看錯吧？",
  "別家孩子死不完，你是想用自己研製的生化武器減少競爭對手嗎？",
  "因為你的關係，有許多不能打疫苗的人感染流感接著發燒演變成肺炎死亡！",
  "「自私」、「害死別人家老人小孩」、「不負責任」這些字眼都可以形容你，請好好反省！",
];

let lastMessageIndex = -1;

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

function openNextSneezeCard() {
  const card = document.getElementById("sneezeCard");
  const cardText = document.getElementById("sneezeCardText");
  if (!card) return;

  if (cardText) {
    cardText.textContent = pickNextSneezeMessage();
  }

  card.classList.remove("is-open");
  void card.offsetWidth;
  card.classList.add("is-open");
}

function closeSneezeCard() {
  const card = document.getElementById("sneezeCard");
  card?.classList.remove("is-open");
}

function restartAnim(el, className, duration) {
  if (!el) return;
  el.classList.remove(className);
  void el.offsetWidth;
  el.classList.add(className);
  clearTimeout(el._timer);
  el._timer = setTimeout(() => el.classList.remove(className), duration);
}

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
  clearTimeout(decayTimer);
  decayTimer = setTimeout(() => {
    if (sneezeStack > 0) {
      sneezeStack -= 1;
      applyFilterStack(pixelFilter);
      scheduleFilterDecay(pixelFilter);
    }
  }, 4000);
}

function triggerSneezeVisuals() {
  const gameStage = document.getElementById("gameStage");
  const noseResultImg = document.getElementById("noseResultImg");
  const pixelFilter = document.getElementById("pixelFilter");
  const sneezeCard = document.getElementById("sneezeCard");

  // Card 已經開著時先不重複觸發，等點 X 關閉後再繼續累計
  if (sneezeCard && sneezeCard.classList.contains("is-open")) {
    return;
  }

  // 每次點擊都觸發震動與復古濾鏡加重
  restartAnim(gameStage, "is-shaking", 660);
  restartAnim(noseResultImg, "is-shaking", 710);

  sneezeStack = Math.min(MAX_SNEEZE_STACK, sneezeStack + 1);
  applyFilterStack(pixelFilter);
  scheduleFilterDecay(pixelFilter);

  // 累計達 3 或 4 次才彈出 Card，並重設計數器
  clickCount += 1;
  if (clickCount >= targetClicksForCard) {
    clickCount = 0;
    targetClicksForCard = getRandomThreshold(3, 4);
    openNextSneezeCard();
  }
}

// 紀錄按下位置，避免拖曳街景視角時誤觸；點 Card 內部也不觸發新噴嚏
document.addEventListener(
  "pointerdown",
  (e) => {
    const sneezeCard = document.getElementById("sneezeCard");
    if (sneezeCard && sneezeCard.contains(e.target)) {
      pointerDownPos = null;
      return;
    }
    pointerDownPos = { x: e.clientX, y: e.clientY };
  },
  true,
);

document.addEventListener(
  "pointerup",
  (e) => {
    if (!pointerDownPos) return;
    const dx = e.clientX - pointerDownPos.x;
    const dy = e.clientY - pointerDownPos.y;
    pointerDownPos = null;

    if (Math.hypot(dx, dy) < 6) {
      triggerSneezeVisuals();
    }
  },
  true,
);
// 5. 獨立模組：右下角系統通知（隨機 1~3 則、停留 5 秒自動消失）
const SYSTEM_NOTIFICATIONS = [
  "【快訊】便利商店口罩庫存已全數售罄，現場民眾情緒激動。",
  "【系統提示】附近空氣品質不佳，未配戴口罩可能增加呼吸道不適。",
  "【路況快訊】前方路段車流密集，頭暈分心容易影響行車判斷。",
  "【健康提醒】流感流行期間，公共場所建議落實個人防護措施。",
  "【最新消息】咳嗽怪客出行，請保持社交距離並注意個人衛生。",
];

const toastControllerState = {
  intervalMs: 8000, // 每隔 8 秒跳出一批（1~3 則）
  staggerMs: 450, // 同批多則之間的錯開時間
  durationMs: 5000, // 每則停留 5 秒後自動消失
  maxVisible: 3, // 畫面最多同時顯示 3 則
  lastIndex: -1,
  loopTimer: null,
  spawnTimers: [],
};

function pickUniqueToastMessage() {
  if (SYSTEM_NOTIFICATIONS.length <= 1) {
    return SYSTEM_NOTIFICATIONS[0] || "";
  }
  let idx = Math.floor(Math.random() * SYSTEM_NOTIFICATIONS.length);
  if (idx === toastControllerState.lastIndex) {
    idx = (idx + 1) % SYSTEM_NOTIFICATIONS.length;
  }
  toastControllerState.lastIndex = idx;
  return SYSTEM_NOTIFICATIONS[idx];
}

function dismissToastItem(toastEl) {
  if (!toastEl || toastEl.dataset.dismissing === "1") return;
  toastEl.dataset.dismissing = "1";

  clearTimeout(toastEl._hideTimer);
  toastEl.classList.remove("is-entering");
  toastEl.classList.add("is-leaving");

  setTimeout(() => {
    toastEl.remove();
  }, 470);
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

  const p = document.createElement("p");
  p.className = "system_toast_text";
  p.textContent = pickUniqueToastMessage();
  toast.appendChild(p);

  stack.appendChild(toast);

  // 停留 5 秒後啟動結束動畫並消失
  toast._hideTimer = setTimeout(() => {
    dismissToastItem(toast);
  }, toastControllerState.durationMs);
}

function triggerRandomToastBatch() {
  toastControllerState.spawnTimers.forEach((id) => clearTimeout(id));
  toastControllerState.spawnTimers = [];

  const count = Math.floor(Math.random() * 3) + 1;

  for (let i = 0; i < count; i += 1) {
    const delay = i * toastControllerState.staggerMs;
    const timerId = setTimeout(() => {
      spawnSingleToast();
    }, delay);
    toastControllerState.spawnTimers.push(timerId);
  }
}

function startSystemToastLoop() {
  clearInterval(toastControllerState.loopTimer);
  toastControllerState.spawnTimers.forEach((id) => clearTimeout(id));
  toastControllerState.spawnTimers = [];

  // 進頁後等 2 秒出第一批，之後每隔 intervalMs 再跳一批
  toastControllerState.spawnTimers.push(
    setTimeout(() => {
      triggerRandomToastBatch();
    }, 2000),
  );

  toastControllerState.loopTimer = setInterval(() => {
    triggerRandomToastBatch();
  }, toastControllerState.intervalMs);
}

document.addEventListener("DOMContentLoaded", () => {
  startSystemToastLoop();
});
// 咳嗽音效//
const coughList = [
  new Audio("./audio/cough_01.mp3"),
  new Audio("./audio/cough_02.mp3"),
  new Audio("./audio/cough_03.mp3"),
  new Audio("./audio/cough_04.mp3"),
  new Audio("./audio/sneeze_01.mp3"),
  new Audio("./audio/sneeze_02.mp3"),
];

coughList.forEach((audio) => {
  audio.addEventListener("error", () => {
    console.log("ERROR CODE:", audio.src, audio.error?.code);
  });
});

// 「點擊畫面」隨機播放一支 //
document.addEventListener("click", () => {
  const randomIndex = Math.floor(Math.random() * coughList.length);
  const sound = coughList[randomIndex];

  sound.currentTime = 0;
  sound
    .play()
    .then(() => console.log("PLAY OK:", sound.src))
    .catch((e) => console.log("PLAY CATCH:", e));
});
