// app.js — Fix: prevent X being disconnected after auto-restart by adding a grace
// period for player-count drops and making create/recreate sequence more robust.
// DEBUG = true prints debug logs.
const DEBUG = true;

// How long to display final board before auto-restart (ms)
const FINAL_DISPLAY_MS = 2000;
// How long a players-count drop must persist before treating as "opponent left" (ms)
const DROP_CONFIRM_MS = 1200;
// Create retry settings (when re-creating after reset)
const MAX_CREATE_RETRIES = 4;
const CREATE_RETRY_DELAY = 250;

const BASE_SERVER = 'http://localhost:8080/TicTacToe/tictactoeserver';
const ENDPOINTS = {
  create: BASE_SERVER + '/createGame',
  move:   BASE_SERVER + '/move',
  reset:  BASE_SERVER + '/reset',
  check:  BASE_SERVER + '/check',
  board:  BASE_SERVER + '/board'
};

// UI elements
const gameKeyInput = document.getElementById('gameKey');
const generateKeyBtn = document.getElementById('generateKey');
const copyKeyBtn = document.getElementById('copyKey');
const createBtn = document.getElementById('createBtn');
const joinBtn = document.getElementById('joinBtn');
const exitBtn = document.getElementById('exitBtn');

const yourRoleEl = document.getElementById('yourRole');
const turnInfoEl = document.getElementById('turnInfo');
const playersInfoEl = document.getElementById('playersInfo');
const boardEl = document.getElementById('board');

const overlay = document.getElementById('overlay');
const modalTitle = document.getElementById('modalTitle');
const modalMessage = document.getElementById('modalMessage');
const modalButtons = document.getElementById('modalButtons');

const scoresEl = document.getElementById('scores');

// helpers
function emptyBoard(){ return [['','',''],['','',''],['','','']]; }
function wait(ms){ return new Promise(r => setTimeout(r, ms)); }

// app state
let state = {
  gameKey: null,
  myTile: null,        // 'X' | 'O' | null (spectator)
  isSpectator: false,
  started: false,
  gameOver: null,      // null | 'X' | 'O' | 'draw'
  board: emptyBoard(),
  pollInterval: null,
  pollMs: 900,
  scores: { X:0, O:0, draws:0 },
  playersPresent: 0,
  prevPlayers: 0,           // previous players count
  playersLastDropTime: null // timestamp when players dropped below 2
};

let autoRestartTimer = null;
let isAutoRestarting = false; // suppresses "opponent left" handling while true

// build board DOM
function buildBoardDOM(){
  boardEl.innerHTML = '';
  for (let r=0;r<3;r++){
    for (let c=0;c<3;c++){
      const cell = document.createElement('div');
      cell.className = 'cell';
      cell.dataset.row = String(r);
      cell.dataset.col = String(c);
      cell.setAttribute('role','button');
      cell.addEventListener('click', onCellClick);
      boardEl.appendChild(cell);
    }
  }
}
buildBoardDOM();

// Overlay (popup) helpers — popup retained but no rematch button
function showOverlay(title, message, buttons = [{text:'Close', action: hideOverlay}]) {
  modalTitle.textContent = title || '';
  if (typeof message === 'string') modalMessage.textContent = message;
  else modalMessage.innerHTML = message || '';
  modalButtons.innerHTML = '';
  buttons.forEach(b => {
    const btn = document.createElement('button');
    btn.textContent = b.text || 'OK';
    if (b.className) btn.className = b.className;
    btn.onclick = () => {
      try { b.action && b.action(); } catch(e){ console.error(e); }
      if (!b.keepOpen) hideOverlay();
    };
    modalButtons.appendChild(btn);
  });
  overlay.classList.remove('hidden');
}
function hideOverlay(){ overlay.classList.add('hidden'); }

// key helpers
generateKeyBtn.addEventListener('click', ()=> gameKeyInput.value = Math.random().toString(36).slice(2,8).toUpperCase());
copyKeyBtn.addEventListener('click', async () => {
  const val = (gameKeyInput.value||'').trim();
  if (!val) { showOverlay('Copy key','No game key to copy.'); return; }
  try { await navigator.clipboard.writeText(val); showOverlay('Copied','Game key copied to clipboard.',[{text:'Close', action: hideOverlay}]); }
  catch(e){ showOverlay('Copy failed','Could not copy to clipboard.'); }
});

// Controls
createBtn.addEventListener('click', ()=> startSession(true));
joinBtn.addEventListener('click', ()=> startSession(false));
exitBtn.addEventListener('click', exitGame);

