// js/tic-tac-toe-ui.js
export class TicTacToeComponent {
  constructor() {
    this.initializeElements();
    this.setAttributes();
    this.appendElements();
  }

  initializeElements() {
    // top-level app wrapper
    this.app = document.createElement('div');

    // header
    this.header = document.createElement('header');
    this.title = document.createElement('h1');

    // main + aside (panel)
    this.main = document.createElement('main');
    this.aside = document.createElement('aside');

    // panel-section 1
    this.panelSection1 = document.createElement('div');
    this.labelField = document.createElement('label');
    this.inputGameKey = document.createElement('input');
    this.row1 = document.createElement('div');
    this.generateKeyBtn = document.createElement('button');
    this.copyKeyBtn = document.createElement('button');
    this.row2 = document.createElement('div');
    this.createBtn = document.createElement('button');
    // this.joinBtn = document.createElement('button');

    // status section
    this.panelSectionStatus = document.createElement('div');
    this.yourRole = document.createElement('div');
    this.playersInfo = document.createElement('div');
    this.turnInfo = document.createElement('div');

    // scores section
    this.panelSectionScores = document.createElement('div');
    this.scores = document.createElement('div');
    this.rowExit = document.createElement('div');
    this.exitBtn = document.createElement('button');

    // panel footer
    this.panelFooter = document.createElement('div');

    // board area
    this.boardArea = document.createElement('section');
    this.board = document.createElement('div');
    this.footerNote = document.createElement('div');

    // overlay / modal
    this.overlay = document.createElement('div');
    this.modal = document.createElement('div');
    this.modalTitle = document.createElement('h3');
    this.modalMessage = document.createElement('div');
    this.modalButtons = document.createElement('div');
  }

  setAttributes() {
    // top-level
    this.app.className = 'app';
    this.title.textContent = 'Tic Tac Toe — Multiplayer';

    // main / aside
    this.main.className = 'main';
    this.aside.className = 'panel';

    // panel section 1 - game key + buttons
    this.panelSection1.className = 'panel-section';
    this.labelField.className = 'field';
    this.labelField.textContent = 'Game Key'; // input appended later
    this.inputGameKey.id = 'gameKey';
    this.inputGameKey.setAttribute('placeholder', 'Enter key or generate');

    this.row1.className = 'row';
    this.generateKeyBtn.id = 'generateKey';
    this.generateKeyBtn.textContent = 'Generate';
    this.copyKeyBtn.id = 'copyKey';
    this.copyKeyBtn.textContent = 'Copy';

    this.row2.className = 'row';
    this.createBtn.id = 'createBtn';
    this.createBtn.className = 'primary';
    this.createBtn.textContent = 'Create Game / Join Game';
    // this.joinBtn.id = 'joinBtn';
    // this.joinBtn.className = 'secondary';
    // this.joinBtn.textContent = 'Join Game';

    // status section
    this.panelSectionStatus.className = 'panel-section status-section';
    this.yourRole.id = 'yourRole';
    this.yourRole.className = 'status-line';
    this.yourRole.textContent = 'Not connected';
    this.playersInfo.id = 'playersInfo';
    this.playersInfo.className = 'status-line';
    this.turnInfo.id = 'turnInfo';
    this.turnInfo.className = 'status-line';

    // scores
    this.panelSectionScores.className = 'panel-section';
    this.scores.id = 'scores';
    this.scores.className = 'scores';
    this.scores.textContent = 'Scores: —';
    this.rowExit.className = 'row';
    this.exitBtn.id = 'exitBtn';
    this.exitBtn.textContent = 'Exit Game';

    // panel footer
    this.panelFooter.className = 'panel-footer';
    this.panelFooter.textContent =
      'Open two instances (or two tabs) and use the same key to play.';

    // board area
    this.boardArea.className = 'board-area';
    this.board.id = 'board';
    this.board.className = 'board';
    this.board.setAttribute('aria-label', 'tic tac toe board');
    this.footerNote.className = 'footer-note';
    this.footerNote.textContent = "Tap a cell when it's your turn.";

    // overlay / modal
    this.overlay.id = 'overlay';
    this.overlay.classList.add('overlay', 'hidden');
    this.overlay.setAttribute('role', 'dialog');
    this.overlay.setAttribute('aria-modal', 'true');

    this.modal.className = 'modal';
    this.modalTitle.id = 'modalTitle';
    this.modalMessage.id = 'modalMessage';
    this.modalButtons.id = 'modalButtons';
    this.modalButtons.className = 'modal-buttons';
  }

  appendElements() {
    // header
    this.header.appendChild(this.title);

    // panel section 1
    this.labelField.appendChild(this.inputGameKey); // input appears after the label text
    this.row1.appendChild(this.generateKeyBtn);
    this.row1.appendChild(this.copyKeyBtn);
    this.row2.appendChild(this.createBtn);
    // this.row2.appendChild(this.joinBtn);
    this.panelSection1.appendChild(this.labelField);
    this.panelSection1.appendChild(this.row1);
    this.panelSection1.appendChild(this.row2);

    // status section
    this.panelSectionStatus.appendChild(this.yourRole);
    this.panelSectionStatus.appendChild(this.playersInfo);
    this.panelSectionStatus.appendChild(this.turnInfo);

    // scores
    this.rowExit.appendChild(this.exitBtn);
    this.panelSectionScores.appendChild(this.scores);
    this.panelSectionScores.appendChild(this.rowExit);

    // assemble aside (panel)
    this.aside.appendChild(this.panelSection1);
    this.aside.appendChild(this.panelSectionStatus);
    this.aside.appendChild(this.panelSectionScores);
    this.aside.appendChild(this.panelFooter);

    // board area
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

  // options.replace = true will clear the target before appending
  render(target = document.body, options = { replace: false }) {
    let parent = null;
    if (typeof target === 'string') {
      if (target.startsWith('#') || target.startsWith('.') || target.includes(' ')) {
        parent = document.querySelector(target);
      } else {
        parent = document.getElementById(target) || document.querySelector(target);
      }
    } else if (target instanceof Element) {
      parent = target;
    } else {
      parent = document.body;
    }

    if (!parent) {
      console.error('Target element not found:', target);
      return;
    }

    if (options.replace) {
      parent.innerHTML = '';
    }

    // append app and overlay (overlay is a sibling so it can be styled as a top-layer)
    parent.appendChild(this.app);
    parent.appendChild(this.overlay);
  }
}