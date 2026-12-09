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
runTypewriter(copyElement, 300);
//nextpage//
const NEXT_PAGE_URL = "./start.html";
const DELAY_MS = 5000; // 5 秒

const redirectTimer = setTimeout(() => {
  window.location.href = NEXT_PAGE_URL;
}, DELAY_MS);

// 若使用者離開頁面或手動提前跳轉，清掉計時器避免殘留
window.addEventListener("pagehide", () => {
  clearTimeout(redirectTimer);
});
