(() => {
  "use strict";

  const { labels, initialState, playTurn, describeRound } = RPS;
  const state = initialState();
  const $ = (id) => document.getElementById(id);

  const mode = $("target");
  let target = 0;
  let guesses = 0;
  let correct = 0;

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

  function explain(plan, move) {
    $("decision").hidden = false;
    if (plan.predicted === null) {
      $("evidence").textContent = "No moves were on record. Each opening was equally likely.";
      $("accuracy").textContent = "The opening is excluded from prediction accuracy.";
      return;
    }
    guesses++;
    if (move === plan.predicted) correct++;
    const history = plan.evidence.map(m => labels[m]).join(" → ");
    const reason = plan.candidates.length > 1
      ? "Random tiebreak between " + plan.candidates.map(m => labels[m]).join(", ") + "."
      : "One move was most frequent.";
    $("evidence").textContent = "Before this round: " + history + ". " + reason +
      " The AI expected " + labels[plan.predicted] + " and chose " + labels[plan.aiMove] + " to counter it.";
    $("accuracy").textContent = "Correct predictions: " + correct + " of " + guesses + ".";
  }

  function play(playerMove) {
    if (state.round === 1) target = Number(mode.value) || 0;
    const turn = playTurn(state, playerMove, target);
    if (!turn) return;
    const { aiMove, plan, winner } = turn;
    Object.assign(state, turn.state);
    mode.disabled = true;
    $("mode-note").textContent = "Reset to change the match.";
    showHistory();
    explain(plan, playerMove);

    $("player-choice").textContent = labels[playerMove];
    $("ai-choice").textContent = labels[aiMove];
    $("player-score").textContent = state.player;
    $("ai-score").textContent = state.ai;
    $("round-label").textContent = winner ? "FINAL · ROUND " + (state.round - 1) : "ROUND " + state.round;
    $("streak").textContent = "Streak: " + state.streak;
    const sentence = turn.result === "win" ? "You win. AI played " + labels[aiMove] + "."
      : turn.result === "lose" ? "AI wins. AI played " + labels[aiMove] + "."
      : "Draw. You both played " + labels[aiMove] + ".";
    const final = winner ? (winner === "player" ? "You win the match. " : "AI wins the match. ") +
      "Final score " + state.player + " to " + state.ai + "." : "";
    announce(final || sentence, turn.result === "win" ? "win" : turn.result === "lose" ? "lose" : "");
    $("analysis").textContent = describeRound(plan.predicted === null ? null : aiMove);
    if (winner) {
      $("reset").textContent = "Play again";
      $("mode-note").textContent = "Play again to choose a new match.";
      moveButtons.forEach(button => { button.disabled = true; });
      $("reset").focus();
    }
  }

  const moveButtons = document.querySelectorAll("[data-move]");
  moveButtons.forEach((button) => button.addEventListener("click", () => play(button.dataset.move)));
  $("reset").addEventListener("click", () => {
    Object.assign(state, initialState());
    target = guesses = correct = 0;
    mode.disabled = false;
    $("mode-note").textContent = "Draws do not score.";
    $("decision").hidden = true;
    $("decision").open = false;
    $("evidence").textContent = $("accuracy").textContent = "";
    $("reset").textContent = "Reset the machine";
    moveButtons.forEach(button => { button.disabled = false; });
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