// Safe create with retries
async function safeCreate(key, retries = MAX_CREATE_RETRIES) {
  let lastText = '';
  for (let i=0;i<retries;i++){
    try {
      const res = await fetch(`${ENDPOINTS.create}?key=${encodeURIComponent(key)}`, { method:'GET' });
      const txt = await res.text();
      lastText = txt;
      if (res.ok) return { ok:true, text: txt, res };
      if (DEBUG) console.warn('[safeCreate] create returned non-ok, retrying...', res.status, txt);
    } catch (e) {
      if (DEBUG) console.warn('[safeCreate] create error, retrying...', e);
    }
    await wait(CREATE_RETRY_DELAY);
  }
  return { ok:false, text: lastText };
}

// Start / Join session
async function startSession(isCreate) {
  const key = (gameKeyInput.value||'').trim();
  if (!key) { showOverlay('Game key required','Please enter a game key or generate one.'); return; }
  state.gameKey = key;
  state.isSpectator = false;
  state.gameOver = null;

  // Initial check
  let info = null;
  try {
    const checkRes = await fetch(`${ENDPOINTS.check}?key=${encodeURIComponent(key)}`);
    if (checkRes && checkRes.ok) {
      const txt = await checkRes.text();
      info = parseCheckResponse(txt);
    }
  } catch(e){ if (DEBUG) console.warn('check failed', e); }

  if (info && info.players >= 2) {
    // auto spectator
    state.isSpectator = true;
    state.myTile = null;
    state.board = emptyBoard();
    state.started = false;
    state.prevPlayers = info.players || 2;
    state.playersLastDropTime = null;
    updateBoardUI();
    updateUIForRole();
    startPolling();
    showOverlay('Spectator', `Game <b>${state.gameKey}</b> already has two players — you joined as a spectator.`);
    return;
  }

  // Attempt to create/join using safeCreate
  try {
    const created = await safeCreate(key);
    if (!created.ok) {
      const t = (created.text||'').toLowerCase();
      if (/full|already|started|busy|exists|taken/i.test(t)) {
        // fallback to spectator
        state.isSpectator = true;
        state.myTile = null;
        state.board = emptyBoard();
        state.started = false;
        updateBoardUI();
        updateUIForRole();
        startPolling();
        showOverlay('Spectator', 'Game is full — you joined as a spectator.');
        return;
      } else {
        showOverlay('Create failed', created.text || 'Server error creating/joining game.');
        return;
      }
    }

    // parse assigned tile
    let assigned = parseAssignedTileFromResponse(created.text);
    if (!assigned) {
      const t = (created.text||'').trim();
      if (t.length === 1 && /[XOxo]/.test(t)) assigned = t.toUpperCase();
      else assigned = isCreate ? 'X' : 'O';
    }

    state.isSpectator = false;
    state.myTile = assigned;
    // clear local UI immediately to avoid stale markers
    state.board = emptyBoard();
    state.started = false;
    state.gameOver = null;
    state.prevPlayers = info ? (info.players || 0) : 0;
    state.playersLastDropTime = null;
    updateBoardUI();
    updateUIForRole();

    startPolling();
    if (state.myTile === 'X' && !(info && info.started)) {
      showOverlay('Waiting for opponent', `Share key ${state.gameKey} — Waiting for a second player.`, [{ text: 'Close', action: hideOverlay }]);
    } else {
      showOverlay('Joined', `Joined game ${state.gameKey} as ${state.myTile}.`, [{ text: 'Close', action: hideOverlay }]);
    }
  } catch (e) {
    console.error(e);
    showOverlay('Network error', 'Could not contact server. Check backend and CORS.');
  }
}

function parseAssignedTileFromResponse(text) {
  if (!text) return null;
  try {
    const obj = JSON.parse(text);
    if (obj) {
      if (obj.tile) return String(obj.tile).toUpperCase();
      if (obj.player) {
        const p = String(obj.player).toLowerCase();
        return (p === '1' || p === 'x' || p === 'first') ? 'X' : 'O';
      }
      if (obj.status) {
        const s = String(obj.status).toLowerCase();
        if (s.includes('created') || s.includes('waiting')) return 'X';
        if (s.includes('joined') || s.includes('started')) return 'O';
      }
    }
  } catch (e) { /* not JSON */ }
  const t = (text||'').trim();
  if (t.length === 1 && /[XOxo]/.test(t)) return t.toUpperCase();
  return null;
}

