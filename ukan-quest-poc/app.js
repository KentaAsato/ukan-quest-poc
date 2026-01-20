const CONFIG = {
  STORAGE_KEY: 'quest_maker_v1', // 汎用的なキーに変更
  QUIZ_COUNT: 10,
  GACHA_RATES: {
    SR: 10,
    R: 30,
    N: 60
  }
};

// 属性のマッピング（英語ID -> 日本語表記 & アイコン）
// アイコン画像は assets/icons/icon_{attribute}.png を想定
const ATTRIBUTE_MAP = {
  'history': { label: '歴史', icon: 'assets/icons/icon_history.png' },
  'nature': { label: '自然', icon: null },
  'food': { label: '特産', icon: null },
  'sightseeing': { label: '観光', icon: null } // 互換性のため
};

// グローバル状態
let state = {
  quizData: [],
  cardData: [],
  currentQuiz: [],
  currentQuizIndex: 0,
  score: 0,
  gachaCount: 0,
  gachaRemaining: 0,
  collectedCards: [],
  totalPlays: 0
};

// ==========================
// 初期化
// ==========================

document.addEventListener('DOMContentLoaded', async () => {
  await loadData();
  loadSavedData();
  initEventListeners();
  updateCollectionCount();
  applyConfigUI();
});

// 非同期ロードをやめて、グローバル変数から読み込む
function loadData() {
  try {
    // 1. 設定情報の読み込み
    if (typeof window.ConfigData !== 'undefined') {
      applyConfig(window.ConfigData);
    } else {
      console.error('ConfigDataが見つかりません: data/config.js を確認してください');
    }

    // 2. クイズ・カードデータの読み込み
    if (typeof window.QuizData !== 'undefined') {
      state.quizData = window.QuizData;
    } else {
      console.error('QuizDataが見つかりません: data/quiz_data.js を確認してください');
    }

    if (typeof window.CardData !== 'undefined') {
      state.cardData = window.CardData;
    } else {
      console.error('CardDataが見つかりません: data/card_data.js を確認してください');
    }

  } catch (error) {
    console.error('データの読み込みに失敗しました:', error);
  }
}

function applyConfig(config) {
  // アプリ情報の反映
  document.title = config.appInfo.title;

  // ゲーム設定の反映
  if (config.gameSettings) {
    CONFIG.QUIZ_COUNT = config.gameSettings.quizCount || 10;
    CONFIG.GACHA_RATES = config.gameSettings.gachaRates || CONFIG.GACHA_RATES;
  }

  // テーマカラーの反映
  if (config.theme) {
    const root = document.documentElement;
    root.style.setProperty('--primary-color', config.theme.primaryColor);
    root.style.setProperty('--secondary-color', config.theme.secondaryColor);
    root.style.setProperty('--bg-color', config.theme.backgroundColor);

    // 派生色の計算 (簡易的に透明度や明るさを調整)
    // ※ 本来はカラー操作ライブラリがあると良いが、ここではCSS変数の操作で擬似的に行うか、
    // あるいはCSS側で color-mix() を使うのがモダン。
    // ここでは config.json で指定がない場合のフォールバックとしてCSS側の定義を使う。
  }
}

function applyConfigUI() {
  // DOM要素への反映（タイトル画面の文言など）
  // 必要に応じて実装
}

function loadSavedData() {
  const saved = localStorage.getItem(CONFIG.STORAGE_KEY);
  if (saved) {
    const data = JSON.parse(saved);
    state.collectedCards = data.collected_cards || [];
    state.totalPlays = data.total_plays || 0;
  }
}

function saveData() {
  const data = {
    collected_cards: state.collectedCards,
    total_plays: state.totalPlays,
    last_played: new Date().toISOString().split('T')[0]
  };
  localStorage.setItem(CONFIG.STORAGE_KEY, JSON.stringify(data));
}

// ==========================
// イベントリスナー
// ==========================

function initEventListeners() {
  // トップ画面
  document.getElementById('btn-start').addEventListener('click', startQuiz);
  document.getElementById('btn-collection-top').addEventListener('click', () => showScreen('collection'));

  // クイズ画面
  document.getElementById('btn-next').addEventListener('click', nextQuiz);

  // 結果画面
  document.getElementById('btn-gacha').addEventListener('click', startGacha);
  document.getElementById('btn-skip-gacha').addEventListener('click', () => showScreen('collection'));

  // ガチャ画面
  document.getElementById('btn-next-gacha').addEventListener('click', doGacha);
  document.getElementById('btn-finish-gacha').addEventListener('click', () => showScreen('collection'));

  // コレクション画面
  document.getElementById('btn-back-top').addEventListener('click', () => showScreen('top'));

  // モーダル
  document.querySelector('.modal-close').addEventListener('click', closeModal);
  document.getElementById('modal-card').addEventListener('click', (e) => {
    if (e.target.id === 'modal-card') closeModal();
  });
}

