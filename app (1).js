// ==========================================
// НАСТРОЙКИ РЕКВИЗИТОВ И КЛЮЧЕЙ (ВПИШИ СВОИ)
// ==========================================
const PAYMENT_CONFIG = {
  sbpLink: "https://qr.nspk.ru/placeholder", // Твоя платёжная ссылка СБП из банка
  sbpPhone: "+7 (999) 000-00-00",            // Твой номер телефона для перевода по СБП
  sbpBankName: "Т-Банк / Сбер",              // Название твоего банка
  tonAddress: "UQC_placeholder_ton_wallet_address_here", // Твой адрес кошелька TON
  usdtTrc20Address: "TPlaceholderUSDTtrc20WalletAddressHere", // Твой адрес USDT (TRC-20)
  imgbbApiKey: "", // Бесплатный API ключ с api.imgbb.com (для загрузки фото счётчиков)
  rateRub: 167.19, // Курс 1 ILD в рублях
  rateUsdt: 1.55   // Курс 1 ILD в USDT
};

// ==========================================
// СОСТОЯНИЕ ПРИЛОЖЕНИЯ (STATE)
// ==========================================
let state = {
  balanceIld: parseFloat(localStorage.getItem('boi_balance')) || 100.00,
  mode: 'send',      // 'send' | 'request'
  tab: 'sbp',        // 'sbp' | 'crypto' | 'receipt'
  cryptoCoin: 'USDT',
  recipient: '@murmururmurur',
  payAmount: 16719,
  receiveAmount: 100.00,
  bonusClaimed: localStorage.getItem('boi_bonus_claimed') === 'true',
  history: JSON.parse(localStorage.getItem('boi_history') || '[]'),
  meters: JSON.parse(localStorage.getItem('boi_meters') || JSON.stringify({
    coldPrev: 120, coldCurr: 125, coldTariff: 55, coldPhoto: '',
    hotPrev: 80, hotCurr: 83, hotTariff: 240, hotPhoto: '',
    elecPrev: 3400, elecCurr: 3550, elecTariff: 6.5, elecPhoto: ''
  }))
};

// Инициализация Telegram WebApp если открыто внутри ТГ
const tg = window.Telegram && window.Telegram.WebApp ? window.Telegram.WebApp : null;
if (tg) {
  tg.ready();
  tg.expand();
}

function haptic(type = 'light') {
  if (tg && tg.HapticFeedback) {
    if (type === 'success') tg.HapticFeedback.notificationOccurred('success');
    else tg.HapticFeedback.impactOccurred(type);
  }
}

// ==========================================
// ИНИЦИАЛИЗАЦИЯ ПРИ ЗАГРУЗКЕ
// ==========================================
document.addEventListener('DOMContentLoaded', () => {
  initBubbles();
  parseUrlParams();
  updateBalanceUI();
  syncInputsFromMode();
  renderHistory();
  initMetersUI();
});

// Чтение параметров из URL (?mode=send&tab=sbp&sum=5000&to=@ilya или ?meters=...)
function parseUrlParams() {
  const params = new URLSearchParams(window.location.search);
  
  if (params.has('meters')) {
    try {
      const decoded = JSON.parse(decodeURIComponent(escape(atob(params.get('meters')))));
      openLandlordModal(decoded);
      return;
    } catch (e) {
      console.error('Ошибка чтения данных счётчиков:', e);
    }
  }

  if (params.has('mode')) {
    const m = params.get('mode');
    if (m === 'send' || m === 'request') state.mode = m;
  }
  if (params.has('tab')) {
    const t = params.get('tab');
    if (['sbp', 'crypto', 'receipt'].includes(t)) state.tab = t;
  }
  if (params.has('to')) {
    state.recipient = params.get('to');
  }
  if (params.has('sum')) {
    const s = parseFloat(params.get('sum'));
    if (!isNaN(s) && s > 0) {
      state.payAmount = s;
      recalcFromPay();
    }
  }
  
  // Обновляем активные кнопки в UI
  document.getElementById('modeSendBtn').classList.toggle('active', state.mode === 'send');
  document.getElementById('modeRequestBtn').classList.toggle('active', state.mode === 'request');
  document.querySelectorAll('.sub-tab').forEach(btn => {
    btn.classList.toggle('active', btn.dataset.tab === state.tab);
  });
}