// Polling
function startPolling(){ if (state.pollInterval) clearInterval(state.pollInterval); pollNow(); state.pollInterval = setInterval(pollNow, state.pollMs); }
function stopPolling(){ if (state.pollInterval) { clearInterval(state.pollInterval); state.pollInterval = null; } }

async function pollNow() {
  if (!state.gameKey) return;
  try {
    const [checkRes, boardRes] = await Promise.all([
      fetch(`${ENDPOINTS.check}?key=${encodeURIComponent(state.gameKey)}`).catch(()=>null),
      fetch(`${ENDPOINTS.board}?key=${encodeURIComponent(state.gameKey)}`).catch(()=>null)
    ]);

    // parse check info & determine playersNow
    let checkInfo = null;
    let playersNow = state.prevPlayers;
    if (checkRes && checkRes.ok) {
      const txt = await checkRes.text();
      checkInfo = parseCheckResponse(txt);
      playersNow = (typeof checkInfo.players === 'number') ? checkInfo.players : (checkInfo.started ? 2 : (checkInfo.exists ? 1 : 0));
    }

    // Opponent-left detection with grace period:
    const prev = state.prevPlayers;
    if (prev >= 2 && playersNow < 2) {
      if (!state.playersLastDropTime) {
        state.playersLastDropTime = Date.now();
        if (DEBUG) console.log('[pollNow] players dropped, start drop timer', state.playersLastDropTime);
      }
    } else {
      state.playersLastDropTime = null;
    }

    // Update prevPlayers AFTER we manage the drop timer (so timer persists across polls)
    state.prevPlayers = playersNow;

    // If drop persists beyond grace period and we are not auto-restarting, treat as opponent left
    if (state.playersLastDropTime && !isAutoRestarting && (Date.now() - state.playersLastDropTime >= DROP_CONFIRM_MS)) {
      if (DEBUG) console.log('[pollNow] confirmed opponent left; resetting local session');
      showOverlay('Opponent left', 'The other player left the game. The session will end.');
      // brief pause so the user sees popup, then reset local state
      setTimeout(() => {
        hideOverlay();
        resetLocalState();
      }, 900);
      return;
    }

    // parse board (only apply server board when appropriate)
    if (boardRes && boardRes.ok) {
      const txt = await boardRes.text();
      const parsed = parseBoardResponse(txt);
      if (parsed && Array.isArray(parsed) && parsed.length === 3) {
        const checkSaysStarted = checkInfo ? !!checkInfo.started : false;
        const hasTwoPlayers = (typeof playersNow === 'number') ? (playersNow >= 2) : checkSaysStarted;

        if (!state.isSpectator && !state.started && !checkSaysStarted && !hasTwoPlayers) {
          if (DEBUG) console.log('[pollNow] ignoring server board while waiting for opponent', { raw: txt, parsed });
        } else {
          state.board = parsed;
        }
      }
    }

    // Update started/playersPresent from checkInfo
    if (checkInfo) {
      state.started = !!checkInfo.started;
      state.playersPresent = (typeof checkInfo.players === 'number') ? checkInfo.players : (checkInfo.started ? 2 : (checkInfo.exists ? 1 : 0));
    }

    // Look for winner/draw (server board)
    const winner = checkWinner(state.board);
    if (winner === 'draw' || winner === 'X' || winner === 'O') {
      state.gameOver = (winner === 'draw') ? 'draw' : winner;
      state.started = false;
      stopPolling();
      updateScores(state.gameOver === 'draw' ? 'draw' : state.gameOver);
      // show popup (no rematch button), schedule automatic restart
      const message = state.gameOver === 'draw' ? `It's a draw.` : `Player ${state.gameOver} wins!`;
      showOverlay('Game over', message, [{ text: 'Close', action: hideOverlay }]);
      scheduleAutoRestart(state.gameOver === 'draw' ? 'draw' : state.gameOver);
      updateBoardUI();
      updateUIForRole();
      return;
    }

    // normal update
    updateBoardUI();
    updateUIForRole();
    if (state.started) hideOverlay();
  } catch (e) {
    console.error('poll error', e);
  }
}

