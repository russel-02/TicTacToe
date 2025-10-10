import * as cfg from "../../js/config.js";
import * as api from "../../js/api.js";
import * as parser from "../../js/parser.js";
import * as modal from "../../js/modal.js";
import * as utils from "../../js/utils.js";
import { BoardUI } from "../../js/board.js";
import { updateUI, showMenuView } from "../ui.js";
import { PollingService } from "../services/PollingService.js";
import { AutoRestartService } from "../services/AutoRestartService.js";
import { ScoreService } from "../services/ScoreService.js";

export class SessionController {
  constructor(state, refs) {
    this.state = state;
    this.refs = refs;

    this.boardUI = new BoardUI(refs.boardEl, (r, c) => this.onCellClick(r, c));

    this.scoreService = new ScoreService();

    this.poller = new PollingService(this.state, {
      onBoard: (board) => this.boardUI.update(board),
      onState: () => updateUI(this.state, this.refs),
      onGameOver: (result) => this._handleGameOver(result),
      onOpponentLeft: ({ immediate }) => this._handleOpponentLeft(immediate),
    });

    this.autoRestart = new AutoRestartService(this.state, {
      onBoardReset: (board) => this.boardUI.update(board),
      onState: () => updateUI(this.state, this.refs),
      startPolling: () => this.poller.start(),
    });

    this._bindUI();
    updateUI(this.state, this.refs);
  }

  _bindUI() {
    const { copyKeyBtn, createBtn, joinBtn, exitBtn, gameKeyInput } = this.refs;

    copyKeyBtn.addEventListener("click", async () => {
      const val = (this.state?.gameKey || gameKeyInput?.value || "").trim();
      if (!val) return modal.showOverlay("Nothing to copy", "No game key yet.");
      try {
        await navigator.clipboard.writeText(val);
        modal.showOverlay("Game Key copied.");
        setTimeout(() => modal.hideOverlay(), 900);
      } catch {
        modal.showOverlay("Copy failed", "Could not copy to clipboard.");
      }
    });

    createBtn.addEventListener("click", () => this.startSession(true));
    joinBtn.addEventListener("click", () => this.startSession(false));
    exitBtn.addEventListener("click", () => this.exitGame());
  }

  async startSession(isCreate) {
    const { gameKeyInput, playerNameInput } = this.refs;
    let key = (gameKeyInput.value || "").trim();
    const enteredName = (playerNameInput.value || "").replace(
      /[^A-Za-z0-9]+/g,
      ""
    );

    if (isCreate) {
      if (!enteredName) {
        modal.showOverlay(
          "Player name required",
          "Player input field should not be empty."
        );
        setTimeout(() => {
          modal.hideOverlay();
          this.exitGame();
        }, 1200);
        return;
      }
      this.state.playerId = enteredName;
      key = utils.randomKey();
      gameKeyInput.value = key;
      this.state.gameKey = key;
      try {
        await navigator.clipboard.writeText(key);
        modal.showOverlay("Key ready", "Game key copied to clipboard.");
        setTimeout(() => modal.hideOverlay(), 2000);
      } catch {
        modal.showOverlay(
          "Key ready",
          `Game key: <b>${key}</b><br>Copy failed — please copy it manually.`
        );
      }
    } else {
      if (!key) {
        modal.showOverlay(
          "Game key required",
          "Please paste the key shared by your friend."
        );
        setTimeout(() => {
          modal.hideOverlay();
          this.exitGame();
        }, 1000);
        return;
      }
      if (!enteredName) {
        modal.showOverlay(
          "Player name required",
          "Player input field should not be empty."
        );
        setTimeout(() => {
          modal.hideOverlay();
          this.exitGame();
        }, 1200);
        return;
      }
      this.state.playerId = enteredName;
    }

    this.refs.createBtn.disabled = true;
    this.refs.joinBtn.disabled = true;
    this.state.gameKey = key;
    this.state.isSpectator = false;
    this.state.gameOver = null;

    try {
      let created;
      try {
        created = await api.safeCreate(key);
      } catch {
        modal.showOverlay(
          "Network error",
          "Could not contact server. Check backend and CORS."
        );
        this.state.gameKey = null;
        updateUI(this.state, this.refs);
        return;
      }

      const txt = created && created.text ? (created.text || "").trim() : "";

      // Spectator?
      if (
        /```math?\s*game\s*already\s*started\s*```?/i.test(txt) ||
        /\balready\s+started\b/i.test(txt)
      ) {
        this._enterSpectatorMode();
        modal.showOverlay(
          "Spectator",
          `Game <b>${this.state.gameKey}</b> already started — you joined as a spectator.`
        );
        return;
      }

      let assigned = parser.parseAssignedTileFromResponse(txt);
      if (!assigned && txt.length === 1 && /[XOxo]/.test(txt[0]))
        assigned = txt[0].toUpperCase();

      if (isCreate) {
        await this._handleCreateResponse(created, assigned);
        return;
      } else {
        await this._handleJoinResponse(created, assigned);
        return;
      }
    } finally {
      this.refs.createBtn.disabled = false;
      this.refs.joinBtn.disabled = false;
    }
  }

