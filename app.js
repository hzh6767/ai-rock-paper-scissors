(() => {
  "use strict";

  const { labels, chooseAiMove, initialState, nextState, describeRound } = RPS;
  const state = initialState();
  const $ = (id) => document.getElementById(id);

  // The live region is #status only, so each move announces one sentence
  // instead of the whole arena.
  function announce(text, className) {
    const status = $("status");
    status.textContent = text;
    status.className = className || "";
  }

  function showHistory() {
    $("recent-moves").textContent = state.history.map(move => labels[move]).join(" → ") || "None yet";
    const draws = state.round - 1 - state.player - state.ai;
    $("draws").textContent = `Draws: ${draws}`;
  }

  function play(playerMove) {
    const aiMove = chooseAiMove(state.history);
    const analysis = describeRound(state.history.length ? aiMove : null);
    const turn = nextState(state, playerMove, aiMove);
    Object.assign(state, turn.state);
    showHistory();

    $("player-choice").textContent = labels[playerMove];
    $("ai-choice").textContent = labels[aiMove];
    $("player-score").textContent = state.player;
    $("ai-score").textContent = state.ai;
    $("round-label").textContent = `ROUND ${state.round}`;
    $("streak").textContent = `Streak: ${state.streak}`;
    announce(
      turn.result === "win" ? `You win. AI played ${labels[aiMove]}.`
        : turn.result === "lose" ? `AI wins. AI played ${labels[aiMove]}.`
        : `Draw. You both played ${labels[aiMove]}.`,
      turn.result === "win" ? "win" : turn.result === "lose" ? "lose" : ""
    );
    $("analysis").textContent = analysis;
  }

  const moveButtons = document.querySelectorAll("[data-move]");
  moveButtons.forEach((button) => button.addEventListener("click", () => play(button.dataset.move)));
  $("reset").addEventListener("click", () => {
    Object.assign(state, initialState());
    showHistory();
    ["player-choice", "ai-choice"].forEach((id) => { $(id).textContent = "?"; });
    $("player-score").textContent = "0";
    $("ai-score").textContent = "0";
    $("round-label").textContent = "ROUND 1";
    $("streak").textContent = "Streak: 0";
    announce("Choose a move.");
    $("analysis").textContent = "The algorithm is waiting for a data point.";
    moveButtons[0].focus();
  });
})();
