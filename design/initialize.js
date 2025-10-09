// js/tic-tac-toe-ui.js
export class TicTacToeComponent {
  constructor() {
    this.initializeElements();
    this.setAttributes();
    this.appendElements();

    // default view = menu
    this.showMenu();

    // optional: wire default navigation
    this.bindDefaultViewSwitching();
  }

  initializeElements() {
    // existing...
    this.app = document.createElement("div");
    this.header = document.createElement("header");
    this.title = document.createElement("h1");
    this.main = document.createElement("main");

    // panel (menu)
    this.aside = document.createElement("aside");

    // panel-section 1
    this.panelSection1 = document.createElement("div");
    this.playerField = document.createElement("label");
    this.inputPlayerName = document.createElement("input");
    this.labelField = document.createElement("label");
    this.inputGameKey = document.createElement("input");
    this.row1 = document.createElement("div");
    this.copyKeyBtn = document.createElement("button");
    this.row2 = document.createElement("div");
    this.createBtn = document.createElement("button");
    this.joinBtn = document.createElement("button");
    this.historyBtn = document.createElement("button");

    // status/scores
    this.panelSectionStatus = document.createElement("div");
    this.yourKey = document.createElement("div"); // NEW
    this.yourRole = document.createElement("div");
    this.yourName = document.createElement("div"); // NEW
    this.playersInfo = document.createElement("div");
    this.turnInfo = document.createElement("div");

    this.panelSectionScores = document.createElement("div");
    this.scores = document.createElement("div");
    this.rowExit = document.createElement("div");
    this.exitBtn = document.createElement("button");

    // panel footer
    this.panelFooter = document.createElement("div");

    // board area
    this.boardArea = document.createElement("section");

    // ADD: small HUD above the board for status/scores on the game page
    this.gameHud = document.createElement("div");
    this.board = document.createElement("div");
    this.footerNote = document.createElement("div");

    // history screen
    this.historyArea = document.createElement("section");
    this.historyTitle = document.createElement("h2");
    this.historyDesc = document.createElement("div");
    this.historyTable = document.createElement("table");
    this.historyThead = document.createElement("thead");
    this.historyTbody = document.createElement("tbody");
    this.historyBack = document.createElement("button");

    // REPLAY (under history)
    this.replayArea = document.createElement("section");
    this.replayTitle = document.createElement("h3");
    this.playReplayBtn = document.createElement("button");
    this.replayBackBtn = document.createElement("button");
    this.replayBoard = document.createElement("div");

    // moves section
    this.movesTitle = document.createElement("h3");
    this.movesDesc = document.createElement("div");
    this.movesTable = document.createElement("table");
    this.movesThead = document.createElement("thead");
    this.movesTbody = document.createElement("tbody");
    this.movesWrap = document.createElement("div");

    // overlay / modal
    this.overlay = document.createElement("div");
    this.modal = document.createElement("div");
    this.modalTitle = document.createElement("h3");
    this.modalMessage = document.createElement("div");
    this.modalButtons = document.createElement("div");
  }

