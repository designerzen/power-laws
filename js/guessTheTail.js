import { sound } from './audio.js';

const QUESTIONS = [
  {
    category: 'Biology vs. Geology',
    question: 'Adult human heights vs. Earthquake energy releases: which one follows a Bell Curve?',
    context: 'One clusters tightly around an average; the other has no meaningful "average" size.',
    options: [
      'Human heights = Bell Curve; Earthquakes = Power Law',
      'Both follow a Bell Curve',
      'Earthquakes = Bell Curve; Human heights = Power Law',
      'Both follow a Power Law',
    ],
    correct: 0,
    explanation:
      'Human height is bounded by biology and averages ~170 cm (Bell Curve). Earthquake energy obeys the Gutenberg–Richter power law, spanning more than 10 orders of magnitude.',
  },
  {
    category: 'Wildfire Ecology',
    question: 'Roughly what share of total U.S. wildfire acreage is burned by the largest 1–2% of fires?',
    context: 'Most fires are put out while smaller than a city block.',
    options: ['Around 5–10%', 'Around 25%', 'Around 50%', 'Over 80%'],
    correct: 3,
    explanation:
      'Because wildfire sizes follow a heavy power law (α ≈ 1.4), the rarest 1–2% of megafires burn over 80% of all total acreage.',
  },
  {
    category: 'Self-Organized Criticality',
    question: 'In a critical sandpile, what causes a massive 1,000-grain avalanche instead of a 2-grain slip?',
    context: 'Every grain dropped onto the pile is identical.',
    options: [
      'A much heavier grain of sand',
      'The exact same single grain hitting a critical chain of stored tension',
      'An external earthquake shaking the table',
      'A sudden change in gravity',
    ],
    correct: 1,
    explanation:
      'In self-organized criticality, a massive cascade does NOT need a massive trigger. The system itself builds interconnected tension until one tiny grain sets off a chain reaction.',
  },
  {
    category: 'Visual Math',
    question: 'Which pattern is a clue that data may follow a power law?',
    context: 'Think back to the “How rare?” view in Chapter 1.',
    options: [
      'It forms a symmetric bell on a linear chart',
      'It forms a straight diagonal line on a Log-Log chart',
      'It forms a flat horizontal line on a linear chart',
      'It oscillates like a sine wave',
    ],
    correct: 1,
    explanation:
      'Taking the logarithm of P(x) = C·x^(−α) gives log P(x) = log C − α·log(x), a straight line on a log-log plot. It is a clue rather than proof, because other distributions can look straight over a short range.',
  },
  {
    category: 'Risk Management',
    question: 'Why did 20th-century "put out every wildfire immediately" policies backfire?',
    context: 'Think about the tree cover slider in Emberline.',
    options: [
      'Trees stopped growing altogether',
      'Without small fires, fuel built up and joined together, so later fires could spread further',
      'Water drops made the soil flammable',
      'Lightning strikes doubled every decade',
    ],
    correct: 1,
    explanation:
      'Small fires clear out fuel. Without them, fuel builds up and joins together, so a fire that escapes can travel much further. Emberline shows a similar jump once tree cover passes about 60%.',
  },
  {
    category: 'Cosmic Scale',
    question: 'If an asteroid is 10× wider in diameter than another, roughly how much more impact energy does it carry?',
    context: 'Kinetic energy scales with mass (volume ∝ diameter³).',
    options: ['10× more energy', '100× more energy', '1,000× more energy', '2× more energy'],
    correct: 2,
    explanation:
      'Volume and mass scale with the cube of diameter (10³ = 1,000×). Combined with the power-law distribution of asteroid sizes, rare big impacts dominate planetary history.',
  },
];