// ==========================================
// ПУЗЫРИ FRUTIGER AERO
// ==========================================
function initBubbles() {
  const container = document.getElementById('bubblesContainer');
  if (!container) return;
  const count = 9;
  for (let i = 0; i < count; i++) {
    spawnBubble(container, true);
  }
}

function spawnBubble(container, randomY = false) {
  const b = document.createElement('div');
  b.className = 'aero-bubble';
  const size = Math.floor(Math.random() * 44) + 22;
  b.style.width = `${size}px`;
  b.style.height = `${size}px`;
  b.style.left = `${Math.floor(Math.random() * 88) + 4}%`;
  const duration = Math.floor(Math.random() * 12) + 12;
  b.style.animationDuration = `${duration}s`;
  if (randomY) {
    b.style.animationDelay = `-${Math.floor(Math.random() * duration)}s`;
  }
  b.addEventListener('click', (e) => {
    e.stopPropagation();
    haptic('medium');
    b.classList.add('pop');
    setTimeout(() => {
      b.remove();
      spawnBubble(container, false);
    }, 240);
  });
  container.appendChild(b);
}

// ==========================================
// БАЛАНС И КАЛЬКУЛЯТОР ОБМЕНА
// ==========================================
function updateBalanceUI() {
  const intPart = Math.floor(state.balanceIld);
  const decPart = (state.balanceIld - intPart).toFixed(2).substring(1); // .00
  const rubTotal = Math.round(state.balanceIld * PAYMENT_CONFIG.rateRub).toLocaleString('ru-RU');
  
  document.getElementById('balanceInt').textContent = intPart;
  document.getElementById('balanceDec').textContent = decPart;
  document.getElementById('balanceRub').textContent = `≈ ${rubTotal} ₽`;
  
  if (state.bonusClaimed) {
    const banner = document.getElementById('bonusBanner');
    if (banner) {
      banner.innerHTML = `<span class="clover">✓</span> <span>Бонус 50 ILD уже зачислен на баланс</span>`;
    }
  }
}

function setMode(newMode) {
  haptic('light');
  state.mode = newMode;
  document.getElementById('modeSendBtn').classList.toggle('active', newMode === 'send');
  document.getElementById('modeRequestBtn').classList.toggle('active', newMode === 'request');
  syncInputsFromMode();
}

function setTab(newTab) {
  haptic('light');
  state.tab = newTab;
  document.querySelectorAll('.sub-tab').forEach(btn => {
    btn.classList.toggle('active', btn.dataset.tab === newTab);
  });
  syncInputsFromMode();
}

