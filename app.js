// =========================================================================
// BANK OF ILYA — КОНФИГУРАЦИЯ РЕКВИЗИТОВ И ТАРИФОВ
// Впиши сюда свои реальные данные перед загрузкой на GitHub Pages
// =========================================================================
const PAYMENT_CONFIG = {
  // Ссылка на оплату по СБП (например, из Т-Банка / Альфа-Банка / Сбера)
  sbpLink: "https://www.tbank.ru/cf/ЗАМЕНИ_НА_СВОЮ_ССЫЛКУ",
  // Номер телефона для перевода по СБП (будет копироваться одной кнопкой)
  sbpPhone: "+7 (999) 000-00-00",
  // Имя получателя для подсказки при переводе
  sbpReceiverName: "Илья",

  // Криптокошельки для приёма переводов
  tonAddress: "UQAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAJKZ",
  usdtTrc20Address: "TYYYYYYYYYYYYYYYYYYYYYYYYYYYYYYYYY",

  // Бесплатный API-ключ с сайта https://api.imgbb.com/ для автозагрузки фото счётчиков
  // Если оставить пустым, счётчики всё равно будут работать (просто без загрузки фото в облако)
  imgbbApiKey: "",

  // Имя файла анимации при отправке (положи send.mp4 или send.gif в корень репозитория)
  sendAnimationFile: "send.mp4",

  // Базовый курс 1 ILD в рублях и USDT
  rateRub: 167.19,
  rateUsdt: 1.55
};

// =========================================================================
// ИНИЦИАЛИЗАЦИЯ И СОСТОЯНИЕ ПРИЛОЖЕНИЯ
// =========================================================================
const tg = window.Telegram && window.Telegram.WebApp ? window.Telegram.WebApp : null;
if (tg) {
  tg.ready();
  tg.expand();
  if (tg.setHeaderColor) tg.setHeaderColor('#d4edfc');
}

function haptic(type = 'light') {
  try {
    if (tg && tg.HapticFeedback) {
      if (type === 'success') tg.HapticFeedback.notificationOccurred('success');
      else tg.HapticFeedback.impactOccurred(type);
    }
  } catch (e) {}
}

let state = {
  balance: parseFloat(localStorage.getItem('boi_balance')) || 100.00,
  mode: 'send',      // 'send' | 'request'
  tab: 'sbp',        // 'sbp' | 'crypto' | 'receipt'
  recipient: '@murmururmurur',
  cryptoNet: 'USDT', // 'USDT' | 'TON'
  history: JSON.parse(localStorage.getItem('boi_history') || '[]'),
  bonusSpun: localStorage.getItem('boi_bonus_spun') === 'true',
  meters: JSON.parse(localStorage.getItem('boi_meters') || JSON.stringify({
    coldPrev: 120, coldCurr: 125, coldRate: 54.5, coldPhoto: '',
    hotPrev: 80,   hotCurr: 83,   hotRate: 245.0, hotPhoto: '',
    elecPrev: 4100, elecCurr: 4230, elecRate: 6.45, elecPhoto: ''
  })),
  incomingMeters: null,
  lastReceiptData: null
};

// =========================================================================
// ЗАПУСК ПРИ ЗАГРУЗКЕ СТРАНИЦЫ
// =========================================================================
document.addEventListener('DOMContentLoaded', () => {
  initBubbles();
  parseUrlParams();
  updateBalanceUI();
  syncInputsFromFiat();
  updateActionUI();
  renderHistory();
  initMetersUI();

  if (state.bonusSpun) {
    const badge = document.getElementById('bonus-status-badge');
    if (badge) badge.textContent = 'Получено ✓';
  }
});

// =========================================================================
// ЧТЕНИЕ ПАРАМЕТРОВ ИЗ ССЫЛКИ (?mode=...&tab=...&sum=...&to=...&meters=...)
// =========================================================================
function parseUrlParams() {
  const params = new URLSearchParams(window.location.search);

  // Проверка входящего акта счётчиков ЖКХ для хозяйки
  const metersParam = params.get('meters');
  if (metersParam) {
    try {
      const jsonStr = decodeURIComponent(escape(atob(metersParam)));
      const data = JSON.parse(jsonStr);
      state.incomingMeters = data;
      showLandlordModal(data);
    } catch (e) {
      console.error('Ошибка чтения счётчиков из ссылки:', e);
    }
  }

  // Автоподстановка режима, вкладки, суммы и ника из ссылки-счёта
  const mode = params.get('mode');
  if (mode === 'send' || mode === 'request') {
    setMode(mode, true);
  }

  const tab = params.get('tab');
  if (tab === 'sbp' || tab === 'crypto' || tab === 'receipt') {
    setTab(tab, true);
  }

  const to = params.get('to');
  if (to) {
    state.recipient = to.startsWith('@') ? to : '@' + to;
    document.getElementById('recipient-name').textContent = state.recipient;
    document.getElementById('recipient-avatar-letter').textContent = state.recipient.replace('@', '')[0].toUpperCase();
  }

  const sum = parseFloat(params.get('sum'));
  if (!isNaN(sum) && sum > 0) {
    document.getElementById('pay-input').value = sum;
    syncInputsFromFiat();
  }
}