  setAttributes() {
    // top-level
    this.app.className = "app";
    this.title.textContent = "Tic Tac Toe";

    // main / aside
    this.main.className = "main";
    this.aside.className = "panel";

    // NEW: Player Name attributes
    this.playerField.className = "field";
    this.playerField.textContent = "Player Name";
    this.inputPlayerName.id = "playerName";
    this.inputPlayerName.type = "text";
    this.inputPlayerName.setAttribute("placeholder", "Enter your name");
    this.inputPlayerName.setAttribute("maxlength", "10");
    this.inputPlayerName.autocomplete = "name";

    // panel section 1 - game key + buttons
    this.panelSection1.className = "panel-section";
    this.labelField.className = "field";
    this.labelField.textContent = "Game Key";
    this.inputGameKey.id = "gameKey";
    this.inputGameKey.setAttribute("placeholder", "Enter key to join");
    this.inputGameKey.setAttribute("maxlength", "6");

    this.row1.className = "row";
    this.copyKeyBtn.id = "copyKey";
    this.copyKeyBtn.textContent = "Copy Key";

    this.row2.className = "row";
    this.createBtn.id = "createBtn";
    this.createBtn.className = "primary";
    this.createBtn.textContent = "Create Game";
    this.joinBtn.id = "joinBtn";
    this.joinBtn.className = "primary";
    this.joinBtn.textContent = "Join Game";
    this.historyBtn.id = "historyBtn";
    this.historyBtn.className = "primary";
    this.historyBtn.textContent = "History";

    // status section
    this.panelSectionStatus.className = "panel-section status-section";
    this.panelSectionStatus.id = "panelSectionStatus"; // NEW

    this.yourKey.id = "yourKey"; // NEW
    this.yourKey.className = "status-line";
    this.yourKey.textContent = "Key: —";

    this.yourRole.id = "yourRole";
    this.yourRole.className = "status-line";
    this.yourRole.textContent = "Not connected";

    this.yourName.id = "yourName"; // NEW
    this.yourName.className = "status-line";
    this.yourName.textContent = "Player Name: —";

    this.playersInfo.id = "playersInfo";
    this.playersInfo.className = "status-line";
    this.turnInfo.id = "turnInfo";
    this.turnInfo.className = "status-line";

    // scores
    this.panelSectionScores.className = "panel-section";
    this.panelSectionScores.id = "panelSectionScores"; // NEW
    this.scores.id = "scores";
    this.scores.className = "scores";
    this.scores.textContent = "Scores: —";
    this.rowExit.className = "row";
    this.exitBtn.id = "exitBtn";
    this.exitBtn.textContent = "Exit Game";

    // panel footer
    this.panelFooter.className = "panel-footer";
    this.panelFooter.textContent =
      "Open two instances (or two tabs) and use the same key to play.";

    // board area
    this.boardArea.className = "board-area";

    // NEW: HUD styling class
    this.gameHud.className = "game-hud";

    this.board.id = "board";
    this.board.className = "board";
    this.board.setAttribute("aria-label", "tic tac toe board");
    this.footerNote.className = "footer-note";
    this.footerNote.textContent = "Tap a cell when it's your turn.";

    // History screen
    this.historyArea.className = "history-area";
    this.historyArea.id = "historyArea";
    this.historyTitle.textContent = "Game History";
    this.historyDesc.className = "history-desc";
    this.historyDesc.textContent = "Previous games for this player:";
    this.historyTable.id = "historyTable";
    this.historyTable.className = "history-table";

    this.historyThead.innerHTML = `
    <tr>
      <th>#</th>
      <th>Game ID</th>
    </tr>
    `;

    this.historyTbody.id = "historyTbody";
    this.historyBack.id = "historyBackBtn";
    this.historyBack.textContent = "Back to Menu";

    // Moves section attrs
    this.movesTitle.textContent = "Moves";
    this.movesDesc.className = "history-desc";
    this.movesDesc.textContent = "Click a game to load its moves.";
    this.movesTable.className = "history-table";
    this.movesTable.id = "movesTable";
    this.movesThead.innerHTML = `
    <tr>
      <th>#</th>
      <th>Time</th>
      <th>Player</th>
      <th>Symbol</th>
      <th>Location</th>
    </tr>
    `;
    this.movesTbody.id = "movesTbody";

    this.movesWrap.id = "movesScrollWrap";
    this.movesWrap.className = "table-scroll-wrap";

    // Replay area
    this.replayArea.id = "replayArea";
    this.replayArea.className = "replay-area";
    this.replayTitle.textContent = "Replay";
    this.playReplayBtn.id = "playReplayBtn";
    this.playReplayBtn.textContent = "Play replay";
    this.replayBackBtn.id = "replayBackBtn";
    this.replayBackBtn.textContent = "Back";
    this.replayBoard.id = "replayBoard";
    this.replayBoard.className = "board replay-board"; // reuse board styles, smaller

    // overlay / modal
    this.overlay.id = "overlay";
    this.overlay.classList.add("overlay", "hidden");
    this.overlay.setAttribute("role", "dialog");
    this.overlay.setAttribute("aria-modal", "true");

    this.modal.className = "modal";
    this.modalTitle.id = "modalTitle";
    this.modalMessage.id = "modalMessage";
    this.modalButtons.id = "modalButtons";
    this.modalButtons.className = "modal-buttons";
  }