function syncInputsFromMode() {
  const payLabel = document.getElementById('payLabel');
  const receiveLabel = document.getElementById('receiveLabel');
  const payBadge = document.getElementById('payBadge');
  const swapHint = document.getElementById('swapHint');
  const recipientDisplay = document.getElementById('recipientDisplay');
  const recipientAvatar = document.getElementById('recipientAvatar');
  const reqInputWrap = document.getElementById('requestDetailsWrap');
  const reqInput = document.getElementById('requestContactInput');

  if (state.mode === 'send') {
    reqInputWrap.style.display = 'none';
    receiveLabel.innerHTML = `Receive <span class="edit-hint" onclick="editRecipient()">изменить ✎</span>`;
    recipientDisplay.textContent = state.recipient;
    recipientAvatar.textContent = state.recipient.replace('@', '').charAt(0).toUpperCase() || 'M';

    if (state.tab === 'sbp') {
      payLabel.textContent = 'Pay (RUB)';
      payBadge.innerHTML = `<span class="currency-icon rub">₽</span> RUB`;
      swapHint.textContent = `Zero-Fee SBP Transfer • 1 ILD = ${PAYMENT_CONFIG.rateRub} ₽`;
    } else if (state.tab === 'crypto') {
      payLabel.textContent = `Pay (${state.cryptoCoin})`;
      payBadge.innerHTML = `<span class="currency-icon usdt">₮</span> ${state.cryptoCoin} ▾`;
      swapHint.textContent = `Zero-Fee Crypto Transfer • TON / TRC-20`;
    } else {
      payLabel.textContent = 'Pay (RUB)';
      payBadge.innerHTML = `<span class="currency-icon rub">₽</span> RUB`;
      swapHint.textContent = `Official Bank of Ilya Digital Receipt`;
    }
  } else {
    // Режим REQUEST (Запросить у меня)
    reqInputWrap.style.display = 'block';
    payLabel.textContent = state.tab === 'crypto' ? `Request (${state.cryptoCoin})` : 'Request (RUB)';
    payBadge.innerHTML = state.tab === 'crypto'
      ? `<span class="currency-icon usdt">₮</span> ${state.cryptoCoin} ▾`
      : `<span class="currency-icon rub">₽</span> RUB`;
    receiveLabel.textContent = 'Equivalent in ILD';
    recipientDisplay.textContent = 'From @ilya';
    recipientAvatar.textContent = 'I';

    if (state.tab === 'sbp') {
      reqInput.placeholder = 'Ваш номер телефона или карта для СБП...';
      swapHint.textContent = `Запрос перевода по СБП от Bank of Ilya`;
    } else if (state.tab === 'crypto') {
      reqInput.placeholder = `Ваш адрес кошелька ${state.cryptoCoin} (TON / TRC-20)...`;
      swapHint.textContent = `Запрос крипто-перевода без комиссии`;
    } else {
      reqInput.placeholder = 'Комментарий к запросу (например, за ужин)...';
      swapHint.textContent = `Формирование квитанции на запрос средств`;
    }
  }

  recalcFromPay();
}

function toggleCryptoCoin() {
  if (state.tab !== 'crypto') return;
  haptic('light');
  state.cryptoCoin = state.cryptoCoin === 'USDT' ? 'TON' : 'USDT';
  const rate = state.cryptoCoin === 'USDT' ? PAYMENT_CONFIG.rateUsdt : 0.32;
  state.payAmount = +(state.receiveAmount * rate).toFixed(2);
  document.getElementById('payInput').value = state.payAmount;
  syncInputsFromMode();
}

function recalcFromPay() {
  const val = parseFloat(document.getElementById('payInput').value) || 0;
  state.payAmount = val;
  let rate = PAYMENT_CONFIG.rateRub;
  if (state.tab === 'crypto') {
    rate = state.cryptoCoin === 'USDT' ? PAYMENT_CONFIG.rateUsdt : 0.32;
  }
  state.receiveAmount = +(val / rate).toFixed(2);
  document.getElementById('receiveInput').value = state.receiveAmount;
  updateMainButtonText();
}

function recalcFromReceive() {
  const val = parseFloat(document.getElementById('receiveInput').value) || 0;
  state.receiveAmount = val;
  let rate = PAYMENT_CONFIG.rateRub;
  if (state.tab === 'crypto') {
    rate = state.cryptoCoin === 'USDT' ? PAYMENT_CONFIG.rateUsdt : 0.32;
  }
  state.payAmount = state.tab === 'crypto' ? +(val * rate).toFixed(2) : Math.round(val * rate);
  document.getElementById('payInput').value = state.payAmount;
  updateMainButtonText();
}

function flipDirection() {
  haptic('light');
  setMode(state.mode === 'send' ? 'request' : 'send');
}

function updateMainButtonText() {
  const btn = document.getElementById('mainActionBtn');
  const ild = state.receiveAmount.toFixed(2);
  if (state.mode === 'send') {
    if (state.tab === 'receipt') {
      btn.textContent = `Выписать чек ${ild} ILD ›`;
    } else {
      btn.textContent = `Отправить ${state.recipient} ›`;
    }
  } else {
    btn.textContent = `Запросить ${ild} ILD ›`;
  }
}

function editRecipient() {
  const next = prompt('Введите ник (@username) или имя получателя:', state.recipient);
  if (next && next.trim()) {
    state.recipient = next.trim();
    syncInputsFromMode();
  }
}

