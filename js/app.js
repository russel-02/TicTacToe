import * as cfg from "./config.js";
import * as api from "./api.js";
import * as parser from "./parser.js";
import * as modal from "./modal.js";
import * as storage from "./storage.js";
import * as utils from "./utils.js";
import { BoardUI } from "./board.js";

const REPLAY_STEP_MS = 2000; // 1 move every 2 seconds
const REPLAY_FINAL_PAUSE_MS = 1200; // pause after last move before ending
const gameKeyInput = document.getElementById("gameKey");
const playerNameInput = document.getElementById("playerName");
const copyKeyBtn = document.getElementById("copyKey");
const createBtn = document.getElementById("createBtn");
const joinBtn = document.getElementById("joinBtn");
const exitBtn = document.getElementById("exitBtn");
const historyBtn = document.getElementById("historyBtn");
const yourRoleEl = document.getElementById("yourRole");
const turnInfoEl = document.getElementById("turnInfo");
const playersInfoEl = document.getElementById("playersInfo");
const boardEl = document.getElementById("board");
const scoresEl = document.getElementById("scores");
const historyBackBtn = document.getElementById("historyBackBtn");
const historyTbody = document.getElementById("historyTbody");
const historyAreaEl = document.getElementById("historyArea");
const movesTbody = document.getElementById("movesTbody");
const movesWrap = document.getElementById("movesScrollWrap");
// History replay elements
const replayAreaEl = document.getElementById("replayArea");
const replayBoardEl = document.getElementById("replayBoard");
const playReplayBtn = document.getElementById("playReplayBtn");
const replayBackBtn = document.getElementById("replayBackBtn");

class TicTacToeApp {
  constructor() {
    this.state = {
      gameKey: null,
      myTile: null,
      isSpectator: false,
      started: false,
      gameOver: null,
      board: utils.emptyBoard(),
      pollInterval: null,
      pollMs: 900,
      scores: { X: 0, O: 0, draws: 0 },
      playersPresent: 0,
      prevPlayers: 0,
      playersLastDropTime: null,
      playerId: null,
    };
    this.history = {
      selectedGameId: null,
      selectedMoves: [],
      gameIds: [], // NEW: ordered list of game IDs in history
      selectedIdx: -1, // NEW: index of currently selected game
    };
    this._replay = {
      timer: null,
      finalTimer: null,
      nextTimer: null,
      idx: 0,
      playing: false,
    };
    this.autoRestartTimer = null;
    this.isAutoRestarting = false;

    // Guard so we handle game over only once per finished game.
    this._gameOverHandled = false;
    // last active AbortController for polling
    this._lastPollController = null;
    // prevent concurrent pollNow runs
    this._pollInProgress = false;

    this.boardUI = new BoardUI(boardEl, this.onCellClick.bind(this));
    this.replayUI = new BoardUI(replayBoardEl, () => {}); // no-op click handler

    this._bindUI();
    this.updateUIForRole();
  }

  _bindUI() {
    copyKeyBtn.addEventListener("click", async () => {
      const val = (this.state?.gameKey || gameKeyInput?.value || "").trim();
      if (val) {
        modal.showOverlay("Game Key copied.");
        return;
      }
      try {
        await navigator.clipboard.writeText(val);
      } catch (e) {
        modal.showOverlay("Copy failed", "Could not copy to clipboard.");
      }
    });

    historyBtn.addEventListener("click", () => this.openHistory());
    historyBackBtn.addEventListener("click", () => {
      this.showMenuView();
    });

    playReplayBtn.addEventListener("click", () => this.startReplay());
    replayBackBtn.addEventListener("click", () => this.stopReplay(false, true));
    createBtn.addEventListener("click", () => this.startSession(true));
    joinBtn.addEventListener("click", () => this.startSession(false));
    exitBtn.addEventListener("click", () => this.exitGame());

    // ---- handle unload/refresh/close like Exit button ----
    this._sendResetOnUnload = () => {
      if (!this.state || !this.state.gameKey || this.state.isSpectator) {
        try {
          this.resetLocalState();
        } catch (e) {}
        return;
      }

      const key = encodeURIComponent(this.state.gameKey);
      const resetUrlWithQuery = `${cfg.ENDPOINTS.reset}?key=${key}`;
      try {
        if (typeof fetch === "function") {
          fetch(resetUrlWithQuery, { method: "GET", keepalive: true }).catch(
            () => {}
          );
        }
      } catch (e) {}

      try {
        if (navigator.sendBeacon) {
          const form = new URLSearchParams();
          form.append("key", this.state.gameKey);
          navigator.sendBeacon(cfg.ENDPOINTS.reset, form.toString());
        }
      } catch (e) {}

      try {
        const xhr = new XMLHttpRequest();
        xhr.open("GET", resetUrlWithQuery, false);
        xhr.send(null);
      } catch (e) {}

      try {
        this.resetLocalState();
      } catch (e) {}
    };

    window.addEventListener("pagehide", this._sendResetOnUnload);
    window.addEventListener("beforeunload", this._sendResetOnUnload);
  }