// parse /check: handles "true"/"false" or JSON (heuristics)
function parseCheckResponse(text) {
  const ret = { exists:false, started:false, players:0 };
  if (!text) return ret;
  const t = String(text).trim().toLowerCase();

  if (t === 'true' || t === '1' || t === 'started') { ret.exists=true; ret.started=true; ret.players = 2; return ret; }
  if (t === 'false' || t === '0' || t === 'notstarted') { ret.exists=true; ret.started=false; ret.players = 1; return ret; }

  try {
    const obj = JSON.parse(text);
    if (typeof obj === 'object') {
      ret.exists = 'exists' in obj ? !!obj.exists : true;
      ret.started = 'started' in obj ? !!obj.started : (obj.players >= 2);
      ret.players = ('players' in obj) ? Number(obj.players) || (ret.started ? 2 : 1) : (ret.started ? 2 : 1);
      return ret;
    }
  } catch(e){}

  if (t.indexOf('started') >= 0 || t.indexOf('true') >= 0) ret.started = true;
  if (t.indexOf('players') >= 0) {
    const m = t.match(/players\D*(\d)/);
    if (m) ret.players = Number(m[1]);
  }
  if (t.indexOf('exists') >= 0 || t.indexOf('created') >= 0 || t.indexOf('waiting') >= 0) ret.exists = true;
  if (t.indexOf('joined') >= 0 || t.indexOf('player 2') >= 0) { ret.players = Math.max(ret.players, 2); ret.started = true; }
  if (!ret.players) ret.players = ret.started ? 2 : 1;
  ret.exists = true;
  return ret;
}

// parse /board (colon-separated or JSON); debug logs when enabled
function parseBoardResponse(text) {
  const empty = emptyBoard();
  if (!text) return empty;

  // try JSON first
  try {
    const obj = JSON.parse(text);
    if (Array.isArray(obj) && obj.length === 3) {
      const rows = obj.map(r => Array.isArray(r) ? r.map(normalizeCell) : ['', '', '']);
      if (DEBUG) console.log('[parseBoardResponse] JSON ->', rows);
      return rows;
    }
    if (obj && Array.isArray(obj.board) && obj.board.length === 3) {
      const rows = obj.board.map(r => Array.isArray(r) ? r.map(normalizeCell) : ['', '', '']);
      if (DEBUG) console.log('[parseBoardResponse] JSON.board ->', rows);
      return rows;
    }
  } catch(e){}

  let s = String(text).trim();
  if ((s.startsWith('"') && s.endsWith('"')) || (s.startsWith("'") && s.endsWith("'"))) s = s.slice(1,-1);
  s = s.replace(/\r?\n/g, '');

  if (s.indexOf(':') >= 0) {
    const parts = s.split(':');
    const tokens = [];
    for (let i=0;i<9;i++){
      const p = parts[i] !== undefined ? String(parts[i]).trim() : '';
      if (p && /[XOxo]/.test(p[0])) tokens.push(p[0].toUpperCase());
      else tokens.push('');
    }
    const board = [tokens.slice(0,3), tokens.slice(3,6), tokens.slice(6,9)];
    if (DEBUG) console.log('[parseBoardResponse] raw -> parsed:', { raw: text, parsed: board });
    return board;
  }

  // fallback char-by-char
  const tokens = [];
  for (let i=0;i<s.length && tokens.length<9;i++){
    const ch = s[i];
    if (ch === 'X' || ch === 'x') tokens.push('X');
    else if (ch === 'O' || ch === 'o') tokens.push('O');
    else tokens.push('');
  }
  while (tokens.length < 9) tokens.push('');
  const board = [tokens.slice(0,3), tokens.slice(3,6), tokens.slice(6,9)];
  if (DEBUG) console.log('[parseBoardResponse] fallback raw -> parsed:', { raw: text, parsed: board });
  return board;
}

function normalizeCell(cell) {
  if (cell === null || cell === undefined) return '';
  const s = String(cell).trim();
  if (!s) return '';
  if (/[XOxo]/.test(s[0])) return s[0].toUpperCase();
  if (s.toUpperCase() === 'EMPTY') return '';
  return '';
}

// Update DOM board
function updateBoardUI() {
  const cells = boardEl.querySelectorAll('.cell');
  cells.forEach(cell => {
    const r = Number(cell.dataset.row);
    const c = Number(cell.dataset.col);
    const v = state.board[r] && state.board[r][c] ? state.board[r][c] : '';
    cell.textContent = v || '';
    cell.classList.remove('x','o','disabled');
    if (v === 'X') cell.classList.add('x','disabled');
    if (v === 'O') cell.classList.add('o','disabled');
  });
}