// =========================================================================
// ПУЗЫРИ FRUTIGER AERO (ЛОПАЮТСЯ ПО ТАПУ)
// =========================================================================
function initBubbles() {
  const layer = document.getElementById('bubbles-layer');
  if (!layer) return;
  const sizes = [38, 56, 28, 68, 44, 32, 52];
  sizes.forEach((size, idx) => {
    const b = document.createElement('div');
    b.className = 'aero-bubble';
    b.style.width = size + 'px';
    b.style.height = size + 'px';
    b.style.left = (8 + (idx * 14) % 82) + '%';
    b.style.top = (10 + (idx * 17) % 75) + '%';
    b.style.animationDuration = (6 + (idx % 4) * 2) + 's';
    b.style.animationDelay = (idx * 0.6) + 's';

    b.addEventListener('click', (e) => {
      e.stopPropagation();
      haptic('medium');
      b.classList.add('popped');
      showToast('🫧 Бульк!');
      setTimeout(() => {
        b.classList.remove('popped');
        b.style.left = (5 + Math.random() * 85) + '%';
        b.style.top = (10 + Math.random() * 75) + '%';
      }, 1800);
    });

    layer.appendChild(b);
  });
}

// =========================================================================
// ПЕРЕКЛЮЧЕНИЕ РЕЖИМОВ (ОТПРАВИТЬ / ЗАПРОСИТЬ) И ВКЛАДОК (SBP / CRYPTO / RECEIPT)
// =========================================================================
function setMode(newMode, silent = false) {
  if (!silent) haptic('light');
  state.mode = newMode;

  document.getElementById('mode-send').classList.toggle('active', newMode === 'send');
  document.getElementById('mode-request').classList.toggle('active', newMode === 'request');

  const topLabel = document.getElementById('top-slot-label');
  const bottomLabel = document.getElementById('bottom-slot-label');
  const reqBox = document.getElementById('request-details-box');
  const arrowIcon = document.getElementById('swap-arrow-icon');

  if (newMode === 'send') {
    topLabel.textContent = state.tab === 'crypto' ? `Pay (${state.cryptoNet})` : 'Pay (RUB)';
    bottomLabel.textContent = 'Receive';
    reqBox.style.display = 'none';
    arrowIcon.textContent = '↓';
  } else {
    topLabel.textContent = state.tab === 'crypto' ? `Request (${state.cryptoNet})` : 'Request (RUB)';
    bottomLabel.textContent = 'Equivalent in ILD';
    reqBox.style.display = 'block';
    arrowIcon.textContent = '↑';
  }

  updateActionUI();
}

function setTab(newTab, silent = false) {
  if (!silent) haptic('light');
  state.tab = newTab;

  ['sbp', 'crypto', 'receipt'].forEach(t => {
    const el = document.getElementById('tab-' + t);
    if (el) el.classList.toggle('active', t === newTab);
  });

  const payCurrencyText = document.getElementById('pay-currency-text');
  const payCurrencyIcon = document.getElementById('pay-currency-icon');
  const topLabel = document.getElementById('top-slot-label');
  const subInfo = document.getElementById('swap-sub-info');
  const reqInput = document.getElementById('request-target-input');

  const prefix = state.mode === 'send' ? 'Pay' : 'Request';

  if (newTab === 'sbp') {
    payCurrencyText.textContent = 'RUB';
    payCurrencyIcon.textContent = '₽';
    topLabel.textContent = `${prefix} (RUB)`;
    subInfo.textContent = `Instant SBP Transfer • 1 ILD = ${PAYMENT_CONFIG.rateRub.toFixed(2)} ₽`;
    if (reqInput) reqInput.placeholder = 'Ваш телефон или банк для СБП (+7...)';
  } else if (newTab === 'crypto') {
    payCurrencyText.textContent = state.cryptoNet;
    payCurrencyIcon.textContent = state.cryptoNet === 'USDT' ? '₮' : '💎';
    topLabel.textContent = `${prefix} (${state.cryptoNet})`;
    subInfo.textContent = `Zero-Fee Crypto Transfer • TON / TRC-20`;
    if (reqInput) reqInput.placeholder = 'Ваш адрес кошелька TON или USDT (TRC-20)';
  } else {
    payCurrencyText.textContent = 'RUB';
    payCurrencyIcon.textContent = '🧾';
    topLabel.textContent = `${prefix} (RUB)`;
    subInfo.textContent = `Official Digital Receipt • Bank of Ilya`;
    if (reqInput) reqInput.placeholder = 'Комментарий к квитанции (например, За ужин)';
  }

  syncInputsFromFiat();
  updateActionUI();
}

function togglePayCurrency() {
  if (state.tab === 'crypto') {
    haptic('light');
    state.cryptoNet = state.cryptoNet === 'USDT' ? 'TON' : 'USDT';
    setTab('crypto', true);
  } else {
    showToast('Переключите на вкладку Crypto для выбора USDT/TON');
  }
}

function flipDirection() {
  setMode(state.mode === 'send' ? 'request' : 'send');
}

function editRecipient() {
  haptic('light');
  const next = prompt('Введите @username получателя:', state.recipient);
  if (next && next.trim()) {
    state.recipient = next.trim().startsWith('@') ? next.trim() : '@' + next.trim();
    document.getElementById('recipient-name').textContent = state.recipient;
    document.getElementById('recipient-avatar-letter').textContent = state.recipient.replace('@', '')[0].toUpperCase();
    updateActionUI();
  }
}

