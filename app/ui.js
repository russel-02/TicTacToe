import * as storage from "../js/storage.js";
import * as utils from "../js/utils.js";

export function showMenuView(appRoot) {
  if (!appRoot) return;
  appRoot.classList.add("menu-view");
  appRoot.classList.remove("game-view", "history-view");
}

export function showHistoryView(appRoot) {
  if (!appRoot) return;
  appRoot.classList.remove("menu-view", "game-view");
  appRoot.classList.add("history-view");
}

export function updateUI(state, refs) {
  const {
    yourKeyEl,
    yourRoleEl,
    yourNameEl,
    playersInfoEl,
    turnInfoEl,
    createBtn,
    scoresEl,
  } = refs;

  if (yourKeyEl) yourKeyEl.innerHTML = `Key: <b>${state.gameKey || "—"}</b>`;
  if (yourRoleEl) {
    const role = state.isSpectator ? "Spectator" : state.myTile || "—";
    yourRoleEl.innerHTML = `Role: <b>${role}</b>`;
  }
  if (yourNameEl) {
    yourNameEl.innerHTML = `Player Name: <b>${state.playerId || "—"}</b>`;
  }

  const playersDisplay =
    typeof state.playersPresent === "number"
      ? state.playersPresent
      : state.started
      ? 2
      : state.gameKey
      ? 1
      : 0;

  if (playersInfoEl) playersInfoEl.textContent = `Players: ${playersDisplay}`;

  if (turnInfoEl) {
    if (state.gameOver) {
      turnInfoEl.textContent =
        state.gameOver === "draw"
          ? "Game over — Draw"
          : `Game over — ${state.gameOver} wins`;
    } else {
      const turn = utils.computeTurn(state.board);
      if (!state.isSpectator && !state.started && playersDisplay < 2) {
        turnInfoEl.textContent = "Waiting for opponent...";
      } else {
        turnInfoEl.textContent = state.isSpectator
          ? "Observing"
          : `Turn: ${turn}`;
      }
    }
  }

  const connected = !!state.gameKey;
  if (createBtn) createBtn.disabled = connected;

  // scores
  if (state.gameKey) {
    const scores = storage.loadScores(state.gameKey) || {
      X: 0,
      O: 0,
      draws: 0,
    };
    state.scores = scores;
    if (scoresEl) {
      scoresEl.innerHTML = `Scores — X: ${scores.X} &nbsp; O: ${scores.O} &nbsp; Draws: ${scores.draws}`;
    }
  }
}
