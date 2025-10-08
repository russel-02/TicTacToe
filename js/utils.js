// Utility functions for Tic Tac Toe game
export function emptyBoard() {
  return [
    ["", "", ""],
    ["", "", ""],
    ["", "", ""],
  ];
}
export function wait(ms) {
  return new Promise((r) => setTimeout(r, ms));
}

export function normalizeCell(cell) {
  if (cell === null || cell === undefined) return "";
  const s = String(cell).trim();
  if (!s) return "";
  if (/[XOxo]/.test(s[0])) return s[0].toUpperCase();
  if (s.toUpperCase() === "EMPTY") return "";
  return "";
}

export function computeTurn(board) {
  let x = 0,
    o = 0;
  for (let r = 0; r < 3; r++)
    for (let c = 0; c < 3; c++) {
      const v = board[r][c];
      if (v === "X") x++;
      if (v === "O") o++;
    }
  return x === o ? "X" : "O";
}

export function checkWinner(board) {
  const lines = [
    [
      [0, 0],
      [0, 1],
      [0, 2],
    ],
    [
      [1, 0],
      [1, 1],
      [1, 2],
    ],
    [
      [2, 0],
      [2, 1],
      [2, 2],
    ],
    [
      [0, 0],
      [1, 0],
      [2, 0],
    ],
    [
      [0, 1],
      [1, 1],
      [2, 1],
    ],
    [
      [0, 2],
      [1, 2],
      [2, 2],
    ],
    [
      [0, 0],
      [1, 1],
      [2, 2],
    ],
    [
      [0, 2],
      [1, 1],
      [2, 0],
    ],
  ];
  for (let L of lines) {
    const [a, b, c] = L;
    const v0 = board[a[0]][a[1]];
    if (v0 && v0 === board[b[0]][b[1]] && v0 === board[c[0]][c[1]]) return v0;
  }
  let filled = true;
  for (let r = 0; r < 3; r++)
    for (let c = 0; c < 3; c++) if (!board[r][c]) filled = false;
  if (filled) return "draw";
  return null;
}

export function randomKey() {
  return Math.random().toString(36).slice(2, 8).toUpperCase();
}

export function formatIsoToLocalCompact(iso) {
  const d = new Date(iso);
  if (isNaN(+d)) return String(iso || "");
  const pad = (n) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())} ${pad(
    d.getHours()
  )}:${pad(d.getMinutes())}:${pad(d.getSeconds())}`;
}