  async startSession(isCreate) {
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
          this.returnToMenuFromModal();
        }, 1200);
        return;
      }
      this.state.playerId = enteredName; // record it as player id
      // Always generate a fresh key when creating
      key = utils.randomKey();
      gameKeyInput.value = key;
      this.state.gameKey = key;

      // Try to copy to clipboard
      try {
        await navigator.clipboard.writeText(key);
        // Tiny toast so users know it was copied (and auto-close it)
        modal.showOverlay("Key ready", "Game key copied to clipboard.");
        setTimeout(() => modal.hideOverlay(), 2000);
      } catch (e) {
        // Fallback: show the key if copy is blocked
        modal.showOverlay(
          "Key ready",
          `Game key: <b>${key}</b><br>Copy failed — please copy it manually.`
        );
      }
    } else {
      // Join flow needs a key
      if (!key) {
        modal.showOverlay(
          "Game key required",
          "Please paste the key shared by your friend."
        );
        setTimeout(() => {
          modal.hideOverlay();
          this.returnToMenuFromModal();
        }, 1000);
        return;
      }
      if (enteredName) this.state.playerId = enteredName;
    }

    createBtn.disabled = true;
    joinBtn.disabled = true;
    this.state.gameKey = key;
    this.state.isSpectator = false;
    this.state.gameOver = null;

    try {
      let created;
      try {
        created = await api.safeCreate(key);
      } catch (e) {
        modal.showOverlay(
          "Network error",
          "Could not contact server. Check backend and CORS."
        );
        this.state.gameKey = null;
        this.updateUIForRole();
        return;
      }

      const txt = created && created.text ? (created.text || "").trim() : "";
      if (
        /```math?\s*game\s*already\s*started\s*```?/i.test(txt) ||
        /\balready\s+started\b/i.test(txt)
      ) {
        this.state.isSpectator = true;
        this.state.myTile = null;
        this.state.board = utils.emptyBoard();
        this.state.started = false;
        this.state.prevPlayers = 0;
        this.state.playersLastDropTime = null;
        this.boardUI.update(this.state.board);
        this.updateUIForRole();
        this.startPolling();
        modal.showOverlay(
          "Spectator",
          `Game <b>${this.state.gameKey}</b> already started — you joined as a spectator.`
        );
        return;
      }

      let assigned = parser.parseAssignedTileFromResponse(txt);
      if (!assigned && txt.length === 1 && /[XOxo]/.test(txt[0]))
        assigned = txt[0].toUpperCase();

      // ---------- Create flow ----------
      if (isCreate) {
        if (assigned === "X") {
          this.state.isSpectator = false;
          this.state.myTile = "X";
          this.state.board = utils.emptyBoard();
          this.state.started = false;
          this.state.gameOver = null;
          this.state.prevPlayers = 1;
          this.state.playersLastDropTime = null;
          this.boardUI.update(this.state.board);
          this.updateUIForRole();
          this.startPolling();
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
          this.updateUIForRole();
          return;
        }

        if (!created.ok) {
          const low = (txt || "").toLowerCase();
          if (/\b(started|full|busy|too many)\b/.test(low)) {
            this.state.isSpectator = true;
            this.state.myTile = null;
            this.state.board = utils.emptyBoard();
            this.state.started = false;
            this.state.prevPlayers = 0;
            this.state.playersLastDropTime = null;
            this.boardUI.update(this.state.board);
            this.updateUIForRole();
            this.startPolling();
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
            this.updateUIForRole();
            return;
          }
          modal.showOverlay(
            "Create failed",
            txt || "Server error creating game."
          );
          this.state.gameKey = null;
          this.updateUIForRole();
          return;
        }

        modal.showOverlay(
          "Unexpected response",
          txt ||
            "Server returned an unexpected response when creating the game."
        );
        this.state.gameKey = null;
        this.updateUIForRole();
        return;
      }

      // ---------- Join flow ----------
      if (!isCreate) {
        if (assigned === "O") {
          let info = null;
          try {
            const checkRes = await api.checkGame(key);
            if (checkRes && checkRes.ok)
              info = parser.parseCheckResponse(checkRes.text);
          } catch (e) {}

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
            this.updateUIForRole();
            this.startPolling();
            modal.showOverlay(
              "Joined",
              `Joined game ${this.state.gameKey} as ${this.state.myTile}.`,
              [{ text: "Close", action: modal.hideOverlay }]
            );
            return;
          }

          try {
            await api.resetGame(key);
          } catch (e) {}
          await utils.wait(300);

          modal.showOverlay(
            "Game not found",
            "Game not found — press Create game to play.",
            this.returnToMenuFromModal()
          );
          this.state.gameKey = null;
          this.updateUIForRole();
          return;
        }

        if (assigned === "X") {
          try {
            await api.resetGame(key);
          } catch (e) {}
          await utils.wait(300);
          modal.showOverlay(
            "Game not found",
            "Game not found — press Create game to play.",
            this.returnToMenuFromModal()
          );
          this.state.gameKey = null;
          this.updateUIForRole();
          return;
        }

        if (!created.ok) {
          const low = (txt || "").toLowerCase();
          if (/\b(started|full|busy|too many)\b/.test(low)) {
            this.state.isSpectator = true;
            this.state.myTile = null;
            this.state.board = utils.emptyBoard();
            this.state.started = false;
            this.state.prevPlayers = 0;
            this.state.playersLastDropTime = null;
            this.boardUI.update(this.state.board);
            this.updateUIForRole();
            this.startPolling();
            modal.showOverlay(
              "Spectator",
              "Game is full/started — you joined as a spectator."
            );
            return;
          }
          modal.showOverlay(
            "Join failed",
            txt || "Server rejected join request."
          );
          this.state.gameKey = null;
          this.updateUIForRole();
          return;
        }

        modal.showOverlay(
          "Unexpected response",
          txt || "Server returned an unexpected response when joining the game."
        );
        this.state.gameKey = null;
        this.updateUIForRole();
        return;
      }
    } finally {
      createBtn.disabled = false;
      joinBtn.disabled = false;
    }
  }

  startPolling() {
    if (this.state.pollInterval) clearInterval(this.state.pollInterval);
    this.pollNow();
    this.state.pollInterval = setInterval(
      () => this.pollNow(),
      this.state.pollMs
    );
  }

  stopPolling() {
    if (this.state.pollInterval) {
      clearInterval(this.state.pollInterval);
      this.state.pollInterval = null;
    }
    if (this._lastPollController) {
      try {
        this._lastPollController.abort();
      } catch (e) {}
      this._lastPollController = null;
    }
    this._pollInProgress = false;
  }

  async pollNow(force = false) {
    if (!this.state.gameKey) return;

    if (this._pollInProgress) {
      if (!force) {
        return;
      }

      if (this._lastPollController) {
        try {
          this._lastPollController.abort();
        } catch (e) {}
      }

      const start = Date.now();
      const timeout = 1000;
      while (this._pollInProgress && Date.now() - start < timeout) {
        await utils.wait(20);
      }
      if (this._pollInProgress) {
        return;
      }
    }

    this._pollInProgress = true;

    if (this._lastPollController) {
      try {
        this._lastPollController.abort();
      } catch (e) {}
      this._lastPollController = null;
    }
    const controller = new AbortController();
    this._lastPollController = controller;

    try {
      const [checkRes, boardRes] = await Promise.all([
        fetch(
          `${cfg.ENDPOINTS.check}?key=${encodeURIComponent(
            this.state.gameKey
          )}`,
          { signal: controller.signal }
        ).catch(() => null),
        fetch(
          `${cfg.ENDPOINTS.board}?key=${encodeURIComponent(
            this.state.gameKey
          )}`,
          { signal: controller.signal }
        ).catch(() => null),
      ]);

      let checkInfo = null;
      let playersNow = this.state.prevPlayers;
      if (checkRes && checkRes.ok) {
        const txt = await checkRes.text();
        checkInfo = parser.parseCheckResponse(txt);
        playersNow =
          typeof checkInfo.players === "number"
            ? checkInfo.players
            : checkInfo.started
            ? 2
            : checkInfo.exists
            ? 1
            : 0;
      }

      const prev = this.state.prevPlayers;
      if (prev >= 2 && playersNow < 2) {
        if (this.isAutoRestarting) {
          // ignore while auto-restarting
        } else {
          if (cfg.EXIT_ON_PLAYER_LEAVE_IMMEDIATE) {
            modal.showOverlay("Player left");
            setTimeout(() => {
              modal.hideOverlay();
              this.returnToMenuFromModal();
            }, 2000);
            return;
          } else {
            if (!this.state.playersLastDropTime) {
              this.state.playersLastDropTime = Date.now();
            }
          }
        }
      } else {
        this.state.playersLastDropTime = null;
      }

      this.state.prevPlayers = playersNow;
      if (
        this.state.playersLastDropTime &&
        !this.isAutoRestarting &&
        Date.now() - this.state.playersLastDropTime >= cfg.DROP_CONFIRM_MS
      ) {
        modal.showOverlay("Opponent left");
        setTimeout(() => {
          modal.hideOverlay();
          this.returnToMenuFromModal();
        }, 900);
        return;
      }

      if (boardRes && boardRes.ok) {
        const txt = await boardRes.text();
        const parsed = parser.parseBoardResponse(txt);
        if (parsed && Array.isArray(parsed) && parsed.length === 3) {
          const checkSaysStarted = checkInfo ? !!checkInfo.started : false;
          const hasTwoPlayers =
            typeof playersNow === "number" ? playersNow >= 2 : checkSaysStarted;

          if (
            !this.state.isSpectator &&
            !this.state.started &&
            !checkSaysStarted &&
            !hasTwoPlayers
          ) {
            // ignore server board while waiting for opponent
          } else {
            this.state.board = parsed;
          }
        }
      }

      if (checkInfo) {
        this.state.started = !!checkInfo.started;
        this.state.playersPresent =
          typeof checkInfo.players === "number"
            ? checkInfo.players
            : checkInfo.started
            ? 2
            : checkInfo.exists
            ? 1
            : 0;
      }

      const winner = utils.checkWinner(this.state.board);
      if (winner === "draw" || winner === "X" || winner === "O") {
        if (this._gameOverHandled) {
          return;
        }
        this._gameOverHandled = true;

        this.state.gameOver = winner === "draw" ? "draw" : winner;
        this.state.started = false;
        this.stopPolling();
        this.updateScores(
          this.state.gameOver === "draw" ? "draw" : this.state.gameOver
        );
        const message =
          this.state.gameOver === "draw"
            ? `It's a draw.`
            : `Player ${this.state.gameOver} wins!`;
        modal.showOverlay("Game over", message, [
          { text: "Close", action: modal.hideOverlay },
        ]);
        this.scheduleAutoRestart(
          this.state.gameOver === "draw" ? "draw" : this.state.gameOver
        );
        this.boardUI.update(this.state.board);
        this.updateUIForRole();
        return;
      }

      this.boardUI.update(this.state.board);
      this.updateUIForRole();
      // if (this.state.started) modal.hideOverlay();
    } catch (e) {
      if (e && e.name === "AbortError") {
        return;
      }
    } finally {
      if (this._lastPollController === controller)
        this._lastPollController = null;
      this._pollInProgress = false;
    }
  }

  async onCellClick(r, c) {
    if (this.state.gameOver) return;
    if (this.state.isSpectator) {
      modal.showOverlay("Spectator", "You cannot play while spectating.");
      return;
    }
    if (!this.state.gameKey) {
      modal.showOverlay("Not connected", "Please create or join a game first.");
      return;
    }
    if (!this.state.started) {
      modal.showOverlay("Waiting", "Waiting for second player to join.");
      return;
    }
    const currentTurn = utils.computeTurn(this.state.board);
    if (this.state.myTile !== currentTurn) {
      modal.showOverlay("Not your turn", `It's ${currentTurn}'s turn.`);
      return;
    }
    if (this.state.board[r][c]) return;
    await this.sendMove(r, c);
  }

  async sendMove(row, col) {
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

      // Save this move to your WebService (non-blocking)
      if (this.state.playerId) {
        const location = y * 3 + x; // 0..8
        api
          .wsSaveMove(
            this.state.gameKey, // gameid = game key (text)
            this.state.playerId, // player id from input (text)
            this.state.myTile, // "X" or "O"
            String(location) // "0".."8"
          )
          .catch(() => {
            if (cfg.DEBUG) console.warn("[wsSaveMove] failed to save move");
          });
      }

      await this.pollNow(true);
    } catch (e) {
      modal.showOverlay("Network error", "Could not send move. Try again.");
    }
  }

  updateUIForRole() {
    yourRoleEl.innerHTML = this.state.isSpectator
      ? `Spectator — Key: <b>${this.state.gameKey || "—"}</b>`
      : this.state.myTile
      ? `Key: <b>${this.state.gameKey}</b> Role: <b>${this.state.myTile}</b>`
      : "Not connected";

    const playersDisplay =
      typeof this.state.playersPresent === "number"
        ? this.state.playersPresent
        : this.state.started
        ? 2
        : this.state.gameKey
        ? 1
        : 0;

    playersInfoEl.textContent = `Players: ${playersDisplay}`;

    if (this.state.gameOver) {
      if (this.state.gameOver === "draw")
        turnInfoEl.textContent = "Game over — Draw";
      else turnInfoEl.textContent = `Game over — ${this.state.gameOver} wins`;
    } else {
      const turn = utils.computeTurn(this.state.board);

      if (
        !this.state.isSpectator &&
        !this.state.started &&
        playersDisplay < 2
      ) {
        turnInfoEl.textContent = "Waiting for opponent...";
      } else {
        turnInfoEl.textContent = this.state.isSpectator
          ? "Observing"
          : `Turn: ${turn}`;
      }
    }

    const connected = !!this.state.gameKey;
    createBtn.disabled = connected;

    this.loadScores();
    scoresEl.innerHTML = `Scores — X: ${this.state.scores.X} &nbsp; O: ${this.state.scores.O} &nbsp; Draws: ${this.state.scores.draws}`;
  }

  loadScores() {
    if (!this.state.gameKey) return;
    this.state.scores = storage.loadScores(this.state.gameKey) || {
      X: 0,
      O: 0,
      draws: 0,
    };
  }

  saveScores() {
    if (!this.state.gameKey) return;
    storage.saveScores(this.state.gameKey, this.state.scores);
  }

  updateScores(result) {
    if (!this.state.gameKey) return;
    this.loadScores();
    if (result === "draw")
      this.state.scores.draws = (this.state.scores.draws || 0) + 1;
    else if (result === "X" || result === "O")
      this.state.scores[result] = (this.state.scores[result] || 0) + 1;
    this.saveScores();
    this.updateUIForRole();
  }

  scheduleAutoRestart(result) {
    if (this.autoRestartTimer || this.isAutoRestarting) return;
    this.isAutoRestarting = true;
    this.autoRestartTimer = setTimeout(() => {
      this.autoRestartTimer = null;
      this.autoRestartNow(false);
    }, cfg.FINAL_DISPLAY_MS);
  }

  async autoRestartNow(immediate = false) {
    modal.hideOverlay();
    this.state.board = utils.emptyBoard();
    this.state.started = false;
    this.state.gameOver = null;
    this.state.playersLastDropTime = null;
    this.state.prevPlayers = 0;
    this.boardUI.update(this.state.board);
    this.updateUIForRole();
    await this.doResetAndMaybeRecreate(immediate);
  }

  async doResetAndMaybeRecreate(immediate = false) {
    if (!this.state.gameKey) {
      this.isAutoRestarting = false;
      return;
    }
    const waitAfterResetMs = 200;
    try {
      if (!this.state.isSpectator && this.state.myTile === "X") {
        try {
          await api.resetGame(this.state.gameKey);
        } catch (e) {}
        await utils.wait(waitAfterResetMs);

        const createDeadline = Date.now() + 5000;
        while (Date.now() < createDeadline) {
          const created = await api
            .safeCreate(this.state.gameKey, 1)
            .catch(() => ({ ok: false }));
          if (created && created.ok) {
            const assigned = parser.parseAssignedTileFromResponse(created.text);
            if (!assigned || assigned === "X") break;
            await api.resetGame(this.state.gameKey).catch(() => {});
            await utils.wait(250);
            continue;
          }
          await utils.wait(250);
        }

        this.state.prevPlayers = 1;
        this.state.playersLastDropTime = null;
      } else if (!this.state.isSpectator && this.state.myTile === "O") {
        const joinDeadline = Date.now() + 5000;
        let joinedOk = false;
        while (Date.now() < joinDeadline && !joinedOk) {
          const checkRes = await api
            .checkGame(this.state.gameKey)
            .catch(() => null);
          if (checkRes && checkRes.ok) {
            const info = parser.parseCheckResponse(checkRes.text);
            const playersNow =
              typeof info.players === "number"
                ? info.players
                : info.started
                ? 2
                : info.exists
                ? 1
                : 0;
            if (playersNow >= 1) {
              const created = await api
                .safeCreate(this.state.gameKey, 1)
                .catch(() => ({ ok: false }));
              if (created && created.ok) {
                const assigned = parser.parseAssignedTileFromResponse(
                  created.text
                );
                if (!assigned || assigned === "O") {
                  joinedOk = true;
                  break;
                }
              }
            }
          }
          await utils.wait(150);
        }

        if (joinedOk) {
          this.state.prevPlayers = 2;
        } else {
          this.state.prevPlayers = 0;
        }
        this.state.playersLastDropTime = null;
      } else {
        this.state.prevPlayers = 0;
        this.state.playersLastDropTime = null;
      }
    } catch (e) {
      // ignore reset/recreate errors
    } finally {
      this.isAutoRestarting = false;
      this._gameOverHandled = false;
      this.startPolling();
    }
  }

  async loadGameDetails(gameId, idx = null) {
    if (!gameId) return;

    // Fetch details
    let res = null;
    try {
      res = await api.wsGetGame(gameId);
    } catch (e) {
      modal.showOverlay("Network error", "Could not load game details.");
      setTimeout(() => modal.hideOverlay(), 1200);
      return;
    }

    if (!res || !res.ok) {
      // 402: not found
      if (res && res.status === 402) {
        modal.showOverlay("No records", "No moves found for this game.");
        setTimeout(() => modal.hideOverlay(), 1000);
        return;
      }
      modal.showOverlay("Error", res?.text || "Failed to load game details.");
      setTimeout(() => modal.hideOverlay(), 1200);
      return;
    }

    // Parse JSON
    let data = null;
    try {
      data = JSON.parse(res.text || "{}");
    } catch (e) {
      modal.showOverlay("Error", "Invalid response for game details.");
      setTimeout(() => modal.hideOverlay(), 1200);
      return;
    }

    const moves = Array.isArray(data?.list) ? data.list.slice() : [];
    // Sort by date ascending
    moves.sort((a, b) => {
      const da = a && a.datesaved ? new Date(a.datesaved).getTime() : 0;
      const db = b && b.datesaved ? new Date(b.datesaved).getTime() : 0;
      return da - db;
    });

    // Save for replay and show the replay area (board stays hidden until play)
    this.history.selectedGameId = gameId;
    this.history.selectedMoves = moves;

    // NEW: remember which index we’re on
    if (idx !== null && idx !== undefined) {
      this.history.selectedIdx = idx;
    } else {
      const i = Array.isArray(this.history.gameIds)
        ? this.history.gameIds.indexOf(String(gameId).trim())
        : -1;
      this.history.selectedIdx = i;
    }

    if (replayAreaEl) {
      replayAreaEl.classList.add("active"); // show area so button is visible
      replayAreaEl.classList.remove("playing"); // ensure board is hidden until play
    }

    if (historyAreaEl) historyAreaEl.classList.remove("replay-playing");

    // Stop any running replay
    if (this._replay && this._replay.timer) {
      this.stopReplay(false, false); // stop but keep area visible
    }

    this.renderMovesTable(gameId, moves);
  }

  renderMovesTable(gameId, moves) {
    if (!movesTbody) return;
    movesTbody.innerHTML = "";

    const titleEl = document.querySelector(".history-area h3");
    if (titleEl) titleEl.textContent = `Moves — ${gameId}`;

    if (!Array.isArray(moves) || moves.length === 0) {
      const tr = document.createElement("tr");
      const td = document.createElement("td");
      td.colSpan = 5;
      td.textContent = "No moves found.";
      tr.appendChild(td);
      movesTbody.appendChild(tr);

      // Reset scroll state
      if (movesWrap) {
        movesWrap.classList.remove("scroll");
        movesWrap.style.maxHeight = "";
      }
      return;
    }

    moves.forEach((m, i) => {
      const tr = document.createElement("tr");

      const tdIdx = document.createElement("td");
      tdIdx.textContent = String(i + 1);

      const tdTime = document.createElement("td");
      tdTime.textContent = utils.formatIsoToLocalCompact(m?.datesaved);

      const tdPlayer = document.createElement("td");
      tdPlayer.textContent = (m?.playerid || "").trim();

      const tdSym = document.createElement("td");
      tdSym.textContent = (m?.symbol || "").trim();

      // Location (just the index 0..8)
      const tdLoc = document.createElement("td");
      const loc = Number(m?.location);
      tdLoc.textContent = Number.isFinite(loc)
        ? String(loc)
        : String(m?.location ?? "");

      tr.appendChild(tdIdx);
      tr.appendChild(tdTime);
      tr.appendChild(tdPlayer);
      tr.appendChild(tdSym);
      tr.appendChild(tdLoc);
      movesTbody.appendChild(tr);
    });

    // NEW: If more than 5 moves, enable scroll with dynamic max height
    if (movesWrap) {
      const rows = movesTbody.querySelectorAll("tr");
      if (rows.length > 5) {
        // Measure row and header heights to fit 5 rows visible
        const firstRowH = rows[0]?.offsetHeight || 40;
        const headH =
          document.querySelector("#movesTable thead")?.offsetHeight || 34;
        const maxH = headH + firstRowH * 5;
        movesWrap.style.maxHeight = `${maxH}px`;
        movesWrap.classList.add("scroll");
      } else {
        movesWrap.style.maxHeight = "";
        movesWrap.classList.remove("scroll");
      }
    }
  }

  startReplay() {
    if (
      !this.history.selectedGameId ||
      !Array.isArray(this.history.selectedMoves) ||
      this.history.selectedMoves.length === 0
    ) {
      modal.showOverlay("No moves", "Select a game in History to replay.");
      setTimeout(() => modal.hideOverlay(), 1200);
      return;
    }

    // Stop any existing replay
    this.stopReplay(false);

    // Prepare state
    this._replay.idx = 0;
    this._replay.playing = true;
    this._replay.board = utils.emptyBoard();
    if (this._replay.finalTimer) {
      clearTimeout(this._replay.finalTimer);
      this._replay.finalTimer = null;
    }

    // Show replay area and reset board view
    if (replayAreaEl) replayAreaEl.classList.add("active", "playing");
    this.replayUI.update(this._replay.board);

    if (historyAreaEl) historyAreaEl.classList.add("replay-playing");

    // Disable play button during playback
    if (playReplayBtn) playReplayBtn.disabled = true;

    // Do first step immediately, then every REPLAY_STEP_MS
    this._replayStep();
    this._replay.timer = setInterval(() => this._replayStep(), REPLAY_STEP_MS);
  }

  _replayStep() {
    if (!this._replay.playing) return;

    const moves = this.history.selectedMoves || [];

    // If all moves are consumed -> finish this gameId
    if (this._replay.idx >= moves.length) {
      if (this._replay.timer) {
        clearInterval(this._replay.timer);
        this._replay.timer = null;
      }
      if (!this._replay.finalTimer) {
        this._replay.finalTimer = setTimeout(() => {
          this._replay.finalTimer = null;
          // Done with this gameId; end replay. Change 'true' to 'false' if you don't want to hide the replay area.
          this.stopReplay(true, true);
        }, REPLAY_FINAL_PAUSE_MS);
      }
      return;
    }

    // Apply next move
    const m = moves[this._replay.idx++];
    const sym = String(m?.symbol || "").toUpperCase() === "O" ? "O" : "X";
    const loc = Number(m?.location);
    if (Number.isFinite(loc)) {
      const r = Math.floor(loc / 3);
      const c = loc % 3;
      if (!this._replay.board[r][c]) {
        this._replay.board[r][c] = sym;
        this.replayUI.update(this._replay.board);
      }
    }

    // If winner/draw or last move placed -> pause, then either continue within same id or finish
    const result = utils.checkWinner(this._replay.board); // "X" | "O" | "draw" | null
    const noMoreMoves = this._replay.idx >= moves.length;

    if (result || noMoreMoves) {
      if (this._replay.timer) {
        clearInterval(this._replay.timer);
        this._replay.timer = null;
      }
      if (!this._replay.finalTimer) {
        this._replay.finalTimer = setTimeout(() => {
          this._replay.finalTimer = null;

          if (result && !noMoreMoves) {
            // Round ended but there are still moves left in this gameId -> next round
            this._replay.board = utils.emptyBoard();
            this.replayUI.update(this._replay.board);

            // Resume the interval and continue
            this._replay.timer = setInterval(
              () => this._replayStep(),
              REPLAY_STEP_MS
            );
            this._replayStep(); // kick off immediately for snappier UX
          } else {
            // No more moves for this gameId -> finish (do NOT advance to another id)
            this.stopReplay(true, true);
          }
        }, REPLAY_FINAL_PAUSE_MS);
      }
    }
  }

  stopReplay(finished = false, hide = false) {
    if (this._replay.timer) {
      clearInterval(this._replay.timer);
      this._replay.timer = null;
    }
    if (this._replay.finalTimer) {
      clearTimeout(this._replay.finalTimer);
      this._replay.finalTimer = null;
    }

    // NEW: clear any between-games delay
    if (this._replay.nextTimer) {
      clearTimeout(this._replay.nextTimer);
      this._replay.nextTimer = null;
    }
    this._replay.playing = false;

    if (playReplayBtn) playReplayBtn.disabled = false;

    if (finished) {
      modal.showOverlay("Replay finished");
      setTimeout(() => modal.hideOverlay(), 900);
    }

    if (historyAreaEl) historyAreaEl.classList.remove("replay-playing");
    if (replayAreaEl) {
      if (hide) {
        replayAreaEl.classList.remove("active", "playing"); // hide area entirely
      } else {
        replayAreaEl.classList.remove("playing"); // keep button visible
      }
    }
  }

  // helper to format ISO string to readable local time

  // Toggle views
  showMenuView() {
    const appRoot = document.querySelector(".app");
    if (appRoot) {
      appRoot.classList.add("menu-view");
      appRoot.classList.remove("game-view", "history-view");
    }
  }

  showHistoryView() {
    const appRoot = document.querySelector(".app");
    if (appRoot) {
      appRoot.classList.remove("menu-view", "game-view");
      appRoot.classList.add("history-view");
    }
  }

  // Use this for modal close -> go to menu
  returnToMenuFromModal = () => {
    try {
      this.exitGame();
    } catch (e) {}
  };

  async openHistory() {
    const name = (playerNameInput.value || "").replace(/[^A-Za-z0-9]+/g, "");
    if (!name) {
      modal.showOverlay(
        "Player name required",
        "Please enter your name to view history."
      );
      setTimeout(() => modal.hideOverlay(), 1200);
      return;
    }

    // Optional: remember this as playerId
    this.state.playerId = name;

    // Fetch history via your WebService
    let res = null;
    try {
      res = await api.wsListGames(name);
    } catch (e) {
      modal.showOverlay("Network error", "Could not contact history service.");
      setTimeout(() => modal.hideOverlay(), 1200);
      return;
    }

    // No games (402) -> show modal and keep user on menu
    if (!res || !res.ok) {
      // 402: Record not found
      if (res && res.status === 402) {
        modal.showOverlay("No history", `No existing games for "${name}".`);
        setTimeout(() => {
          modal.hideOverlay();
          this.showMenuView();
        }, 1200);
        return;
      }

      // Other errors
      modal.showOverlay("Error", res?.text || "Failed to load history.");
      setTimeout(() => {
        modal.hideOverlay();
        this.showMenuView();
      }, 1500);
      return;
    }

    // Parse JSON
    let data = null;
    try {
      data = JSON.parse(res.text || "{}");
    } catch (e) {
      modal.showOverlay("Error", "Invalid history response.");
      setTimeout(() => {
        modal.hideOverlay();
        this.showMenuView();
      }, 1200);
      return;
    }

    // After parsing list in openHistory()
    const list = Array.isArray(data?.list) ? data.list : [];
    // NEW: store ordered ids so we can auto-play to the next one
    this.history.gameIds = list.map((item) => String(item?.id ?? "").trim());
    if (list.length === 0) {
      modal.showOverlay("No history", `No existing games for "${name}".`);
      setTimeout(() => {
        modal.hideOverlay();
        this.showMenuView();
      }, 1200);
      return;
    }

    // Fill table and show screen
    this.renderHistoryTable(list);
    this.showHistoryView();
  }

  renderHistoryTable(list) {
    if (!historyTbody) return;
    historyTbody.innerHTML = "";

    list.forEach((item, idx) => {
      const id = item && item.id ? String(item.id).trim() : "";
      const tr = document.createElement("tr");

      const tdIdx = document.createElement("td");
      tdIdx.textContent = String(idx + 1);

      const tdId = document.createElement("td");
      tdId.textContent = id;

      tr.appendChild(tdIdx);
      tr.appendChild(tdId);

      tr.style.cursor = "pointer";
      tr.title = "Click to view moves";
      tr.addEventListener("click", () => this.loadGameDetails(id, idx)); // NEW: pass idx

      historyTbody.appendChild(tr);
    });

    // Clear previous moves when listing games
    if (movesTbody) movesTbody.innerHTML = "";
    const movesTitleEl = document.querySelector(".history-area h3");
    if (movesTitleEl) movesTitleEl.textContent = "Moves";
  }

  async exitGame() {
    if (!this.state.gameKey) {
      this.resetLocalState();
      this.showMenuView();
      return;
    }

    if (this.state.isSpectator) {
      this.resetLocalState();
      this.showMenuView();
      return;
    }

    try {
      await api.resetGame(this.state.gameKey);
    } catch (e) {}
    this.resetLocalState();
    this.showMenuView();
  }

  resetLocalState() {
    this.stopPolling();
    if (this.autoRestartTimer) {
      clearTimeout(this.autoRestartTimer);
      this.autoRestartTimer = null;
    }
    this.isAutoRestarting = false;
    this._gameOverHandled = false;
    if (this._lastPollController) {
      try {
        this._lastPollController.abort();
      } catch (e) {}
      this._lastPollController = null;
    }

    this.state = {
      gameKey: null,
      myTile: null,
      isSpectator: false,
      started: false,
      gameOver: null,
      board: utils.emptyBoard(),
      pollInterval: null,
      pollMs: 900,
      scores: { X: 0, O: 0, draws: 0 },
      playersPresent: 0,
      prevPlayers: 0,
      playersLastDropTime: null,
      playerId: null,
    };
    this.boardUI.buildBoardDOM();
    this.boardUI.update(this.state.board);
    this.updateUIForRole();
    createBtn.disabled = false;
  }
}

const app = new TicTacToeApp();