// ==========================================
// ГЛАВНАЯ КНОПКА И АНИМАЦИЯ SEND.MP4
// ==========================================
function handleMainAction() {
  haptic('medium');
  const ildStr = state.receiveAmount.toFixed(2);
  
  // Настройка динамических стеклянных плашек поверх видео send.mp4
  const overlay = document.getElementById('sendOverlay');
  const vdo = document.getElementById('videoDynamicOverlay');
  const video = document.getElementById('sendVideo');
  
  document.getElementById('vdoAmount').textContent = `${ildStr} ILD`;
  document.getElementById('vdoSub').textContent = state.mode === 'send' ? 'Мгновенный перевод' : 'Запрос перевода';
  document.getElementById('vdoBtnText').textContent = state.mode === 'send'
    ? `Отправить ${ildStr} ILD ›`
    : `Запросить ${ildStr} ILD ›`;

  overlay.classList.add('open');
  vdo.style.opacity = '1';

  // Прячем плашки через 0.95 сек, когда в видео начинается "Проверка транзакции..."
  const hideTimer = setTimeout(() => {
    vdo.style.opacity = '0';
  }, 950);

  let finished = false;
  const finishAnimation = () => {
    if (finished) return;
    finished = true;
    clearTimeout(hideTimer);
    overlay.classList.remove('open');
    vdo.style.opacity = '0';
    executeAfterAnimation();
  };

  // Закрытие по тапу или по окончании видео (с запасным таймером 2.4 сек)
  overlay.onclick = finishAnimation;
  if (video) {
    video.currentTime = 0;
    video.play().catch(() => {});
    video.onended = finishAnimation;
  }
  setTimeout(finishAnimation, 2400);
}

function executeAfterAnimation() {
  haptic('success');
  const ild = state.receiveAmount.toFixed(2);
  const rub = Math.round(state.receiveAmount * PAYMENT_CONFIG.rateRub);

  if (state.mode === 'send') {
    addHistoryItem(
      state.tab === 'crypto' ? `Перевод ${state.cryptoCoin} → ${state.recipient}` : `Перевод СБП → ${state.recipient}`,
      `-${ild} ILD (${rub.toLocaleString('ru-RU')} ₽)`
    );
    if (state.tab === 'receipt') {
      openReceiptModal('ОТПРАВЛЕНО', `${ild} ILD`, `${rub.toLocaleString('ru-RU')} ₽`, state.recipient);
    } else {
      openPaymentModal();
    }
  } else {
    const reqContact = document.getElementById('requestContactInput').value.trim() || 'Не указано';
    addHistoryItem(`Запрос средств (${state.tab.toUpperCase()})`, `+${ild} ILD (${rub.toLocaleString('ru-RU')} ₽)`);
    openReceiptModal('ЗАПРОС СРЕДСТВ', `${ild} ILD`, `${rub.toLocaleString('ru-RU')} ₽`, `От @ilya • Реквизиты: ${reqContact}`);
  }
}

// ==========================================
// ОКНО ОПЛАТЫ (СБП / КРИПТА)
// ==========================================
function openPaymentModal() {
  const body = document.getElementById('paymentModalBody');
  const ild = state.receiveAmount.toFixed(2);
  const rub = Math.round(state.receiveAmount * PAYMENT_CONFIG.rateRub).toLocaleString('ru-RU');

  if (state.tab === 'sbp') {
    body.innerHTML = `
      <div class="pay-detail-box">
        <div class="pay-detail-row"><span>Сумма к переводу:</span><strong>${rub} ₽ (${ild} ILD)</strong></div>
        <div class="pay-detail-row"><span>Банк получателя:</span><strong>${PAYMENT_CONFIG.sbpBankName}</strong></div>
        <div class="pay-detail-row"><span>Номер СБП:</span><strong>${PAYMENT_CONFIG.sbpPhone}</strong></div>
      </div>
      <a href="${PAYMENT_CONFIG.sbpLink}" target="_blank" class="glossy-btn" style="display:block;text-decoration:none;margin-bottom:10px;">
        Открыть банк по СБП (${rub} ₽) ›
      </a>
      <button class="secondary-glass-btn" onclick="copyText('${PAYMENT_CONFIG.sbpPhone}', 'Номер телефона скопирован!')">
        Скопировать номер телефона
      </button>
    `;
  } else {
    const addr = state.cryptoCoin === 'TON' ? PAYMENT_CONFIG.tonAddress : PAYMENT_CONFIG.usdtTrc20Address;
    body.innerHTML = `
      <div class="pay-detail-box">
        <div class="pay-detail-row"><span>К оплате:</span><strong>${state.payAmount} ${state.cryptoCoin} (${ild} ILD)</strong></div>
        <div class="pay-detail-row"><span>Сеть:</span><strong>${state.cryptoCoin === 'TON' ? 'TON Network' : 'TRON (TRC-20)'}</strong></div>
        <div class="crypto-addr-box">${addr}</div>
      </div>
      <button class="glossy-btn" style="margin-bottom:10px;" onclick="copyText('${addr}', 'Адрес ${state.cryptoCoin} скопирован!')">
        Скопировать адрес ${state.cryptoCoin} ›
      </button>
      <button class="secondary-glass-btn" onclick="closeModal('paymentModal'); openReceiptModal('ОПЛАТА CRYPTO', '${ild} ILD', '${state.payAmount} ${state.cryptoCoin}', '${state.recipient}')">
        Я перевёл — открыть чек
      </button>
    `;
  }
  openModal('paymentModal');
}

