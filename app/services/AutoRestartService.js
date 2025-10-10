import * as cfg from "../../js/config.js";
import * as api from "../../js/api.js";
import * as parser from "../../js/parser.js";
import * as utils from "../../js/utils.js";
import * as modal from "../../js/modal.js";

export class AutoRestartService {
  constructor(state, { onBoardReset, onState, startPolling }) {
    this.state = state;
    this.onBoardReset = onBoardReset || (() => {});
    this.onState = onState || (() => {});
    this.startPolling = startPolling || (() => {});
    this.autoRestartTimer = null;
    this.isAutoRestarting = false;
  }

  schedule() {
    if (this.autoRestartTimer || this.isAutoRestarting) return;
    this.isAutoRestarting = true;
    this.autoRestartTimer = setTimeout(() => {
      this.autoRestartTimer = null;
      this.autoRestartNow(false);
    }, cfg.FINAL_DISPLAY_MS);
  }

  async autoRestartNow() {
    modal.hideOverlay();
    this.state.board = [
      ["", "", ""],
      ["", "", ""],
      ["", "", ""],
    ];
    this.state.started = false;
    this.state.gameOver = null;
    this.state.playersLastDropTime = null;
    this.state.prevPlayers = 0;
    this.onBoardReset(this.state.board);
    this.onState(this.state);
    await this._doResetAndMaybeRecreate();
  }

  async _doResetAndMaybeRecreate() {
    if (!this.state.gameKey) {
      this.isAutoRestarting = false;
      return;
    }
    try {
      if (!this.state.isSpectator && this.state.myTile === "X") {
        await api.resetGame(this.state.gameKey).catch(() => {});
        await utils.wait(200);
        const deadline = Date.now() + 5000;
        while (Date.now() < deadline) {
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
        const deadline = Date.now() + 5000;
        let joinedOk = false;
        while (Date.now() < deadline && !joinedOk) {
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
        this.state.prevPlayers = joinedOk ? 2 : 0;
        this.state.playersLastDropTime = null;
      } else {
        this.state.prevPlayers = 0;
        this.state.playersLastDropTime = null;
      }
    } finally {
      this.isAutoRestarting = false;
      this.startPolling();
    }
  }

  cancel() {
    if (this.autoRestartTimer) {
      clearTimeout(this.autoRestartTimer);
      this.autoRestartTimer = null;
    }
    this.isAutoRestarting = false;
  }
}