  appendElements() {
    // header
    this.header.appendChild(this.title);

    // panel section 1
    // Build the fields
    this.playerField.appendChild(this.inputPlayerName);
    this.labelField.appendChild(this.inputGameKey);

    // Buttons

    this.row2.appendChild(this.joinBtn);
    this.row2.appendChild(this.historyBtn);

    // Order: Player Name -> Game Key -> Create/Join/History

    this.panelSection1.appendChild(this.playerField); // Player Name (NEW, above Create)
    this.panelSection1.appendChild(this.createBtn);
    this.panelSection1.appendChild(this.labelField); // Game Key
    this.panelSection1.appendChild(this.row1); // Create
    this.panelSection1.appendChild(this.row2); // Join + History

    // status section
    this.panelSectionStatus.appendChild(this.yourKey); // NEW
    this.panelSectionStatus.appendChild(this.yourRole);
    this.panelSectionStatus.appendChild(this.yourName); // NEW
    this.panelSectionStatus.appendChild(this.playersInfo);
    this.panelSectionStatus.appendChild(this.turnInfo);
    this.panelSectionStatus.appendChild(this.scores);

    // scores
    this.rowExit.appendChild(this.exitBtn);
    this.rowExit.appendChild(this.copyKeyBtn);
    this.panelSectionScores.appendChild(this.rowExit);

    // assemble aside (panel)
    this.aside.appendChild(this.panelSection1);
    this.aside.appendChild(this.panelSectionStatus);
    this.aside.appendChild(this.panelSectionScores);
    this.aside.appendChild(this.panelFooter);

    // board area
    // NEW: add HUD above the board
    this.boardArea.appendChild(this.gameHud);
    this.boardArea.appendChild(this.board);
    this.boardArea.appendChild(this.footerNote);

    // main
    this.main.appendChild(this.aside);
    this.main.appendChild(this.boardArea);

    // app container
    this.app.appendChild(this.header);
    this.app.appendChild(this.main);

    // build history table
    this.historyTable.appendChild(this.historyThead);
    this.historyTable.appendChild(this.historyTbody);
    this.historyArea.appendChild(this.historyTitle);
    this.historyArea.appendChild(this.historyDesc);
    this.historyArea.appendChild(this.historyTable);
    this.historyArea.appendChild(this.historyBack);

    // Replay section
    this.replayArea.appendChild(this.replayTitle);
    this.replayArea.appendChild(this.playReplayBtn);
    this.replayArea.appendChild(this.replayBoard);
    this.replayArea.appendChild(this.replayBackBtn);

    // Put replay under the existing History area
    this.historyArea.appendChild(this.replayArea);

    // Add to main layout
    this.main.appendChild(this.historyArea);

    // Moves section
    this.movesTable.appendChild(this.movesThead);
    this.movesTable.appendChild(this.movesTbody);
    this.movesWrap.appendChild(this.movesTable);
    this.historyArea.appendChild(this.movesTitle);
    this.historyArea.appendChild(this.movesDesc);
    this.historyArea.appendChild(this.movesWrap);

    // modal / overlay
    this.modal.appendChild(this.modalTitle);
    this.modal.appendChild(this.modalMessage);
    this.modal.appendChild(this.modalButtons);
    this.overlay.appendChild(this.modal);
  }

  // NEW: move status/scores to the game HUD (on game page)
  moveStatusToHud() {
    if (this.panelSectionStatus.parentNode !== this.gameHud) {
      this.gameHud.appendChild(this.panelSectionStatus);
    }
    if (this.panelSectionScores.parentNode !== this.gameHud) {
      this.gameHud.appendChild(this.panelSectionScores);
    }
  }

  // NEW: move status/scores back into the panel (for menu view)
  moveStatusToPanel() {
    if (this.panelSectionStatus.parentNode !== this.aside) {
      this.aside.insertBefore(this.panelSectionStatus, this.panelFooter);
    }
    if (this.panelSectionScores.parentNode !== this.aside) {
      this.aside.insertBefore(this.panelSectionScores, this.panelFooter);
    }
  }

  // NEW: page switches
  showMenu() {
    this.app.classList.remove("game-view", "history-view");
    this.app.classList.add("menu-view");
    this.moveStatusToPanel();
  }

  showGame() {
    this.app.classList.remove("menu-view", "history-view");
    this.app.classList.add("game-view");
    this.moveStatusToHud();
  }

  showHistory() {
    this.app.classList.remove("menu-view", "game-view");
    this.app.classList.add("history-view");
  }

  // Optional: wire buttons for demo navigation
  bindDefaultViewSwitching() {
    this.createBtn.addEventListener("click", () => this.showGame());
    this.joinBtn.addEventListener("click", () => this.showGame());
  }

  // unchanged
  render(target = document.body, options = { replace: false }) {
    let parent = null;
    if (typeof target === "string") {
      if (
        target.startsWith("#") ||
        target.startsWith(".") ||
        target.includes(" ")
      ) {
        parent = document.querySelector(target);
      } else {
        parent =
          document.getElementById(target) || document.querySelector(target);
      }
    } else if (target instanceof Element) {
      parent = target;
    } else {
      parent = document.body;
    }

    if (!parent) {
      console.error("Target element not found:", target);
      return;
    }

    if (options.replace) {
      parent.innerHTML = "";
    }

    parent.appendChild(this.app);
    parent.appendChild(this.overlay);
  }
}
