import * as cfg from "../../js/config.js";
import * as parser from "../../js/parser.js";
import * as utils from "../../js/utils.js";

export class PollingService {
  constructor(state, { onBoard, onState, onGameOver, onOpponentLeft } = {}) {
    this.state = state;
    this.onBoard = onBoard || (() => {});
    this.onState = onState || (() => {});
    this.onGameOver = onGameOver || (() => {});
    this.onOpponentLeft = onOpponentLeft || (() => {});
    this._lastPollController = null;
    this._pollInProgress = false;
    this._interval = null;
  }

  start() {
    this.stop();
    this.pollNow();
    this._interval = setInterval(() => this.pollNow(), this.state.pollMs);
  }

  stop() {
    if (this._interval) {
      clearInterval(this._interval);
      this._interval = null;
    }
    if (this._lastPollController) {
      try {
        this._lastPollController.abort();
      } catch {}
      this._lastPollController = null;
    }
    this._pollInProgress = false;
  }

  async pollNow(force = false) {
    if (!this.state.gameKey) return;

    if (this._pollInProgress) {
      if (!force) return;
      if (this._lastPollController) {
        try {
          this._lastPollController.abort();
        } catch {}
      }
      const start = Date.now();
      while (this._pollInProgress && Date.now() - start < 1000) {
        await utils.wait(20);
      }
      if (this._pollInProgress) return;
    }

    this._pollInProgress = true;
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

      // players / started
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
        // leaving mid-game handling
        if (cfg.EXIT_ON_PLAYER_LEAVE_IMMEDIATE) {
          this.onOpponentLeft({ immediate: true });
          return;
        } else {
          if (!this.state.playersLastDropTime) {
            this.state.playersLastDropTime = Date.now();
          }
        }
      } else {
        this.state.playersLastDropTime = null;
      }

      this.state.prevPlayers = playersNow;

      if (
        this.state.playersLastDropTime &&
        Date.now() - this.state.playersLastDropTime >= cfg.DROP_CONFIRM_MS
      ) {
        this.onOpponentLeft({ immediate: false });
        return;
      }

      // board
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
            // Ignore server board while waiting for opponent
          } else {
            this.state.board = parsed;
            this.onBoard(this.state.board);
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

      // winner?
      const winner = utils.checkWinner(this.state.board);
      if (winner === "draw" || winner === "X" || winner === "O") {
        this.state.gameOver = winner === "draw" ? "draw" : winner;
        this.state.started = false;
        this.stop();
        this.onGameOver(this.state.gameOver, this.state.board);
        return;
      }

      this.onState({ ...this.state });
    } catch (e) {
      if (e?.name === "AbortError") return;
    } finally {
      if (this._lastPollController === controller)
        this._lastPollController = null;
      this._pollInProgress = false;
    }
  }
}
