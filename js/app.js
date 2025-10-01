import * as cfg from "./config.js";
import * as api from "./api.js";
import * as parser from "./parser.js";
import * as modal from "./modal.js";
import * as storage from "./storage.js";
import * as utils from "./utils.js";
import { BoardUI } from "./board.js";

const gameKeyInput = document.getElementById("gameKey");
const generateKeyBtn = document.getElementById("generateKey");
const copyKeyBtn = document.getElementById("copyKey");
const createBtn = document.getElementById("createBtn");
const joinBtn = document.getElementById("joinBtn");
const exitBtn = document.getElementById("exitBtn");

const yourRoleEl = document.getElementById("yourRole");
const turnInfoEl = document.getElementById("turnInfo");
const playersInfoEl = document.getElementById("playersInfo");
const boardEl = document.getElementById("board");

const scoresEl = document.getElementById("scores");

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
    };
    this.autoRestartTimer = null;
    this.isAutoRestarting = false;

    // Guard so we handle game over only once per finished game.
    this._gameOverHandled = false;
    // remember last winner (optional, for debugging)
    this._lastWinner = null;
    // last active AbortController for polling
    this._lastPollController = null;
    // prevent concurrent pollNow runs
    this._pollInProgress = false;

    this.boardUI = new BoardUI(boardEl, this.onCellClick.bind(this));

    this._bindUI();
    this.updateUIForRole();
  }

  _bindUI() {
    generateKeyBtn.addEventListener("click", () => {
      gameKeyInput.value = utils.randomKey();
    });
    copyKeyBtn.addEventListener("click", async () => {
      const val = (gameKeyInput.value || "").trim();
      if (!val) {
        modal.showOverlay("Copy key", "No game key to copy.");
        return;
      }
      try {
        await navigator.clipboard.writeText(val);
        modal.showOverlay("Copied", "Game key copied to clipboard.");
      } catch (e) {
        modal.showOverlay("Copy failed", "Could not copy to clipboard.");
      }
    });
    createBtn.addEventListener("click", () => this.startSession(true));
    joinBtn.addEventListener("click", () => this.startSession(false));
    exitBtn.addEventListener("click", () => this.exitGame());

    // ---- handle unload/refresh/close like Exit button ----
    this._sendResetOnUnload = () => {
      if (!this.state || !this.state.gameKey || this.state.isSpectator) {
        // nothing to do for spectators or if not in a game
        try {
          this.resetLocalState();
        } catch (e) {}
        return;
      }

      const key = encodeURIComponent(this.state.gameKey);
      const resetUrlWithQuery = `${cfg.ENDPOINTS.reset}?key=${key}`;

      // 1) best - fetch keepalive GET (lets servers that expect GET work)
      try {
        if (typeof fetch === "function") {
          // do not await; keepalive flag tells the browser to attempt to complete the request
          fetch(resetUrlWithQuery, { method: "GET", keepalive: true }).catch(
            () => {}
          );
        }
      } catch (e) {
        // ignore sync fetch errors and continue to other fallbacks
      }

      // 2) fallback - navigator.sendBeacon (sends a POST; server must accept POST or query param)
      try {
        if (navigator.sendBeacon) {
          // send key as form-encoded body so servers that expect POST can read it
          const form = new URLSearchParams();
          form.append("key", this.state.gameKey);
          // sendBeacon accepts Blob, FormData, string etc.
          navigator.sendBeacon(cfg.ENDPOINTS.reset, form.toString());
        }
      } catch (e) {
        // ignore
      }

      // 3) last resort - synchronous XHR GET (blocking, deprecated, but sometimes more reliable)
      try {
        const xhr = new XMLHttpRequest();
        xhr.open("GET", resetUrlWithQuery, false); // false => synchronous
        xhr.send(null);
      } catch (e) {
        // ignore
      }

      // Immediately clear local session/UI (same as Exit button)
      try {
        this.resetLocalState();
      } catch (e) {
        /* swallow */
      }
    };

    // pagehide is more reliable in some browsers (and works with bfcache flows); beforeunload covers others
    window.addEventListener("pagehide", this._sendResetOnUnload);
    window.addEventListener("beforeunload", this._sendResetOnUnload);
  }

  async startSession(isCreate) {
    const key = (gameKeyInput.value || "").trim();
    if (!key) {
      modal.showOverlay(
        "Game key required",
        "Please enter a game key or generate one."
      );
      return;
    }

    // Prevent double-clicks/races
    createBtn.disabled = true;
    joinBtn.disabled = true;
    generateKeyBtn.disabled = true;

    // Tentatively set key for UI; we'll clear it if the attempt fails
    this.state.gameKey = key;
    this.state.isSpectator = false;
    this.state.gameOver = null;

    try {
      // Call create API for both Create and Join (as requested)
      let created;
      try {
        created = await api.safeCreate(key);
      } catch (e) {
        console.error(e);
        modal.showOverlay(
          "Network error",
          "Could not contact server. Check backend and CORS."
        );
        this.state.gameKey = null;
        this.updateUIForRole();
        return;
      }

      const txt = created && created.text ? (created.text || "").trim() : "";

      // If server explicitly says game already started -> become spectator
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

      // Parse assigned tile if present
      let assigned = parser.parseAssignedTileFromResponse(txt);
      if (!assigned && txt.length === 1 && /[XOxo]/.test(txt[0]))
        assigned = txt[0].toUpperCase();

      // ---------- Create flow ----------
      if (isCreate) {
        if (assigned === "X") {
          // Success: we're X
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
          // create returned O -> game already existed; tell user to Join
          modal.showOverlay(
            "Game was already created",
            "Game was already created — press Join to play."
          );
          this.state.gameKey = null;
          this.updateUIForRole();
          return;
        }

        // No X/O parsed or created.ok === false -> inspect text or show generic failure
        if (!created.ok) {
          const low = (txt || "").toLowerCase();
          if (/\b(started|full|busy|too many)\b/.test(low)) {
            // treat as spectator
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

        // created.ok but no tile parsed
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
      // Join must NOT return X as success — if server returned X we reset that key (cleanup)
      if (!isCreate) {
        // If server gave O, verify an X really exists (avoid double-join -> spurious O)
        if (assigned === "O") {
          let info = null;
          try {
            const checkRes = await api.checkGame(key);
            if (checkRes && checkRes.ok)
              info = parser.parseCheckResponse(checkRes.text);
          } catch (e) {
            if (cfg.DEBUG) console.warn("check failed", e);
          }

          const playersNow =
            info && typeof info.players === "number"
              ? info.players
              : info && info.started
              ? 2
              : info && info.exists
              ? 1
              : 0;

          // Accept O only if server confirms X present (game started or 2 players)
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

          // Spurious O (no X present) — reset server so it doesn't leave a stray O
          try {
            await api.resetGame(key);
          } catch (e) {
            if (cfg.DEBUG) console.warn("reset failed", e);
          }
          // small wait to give server time to clear
          await utils.wait(300);

          modal.showOverlay(
            "Game not found",
            "Game not found — press Create game to play."
          );
          this.state.gameKey = null;
          this.updateUIForRole();
          return;
        }

        // If assigned was X, the join attempt accidentally created X. Clean it up immediately.
        if (assigned === "X") {
          try {
            await api.resetGame(key);
          } catch (e) {
            if (cfg.DEBUG) console.warn("reset failed", e);
          }
          await utils.wait(300);
          modal.showOverlay(
            "Game not found",
            "Game not found — press Create game to play."
          );
          this.state.gameKey = null;
          this.updateUIForRole();
          return;
        }

        // No X/O parsed and server returned an error or ambiguous result
        if (!created.ok) {
          const low = (txt || "").toLowerCase();
          if (/\b(started|full|busy|too many)\b/.test(low)) {
            // join failed because game already started/full -> become spectator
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

        // created.ok but no assignment parsed
        modal.showOverlay(
          "Unexpected response",
          txt || "Server returned an unexpected response when joining the game."
        );
        this.state.gameKey = null;
        this.updateUIForRole();
        return;
      }
    } finally {
      // Ensure UI gets re-enabled appropriately (updateUIForRole will also reset button state correctly)
      createBtn.disabled = false;
      joinBtn.disabled = false;
      generateKeyBtn.disabled = false;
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
    // ensure flag cleared so future polls can start cleanly
    this._pollInProgress = false;
  }

  // change signature to accept optional 'force' flag
  async pollNow(force = false) {
    if (!this.state.gameKey) return;

    // If another poll is running, skip unless caller forced a poll.
    if (this._pollInProgress) {
      if (!force) {
        if (cfg.DEBUG)
          console.log("[pollNow] skipped because another poll is in progress");
        return;
      }
      if (cfg.DEBUG)
        console.log("[pollNow] force requested: aborting previous poll");

      // abort the previous poll's controller so it returns quickly
      if (this._lastPollController) {
        try {
          this._lastPollController.abort();
        } catch (e) {}
      }

      // wait a short time for the previous poll to clear the in-progress flag
      const start = Date.now();
      const timeout = 1000; // 1s max wait (tunable)
      while (this._pollInProgress && Date.now() - start < timeout) {
        await utils.wait(20);
      }
      if (this._pollInProgress) {
        if (cfg.DEBUG)
          console.log(
            "[pollNow] previous poll did not finish in time; skipping"
          );
        return;
      }
    }

    // mark poll in progress
    this._pollInProgress = true;

    // Abort any previous in-flight controller (defensive)
    if (this._lastPollController) {
      try {
        this._lastPollController.abort();
      } catch (e) {}
      this._lastPollController = null;
    }
    const controller = new AbortController();
    this._lastPollController = controller;

    try {
      // Use direct fetch here so we can pass the AbortController signal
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

      // If the server reports zero players (game removed) -> exit local session immediately (unless auto-restarting)
      if (
        !this.isAutoRestarting &&
        typeof playersNow === "number" &&
        playersNow === 0
      ) {
        if (cfg.DEBUG)
          console.log(
            "[pollNow] server reports 0 players; exiting local session"
          );
        modal.showOverlay(
          "Game ended",
          "The game was closed — exiting session."
        );
        setTimeout(() => {
          modal.hideOverlay();
          this.resetLocalState();
        }, 2000);
        return;
      }

      // Detect player drop
      const prev = this.state.prevPlayers;
      if (prev >= 2 && playersNow < 2) {
        if (this.isAutoRestarting) {
          if (cfg.DEBUG)
            console.log(
              "[pollNow] players dropped but auto-restarting; ignoring."
            );
        } else {
          if (cfg.EXIT_ON_PLAYER_LEAVE_IMMEDIATE) {
            if (cfg.DEBUG)
              console.log("[pollNow] player left -> exiting immediately");
            modal.showOverlay(
              "Player left",
              "A player has left the game. Session will close."
            );
            setTimeout(() => {
              modal.hideOverlay();
              this.resetLocalState();
            }, 2000);
            return;
          } else {
            if (!this.state.playersLastDropTime) {
              this.state.playersLastDropTime = Date.now();
              if (cfg.DEBUG)
                console.log(
                  "[pollNow] players dropped, start drop timer",
                  this.state.playersLastDropTime
                );
            }
          }
        }
      } else {
        this.state.playersLastDropTime = null;
      }

      // Update prevPlayers AFTER we manage the drop timer
      this.state.prevPlayers = playersNow;

      // If drop persists beyond grace period and we are not auto-restarting, treat as opponent left
      if (
        this.state.playersLastDropTime &&
        !this.isAutoRestarting &&
        Date.now() - this.state.playersLastDropTime >= cfg.DROP_CONFIRM_MS
      ) {
        if (cfg.DEBUG)
          console.log(
            "[pollNow] confirmed opponent left; resetting local session"
          );
        modal.showOverlay(
          "Opponent left",
          "The other player left the game. The session will end."
        );
        setTimeout(() => {
          modal.hideOverlay();
          this.resetLocalState();
        }, 900);
        return;
      }

      // parse board (only apply server board when appropriate)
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
            if (cfg.DEBUG)
              console.log(
                "[pollNow] ignoring server board while waiting for opponent",
                { raw: txt, parsed }
              );
          } else {
            this.state.board = parsed;
          }
        }
      }

      // Update started/playersPresent from checkInfo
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

      // Look for winner/draw (server board)
      const winner = utils.checkWinner(this.state.board);
      if (winner === "draw" || winner === "X" || winner === "O") {
        // guard against duplicate handling from concurrent pollNow() runs
        if (this._gameOverHandled) {
          if (cfg.DEBUG)
            console.log("[pollNow] winner already handled; skipping duplicate");
          return;
        }
        this._gameOverHandled = true;
        this._lastWinner = winner;

        this.state.gameOver = winner === "draw" ? "draw" : winner;
        this.state.started = false;
        this.stopPolling();
        if (cfg.DEBUG) console.log("[pollNow] handling winner ->", winner);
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

      // normal update
      this.boardUI.update(this.state.board);
      this.updateUIForRole();
      if (this.state.started) modal.hideOverlay();
    } catch (e) {
      if (e && e.name === "AbortError") {
        if (cfg.DEBUG) console.log("[pollNow] fetch aborted");
        return;
      }
      console.error("poll error", e);
    } finally {
      // only clear the controller reference if it's our controller
      if (this._lastPollController === controller)
        this._lastPollController = null;
      // allow future polls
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
      await this.pollNow(true);
    } catch (e) {
      console.error(e);
      modal.showOverlay("Network error", "Could not send move. Try again.");
    }
  }

  updateUIForRole() {
    yourRoleEl.innerHTML = this.state.isSpectator
      ? `Spectator — Key: <b>${this.state.gameKey || "—"}</b>`
      : this.state.myTile
      ? `You: <b>${this.state.myTile}</b> (Key: <b>${this.state.gameKey}</b>)`
      : "Not connected";

    // Use explicit playersPresent if available; otherwise derive conservatively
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

      // Show "Waiting for opponent..." to either player while < 2 players are present.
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
    generateKeyBtn.disabled = connected;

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
    if (cfg.DEBUG)
      console.log(
        "[updateScores] result=",
        result,
        "newScores=",
        this.state.scores
      );
    this.saveScores();
    this.updateUIForRole();
  }

  scheduleAutoRestart(result) {
    if (this.autoRestartTimer || this.isAutoRestarting) return;
    this.isAutoRestarting = true;
    if (cfg.DEBUG)
      console.log(
        "[scheduleAutoRestart] scheduling auto restart in",
        cfg.FINAL_DISPLAY_MS,
        "ms, result=",
        result
      );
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
      // X: reset + recreate (keep tile)
      if (!this.state.isSpectator && this.state.myTile === "X") {
        if (cfg.DEBUG) console.log("[auto-restart] X initiates reset");
        try {
          await api.resetGame(this.state.gameKey);
        } catch (e) {
          if (cfg.DEBUG) console.warn("reset failed for X", e);
        }
        await utils.wait(waitAfterResetMs);

        // Try to create the game as X. Retry briefly if server is slow or returns unexpected assignment.
        const createDeadline = Date.now() + 5000;
        while (Date.now() < createDeadline) {
          const created = await api
            .safeCreate(this.state.gameKey, 1)
            .catch(() => ({ ok: false }));
          if (created && created.ok) {
            const assigned = parser.parseAssignedTileFromResponse(created.text);
            // good if server either doesn't explicitly return an assignment or confirms X
            if (!assigned || assigned === "X") break;
            // if server unexpectedly assigned O to us, try resetting + recreate again
            if (cfg.DEBUG)
              console.warn(
                "[auto-restart] unexpected assignment while recreating as X:",
                assigned,
                "-> retrying reset"
              );
            await api.resetGame(this.state.gameKey).catch(() => {});
            await utils.wait(250);
            continue;
          }
          await utils.wait(250);
        }

        // indicate the new game has one player (the creator) so poll doesn't treat it as an opponent-leave
        this.state.prevPlayers = 1;
        this.state.playersLastDropTime = null;
      } else if (!this.state.isSpectator && this.state.myTile === "O") {
        if (cfg.DEBUG) console.log("[auto-restart] O waits then rejoins");

        // Wait until X has re-created the game (poll check endpoint) to avoid racing and being assigned X.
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
            // presence of at least one player indicates X has re-created
            if (playersNow >= 1) {
              // Now attempt to join safely. safeCreate is used by the app to create/join.
              const created = await api
                .safeCreate(this.state.gameKey, 1)
                .catch(() => ({ ok: false }));
              if (created && created.ok) {
                const assigned = parser.parseAssignedTileFromResponse(
                  created.text
                );
                // If server explicitly assigned O (or didn't assign anything), treat as success.
                if (!assigned || assigned === "O") {
                  joinedOk = true;
                  break;
                }
                // If created assigned X to us, we lost a race — wait and retry.
                if (cfg.DEBUG)
                  console.warn(
                    "[auto-restart] O got unexpected assignment while rejoining:",
                    assigned
                  );
              }
            }
          }
          await utils.wait(150);
        }

        // If we successfully rejoined, indicate two players may be present soon. If not, keep prevPlayers small
        // so the poll logic won't immediately treat this as an opponent-leave.
        if (joinedOk) {
          this.state.prevPlayers = 2; // we expect both players soon
        } else {
          this.state.prevPlayers = 0;
        }
        this.state.playersLastDropTime = null;
      } else {
        // spectator or no tile: nothing special to do, just resume polling
        if (cfg.DEBUG)
          console.log(
            "[auto-restart] spectator resumes polling or no tile present"
          );
        this.state.prevPlayers = 0;
        this.state.playersLastDropTime = null;
      }
    } catch (e) {
      console.warn("doResetAndMaybeRecreate error", e);
    } finally {
      // mark auto-restart finished
      this.isAutoRestarting = false;

      // Wait until server clears previous terminal board so we don't double-count the same winning board.

      // safe to handle future game-over events
      this._gameOverHandled = false;
      this._lastWinner = null;
      this.startPolling();
    }
  }

  async exitGame() {
    if (!this.state.gameKey) {
      this.resetLocalState();
      return;
    }

    // If we're a spectator, just leave locally — don't reset the server/game.
    if (this.state.isSpectator) {
      if (cfg.DEBUG) console.log("Spectator exited — not resetting server");
      this.resetLocalState();
      return;
    }

    // For players, reset the game on the server as before
    try {
      await api.resetGame(this.state.gameKey);
    } catch (e) {
      if (cfg.DEBUG) console.warn("exit reset failed", e);
    }
    this.resetLocalState();
  }

  resetLocalState() {
    this.stopPolling();
    if (this.autoRestartTimer) {
      clearTimeout(this.autoRestartTimer);
      this.autoRestartTimer = null;
    }
    this.isAutoRestarting = false;
    // clear guard and abort any controller
    this._gameOverHandled = false;
    this._lastWinner = null;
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
    };
    this.boardUI.buildBoardDOM();
    this.boardUI.update(this.state.board);
    this.updateUIForRole();
    createBtn.disabled = false;
    generateKeyBtn.disabled = false;
  }
}

const app = new TicTacToeApp();