// =========================================================================
// КАЛЬКУЛЯТОР КУРСА И ОБНОВЛЕНИЕ БАЛАНСА
// =========================================================================
function syncInputsFromFiat() {
  const payEl = document.getElementById('pay-input');
  const recEl = document.getElementById('receive-input');
  const val = parseFloat(payEl.value) || 0;

  const rate = state.tab === 'crypto' ? PAYMENT_CONFIG.rateUsdt : PAYMENT_CONFIG.rateRub;
  const ild = val / rate;
  recEl.value = ild > 0 ? ild.toFixed(2) : '0.00';
  updateActionUI();
}

function syncInputsFromIld() {
  const payEl = document.getElementById('pay-input');
  const recEl = document.getElementById('receive-input');
  const ild = parseFloat(recEl.value) || 0;

  const rate = state.tab === 'crypto' ? PAYMENT_CONFIG.rateUsdt : PAYMENT_CONFIG.rateRub;
  const fiat = ild * rate;
  payEl.value = fiat > 0 ? Math.round(fiat * 100) / 100 : 0;
  updateActionUI();
}

function updateBalanceUI() {
  const whole = Math.floor(state.balance);
  const frac = (state.balance - whole).toFixed(2).substring(1); // ".00"
  document.getElementById('balance-whole').textContent = whole;
  document.getElementById('balance-frac').textContent = `${frac} ILD`;

  const rubTotal = Math.round(state.balance * PAYMENT_CONFIG.rateRub).toLocaleString('ru-RU');
  document.getElementById('balance-rub').textContent = `≈ ${rubTotal} ₽`;
}

function updateActionUI() {
  const btnText = document.getElementById('main-action-text');
  const ildVal = document.getElementById('receive-input').value || '100.00';
  const payVal = document.getElementById('pay-input').value || '0';

  if (state.mode === 'send') {
    if (state.tab === 'sbp') {
      btnText.textContent = `Отправить ${state.recipient} ›`;
    } else if (state.tab === 'crypto') {
      btnText.textContent = `Оплатить ${payVal} ${state.cryptoNet} ›`;
    } else {
      btnText.textContent = `Выписать чек на ${ildVal} ILD ›`;
    }
  } else {
    btnText.textContent = `Запросить ${ildVal} ILD ›`;
  }
}

// =========================================================================
// ГЛАВНОЕ ДЕЙСТВИЕ + ЗАПУСК АНИМАЦИИ ОТПРАВКИ (send.mp4)
// =========================================================================
function handleMainAction() {
  haptic('medium');
  const payVal = parseFloat(document.getElementById('pay-input').value) || 0;
  const ildVal = parseFloat(document.getElementById('receive-input').value) || 0;

  if (payVal <= 0 || ildVal <= 0) {
    showToast('Введите сумму больше нуля');
    return;
  }

  // Показываем анимацию отправки, затем открываем целевое окно
  playSendAnimation(() => {
    if (state.mode === 'send') {
      if (state.tab === 'sbp') openSbpModal(payVal, ildVal);
      else if (state.tab === 'crypto') openCryptoModal(payVal, ildVal);
      else openReceiptModal('Отправка средств', payVal, 'RUB', ildVal);
    } else {
      // Режим "Запросить у меня"
      const targetDetails = document.getElementById('request-target-input').value.trim() || 'По реквизитам получателя';
      addHistoryItem({
        type: 'request',
        title: `Запрос у ${state.recipient}`,
        sub: `${payVal} ${state.tab === 'crypto' ? state.cryptoNet : 'RUB'} • ${targetDetails}`,
        amount: `+${ildVal.toFixed(2)} ILD`,
        positive: true
      });
      openReceiptModal(`Запрос у ${state.recipient}`, payVal, state.tab === 'crypto' ? state.cryptoNet : 'RUB', ildVal, targetDetails);
    }
  });
}

function playSendAnimation(onComplete) {
  const overlay = document.getElementById('send-anim-overlay');
  const video = document.getElementById('send-anim-video');
  const fallback = document.getElementById('send-anim-fallback');

  overlay.classList.add('active');
  video.src = PAYMENT_CONFIG.sendAnimationFile;
  video.style.display = 'block';
  fallback.style.display = 'none';

  let finished = false;
  const finish = () => {
    if (finished) return;
    finished = true;
    overlay.classList.remove('active');
    video.pause();
    if (onComplete) onComplete();
  };

  video.onerror = () => {
    // Если файл send.mp4 ещё не загружен на GitHub — показываем плавную запасную анимацию
    video.style.display = 'none';
    fallback.style.display = 'flex';
    setTimeout(finish, 1400);
  };

  video.onended = finish;

  // Защита от зависания, если видео слишком длинное или автоплей заблокирован
  video.play().catch(() => {
    video.style.display = 'none';
    fallback.style.display = 'flex';
    setTimeout(finish, 1400);
  });
  setTimeout(finish, 4500);
}