export function initIntuitionQuiz(onBadge) {
  const card = document.getElementById('quiz-card');
  const summary = document.getElementById('quiz-summary');
  if (!card || !summary) return;

  const progressEl = document.getElementById('quiz-progress');
  const scoreEl = document.getElementById('quiz-score');
  const streakEl = document.getElementById('quiz-streak');
  const catEl = document.getElementById('quiz-category');
  const qEl = document.getElementById('quiz-question');
  const ctxEl = document.getElementById('quiz-context');
  const optsEl = document.getElementById('quiz-options');
  const feedbackEl = document.getElementById('quiz-feedback');
  const fbTitle = document.getElementById('quiz-feedback-title');
  const fbBody = document.getElementById('quiz-feedback-body');
  const nextBtn = document.getElementById('quiz-next-btn');
  const restartBtn = document.getElementById('quiz-restart-btn');

  let idx = 0;
  let score = 0;
  let streak = 0;
  let answered = false;

  function renderQuestion() {
    const q = QUESTIONS[idx];
    answered = false;
    progressEl.textContent = `Question ${idx + 1} of ${QUESTIONS.length}`;
    scoreEl.textContent = String(score);
    streakEl.textContent = String(streak);

    catEl.textContent = q.category;
    qEl.textContent = q.question;
    ctxEl.textContent = q.context;
    feedbackEl.classList.add('hidden');

    optsEl.innerHTML = '';
    q.options.forEach((opt, i) => {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'quiz-opt-btn';
      btn.textContent = opt;
      btn.addEventListener('click', () => handleAnswer(i, btn));
      optsEl.appendChild(btn);
    });
  }

  function handleAnswer(choice, clickedBtn) {
    if (answered) return;
    answered = true;
    const q = QUESTIONS[idx];
    const buttons = optsEl.querySelectorAll('.quiz-opt-btn');
    buttons.forEach((b) => (b.disabled = true));

    if (choice === q.correct) {
      clickedBtn.classList.add('correct');
      score++;
      streak++;
      fbTitle.textContent = '✓ Spot on!';
      fbTitle.className = 'feedback-header text-teal';
      sound.playPop(660, 0.09);
    } else {
      clickedBtn.classList.add('wrong');
      buttons[q.correct].classList.add('correct');
      streak = 0;
      fbTitle.textContent = '✕ Not quite — fat tails are sneaky!';
      fbTitle.className = 'feedback-header text-ember';
      sound.playCascade(0.3);
    }

    scoreEl.textContent = String(score);
    streakEl.textContent = String(streak);
    fbBody.textContent = q.explanation;
    nextBtn.textContent = idx === QUESTIONS.length - 1 ? 'See My Rank →' : 'Next Scenario →';
    feedbackEl.classList.remove('hidden');
  }

  function showSummary() {
    card.classList.add('hidden');
    summary.classList.remove('hidden');

    let rank = '🧭 Curious Observer';
    let msg = 'Power laws defy linear intuition! Replay the sandpile and wildfire labs to sharpen your tail-risk instincts.';
    if (score === QUESTIONS.length) {
      rank = '🏆 Master of Self-Organized Criticality';
      msg = 'Flawless score! You think in log-log space and spot fat-tail cascades before they strike.';
    } else if (score >= 4) {
      rank = '⚡ Complexity Strategist';
      msg = 'Strong instincts! You understand why nature concentrates devastation in rare, rapid escalations.';
    }

    document.getElementById('quiz-rank-badge').textContent = rank;
    document.getElementById('quiz-summary-title').textContent = `You scored ${score} / ${QUESTIONS.length}`;
    document.getElementById('quiz-summary-text').textContent = msg;

    onBadge('quiz', 'Tail-Risk Master');
  }

  nextBtn.addEventListener('click', () => {
    idx++;
    if (idx >= QUESTIONS.length) {
      showSummary();
    } else {
      renderQuestion();
    }
  });

  restartBtn.addEventListener('click', () => {
    idx = 0;
    score = 0;
    streak = 0;
    summary.classList.add('hidden');
    card.classList.remove('hidden');
    renderQuestion();
  });

  renderQuestion();
}