// ==========================
// 画面遷移
// ==========================

function showScreen(screenName) {
  document.querySelectorAll('.screen').forEach(screen => {
    screen.classList.remove('active');
  });
  document.getElementById(`screen-${screenName}`).classList.add('active');

  if (screenName === 'collection') {
    renderCollection();
  }
  if (screenName === 'top') {
    updateCollectionCount();
  }
}

// ==========================
// クイズ機能
// ==========================

function startQuiz() {
  // クイズをシャッフルして10問選択
  state.currentQuiz = shuffleArray([...state.quizData]).slice(0, CONFIG.QUIZ_COUNT);
  state.currentQuizIndex = 0;
  state.score = 0;

  updateQuizHeader();
  renderQuiz();
  showScreen('quiz');
}

function renderQuiz() {
  const quiz = state.currentQuiz[state.currentQuizIndex];

  document.getElementById('quiz-question').textContent = quiz.question;

  const choicesContainer = document.getElementById('quiz-choices');
  choicesContainer.innerHTML = '';

  quiz.choices.forEach((choice, index) => {
    const button = document.createElement('button');
    button.className = 'choice-btn';
    button.textContent = choice;
    button.addEventListener('click', () => selectAnswer(index));
    choicesContainer.appendChild(button);
  });

  document.getElementById('quiz-result').classList.add('hidden');
}

function selectAnswer(selectedIndex) {
  const quiz = state.currentQuiz[state.currentQuizIndex];
  const isCorrect = selectedIndex === quiz.correct_index;

  if (isCorrect) {
    state.score++;
  }

  // 選択肢の状態を更新
  const buttons = document.querySelectorAll('.choice-btn');
  buttons.forEach((btn, index) => {
    btn.disabled = true;
    if (index === quiz.correct_index) {
      btn.classList.add('correct');
    } else if (index === selectedIndex && !isCorrect) {
      btn.classList.add('incorrect');
    }
  });

  // 結果表示
  const resultDiv = document.getElementById('quiz-result');
  resultDiv.classList.remove('hidden', 'correct', 'incorrect');
  resultDiv.classList.add(isCorrect ? 'correct' : 'incorrect');
  resultDiv.querySelector('.result-text').textContent = isCorrect ? '正解！' : '不正解...';
  document.getElementById('quiz-explanation').textContent = quiz.explanation;

  // ボタンテキスト更新
  const isLast = state.currentQuizIndex >= CONFIG.QUIZ_COUNT - 1;
  document.getElementById('btn-next').textContent = isLast ? '結果を見る' : '次の問題へ';

  updateQuizHeader();
}

function nextQuiz() {
  state.currentQuizIndex++;

  if (state.currentQuizIndex >= CONFIG.QUIZ_COUNT) {
    showResult();
  } else {
    renderQuiz();
    updateQuizHeader();
  }
}

function updateQuizHeader() {
  document.getElementById('quiz-current').textContent = state.currentQuizIndex + 1;
  document.getElementById('quiz-total').textContent = CONFIG.QUIZ_COUNT;
  document.getElementById('quiz-score').textContent = state.score;
}

// ==========================
// 結果表示
// ==========================

function showResult() {
  state.totalPlays++;

  // ガチャ回数計算
  // ガチャ回数計算 (4問中4問正解で1回)
  if (state.score === CONFIG.QUIZ_COUNT) {
    state.gachaCount = 1;
  } else {
    state.gachaCount = 0;
  }
  state.gachaRemaining = state.gachaCount;

  document.getElementById('final-score').textContent = state.score;
  document.getElementById('gacha-count').textContent = state.gachaCount;

  // ガチャボタンの表示制御
  if (state.gachaCount === 0) {
    document.getElementById('btn-gacha').classList.add('hidden');
    document.getElementById('btn-skip-gacha').classList.remove('hidden');
    document.getElementById('btn-skip-gacha').textContent = 'コレクションを見る';
  } else {
    document.getElementById('btn-gacha').classList.remove('hidden');
    document.getElementById('btn-skip-gacha').classList.add('hidden');
  }

  saveData();
  showScreen('result');
}

// ==========================
// ガチャ機能
// ==========================

function startGacha() {
  showScreen('gacha');
  doGacha();
}

function doGacha() {
  // 演出を表示
  document.getElementById('gacha-animation').classList.remove('hidden');
  document.getElementById('gacha-reveal').classList.add('hidden');

  // 1.5秒後にカード表示
  setTimeout(() => {
    const card = getRandomCard();

    // カードを収集に追加
    if (!state.collectedCards.includes(card.id)) {
      state.collectedCards.push(card.id);
    }

    state.gachaRemaining--;
    saveData();

    // カード表示
    renderGachaResult(card);
  }, 1500);
}