// =========================================================================
// ОКНА ОПЛАТЫ СБП, КРИПТЫ И ГЕНЕРАЦИЯ PNG-ЧЕКА
// =========================================================================
function openSbpModal(rubAmount, ildAmount) {
  haptic('success');
  addHistoryItem({
    type: 'send',
    title: `Перевод СБП → ${state.recipient}`,
    sub: `${rubAmount.toLocaleString('ru-RU')} ₽`,
    amount: `-${ildAmount.toFixed(2)} ILD`,
    positive: false
  });

  const body = `
    <div style="text-align:center; margin-bottom:14px;">
      <div style="font-size:13px; color:#5b748a;">Сумма к переводу по СБП</div>
      <div style="font-size:32px; font-weight:800; color:#0f2942; margin:4px 0;">${rubAmount.toLocaleString('ru-RU')} ₽</div>
      <div style="font-size:13px; color:#0d9488; font-weight:700;">≈ ${ildAmount.toFixed(2)} ILD • Получатель: ${PAYMENT_CONFIG.sbpReceiverName}</div>
    </div>
    <div class="glass-card" style="padding:12px; margin-bottom:12px; text-align:center;">
      <div style="font-size:12px; color:#5b748a; margin-bottom:4px;">Номер телефона для СБП:</div>
      <div style="font-size:17px; font-weight:800; color:#0f2942;">${PAYMENT_CONFIG.sbpPhone}</div>
    </div>
    <button class="aero-btn-primary" style="margin-bottom:8px;" onclick="copyText('${PAYMENT_CONFIG.sbpPhone}', 'Номер СБП скопирован!')">
      Скопировать номер СБП
    </button>
    <a href="${PAYMENT_CONFIG.sbpLink}" target="_blank" class="aero-btn-secondary" style="display:block; text-align:center; text-decoration:none; margin-bottom:8px;">
      Открыть банковскую ссылку СБП ↗
    </a>
    <button class="aero-btn-secondary" onclick="openReceiptModal('Оплата по СБП', ${rubAmount}, 'RUB', ${ildAmount})">
      Открыть квитанцию (PNG)
    </button>
  `;
  showModal('Перевод через СБП', body);
}

function openCryptoModal(cryptoAmount, ildAmount) {
  haptic('success');
  const address = state.cryptoNet === 'TON' ? PAYMENT_CONFIG.tonAddress : PAYMENT_CONFIG.usdtTrc20Address;

  addHistoryItem({
    type: 'send',
    title: `Крипто-перевод (${state.cryptoNet})`,
    sub: `${cryptoAmount} ${state.cryptoNet} → ${state.recipient}`,
    amount: `-${ildAmount.toFixed(2)} ILD`,
    positive: false
  });

  const tonDeepLink = `ton://transfer/${PAYMENT_CONFIG.tonAddress}?amount=${Math.round(cryptoAmount * 1e9)}&text=BankOfIlya`;

  const body = `
    <div style="text-align:center; margin-bottom:12px;">
      <div style="font-size:13px; color:#5b748a;">Перевод в сети ${state.cryptoNet === 'TON' ? 'TON' : 'TRON (TRC-20)'}</div>
      <div style="font-size:30px; font-weight:800; color:#0f2942; margin:4px 0;">${cryptoAmount} ${state.cryptoNet}</div>
      <div style="font-size:13px; color:#0d9488; font-weight:700;">≈ ${ildAmount.toFixed(2)} ILD</div>
    </div>
    <div class="glass-card" style="padding:12px; margin-bottom:12px; word-break:break-all;">
      <div style="font-size:11px; color:#5b748a; margin-bottom:4px;">Адрес кошелька (${state.cryptoNet}):</div>
      <div style="font-size:12px; font-family:monospace; font-weight:700; color:#0f2942;">${address}</div>
    </div>
    <button class="aero-btn-primary" style="margin-bottom:8px;" onclick="copyText('${address}', 'Адрес кошелька скопирован!')">
      Скопировать адрес кошелька
    </button>
    ${state.cryptoNet === 'TON' ? `<a href="${tonDeepLink}" class="aero-btn-secondary" style="display:block; text-align:center; text-decoration:none; margin-bottom:8px;">Открыть в Telegram Wallet / Tonkeeper ↗</a>` : ''}
    <button class="aero-btn-secondary" onclick="openReceiptModal('Крипто-квитанция', ${cryptoAmount}, '${state.cryptoNet}', ${ildAmount})">
      Открыть чек (PNG)
    </button>
  `;
  showModal(`Оплата в ${state.cryptoNet}`, body);
}

