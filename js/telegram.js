// Интеграция с Telegram Mini App (безопасно работает и в обычном браузере)
const tg = () => window.Telegram?.WebApp || null;

export function isTelegram() {
  return Boolean(tg()?.initData);
}

export function initTelegram() {
  const app = tg();
  if (!app) return;
  try {
    app.ready();
    app.expand();
    app.setHeaderColor?.('#050507');
    app.setBackgroundColor?.('#050507');
    if (typeof app.enableClosingConfirmation === 'function') {
      app.enableClosingConfirmation();
    }
    document.documentElement.classList.add('is-tg');
  } catch {}
}

export function haptic(type = 'light') {
  const hf = tg()?.HapticFeedback;
  if (!hf) return;
  try {
    if (type === 'success' || type === 'warning' || type === 'error') {
      hf.notificationOccurred(type);
    } else if (type === 'select') {
      hf.selectionChanged();
    } else {
      hf.impactOccurred(type);
    }
  } catch {}
}

let backHandler = null;
export function setTelegramBack(visible, onClick) {
  const bb = tg()?.BackButton;
  if (!bb) return;
  try {
    if (backHandler) {
      bb.offClick(backHandler);
      backHandler = null;
    }
    if (visible && typeof onClick === 'function') {
      backHandler = () => {
        haptic('light');
        onClick();
      };
      bb.onClick(backHandler);
      bb.show();
    } else {
      bb.hide();
    }
  } catch {}
}
