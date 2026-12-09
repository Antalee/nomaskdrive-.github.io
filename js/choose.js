//  輪播功能//
const slides = Array.from(document.querySelectorAll("#myCarousel .slide-item"));
const prevBtn = document.getElementById("prevBtn");
const nextBtn = document.getElementById("nextBtn");
let currentIndex = 0;

function renderCarousel() {
  const total = slides.length;
  if (total === 0) return;

  const prevIndex = (currentIndex - 1 + total) % total;
  const nextIndex = (currentIndex + 1) % total;

  slides.forEach((slide, idx) => {
    slide.classList.remove("is-active", "is-prev", "is-next");

    if (idx === currentIndex) {
      slide.classList.add("is-active");
    } else if (idx === prevIndex && total > 1) {
      slide.classList.add("is-prev");
    } else if (idx === nextIndex && total > 2) {
      slide.classList.add("is-next");
    }
  });
}

prevBtn.addEventListener("click", () => {
  currentIndex = (currentIndex - 1 + slides.length) % slides.length;
  renderCarousel();
});

nextBtn.addEventListener("click", () => {
  currentIndex = (currentIndex + 1) % slides.length;
  renderCarousel();
});

renderCarousel();

// 打字機//
const copyElement = document.querySelector(".main_copy_text");

function runTypewriter(element, typingSpeed = 90) {
  if (!element) return;

  // 讀取 HTML 寫好的文字//
  const fullText = element.textContent.trim();
  element.textContent = "";

  let index = 0;

  function step() {
    if (index < fullText.length) {
      element.textContent += fullText.charAt(index);
      index++;
      setTimeout(step, typingSpeed);
    }
  }

  step();
}

//速度控制//
runTypewriter(copyElement, 200);

// 按下確認按鈕，帶入選中的鼻子與下一頁圖片跳轉到下一頁
const confirmBtn = document.getElementById("confirmBtn");

confirmBtn?.addEventListener("click", () => {
  const activeSlide = slides[currentIndex];
  if (!activeSlide) return;

  const selectedNose = activeSlide.dataset.nose || `nose_${currentIndex + 1}`;
  const currentImgSrc =
    activeSlide.querySelector("img")?.getAttribute("src") || "";

  // 優先讀取 data-next-img；若沒寫則退回用原本的圖片路徑
  const nextImgSrc = activeSlide.dataset.nextImg || currentImgSrc;

  localStorage.setItem("selectedNose", selectedNose);
  localStorage.setItem("selectedNextImg", nextImgSrc);

  // 同時把 nextImg 帶在網址參數裡，確保第二頁一定拿得到
  window.location.href = `./gamepage.html?nose=${encodeURIComponent(selectedNose)}&img=${encodeURIComponent(nextImgSrc)}`;
});