function openReceiptModal(title, fiatAmount, currency, ildAmount, comment = '') {
  haptic('success');
  const txId = 'BOI-' + Math.floor(100000 + Math.random() * 900000);
  const dateStr = new Date().toLocaleString('ru-RU', { day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit' });

  state.lastReceiptData = { title, fiatAmount, currency, ildAmount, comment, txId, dateStr, recipient: state.recipient };

  if (state.mode === 'send' && state.tab === 'receipt') {
    addHistoryItem({
      type: 'receipt',
      title: `Чек Bank of Ilya → ${state.recipient}`,
      sub: `${fiatAmount} ${currency}`,
      amount: `${ildAmount.toFixed(2)} ILD`,
      positive: false
    });
  }

  const body = `
    <div class="glass-card" style="padding:14px; text-align:center; margin-bottom:12px;">
      <img src="bill.png" alt="100 ILD" style="width:100%; border-radius:12px; margin-bottom:10px; box-shadow:0 6px 16px rgba(15,41,66,0.12);" onerror="this.style.display='none'">
      <div style="font-size:12px; font-weight:700; color:#0d9488; letter-spacing:0.5px;">CLEARED & VERIFIED • BANK OF ILYA ✓</div>
      <div style="font-size:28px; font-weight:800; color:#0f2942; margin:6px 0;">${ildAmount.toFixed(2)} ILD</div>
      <div style="font-size:14px; font-weight:600; color:#486581;">${fiatAmount.toLocaleString('ru-RU')} ${currency} • ${title}</div>
      ${comment ? `<div style="font-size:12px; color:#5b748a; margin-top:4px;">Реквизиты / комм.: ${comment}</div>` : ''}
      <div style="font-size:11px; color:#7b93a8; margin-top:8px;">ID: ${txId} • ${dateStr}</div>
    </div>
    <button class="aero-btn-primary" onclick="downloadReceiptPng()">
      Скачать чек картинкой (PNG)
    </button>
  `;
  showModal('Официальный чек', body);
}

// Генерация PNG-картинки чека через HTML5 Canvas
function downloadReceiptPng() {
  if (!state.lastReceiptData) return;
  haptic('medium');
  const d = state.lastReceiptData;

  const canvas = document.createElement('canvas');
  canvas.width = 800;
  canvas.height = 1040;
  const ctx = canvas.getContext('2d');

  // Небесно-пастельный фон
  const grad = ctx.createLinearGradient(0, 0, 800, 1040);
  grad.addColorStop(0, '#c8e9fc');
  grad.addColorStop(0.6, '#eef8fe');
  grad.addColorStop(1, '#cdeec9');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 800, 1040);

  // Белая стеклянная карточка
  ctx.fillStyle = 'rgba(255, 255, 255, 0.88)';
  ctx.beginPath();
  ctx.roundRect(50, 50, 700, 940, 36);
  ctx.fill();
  ctx.lineWidth = 3;
  ctx.strokeStyle = '#ffffff';
  ctx.stroke();

  // Заголовок
  ctx.fillStyle = '#0f2942';
  ctx.font = 'bold 34px sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText('BANK OF ILYA • イリヤ銀行', 400, 120);

  ctx.fillStyle = '#0d9488';
  ctx.font = 'bold 20px sans-serif';
  ctx.fillText('OFFICIAL AERO RECEIPT • VERIFIED ✓', 400, 160);

  const finishDraw = () => {
    ctx.fillStyle = '#0f2942';
    ctx.font = '800 64px sans-serif';
    ctx.fillText(`${d.ildAmount.toFixed(2)} ILD`, 400, 660);

    ctx.fillStyle = '#486581';
    ctx.font = '600 30px sans-serif';
    ctx.fillText(`${d.fiatAmount.toLocaleString('ru-RU')} ${d.currency} (${d.title})`, 400, 715);

    ctx.fillStyle = '#5b748a';
    ctx.font = '24px sans-serif';
    ctx.fillText(`Получатель: ${d.recipient}`, 400, 770);
    if (d.comment) {
      ctx.fillText(d.comment.slice(0, 42), 400, 810);
    }

    ctx.fillStyle = '#829ab1';
    ctx.font = '20px monospace';
    ctx.fillText(`TX: ${d.txId}  |  ${d.dateStr}`, 400, 920);

    const link = document.createElement('a');
    link.download = `BankOfIlya_${d.txId}.png`;
    link.href = canvas.toDataURL('image/png');
    link.click();
    showToast('Чек сохранён в PNG!');
  };

  const billImg = new Image();
  billImg.crossOrigin = 'anonymous';
  billImg.src = 'bill.png';
  billImg.onload = () => {
    ctx.drawImage(billImg, 130, 200, 540, 360);
    finishDraw();
  };
  billImg.onerror = () => {
    finishDraw();
  };
}

// =========================================================================
// БОНУС-РУЛЕТКА (ОКНО ГАДЖЕТА WINDOWS 7 AERO)
// =========================================================================
function openBonusModal() {
  haptic('light');
  const alreadySpun = state.bonusSpun;

  const body = `
    <div style="text-align:center;">
      <p style="font-size:13px; color:#486581; margin-bottom:12px;">
        Испытай удачу в стеклянном гаджете Bank of Ilya и получи до <strong>50.00 ILD</strong> на баланс!
      </p>
      <div class="roulette-window">
        <div class="roulette-pointer"></div>
        <div class="roulette-track" id="roulette-track">
          <div class="roulette-item">+5 ILD</div>
          <div class="roulette-item">+15 ILD</div>
          <div class="roulette-item">+10 ILD</div>
          <div class="roulette-item">+25 ILD</div>
          <div class="roulette-item">+5 ILD</div>
          <div class="roulette-item" style="background:rgba(16,185,129,0.2); color:#047857;">+50 ILD</div>
          <div class="roulette-item">+15 ILD</div>
          <div class="roulette-item">+20 ILD</div>
        </div>
      </div>
      <div id="roulette-result-text" style="font-size:15px; font-weight:800; color:#0d9488; min-height:24px; margin-bottom:12px;">
        ${alreadySpun ? 'Вы уже забрали приветственный бонус!' : ''}
      </div>
      <button id="spin-btn" class="aero-btn-primary" onclick="spinBonusRoulette()" ${alreadySpun ? 'disabled style="opacity:0.5;"' : ''}>
        ${alreadySpun ? 'Бонус получен ✓' : 'Крутить рулетку 🍀'}
      </button>
    </div>
  `;
  showModal('Бонус-рулетка Aero', body);
}

function spinBonusRoulette() {
  if (state.bonusSpun) return;
  haptic('medium');

  const prizes = [5, 15, 10, 25, 5, 50, 15, 20];
  const winIndex = Math.floor(Math.random() * prizes.length);
  const winAmount = prizes[winIndex];

  const track = document.getElementById('roulette-track');
  const btn = document.getElementById('spin-btn');
  const resText = document.getElementById('roulette-result-text');
  btn.disabled = true;

  // Сдвиг ленты к выигрышной ячейке (ширина ячейки 96px + 8px gap = 104px)
  const offset = -(winIndex * 104) + 104;
  track.style.transform = `translateX(${offset}px)`;

  setTimeout(() => {
    haptic('success');
    state.balance += winAmount;
    state.bonusSpun = true;
    localStorage.setItem('boi_balance', state.balance.toFixed(2));
    localStorage.setItem('boi_bonus_spun', 'true');

    updateBalanceUI();
    resText.textContent = `Поздравляем! Начислено +${winAmount}.00 ILD 🎉`;
    btn.textContent = 'Зачислено ✓';

    const badge = document.getElementById('bonus-status-badge');
    if (badge) badge.textContent = 'Получено ✓';

    addHistoryItem({
      type: 'bonus',
      title: 'Выигрыш в бонус-рулетке 🍀',
      sub: 'Приветственный бонус Aero',
      amount: `+${winAmount}.00 ILD`,
      positive: true
    });
  }, 2600);
}

// =========================================================================
// РАЗДЕЛ «СЧЁТЧИКИ ЖКХ» (METERS) ДЛЯ ХОЗЯЙКИ КВАРТИРЫ
// =========================================================================
function initMetersUI() {
  const m = state.meters;
  document.getElementById('m-cold-prev').value = m.coldPrev;
  document.getElementById('m-cold-curr').value = m.coldCurr;
  document.getElementById('m-cold-rate').value = m.coldRate;

  document.getElementById('m-hot-prev').value = m.hotPrev;
  document.getElementById('m-hot-curr').value = m.hotCurr;
  document.getElementById('m-hot-rate').value = m.hotRate;

  document.getElementById('m-elec-prev').value = m.elecPrev;
  document.getElementById('m-elec-curr').value = m.elecCurr;
  document.getElementById('m-elec-rate').value = m.elecRate;

  if (m.coldPhoto) setPhotoPreview('cold', m.coldPhoto);
  if (m.hotPhoto) setPhotoPreview('hot', m.hotPhoto);
  if (m.elecPhoto) setPhotoPreview('elec', m.elecPhoto);

  calcMeters();
}

function calcMeters() {
  const getVal = id => parseFloat(document.getElementById(id).value) || 0;

  const coldPrev = getVal('m-cold-prev'), coldCurr = getVal('m-cold-curr'), coldRate = getVal('m-cold-rate');
  const hotPrev  = getVal('m-hot-prev'),  hotCurr  = getVal('m-hot-curr'),  hotRate  = getVal('m-hot-rate');
  const elecPrev = getVal('m-elec-prev'), elecCurr = getVal('m-elec-curr'), elecRate = getVal('m-elec-rate');

  const coldDiff = Math.max(0, coldCurr - coldPrev);
  const hotDiff  = Math.max(0, hotCurr - hotPrev);
  const elecDiff = Math.max(0, elecCurr - elecPrev);

  const coldSum = coldDiff * coldRate;
  const hotSum  = hotDiff * hotRate;
  const elecSum = elecDiff * elecRate;
  const totalRub = Math.round((coldSum + hotSum + elecSum) * 100) / 100;
  const totalIld = totalRub / PAYMENT_CONFIG.rateRub;

  document.getElementById('m-cold-diff').textContent = `Расход: ${coldDiff.toFixed(1)} м³ (${Math.round(coldSum)} ₽)`;
  document.getElementById('m-hot-diff').textContent  = `Расход: ${hotDiff.toFixed(1)} м³ (${Math.round(hotSum)} ₽)`;
  document.getElementById('m-elec-diff').textContent = `Расход: ${elecDiff.toFixed(0)} кВт (${Math.round(elecSum)} ₽)`;

  document.getElementById('meters-total-rub').textContent = `${totalRub.toLocaleString('ru-RU')} ₽`;
  document.getElementById('meters-total-ild').textContent = `≈ ${totalIld.toFixed(2)} ILD`;

  state.meters = {
    ...state.meters,
    coldPrev, coldCurr, coldRate,
    hotPrev, hotCurr, hotRate,
    elecPrev, elecCurr, elecRate,
    totalRub, totalIld
  };
  localStorage.setItem('boi_meters', JSON.stringify(state.meters));
}

function setPhotoPreview(type, url) {
  const slot = document.getElementById(`photo-slot-${type}`);
  if (!slot) return;
  slot.innerHTML = `<img src="${url}" alt="Счётчик">`;
}

async function handleMeterPhoto(type, inputEl) {
  const file = inputEl.files && inputEl.files[0];
  if (!file) return;
  haptic('light');

  // Сразу показываем локальное превью
  const localUrl = URL.createObjectURL(file);
  setPhotoPreview(type, localUrl);

  if (!PAYMENT_CONFIG.imgbbApiKey) {
    showToast('Фото прикреплено локально (вставьте ключ ImgBB в app.js для передачи по ссылке)');
    return;
  }

  showToast('Загружаем фото в облако...');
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
      localStorage.setItem('boi_meters', JSON.stringify(state.meters));
      showToast('Фото загружено и готово для ссылки ✓');
    } else {
      showToast('Не удалось загрузить фото в облако');
    }
  } catch (e) {
    showToast('Ошибка сети при загрузке фото');
  }
}