function getRandomCard() {
  const rand = Math.random() * 100;
  let rarity;

  if (rand < CONFIG.GACHA_RATES.SR) {
    rarity = 'SR';
  } else if (rand < CONFIG.GACHA_RATES.SR + CONFIG.GACHA_RATES.R) {
    rarity = 'R';
  } else {
    rarity = 'N';
  }

  const cardsOfRarity = state.cardData.filter(c => c.rarity === rarity);
  return cardsOfRarity[Math.floor(Math.random() * cardsOfRarity.length)];
}

function renderGachaResult(card) {
  document.getElementById('gacha-animation').classList.add('hidden');
  document.getElementById('gacha-reveal').classList.remove('hidden');

  const cardDisplay = document.getElementById('revealed-card');
  cardDisplay.className = `card-display rarity-${card.rarity.toLowerCase()}`;

  // 新しいHTML構造 (L1〜L5)
  // シンプルな画像表示に変更
  cardDisplay.innerHTML = `
    <img src="${card.image}" alt="${card.name}" style="width: 100%; height: auto; border-radius: 10px; box-shadow: 0 4px 8px rgba(0,0,0,0.2);">
  `;

  // メッセージ
  const isNew = state.collectedCards.filter(id => id === card.id).length === 1;
  document.getElementById('gacha-message').textContent = isNew ? '🎉 NEW! 新しいカードを獲得！' : 'このカードは既に持っています';

  // 残り回数
  document.getElementById('gacha-remaining').textContent = state.gachaRemaining;

  // ボタン表示制御
  if (state.gachaRemaining > 0) {
    document.getElementById('btn-next-gacha').classList.remove('hidden');
    document.getElementById('btn-finish-gacha').classList.add('hidden');
  } else {
    document.getElementById('btn-next-gacha').classList.add('hidden');
    document.getElementById('btn-finish-gacha').classList.remove('hidden');
  }
}

// ==========================
// コレクション機能
// ==========================

function renderCollection() {
  const grid = document.getElementById('collection-grid');
  grid.innerHTML = '';

  state.cardData.forEach(card => {
    const isCollected = state.collectedCards.includes(card.id);

    const cardEl = document.createElement('div');
    cardEl.className = `collection-card ${isCollected ? '' : 'locked'}`;

    if (isCollected) {
      // リッチデザイン用クラスを追加
      cardEl.classList.add('card-display', `rarity-${card.rarity.toLowerCase()}`);

      // シンプルな画像表示に変更
      cardEl.innerHTML = `
        <img src="${card.image}" alt="${card.name}" style="width: 100%; height: auto; border-radius: 8px;">
      `;
      cardEl.addEventListener('click', () => showCardDetail(card));
      cardEl.addEventListener('click', () => showCardDetail(card));
    } else {
      cardEl.innerHTML = `
        <div class="card-thumb"></div>
        <div class="card-info">
          <div class="name">???</div>
          <span class="rarity-badge ${card.rarity.toLowerCase()}">${card.rarity}</span>
        </div>
      `;
    }

    grid.appendChild(cardEl);
  });

  // コレクション数更新
  document.getElementById('collection-count').textContent = state.collectedCards.length;

  // コンプリートチェック
  const completeBanner = document.getElementById('complete-banner');
  if (state.collectedCards.length >= 3) {
    completeBanner.classList.remove('hidden');
  } else {
    completeBanner.classList.add('hidden');
  }
}

function updateCollectionCount() {
  document.getElementById('collected-count').textContent = state.collectedCards.length;
}

function showCardDetail(card) {
  const modal = document.getElementById('modal-card');
  const content = document.getElementById('modal-card-content');

  content.innerHTML = `
    <!-- リッチカード表示 -->
    <!-- シンプルな画像表示 -->
    <div style="text-align: center; margin-bottom: 20px;">
      <img src="${card.image}" alt="${card.name}" style="max-width: 100%; height: auto; border-radius: 10px; box-shadow: 0 4px 12px rgba(0,0,0,0.3);">
    </div>

    <!-- 詳細情報 -->
    <h3 class="card-title">${card.name}</h3>
    <p class="card-description">${card.flavor_text || card.description}</p>
  `;

  modal.classList.remove('hidden');
}

function closeModal() {
  document.getElementById('modal-card').classList.add('hidden');
}

// ==========================
// ユーティリティ
// ==========================

function shuffleArray(array) {
  const shuffled = [...array];
  for (let i = shuffled.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [shuffled[i], shuffled[j]] = [shuffled[j], shuffled[i]];
  }
  return shuffled;
}