  _enterSpectatorMode() {
    this.state.isSpectator = true;
    this.state.myTile = null;
    this.state.board = utils.emptyBoard();
    this.state.started = false;
    this.state.prevPlayers = 0;
    this.state.playersLastDropTime = null;
    this.boardUI.update(this.state.board);
    updateUI(this.state, this.refs);
    this.poller.start();
  }

  async _handleCreateResponse(created, assigned) {
    if (assigned === "X") {
      this.state.isSpectator = false;
      this.state.myTile = "X";
      this.state.board = utils.emptyBoard();
      this.state.started = false;
      this.state.gameOver = null;
      this.state.prevPlayers = 1;
      this.state.playersLastDropTime = null;
      this.boardUI.update(this.state.board);
      updateUI(this.state, this.refs);
      this.poller.start();
      modal.showOverlay(
        "Waiting for opponent",
        `Share key ${this.state.gameKey} — Waiting for a second player.`,
        [{ text: "Close", action: modal.hideOverlay }]
      );
      return;
    }

    if (assigned === "O") {
      modal.showOverlay(
        "Game was already created",
        "Game was already created — press Join to play."
      );
      this.state.gameKey = null;
      updateUI(this.state, this.refs);
      return;
    }

    if (!created.ok) {
      const low = (created.text || "").toLowerCase();
      if (/\b(started|full|busy|too many)\b/.test(low)) {
        this._enterSpectatorMode();
        modal.showOverlay(
          "Spectator",
          "Game is full/started — you joined as a spectator."
        );
        return;
      }
      if (/\b(exists|already|taken|in use)\b/.test(low)) {
        modal.showOverlay(
          "Game was already created",
          "Game was already created — press Join to play."
        );
        this.state.gameKey = null;
        updateUI(this.state, this.refs);
        return;
      }
      modal.showOverlay(
        "Create failed",
        created.text || "Server error creating game."
      );
      this.state.gameKey = null;
      updateUI(this.state, this.refs);
      return;
    }

    modal.showOverlay(
      "Unexpected response",
      created.text ||
        "Server returned an unexpected response when creating the game."
    );
    this.state.gameKey = null;
    updateUI(this.state, this.refs);
  }

  async _handleJoinResponse(created, assigned) {
    const key = this.state.gameKey;

    if (assigned === "O") {
      let info = null;
      try {
        const checkRes = await api.checkGame(key);
        if (checkRes && checkRes.ok)
          info = parser.parseCheckResponse(checkRes.text);
      } catch {}

      const playersNow =
        info && typeof info.players === "number"
          ? info.players
          : info && info.started
          ? 2
          : info && info.exists
          ? 1
          : 0;

      if (playersNow >= 2 || (info && info.started)) {
        this.state.isSpectator = false;
        this.state.myTile = "O";
        this.state.board = utils.emptyBoard();
        this.state.started = false;
        this.state.gameOver = null;
        this.state.prevPlayers = playersNow;
        this.state.playersLastDropTime = null;
        this.boardUI.update(this.state.board);
        updateUI(this.state, this.refs);
        this.poller.start();
        modal.showOverlay(
          "Joined",
          `Joined game ${this.state.gameKey} as ${this.state.myTile}.`,
          [{ text: "Close", action: modal.hideOverlay }]
        );
        return;
      }

      // Not found → return to menu
      try {
        await api.resetGame(key);
      } catch {}
      await utils.wait(300);
      modal.showOverlay("Game not found", "Returning to menu...");
      setTimeout(() => {
        modal.hideOverlay();
        this.exitGame();
      }, 900);
      return;
    }

    if (assigned === "X") {
      // Not found → return to menu
      try {
        await api.resetGame(key);
      } catch {}
      await utils.wait(300);
      modal.showOverlay("Game not found", "Returning to menu...");
      setTimeout(() => {
        modal.hideOverlay();
        this.exitGame();
      }, 900);
      return;
    }

    if (!created.ok) {
      const low = (created.text || "").toLowerCase();
      if (/\b(started|full|busy|too many)\b/.test(low)) {
        this._enterSpectatorMode();
        modal.showOverlay(
          "Spectator",
          "Game is full/started — you joined as a spectator."
        );
        return;
      }
      // Explicit "not found" → return to menu
      if (this._isNotFound(created.text)) {
        modal.showOverlay("Game not found", "Returning to menu...");
        setTimeout(() => {
          modal.hideOverlay();
          this.exitGame();
        }, 900);
        return;
      }
      modal.showOverlay(
        "Join failed",
        created.text || "Server rejected join request."
      );
      this.state.gameKey = null;
      updateUI(this.state, this.refs);
      return;
    }

    modal.showOverlay(
      "Unexpected response",
      created.text ||
        "Server returned an unexpected response when joining the game."
    );
    this.state.gameKey = null;
    updateUI(this.state, this.refs);
  }