function shareMetersToLandlord() {
  haptic('medium');
  calcMeters();
  const payload = {
    date: new Date().toLocaleDateString('ru-RU', { month: 'long', year: 'numeric' }),
    cold: `${state.meters.coldPrev} → ${state.meters.coldCurr} (+${Math.max(0, state.meters.coldCurr - state.meters.coldPrev).toFixed(1)} м³)`,
    hot:  `${state.meters.hotPrev} → ${state.meters.hotCurr} (+${Math.max(0, state.meters.hotCurr - state.meters.hotPrev).toFixed(1)} м³)`,
    elec: `${state.meters.elecPrev} → ${state.meters.elecCurr} (+${Math.max(0, state.meters.elecCurr - state.meters.elecPrev).toFixed(0)} кВт)`,
    photos: [state.meters.coldPhoto, state.meters.hotPhoto, state.meters.elecPhoto].filter(Boolean),
    rub: state.meters.totalRub,
    ild: state.meters.totalIld.toFixed(2)
  };

  const encoded = btoa(unescape(encodeURIComponent(JSON.stringify(payload))));
  const baseUrl = window.location.origin + window.location.pathname;
  const shareUrl = `${baseUrl}?meters=${encoded}`;

  copyText(shareUrl, 'Ссылка с показаниями скопирована!');

  if (tg && tg.openTelegramLink) {
    const text = encodeURIComponent(`Показания счётчиков (${payload.date}) на сумму ${payload.rub} ₽. Посмотреть и запросить оплату в 1 клик:`);
    tg.openTelegramLink(`https://t.me/share/url?url=${encodeURIComponent(shareUrl)}&text=${text}`);
  }
}

