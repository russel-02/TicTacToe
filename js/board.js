// Board UI helper: builds the DOM and reports clicks through a callback
export class BoardUI {
  constructor(boardEl, onCellClick) {
    this.boardEl = boardEl;
    this.onCellClick = onCellClick;
    this.buildBoardDOM();
  }

  buildBoardDOM() {
    this.boardEl.innerHTML = '';
    for (let r=0;r<3;r++){
      for (let c=0;c<3;c++){
        const cell = document.createElement('div');
        cell.className = 'cell';
        cell.dataset.row = String(r);
        cell.dataset.col = String(c);
        cell.setAttribute('role','button');
        cell.addEventListener('click', (e) => {
          // allow onCellClick to handle logic
          try { this.onCellClick && this.onCellClick(Number(cell.dataset.row), Number(cell.dataset.col)); }
          catch (err) { console.error(err); }
        });
        this.boardEl.appendChild(cell);
      }
    }
  }

  update(board) {
    const cells = this.boardEl.querySelectorAll('.cell');
    cells.forEach(cell => {
      const r = Number(cell.dataset.row);
      const c = Number(cell.dataset.col);
      const v = board[r] && board[r][c] ? board[r][c] : '';
      cell.textContent = v || '';
      cell.classList.remove('x','o','disabled');
      if (v === 'X') cell.classList.add('x','disabled');
      if (v === 'O') cell.classList.add('o','disabled');
    });
  }
}