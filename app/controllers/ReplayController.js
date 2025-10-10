import * as utils from "../../js/utils.js";
import * as modal from "../../js/modal.js";
import { BoardUI } from "../../js/board.js";

const REPLAY_STEP_MS = 2000;
const REPLAY_FINAL_PAUSE_MS = 1200;

export class ReplayController {
  constructor(historyState, refs) {
    this.history = historyState;
    this.refs = refs;
    this._replay = {
      timer: null,
      finalTimer: null,
      idx: 0,
      playing: false,
      board: utils.emptyBoard(),
    };
    this.replayUI = new BoardUI(refs.replayBoardEl, () => {});
  }

  prepareUI() {
    const { replayAreaEl, historyAreaEl, playReplayBtn } = this.refs;
    if (replayAreaEl) {
      replayAreaEl.classList.add("active");
      replayAreaEl.classList.remove("playing");
    }
    if (historyAreaEl) historyAreaEl.classList.remove("replay-playing");
    if (this._replay.timer) this.stop(false, false);
    if (playReplayBtn) playReplayBtn.disabled = false;
  }

  start() {
    const { replayAreaEl, historyAreaEl, playReplayBtn } = this.refs;
    if (
      !this.history.selectedGameId ||
      !Array.isArray(this.history.selectedMoves) ||
      this.history.selectedMoves.length === 0
    ) {
      modal.showOverlay("No moves", "Select a game in History to replay.");
      setTimeout(() => modal.hideOverlay(), 1200);
      return;
    }

    this.stop(false, false);
    this._replay.idx = 0;
    this._replay.playing = true;
    this._replay.board = utils.emptyBoard();
    if (this._replay.finalTimer) {
      clearTimeout(this._replay.finalTimer);
      this._replay.finalTimer = null;
    }

    if (replayAreaEl) replayAreaEl.classList.add("active", "playing");
    if (historyAreaEl) historyAreaEl.classList.add("replay-playing");
    if (playReplayBtn) playReplayBtn.disabled = true;

    this.replayUI.update(this._replay.board);
    this._step();
    this._replay.timer = setInterval(() => this._step(), REPLAY_STEP_MS);
  }

  _step() {
    if (!this._replay.playing) return;
    const moves = this.history.selectedMoves || [];
    if (this._replay.idx >= moves.length) return this._finishAfterPause();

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

    const result = utils.checkWinner(this._replay.board);
    const noMore = this._replay.idx >= moves.length;
    if (result || noMore) {
      if (this._replay.timer) {
        clearInterval(this._replay.timer);
        this._replay.timer = null;
      }
      if (!this._replay.finalTimer) {
        this._replay.finalTimer = setTimeout(() => {
          this._replay.finalTimer = null;
          if (result && !noMore) {
            this._replay.board = utils.emptyBoard();
            this.replayUI.update(this._replay.board);
            this._replay.timer = setInterval(
              () => this._step(),
              REPLAY_STEP_MS
            );
            this._step();
          } else {
            this.stop(true, true);
          }
        }, REPLAY_FINAL_PAUSE_MS);
      }
    }
  }

  _finishAfterPause() {
    if (this._replay.timer) {
      clearInterval(this._replay.timer);
      this._replay.timer = null;
    }
    if (!this._replay.finalTimer) {
      this._replay.finalTimer = setTimeout(() => {
        this._replay.finalTimer = null;
        this.stop(true, true);
      }, REPLAY_FINAL_PAUSE_MS);
    }
  }

  stop(finished = false, hide = false) {
    const { replayAreaEl, historyAreaEl, playReplayBtn } = this.refs;

    if (this._replay.timer) clearInterval(this._replay.timer);
    if (this._replay.finalTimer) clearTimeout(this._replay.finalTimer);
    this._replay.timer = null;
    this._replay.finalTimer = null;
    this._replay.playing = false;

    if (playReplayBtn) playReplayBtn.disabled = false;
    if (finished) {
      modal.showOverlay("Replay finished");
      setTimeout(() => modal.hideOverlay(), 900);
    }

    if (historyAreaEl) historyAreaEl.classList.remove("replay-playing");
    if (replayAreaEl) {
      if (hide) replayAreaEl.classList.remove("active", "playing");
      else replayAreaEl.classList.remove("playing");
    }
  }
}