function showLandlordModal(data) {
  const photosHtml = (data.photos && data.photos.length)
    ? `<div style="display:flex; gap:8px; margin:10px 0; overflow-x:auto;">
        ${data.photos.map(u => `<a href="${u}" target="_blank"><img src="${u}" style="width:76px; height:76px; object-fit:cover; border-radius:12px; border:1px solid #fff;"></a>`).join('')}
       </div>`
    : '';

  const body = `
    <div class="glass-card" style="padding:12px; margin-bottom:12px; font-size:13px; color:#0f2942;">
      <div style="font-weight:700; color:#5b748a; margin-bottom:8px;">Период: ${data.date || 'Текущий месяц'}</div>
      <div style="margin-bottom:6px;">❄️ <strong>Холодная вода:</strong> ${data.cold}</div>
      <div style="margin-bottom:6px;">🔥 <strong>Горячая вода:</strong> ${data.hot}</div>
      <div style="margin-bottom:6px;">⚡ <strong>Электричество:</strong> ${data.elec}</div>
      ${photosHtml}
      <div style="border-top:1px solid rgba(15,41,66,0.08); padding-top:8px; margin-top:8px; display:flex; justify-content:space-between; align-items:center;">
        <span>К оплате:</span>
        <strong style="font-size:18px;">${Number(data.rub).toLocaleString('ru-RU')} ₽ (≈ ${data.ild} ILD)</strong>
      </div>
    </div>
    <button class="aero-btn-primary" onclick="acceptMetersAndRequest(${data.rub})">
      Принять и запросить ${Number(data.rub).toLocaleString('ru-RU')} ₽ ›
    </button>
  `;
  showModal('Показания счётчиков ЖКХ', body);
}

function acceptMetersAndRequest(rubAmount) {
  closeModal();
  switchSection('wallet');
  setMode('request');
  setTab('sbp');
  document.getElementById('pay-input').value = rubAmount;
  syncInputsFromFiat();
  const reqInput = document.getElementById('request-target-input');
  if (reqInput) reqInput.value = `Оплата ЖКХ по счётчикам (${rubAmount} ₽)`;
  showToast('Сумма подставлена — введите реквизиты и нажмите Запросить');
}

// =========================================================================
// POLYMARKET СТАВКИ, ИСТОРИЯ ОПЕРАЦИЙ И ШЕРИНГ СЧЁТА
// =========================================================================
function placePrediction(side) {
  haptic('medium');
  const label = side === 'yes' ? 'YES (84¢)' : 'NO (16¢)';
  addHistoryItem({
    type: 'trade',
    title: `Прогноз Polymarket: ${label}`,
    sub: 'Will ILD cross 150 ₽ today?',
    amount: '10.00 ILD',
    positive: side === 'yes'
  });
  showToast(`Ставка ${label} принята!`);
}