// UI updates for role/status
function updateUIForRole() {
  yourRoleEl.innerHTML = state.isSpectator ? `Spectator — Key: <b>${state.gameKey || '—'}</b>`
    : (state.myTile ? `You: <b>${state.myTile}</b> (Key: <b>${state.gameKey}</b>)` : 'Not connected');

  playersInfoEl.textContent = `Players: ${state.playersPresent || (state.started ? 2 : (state.gameKey ? 1 : 0))}`;

  if (state.gameOver) {
    if (state.gameOver === 'draw') turnInfoEl.textContent = 'Game over — Draw';
    else turnInfoEl.textContent = `Game over — ${state.gameOver} wins`;
  } else {
    const turn = computeTurn(state.board);
    if (!state.started && !state.isSpectator && state.myTile === 'X') {
      turnInfoEl.textContent = state.started ? `Turn: ${turn}` : 'Waiting for opponent...';
    } else {
      turnInfoEl.textContent = state.isSpectator ? `Observing` : `Turn: ${turn}`;
    }
  }

  const connected = !!state.gameKey;
  createBtn.disabled = connected;
  joinBtn.disabled = connected;
  generateKeyBtn.disabled = connected;

  loadScores();
  scoresEl.innerHTML = `Scores — X: ${state.scores.X} &nbsp; O: ${state.scores.O} &nbsp; Draws: ${state.scores.draws}`;
}

// compute whose turn it is
function computeTurn(board) {
  let x = 0, o = 0;
  for (let r=0;r<3;r++) for (let c=0;c<3;c++){
    const v = board[r][c];
    if (v === 'X') x++;
    if (v === 'O') o++;
  }
  return x === o ? 'X' : 'O';
}

// click handler
async function onCellClick(e) {
  const r = Number(this.dataset.row);
  const c = Number(this.dataset.col);
  if (state.gameOver) return;
  if (state.isSpectator) { showOverlay('Spectator','You cannot play while spectating.'); return; }
  if (!state.gameKey) { showOverlay('Not connected','Please create or join a game first.'); return; }
  if (!state.started) { showOverlay('Waiting','Waiting for second player to join.'); return; }
  const currentTurn = computeTurn(state.board);
  if (state.myTile !== currentTurn) { showOverlay('Not your turn', `It's ${currentTurn}'s turn.`); return; }
  if (state.board[r][c]) return;
  await sendMove(r,c);
}

// send move (0-based)
async function sendMove(row, col) {
  const y = row;
  const x = col;
  const url = `${ENDPOINTS.move}?key=${encodeURIComponent(state.gameKey)}&tile=${encodeURIComponent(state.myTile)}&y=${y}&x=${x}`;
  try {
    const res = await fetch(url, { method:'GET' });
    const txt = await res.text();
    if (!res.ok) { showOverlay('Move failed', txt || 'Server rejected the move.'); return; }
    await pollNow();
  } catch (e) {
    console.error(e);
    showOverlay('Network error','Could not send move. Try again.');
  }
}

// winner detection on board
function checkWinner(board) {
  const lines = [
    [[0,0],[0,1],[0,2]], [[1,0],[1,1],[1,2]], [[2,0],[2,1],[2,2]],
    [[0,0],[1,0],[2,0]], [[0,1],[1,1],[2,1]], [[0,2],[1,2],[2,2]],
    [[0,0],[1,1],[2,2]], [[0,2],[1,1],[2,0]]
  ];
  for (let L of lines) {
    const [a,b,c] = L;
    const v0 = board[a[0]][a[1]];
    if (v0 && v0 === board[b[0]][b[1]] && v0 === board[c[0]][c[1]]) return v0;
  }
  let filled = true;
  for (let r=0;r<3;r++) for (let c=0;c<3;c++) if (!board[r][c]) filled = false;
  if (filled) return 'draw';
  return null;
}

// scores persistence
function getStorageKey(){ if (!state.gameKey) return null; return 'tictactoe:scores:' + state.gameKey; }
function loadScores(){ const sk = getStorageKey(); if (!sk) return; try { const raw = localStorage.getItem(sk); state.scores = raw ? JSON.parse(raw) : { X:0,O:0,draws:0 }; } catch(e){ state.scores = { X:0,O:0,draws:0 }; } }
function saveScores(){ const sk = getStorageKey(); if (!sk) return; localStorage.setItem(sk, JSON.stringify(state.scores)); }
function updateScores(result){ if (!state.gameKey) return; loadScores(); if (result === 'draw') state.scores.draws = (state.scores.draws||0)+1; else if (result === 'X' || result === 'O') state.scores[result] = (state.scores[result]||0)+1; saveScores(); updateUIForRole(); }