// ==========================================
// КВИТАНЦИЯ И ГЕНЕРАЦИЯ PNG ЧЕРЕЗ CANVAS
// ==========================================
let currentReceiptData = {};

function openReceiptModal(statusText, ildText, fiatText, partyText) {
  const txId = 'IL-' + Math.floor(100000 + Math.random() * 900000);
  const dateStr = new Date().toLocaleString('ru-RU', { day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit' });
  currentReceiptData = { statusText, ildText, fiatText, partyText, txId, dateStr };

  document.getElementById('receiptStatusBadge').textContent = statusText;
  document.getElementById('receiptIld').textContent = ildText;
  document.getElementById('receiptFiat').textContent = fiatText;
  document.getElementById('receiptParty').textContent = partyText;
  document.getElementById('receiptTxId').textContent = `${txId} • ${dateStr}`;
  openModal('receiptModal');
}

function downloadReceiptPng() {
  haptic('medium');
  const canvas = document.createElement('canvas');
  canvas.width = 720;
  canvas.height = 960;
  const ctx = canvas.getContext('2d');

  // Фон Frutiger Aero неба
  const grad = ctx.createLinearGradient(0, 0, 0, 960);
  grad.addColorStop(0, '#AEE2FF');
  grad.addColorStop(0.65, '#EBF8FF');
  grad.addColorStop(1, '#B8E994');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 720, 960);

  // Белая стеклянная карточка
  ctx.fillStyle = 'rgba(255, 255, 255, 0.92)';
  ctx.beginPath();
  ctx.roundRect(48, 56, 624, 848, 36);
  ctx.fill();

  // Заголовок
  ctx.fillStyle = '#102438';
  ctx.font = 'bold 34px sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText('BANK OF ILYA ✓', 360, 126);

  ctx.fillStyle = '#0D9488';
  ctx.font = 'bold 20px sans-serif';
  ctx.fillText(currentReceiptData.statusText || 'CLEARED & VERIFIED', 360, 166);

  // Сумма
  ctx.fillStyle = '#102438';
  ctx.font = 'bold 58px sans-serif';
  ctx.fillText(currentReceiptData.ildText || '100.00 ILD', 360, 245);

  ctx.fillStyle = '#4A6A8A';
  ctx.font = '26px sans-serif';
  ctx.fillText(currentReceiptData.fiatText || '16 719 ₽', 360, 290);

  // Отрисовка купюры bill.png если загружена
  const img = new Image();
  img.crossOrigin = 'anonymous';
  img.onload = () => {
    ctx.drawImage(img, 140, 330, 440, 350);
    finishCanvasDownload(canvas, ctx);
  };
  img.onerror = () => {
    finishCanvasDownload(canvas, ctx);
  };
  img.src = 'bill.png';
}

function finishCanvasDownload(canvas, ctx) {
  ctx.fillStyle = '#1E3A5F';
  ctx.font = '24px sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText(currentReceiptData.partyText || '@murmururmurur', 360, 740);

  ctx.fillStyle = '#64748B';
  ctx.font = '20px sans-serif';
  ctx.fillText(currentReceiptData.txId || 'IL-2026', 360, 785);

  ctx.fillStyle = '#059669';
  ctx.font = 'bold 22px sans-serif';
  ctx.fillText('CLEARED & VERIFIED • イリヤ銀行', 360, 845);

  const link = document.createElement('a');
  link.download = `BankOfIlya_${currentReceiptData.txId || 'Receipt'}.png`;
  link.href = canvas.toDataURL('image/png');
  link.click();
  showToast('Квитанция сохранена в PNG!');
}

// ==========================================
// БОНУС-РУЛЕТКА (WINDOWS 7 AERO ГАДЖЕТ)
// ==========================================
function openBonusModal() {
  haptic('light');
  openModal('bonusModal');
}

function spinBonusWheel() {
  if (state.bonusClaimed) {
    showToast('Вы уже забрали приветственный бонус!');
    return;
  }
  haptic('medium');
  const btn = document.getElementById('spinBtn');
  const display = document.getElementById('rouletteDisplay');
  btn.disabled = true;

  const prizes = [5, 10, 15, 25, 50];
  let ticks = 0;
  const interval = setInterval(() => {
    const rand = prizes[Math.floor(Math.random() * prizes.length)];
    display.textContent = `+${rand}.00 ILD`;
    ticks++;
    if (ticks > 18) {
      clearInterval(interval);
      const won = prizes[Math.floor(Math.random() * prizes.length)];
      display.textContent = `🎉 +${won}.00 ILD`;
      state.balanceIld += won;
      state.bonusClaimed = true;
      localStorage.setItem('boi_balance', state.balanceIld.toFixed(2));
      localStorage.setItem('boi_bonus_claimed', 'true');
      updateBalanceUI();
      addHistoryItem('Бонус-рулетка Aero', `+${won}.00 ILD`);
      haptic('success');
      showToast(`Зачислено +${won} ILD!`);
      btn.textContent = 'Бонус получен ✓';
    }
  }, 85);
}

// ==========================================
// СЧЁТЧИКИ ЖКХ (METERS) ДЛЯ ХОЗЯЙКИ КВАРТИРЫ
// ==========================================
function initMetersUI() {
  const m = state.meters;
  document.getElementById('coldPrev').value = m.coldPrev;
  document.getElementById('coldCurr').value = m.coldCurr;
  document.getElementById('coldTariff').value = m.coldTariff;

  document.getElementById('hotPrev').value = m.hotPrev;
  document.getElementById('hotCurr').value = m.hotCurr;
  document.getElementById('hotTariff').value = m.hotTariff;

  document.getElementById('elecPrev').value = m.elecPrev;
  document.getElementById('elecCurr').value = m.elecCurr;
  document.getElementById('elecTariff').value = m.elecTariff;

  recalcMeters();
}

function recalcMeters() {
  const coldPrev = parseFloat(document.getElementById('coldPrev').value) || 0;
  const coldCurr = parseFloat(document.getElementById('coldCurr').value) || 0;
  const coldTariff = parseFloat(document.getElementById('coldTariff').value) || 0;

  const hotPrev = parseFloat(document.getElementById('hotPrev').value) || 0;
  const hotCurr = parseFloat(document.getElementById('hotCurr').value) || 0;
  const hotTariff = parseFloat(document.getElementById('hotTariff').value) || 0;

  const elecPrev = parseFloat(document.getElementById('elecPrev').value) || 0;
  const elecCurr = parseFloat(document.getElementById('elecCurr').value) || 0;
  const elecTariff = parseFloat(document.getElementById('elecTariff').value) || 0;

  const coldDiff = Math.max(0, coldCurr - coldPrev);
  const hotDiff = Math.max(0, hotCurr - hotPrev);
  const elecDiff = Math.max(0, elecCurr - elecPrev);

  const totalRub = Math.round(coldDiff * coldTariff + hotDiff * hotTariff + elecDiff * elecTariff);
  const totalIld = (totalRub / PAYMENT_CONFIG.rateRub).toFixed(2);

  document.getElementById('coldDiffBadge').textContent = `+${coldDiff} м³`;
  document.getElementById('hotDiffBadge').textContent = `+${hotDiff} м³`;
  document.getElementById('elecDiffBadge').textContent = `+${elecDiff} кВт`;
  document.getElementById('metersTotalText').textContent = `${totalRub.toLocaleString('ru-RU')} ₽ (≈ ${totalIld} ILD)`;

  state.meters = {
    ...state.meters,
    coldPrev, coldCurr, coldTariff,
    hotPrev, hotCurr, hotTariff,
    elecPrev, elecCurr, elecTariff,
    totalRub, totalIld
  };
  localStorage.setItem('boi_meters', JSON.stringify(state.meters));
}

async function handleMeterPhoto(type, inputEl) {
  const file = inputEl.files && inputEl.files[0];
  if (!file) return;
  const label = document.getElementById(`${type}PhotoLabel`);
  label.textContent = '⏳...';

  if (!PAYMENT_CONFIG.imgbbApiKey) {
    // Локальный превью если ключ ImgBB ещё не вписан
    const reader = new FileReader();
    reader.onload = (e) => {
      state.meters[`${type}Photo`] = '';
      label.textContent = '📷 Локально';
      showToast('Для передачи фото по ссылке впиши ключ ImgBB в app.js');
    };
    reader.readAsDataURL(file);
    return;
  }

  try {
    const formData = new FormData();
    formData.append('image', file);
    const res = await fetch(`https://api.imgbb.com/1/upload?key=${PAYMENT_CONFIG.imgbbApiKey}`, {
      method: 'POST',
      body: formData
    });
    const data = await res.json();
    if (data && data.data && data.data.url) {
      state.meters[`${type}Photo`] = data.data.url;
      label.textContent = '✅ Фото OK';
      localStorage.setItem('boi_meters', JSON.stringify(state.meters));
      showToast('Фото счётчика загружено!');
    } else {
      label.textContent = '❌ Ошибка';
    }
  } catch (e) {
    label.textContent = '❌ Ошибка';
  }
}

function shareMetersToLandlord() {
  haptic('medium');
  recalcMeters();
  const payload = btoa(unescape(encodeURIComponent(JSON.stringify(state.meters))));
  const baseUrl = window.location.origin + window.location.pathname;
  const shareUrl = `${baseUrl}?meters=${encodeURIComponent(payload)}`;
  const text = `Показания счётчиков ЖКХ от Bank of Ilya • Итого: ${state.meters.totalRub} ₽`;

  copyText(shareUrl, 'Ссылка с показаниями скопирована!');
  if (tg) {
    tg.openTelegramLink(`https://t.me/share/url?url=${encodeURIComponent(shareUrl)}&text=${encodeURIComponent(text)}`);
  }
}

function openLandlordModal(m) {
  const body = document.getElementById('landlordModalBody');
  const photosHtml = [
    m.coldPhoto ? `<a href="${m.coldPhoto}" target="_blank" class="meter-photo-chip">📷 Фото ХВС</a>` : '',
    m.hotPhoto ? `<a href="${m.hotPhoto}" target="_blank" class="meter-photo-chip">📷 Фото ГВС</a>` : '',
    m.elecPhoto ? `<a href="${m.elecPhoto}" target="_blank" class="meter-photo-chip">📷 Фото Свет</a>` : ''
  ].filter(Boolean).join('');

  body.innerHTML = `
    <div class="pay-detail-box">
      <div class="pay-detail-row"><span>Холодная вода:</span><strong>${m.coldPrev} → ${m.coldCurr} (+${m.coldCurr - m.coldPrev} м³)</strong></div>
      <div class="pay-detail-row"><span>Горячая вода:</span><strong>${m.hotPrev} → ${m.hotCurr} (+${m.hotCurr - m.hotPrev} м³)</strong></div>
      <div class="pay-detail-row"><span>Электричество:</span><strong>${m.elecPrev} → ${m.elecCurr} (+${m.elecCurr - m.elecPrev} кВт)</strong></div>
      ${photosHtml ? `<div class="meter-photos-row">${photosHtml}</div>` : ''}
      <div class="pay-detail-row" style="margin-top:8px;padding-top:8px;border-top:1px solid rgba(15,41,66,0.1);">
        <span>Итого к оплате:</span><strong style="font-size:18px;color:#0284C7;">${m.totalRub} ₽ (≈ ${m.totalIld} ILD)</strong>
      </div>
    </div>
    <button class="glossy-btn" onclick="acceptMetersAndRequest(${m.totalRub})">
      Принять и запросить ${m.totalRub} ₽ ›
    </button>
  `;
  openModal('landlordModal');
}

function acceptMetersAndRequest(rubSum) {
  closeModal('landlordModal');
  switchNav('wallet');
  setMode('request');
  setTab('sbp');
  document.getElementById('payInput').value = rubSum;
  recalcFromPay();
  const reqInput = document.getElementById('requestContactInput');
  if (reqInput) reqInput.value = 'Оплата ЖКХ по счётчикам';
  showToast('Сумма подставлена — укажите карту СБП и нажмите Запросить!');
}

// ==========================================
// POLYMARKET, НАВИГАЦИЯ И ИСТОРИЯ
// ==========================================
function votePolymarket(choice) {
  haptic('medium');
  const msg = choice === 'yes' ? 'Прогноз принят: ДА (84¢)' : 'Прогноз принят: НЕТ (16¢)';
  addHistoryItem(`Polymarket: ${choice.toUpperCase()}`, 'Ставка зафиксирована');
  showToast(msg);
}

function shareInvoiceLink() {
  haptic('light');
  const baseUrl = window.location.origin + window.location.pathname;
  const url = `${baseUrl}?mode=${state.mode}&tab=${state.tab}&sum=${state.payAmount}&to=${encodeURIComponent(state.recipient)}`;
  copyText(url, 'Ссылка-счёт скопирована!');
  if (tg) {
    const text = `Bank of Ilya • Счёт на ${state.payAmount} (${state.receiveAmount.toFixed(2)} ILD)`;
    tg.openTelegramLink(`https://t.me/share/url?url=${encodeURIComponent(url)}&text=${encodeURIComponent(text)}`);
  }
}

function switchNav(section) {
  haptic('light');
  document.querySelectorAll('.nav-item').forEach(el => {
    el.classList.toggle('active', el.dataset.nav === section);
  });

  document.getElementById('walletSection').style.display = section === 'wallet' ? 'block' : 'none';
  document.getElementById('metersSection').style.display = section === 'meters' ? 'block' : 'none';
  document.getElementById('historySection').style.display = section === 'history' ? 'block' : 'none';

  if (section === 'banknote') {
    document.getElementById('walletSection').style.display = 'block';
    openModal('banknoteModal');
  }
}

function addHistoryItem(title, amountStr) {
  const time = new Date().toLocaleTimeString('ru-RU', { hour: '2-digit', minute: '2-digit' });
  state.history.unshift({ title, amountStr, time });
  if (state.history.length > 25) state.history.pop();
  localStorage.setItem('boi_history', JSON.stringify(state.history));
  renderHistory();
}

function renderHistory() {
  const list = document.getElementById('historyList');
  if (!list) return;
  if (state.history.length === 0) {
    list.innerHTML = `<div class="empty-history">Операций пока нет. Сделайте перевод или крутите бонус-рулетку!</div>`;
    return;
  }
  list.innerHTML = state.history.map(item => `
    <div class="history-item">
      <div>
        <div class="history-title">${item.title}</div>
        <div class="history-time">${item.time}</div>
      </div>
      <div class="history-amount">${item.amountStr}</div>
    </div>
  `).join('');
}

function clearHistory() {
  state.history = [];
  localStorage.removeItem('boi_history');
  renderHistory();
  showToast('История очищена');
}

// ==========================================
// МОДАЛЬНЫЕ ОКНА И УВЕДОМЛЕНИЯ
// ==========================================
function openModal(id) {
  const m = document.getElementById(id);
  if (m) m.classList.add('open');
}

function closeModal(id) {
  const m = document.getElementById(id);
  if (m) m.classList.remove('open');
}

function copyText(text, toastMsg) {
  if (navigator.clipboard) {
    navigator.clipboard.writeText(text).catch(() => {});
  }
  showToast(toastMsg || 'Скопировано!');
}

function showToast(msg) {
  const t = document.getElementById('toast');
  if (!t) return;
  t.textContent = msg;
  t.classList.add('show');
  setTimeout(() => t.classList.remove('show'), 2600);
}