function addHistoryItem(item) {
  const now = new Date().toLocaleTimeString('ru-RU', { hour: '2-digit', minute: '2-digit' });
  state.history.unshift({ ...item, time: now });
  if (state.history.length > 30) state.history.pop();
  localStorage.setItem('boi_history', JSON.stringify(state.history));
  renderHistory();
}

function renderHistory() {
  const list = document.getElementById('history-list');
  if (!list) return;

  if (!state.history.length) {
    list.innerHTML = `<div style="text-align:center; padding:24px 0; font-size:13px; color:#5b748a;">Пока нет операций. Совершите перевод или покрутите бонус-рулетку!</div>`;
    return;
  }

  list.innerHTML = state.history.map(item => `
    <div class="history-item">
      <div>
        <div class="history-title">${item.title}</div>
        <div class="history-sub">${item.sub} • ${item.time}</div>
      </div>
      <div class="history-amount ${item.positive ? 'positive' : ''}">${item.amount}</div>
    </div>
  `).join('');
}

function clearHistory() {
  haptic('light');
  state.history = [];
  localStorage.removeItem('boi_history');
  renderHistory();
  showToast('История очищена');
}

function openShareModal() {
  haptic('light');
  const payVal = document.getElementById('pay-input').value || '16719';
  const baseUrl = window.location.origin + window.location.pathname;
  const link = `${baseUrl}?mode=${state.mode}&tab=${state.tab}&sum=${encodeURIComponent(payVal)}&to=${encodeURIComponent(state.recipient)}`;

  const body = `
    <p style="font-size:13px; color:#486581; margin-bottom:10px;">
      Отправьте эту ссылку в Telegram — приложение сразу откроется с нужной суммой (<strong>${payVal}</strong>) и вашим ником:
    </p>
    <div class="glass-card" style="padding:10px; margin-bottom:12px; word-break:break-all; font-size:11px; font-family:monospace; color:#0f2942;">
      ${link}
    </div>
    <button class="aero-btn-primary" style="margin-bottom:8px;" onclick="copyText('${link}', 'Персональная ссылка скопирована!')">
      Скопировать ссылку-счёт
    </button>
    <a href="https://t.me/share/url?url=${encodeURIComponent(link)}&text=${encodeURIComponent('Счёт от Bank of Ilya — оплатить в 1 клик:')}" target="_blank" class="aero-btn-secondary" style="display:block; text-align:center; text-decoration:none;">
      Поделиться в Telegram ↗
    </a>
  `;
  showModal('Поделиться счётом', body);
}

// =========================================================================
// НАВИГАЦИЯ ПО НИЖНЕМУ МЕНЮ И МОДАЛЬНЫЕ ОКНА
// =========================================================================
function switchSection(sec) {
  haptic('light');
  ['wallet', 'banknote', 'meters', 'history'].forEach(s => {
    const view = document.getElementById('section-' + s);
    const nav = document.getElementById('nav-' + s);
    if (view) view.classList.toggle('active', s === sec);
    if (nav) nav.classList.toggle('active', s === sec);
  });
}

function openBanknoteFullscreen() {
  haptic('light');
  const body = `
    <div style="text-align:center;">
      <img src="bill.png" alt="100 ILYA DOLLAR" style="width:100%; border-radius:16px; box-shadow:0 12px 28px rgba(15,41,66,0.18); margin-bottom:12px;" onerror="this.style.display='none'">
      <div style="font-size:14px; font-weight:800; color:#0f2942;">100 ILYA DOLLAR • イリヤ銀行</div>
      <div style="font-size:12px; color:#5b748a; margin-top:4px;">Серия IL 0100 2035 JP • Официальный курс: ${PAYMENT_CONFIG.rateRub} ₽</div>
    </div>
  `;
  showModal('Банкнота Bank of Ilya', body);
}

function showModal(title, htmlBody) {
  document.getElementById('aero-modal-title').textContent = title;
  document.getElementById('aero-modal-body').innerHTML = htmlBody;
  document.getElementById('aero-modal-backdrop').classList.add('active');
}

function closeModal(e) {
  if (e && e.target !== document.getElementById('aero-modal-backdrop')) return;
  document.getElementById('aero-modal-backdrop').classList.remove('active');
}

function copyText(text, successMsg) {
  haptic('success');
  if (navigator.clipboard && navigator.clipboard.writeText) {
    navigator.clipboard.writeText(text).then(() => showToast(successMsg)).catch(() => fallbackCopy(text, successMsg));
  } else {
    fallbackCopy(text, successMsg);
  }
}

function fallbackCopy(text, msg) {
  const ta = document.createElement('textarea');
  ta.value = text;
  document.body.appendChild(ta);
  ta.select();
  document.execCommand('copy');
  document.body.removeChild(ta);
  showToast(msg);
}

let toastTimer = null;
function showToast(msg) {
  const el = document.getElementById('aero-toast');
  if (!el) return;
  el.textContent = msg;
  el.classList.add('show');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => el.classList.remove('show'), 2400);
}