  async onCellClick(r, c) {
    if (this.state.gameOver) return;
    if (this.state.isSpectator)
      return modal.showOverlay(
        "Spectator",
        "You cannot play while spectating."
      );
    if (!this.state.gameKey)
      return modal.showOverlay(
        "Not connected",
        "Please create or join a game first."
      );
    if (!this.state.started)
      return modal.showOverlay("Waiting", "Waiting for second player to join.");
    const currentTurn = utils.computeTurn(this.state.board);
    if (this.state.myTile !== currentTurn)
      return modal.showOverlay("Not your turn", `It's ${currentTurn}'s turn.`);
    if (this.state.board[r][c]) return;
    await this._sendMove(r, c);
  }

  async _sendMove(row, col) {
    const y = row,
      x = col;
    try {
      const res = await api.moveGame(
        this.state.gameKey,
        this.state.myTile,
        y,
        x
      );
      if (!res.ok) {
        modal.showOverlay(
          "Move failed",
          res.text || "Server rejected the move."
        );
        return;
      }
      if (this.state.playerId) {
        const location = y * 3 + x;
        api
          .wsSaveMove(
            this.state.gameKey,
            this.state.playerId,
            this.state.myTile,
            String(location)
          )
          .catch(() => {
            if (cfg.DEBUG) console.warn("[wsSaveMove] failed to save move");
          });
      }
      await this.poller.pollNow(true);
    } catch {
      modal.showOverlay("Network error", "Could not send move. Try again.");
    }
  }

  _handleGameOver(result) {
    const message =
      result === "draw" ? `It's a draw.` : `Player ${result} wins!`;
    modal.showOverlay("Game over", message, [
      { text: "Close", action: modal.hideOverlay },
    ]);
    // scores
    this.state.scores = this.scoreService.update(this.state.gameKey, result);
    // refresh UI and schedule restart
    this.boardUI.update(this.state.board);
    updateUI(this.state, this.refs);
    this.autoRestart.schedule();
  }

  _handleOpponentLeft(immediate) {
    modal.showOverlay(immediate ? "Player left" : "Opponent left");
    setTimeout(
      () => {
        modal.hideOverlay();
        this.exitGame();
      },
      immediate ? 2000 : 900
    );
  }

  async exitGame() {
    if (!this.state.gameKey || this.state.isSpectator) {
      this.resetLocalState();
      showMenuView(this.refs.appRoot);
      return;
    }
    try {
      await api.resetGame(this.state.gameKey);
    } catch {}
    this.resetLocalState();
    showMenuView(this.refs.appRoot);
  }

  resetLocalState() {
    this.poller.stop();
    this.autoRestart.cancel();

    this.state.gameKey = null;
    this.state.myTile = null;
    this.state.isSpectator = false;
    this.state.started = false;
    this.state.gameOver = null;
    this.state.board = utils.emptyBoard();
    this.state.pollInterval = null;
    this.state.pollMs = 900;
    this.state.scores = { X: 0, O: 0, draws: 0 };
    this.state.playersPresent = 0;
    this.state.prevPlayers = 0;
    this.state.playersLastDropTime = null;
    this.state.playerId = null;

    this.boardUI.buildBoardDOM();
    this.boardUI.update(this.state.board);
    updateUI(this.state, this.refs);
    if (this.refs.createBtn) this.refs.createBtn.disabled = false;
  }

  startPolling() {
    this.poller.start();
  }

  _isNotFound(msg) {
    return /\b(not\s*found|does\s*not\s*exist|unknown\s*game|invalid\s*key)\b/i.test(
      msg || ""
    );
  }
}
