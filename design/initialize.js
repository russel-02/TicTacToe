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
    this.yourRole = document.createElement("div");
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
    this.inputGameKey.setAttribute("maxlength", "5");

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
    this.yourRole.id = "yourRole";
    this.yourRole.className = "status-line";
    this.yourRole.textContent = "Not connected";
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
    this.panelSectionStatus.appendChild(this.yourRole); // permanently in the HUD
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
    this.app.classList.remove("game-view");
    this.app.classList.add("menu-view");
    this.moveStatusToPanel();
  }

  showGame() {
    this.app.classList.remove("menu-view");
    this.app.classList.add("game-view");
    this.moveStatusToHud();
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