// schedule auto restart (no rematch button)
function scheduleAutoRestart(result) {
  if (autoRestartTimer || isAutoRestarting) return;
  isAutoRestarting = true; // suppress opponent-left handling while rematch runs
  if (DEBUG) console.log('[scheduleAutoRestart] scheduling auto restart in', FINAL_DISPLAY_MS, 'ms, result=', result);
  autoRestartTimer = setTimeout(() => {
    autoRestartTimer = null;
    autoRestartNow(false);
  }, FINAL_DISPLAY_MS);
}

// auto restart sequence
async function autoRestartNow(immediate = false) {
  hideOverlay();
  // clear local board to avoid showing stale marks while server resets
  state.board = emptyBoard();
  state.started = false;
  state.gameOver = null;
  state.playersLastDropTime = null;
  state.prevPlayers = 0;
  updateBoardUI();
  updateUIForRole();

  await doResetAndMaybeRecreate(immediate);
}

// reset & re-create strategy
async function doResetAndMaybeRecreate(immediate = false) {
  if (!state.gameKey) { isAutoRestarting = false; return; }
  const waitAfterResetMs = 200;
  const waitForO = immediate ? 250 : 700;
  try {
    if (state.myTile === 'X' && !state.isSpectator) {
      if (DEBUG) console.log('[auto-restart] X initiates reset');
      try { await fetch(`${ENDPOINTS.reset}?key=${encodeURIComponent(state.gameKey)}`, { method:'GET' }); }
      catch(e){ if (DEBUG) console.warn('reset failed for X', e); }
      await wait(waitAfterResetMs);
      // try to create (with retries)
      const created = await safeCreate(state.gameKey, MAX_CREATE_RETRIES);
      if (created.ok) {
        const assigned = parseAssignedTileFromResponse(created.text);
        if (assigned) state.myTile = assigned;
      } else {
        if (DEBUG) console.warn('[auto-restart] X create failed after reset, server may be slow:', created.text);
      }
      // clear transient detection info
      state.prevPlayers = 0;
      state.playersLastDropTime = null;
    } else if (state.myTile === 'O' && !state.isSpectator) {
      if (DEBUG) console.log('[auto-restart] O waits then rejoins');
      await wait(waitForO);
      const created = await safeCreate(state.gameKey, MAX_CREATE_RETRIES);
      if (created.ok) {
        const assigned = parseAssignedTileFromResponse(created.text);
        if (assigned) state.myTile = assigned;
      } else {
        if (DEBUG) console.warn('[auto-restart] O create failed after wait:', created.text);
      }
      state.prevPlayers = 0;
      state.playersLastDropTime = null;
    } else {
      if (DEBUG) console.log('[auto-restart] spectator resumes polling');
      state.prevPlayers = 0;
      state.playersLastDropTime = null;
    }
  } catch (e) {
    console.warn('doResetAndMaybeRecreate error', e);
  } finally {
    isAutoRestarting = false;
    startPolling();
  }
}

// exit game
async function exitGame() {
  if (!state.gameKey) { resetLocalState(); return; }
  try { await fetch(`${ENDPOINTS.reset}?key=${encodeURIComponent(state.gameKey)}`, { method:'GET' }); } catch(e){ if (DEBUG) console.warn('exit reset failed', e); }
  resetLocalState();
}

// reset local client state
function resetLocalState() {
  stopPolling();
  if (autoRestartTimer) { clearTimeout(autoRestartTimer); autoRestartTimer = null; }
  isAutoRestarting = false;
  state = {
    gameKey: null,
    myTile: null,
    isSpectator: false,
    started: false,
    gameOver: null,
    board: emptyBoard(),
    pollInterval: null,
    pollMs: 900,
    scores: { X:0, O:0, draws:0 },
    playersPresent: 0,
    prevPlayers: 0,
    playersLastDropTime: null
  };
  buildBoardDOM();
  updateBoardUI();
  updateUIForRole();
  createBtn.disabled = false;
  joinBtn.disabled = false;
  generateKeyBtn.disabled = false;
}

// beforeunload: best-effort notify server
window.addEventListener('beforeunload', () => {
  if (state.gameKey && !state.isSpectator) {
    try {
      const url = `${ENDPOINTS.reset}?key=${encodeURIComponent(state.gameKey)}`;
      if (navigator.sendBeacon) navigator.sendBeacon(url);
      else {
        const xhr = new XMLHttpRequest();
        xhr.open('GET', url, false);
        xhr.send(null);
      }
    } catch (e) {}
  }
});

// initial UI
updateUIForRole();