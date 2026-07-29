document.addEventListener("DOMContentLoaded", () => {
  const canvas = document.querySelector("#game-canvas");
  const context = canvas?.getContext("2d");
  const status = document.querySelector("#game-status");
  const scoreElement = document.querySelector("#score");
  const highScoreElement = document.querySelector("#high-score");
  const stageElement = document.querySelector("#stage");
  const stageGoalElement = document.querySelector("#stage-goal");
  const startButton = document.querySelector("#start-button");
  const pauseButton = document.querySelector("#pause-button");
  const restartButton = document.querySelector("#restart-button");
  const year = document.querySelector("#current-year");
  if (!canvas || !context || !status) return;

  const GRID = 18;
  const CELL = canvas.width / GRID;
  const BASE_TICK_MS = 210;
  const MAX_STAGE = 100;
  const ENEMY_COUNT = 3;
  const ENEMY_STEP_EVERY = 2;
  const HIGH_SCORE_KEY = "portfolio-worm-high-score";
  const DIRECTIONS = {
    up: { x: 0, y: -1 },
    down: { x: 0, y: 1 },
    left: { x: -1, y: 0 },
    right: { x: 1, y: 0 }
  };
  const state = {
    phase: "ready",
    snake: [],
    direction: DIRECTIONS.right,
    queuedDirection: DIRECTIONS.right,
    foods: [],
    bomb: null,
    enemies: [],
    score: 0,
    stage: 1,
    stageProgress: 0,
    highScore: readHighScore(),
    timerId: null,
    enemyTick: 0,
    swipeStart: null
  };

  function readHighScore() {
    try { return Number(localStorage.getItem(HIGH_SCORE_KEY)) || 0; } catch { return 0; }
  }

  function saveHighScore() {
    try { localStorage.setItem(HIGH_SCORE_KEY, String(state.highScore)); } catch { /* storage may be unavailable */ }
  }

  function sameCell(first, second) { return first && second && first.x === second.x && first.y === second.y; }
  function inside(cell) { return cell.x >= 0 && cell.x < GRID && cell.y >= 0 && cell.y < GRID; }
  function stageGoal(stage) { return stage <= 3 ? 3 : stage <= 7 ? 5 : 7; }
  function tickMs() { return Math.round(BASE_TICK_MS * Math.pow(0.99, state.stage - 1)); }

  function randomFreeCell(blocked) {
    for (let attempt = 0; attempt < 500; attempt += 1) {
      const candidate = { x: Math.floor(Math.random() * GRID), y: Math.floor(Math.random() * GRID) };
      if (!blocked.some((cell) => sameCell(cell, candidate))) return candidate;
    }
    return { x: GRID - 2, y: GRID - 2 };
  }

  function randomFoodCell(blocked) {
    for (let attempt = 0; attempt < 500; attempt += 1) {
      const candidate = { x: 1 + Math.floor(Math.random() * (GRID - 2)), y: 1 + Math.floor(Math.random() * (GRID - 2)) };
      if (!blocked.some((cell) => sameCell(cell, candidate))) return candidate;
    }
    return { x: 1, y: 1 };
  }

  function fillFoods(occupied) {
    while (state.foods.length < stageGoal(state.stage)) {
      const food = randomFoodCell(occupied);
      state.foods.push(food);
      occupied.push(food);
    }
  }

  function resetGame() {
    state.phase = "ready";
    state.snake = [{ x: 8, y: 9 }, { x: 7, y: 9 }, { x: 6, y: 9 }];
    state.direction = DIRECTIONS.right;
    state.queuedDirection = DIRECTIONS.right;
    state.score = 0;
    state.stage = 1;
    state.stageProgress = 0;
    state.enemyTick = 0;
    const snakeAndWall = [...state.snake];
    state.bomb = randomFreeCell(snakeAndWall);
    const occupied = [...snakeAndWall, state.bomb];
    state.enemies = Array.from({ length: ENEMY_COUNT }, () => {
      const enemy = randomFreeCell(occupied);
      occupied.push(enemy);
      return { ...enemy, direction: DIRECTIONS.left };
    });
    state.foods = [];
    fillFoods(occupied);
    updateScore();
    updateStatus("지렁이 게임 준비 완료 — 시작 버튼을 눌러주세요.");
  }

  function updateScore() {
    scoreElement.textContent = String(state.score);
    highScoreElement.textContent = String(state.highScore);
    if (stageElement) stageElement.textContent = String(state.stage);
    if (stageGoalElement) stageGoalElement.textContent = String(stageGoal(state.stage) - state.stageProgress);
  }

  function updateStatus(message) {
    status.textContent = message;
    status.dataset.phase = state.phase;
    pauseButton.textContent = state.phase === "paused" ? "계속하기" : "일시정지";
  }

  function stopTimer() {
    if (state.timerId !== null) {
      window.clearInterval(state.timerId);
      state.timerId = null;
    }
  }

  function startTimer() {
    if (state.timerId === null) state.timerId = window.setInterval(tick, tickMs());
  }

  function startGame() {
    if (state.phase === "running") return;
    if (state.phase === "gameover") resetGame();
    state.phase = "running";
    updateStatus("진행 중 — 폭탄과 적을 피하세요.");
    startTimer();
    draw();
  }

  function pauseGame() {
    if (state.phase === "running") {
      state.phase = "paused";
      stopTimer();
      updateStatus("일시정지됨");
    } else if (state.phase === "paused") {
      state.phase = "running";
      updateStatus("진행 중");
      startTimer();
    }
    draw();
  }

  function restartGame() {
    stopTimer();
    resetGame();
    draw();
  }

  function setDirection(nextDirection) {
    const next = DIRECTIONS[nextDirection];
    if (!next || (next.x === -state.direction.x && next.y === -state.direction.y)) return;
    state.queuedDirection = next;
  }

  function moveEnemies() {
    state.enemies = state.enemies.map((enemy) => {
      const options = Object.values(DIRECTIONS).map((direction) => ({ x: enemy.x + direction.x, y: enemy.y + direction.y, direction })).filter(inside);
      const next = options[Math.floor(Math.random() * options.length)] || enemy;
      return { x: next.x, y: next.y, direction: next.direction || enemy.direction };
    });
  }

  function endGame(message) {
    stopTimer();
    state.phase = "gameover";
    updateStatus(message);
    draw();
  }

  function tick() {
    if (state.phase !== "running") return;
    state.direction = state.queuedDirection;
    state.enemyTick += 1;
    if (state.enemyTick >= ENEMY_STEP_EVERY) {
      state.enemyTick = 0;
      moveEnemies();
    }
    const head = state.snake[0];
    const nextHead = { x: head.x + state.direction.x, y: head.y + state.direction.y };
    if (!inside(nextHead) || state.snake.some((segment) => sameCell(segment, nextHead))) return endGame("게임 오버 — 벽 또는 몸에 부딪혔습니다.");
    if (sameCell(state.bomb, nextHead)) return endGame("게임 오버 — 폭탄이 터졌습니다!");
    if (state.enemies.some((enemy) => sameCell(enemy, nextHead))) return endGame("게임 오버 — 적에게 닿았습니다.");
    const eatenFoodIndex = state.foods.findIndex((food) => sameCell(food, nextHead));
    const ateFood = eatenFoodIndex !== -1;
    state.snake.unshift(nextHead);
    if (ateFood) {
      state.foods.splice(eatenFoodIndex, 1);
      state.score += 10;
      state.stageProgress += 1;
      if (state.stageProgress >= stageGoal(state.stage) && state.stage < MAX_STAGE) {
        state.stage += 1;
        state.stageProgress = 0;
        stopTimer();
        startTimer();
        updateStatus(`단계 ${state.stage} 시작 — 조금 더 빨라졌습니다.`);
      }
      if (state.score > state.highScore) { state.highScore = state.score; saveHighScore(); }
      fillFoods([...state.snake, state.bomb, ...state.enemies, ...state.foods]);
      updateScore();
    } else {
      state.snake.pop();
    }
    draw();
  }

  function drawCell(cell, color, inset = 2) {
    context.fillStyle = color;
    context.fillRect(cell.x * CELL + inset, cell.y * CELL + inset, CELL - inset * 2, CELL - inset * 2);
  }

  function draw() {
    context.fillStyle = "#2f1b4b";
    context.fillRect(0, 0, canvas.width, canvas.height);
    context.strokeStyle = "rgba(255,255,255,.08)";
    for (let line = 0; line <= GRID; line += 1) {
      context.beginPath(); context.moveTo(line * CELL, 0); context.lineTo(line * CELL, canvas.height); context.stroke();
      context.beginPath(); context.moveTo(0, line * CELL); context.lineTo(canvas.width, line * CELL); context.stroke();
    }
    state.foods.forEach((food) => { context.fillStyle = "#fee440"; context.beginPath(); context.arc((food.x + .5) * CELL, (food.y + .5) * CELL, CELL * .35, 0, Math.PI * 2); context.fill(); });
    if (state.bomb) { context.fillStyle = "#f15bb5"; context.beginPath(); context.arc((state.bomb.x + .5) * CELL, (state.bomb.y + .5) * CELL, CELL * .35, 0, Math.PI * 2); context.fill(); context.fillStyle = "#fff8f2"; context.font = `${CELL * .65}px sans-serif`; context.textAlign = "center"; context.textBaseline = "middle"; context.fillText("!", (state.bomb.x + .5) * CELL, (state.bomb.y + .5) * CELL); }
    state.enemies.forEach((enemy) => drawCell(enemy, "#ff924c", 3));
    state.snake.forEach((segment, index) => drawCell(segment, index === 0 ? "#fee440" : "#9b5de5", 2));
  }

  document.addEventListener("keydown", (event) => {
    const keyMap = { ArrowUp: "up", w: "up", W: "up", ArrowDown: "down", s: "down", S: "down", ArrowLeft: "left", a: "left", A: "left", ArrowRight: "right", d: "right", D: "right" };
    if (keyMap[event.key]) { event.preventDefault(); setDirection(keyMap[event.key]); if (state.phase === "ready") startGame(); }
    if (event.key === " ") { event.preventDefault(); pauseGame(); }
  });
  document.querySelectorAll("[data-direction]").forEach((button) => button.addEventListener("click", () => { setDirection(button.dataset.direction); if (state.phase === "ready") startGame(); }));
  canvas.addEventListener("touchstart", (event) => { const touch = event.changedTouches[0]; state.swipeStart = { x: touch.clientX, y: touch.clientY }; }, { passive: true });
  canvas.addEventListener("touchmove", (event) => event.preventDefault(), { passive: false });
  canvas.addEventListener("touchend", (event) => { if (!state.swipeStart) return; const touch = event.changedTouches[0]; const dx = touch.clientX - state.swipeStart.x; const dy = touch.clientY - state.swipeStart.y; state.swipeStart = null; if (Math.max(Math.abs(dx), Math.abs(dy)) < 20) return; setDirection(Math.abs(dx) > Math.abs(dy) ? (dx > 0 ? "right" : "left") : (dy > 0 ? "down" : "up")); if (state.phase === "ready") startGame(); });
  startButton.addEventListener("click", startGame);
  pauseButton.addEventListener("click", pauseGame);
  restartButton.addEventListener("click", restartGame);
  if (year) year.textContent = String(new Date().getFullYear());
  resetGame();
  draw();
});
