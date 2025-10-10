import * as api from "../../js/api.js";
import * as modal from "../../js/modal.js";
import * as utils from "../../js/utils.js";
import { showHistoryView } from "../ui.js";

export class HistoryController {
  constructor(state, historyState, refs, replayController) {
    this.state = state;
    this.history = historyState;
    this.refs = refs;
    this.replay = replayController;
  }

  async openHistory() {
    const { playerNameInput, appRoot } = this.refs;
    const name = (playerNameInput.value || "").replace(/[^A-Za-z0-9]+/g, "");
    if (!name) {
      modal.showOverlay(
        "Player name required",
        "Please enter your name to view history."
      );
      setTimeout(() => modal.hideOverlay(), 1200);
      return;
    }

    this.state.playerId = name;
    let res;
    try {
      res = await api.wsListGames(name);
    } catch (e) {
      modal.showOverlay("Network error", "Could not contact history service.");
      setTimeout(() => modal.hideOverlay(), 1200);
      return;
    }

    if (!res || !res.ok) {
      if (res && res.status === 402) {
        modal.showOverlay("No history", `No existing games for "${name}".`);
        setTimeout(() => modal.hideOverlay(), 1200);
      } else {
        modal.showOverlay("Error", res?.text || "Failed to load history.");
        setTimeout(() => modal.hideOverlay(), 1500);
      }
      return;
    }

    let data;
    try {
      data = JSON.parse(res.text || "{}");
    } catch {
      modal.showOverlay("Error", "Invalid history response.");
      setTimeout(() => modal.hideOverlay(), 1200);
      return;
    }

    const list = Array.isArray(data?.list) ? data.list : [];
    this.history.gameIds = list.map((item) => String(item?.id ?? "").trim());
    if (list.length === 0) {
      modal.showOverlay("No history", `No existing games for "${name}".`);
      setTimeout(() => modal.hideOverlay(), 1200);
      return;
    }

    this.renderHistoryTable(list);
    showHistoryView(appRoot);
  }

  renderHistoryTable(list) {
    const { historyTbody, movesTbody } = this.refs;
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
      tr.addEventListener("click", () => this.loadGameDetails(id, idx));
      historyTbody.appendChild(tr);
    });

    if (movesTbody) movesTbody.innerHTML = "";
    const movesTitleEl = document.querySelector(".history-area h3");
    if (movesTitleEl) movesTitleEl.textContent = "Moves";
  }

  async loadGameDetails(gameId, idx = null) {
    const { replayAreaEl, historyAreaEl, movesTbody, movesWrap } = this.refs;
    if (!gameId) return;

    let res;
    try {
      res = await api.wsGetGame(gameId);
    } catch {
      modal.showOverlay("Network error", "Could not load game details.");
      setTimeout(() => modal.hideOverlay(), 1200);
      return;
    }

    if (!res || !res.ok) {
      if (res && res.status === 402) {
        modal.showOverlay("No records", "No moves found for this game.");
        setTimeout(() => modal.hideOverlay(), 1000);
        return;
      }
      modal.showOverlay("Error", res?.text || "Failed to load game details.");
      setTimeout(() => modal.hideOverlay(), 1200);
      return;
    }

    let data;
    try {
      data = JSON.parse(res.text || "{}");
    } catch {
      modal.showOverlay("Error", "Invalid response for game details.");
      setTimeout(() => modal.hideOverlay(), 1200);
      return;
    }

    const moves = Array.isArray(data?.list) ? data.list.slice() : [];
    moves.sort(
      (a, b) => new Date(a?.datesaved || 0) - new Date(b?.datesaved || 0)
    );

    this.history.selectedGameId = gameId;
    this.history.selectedMoves = moves;
    this.history.selectedIdx =
      idx ?? (this.history.gameIds || []).indexOf(String(gameId).trim());

    // Prepare replay UI
    if (replayAreaEl) {
      replayAreaEl.classList.add("active");
      replayAreaEl.classList.remove("playing");
    }
    if (historyAreaEl) historyAreaEl.classList.remove("replay-playing");
    this.replay.stop(false, false);
    this.replay.prepareUI();

    this.renderMovesTable(gameId, moves);
  }

  renderMovesTable(gameId, moves) {
    const { movesTbody, movesWrap } = this.refs;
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

    if (movesWrap) {
      const rows = movesTbody.querySelectorAll("tr");
      if (rows.length > 5) {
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
}
