import { emptyBoard, normalizeCell } from './utils.js';

/**
 * Parses the /check endpoint return into { exists, started, players }.
 * Heuristics to accept JSON or simple strings like "true"/"false" or "started".
 */
export function parseCheckResponse(text) {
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

/**
 * Parse board endpoint responses. Accepts JSON (array or { board: [...] }), colon-separated tokens,
 * or a fallback char-by-char parser.
 */
export function parseBoardResponse(text) {
  const empty = emptyBoard();
  if (!text) return empty;

  try {
    const obj = JSON.parse(text);
    if (Array.isArray(obj) && obj.length === 3) {
      const rows = obj.map(r => Array.isArray(r) ? r.map(normalizeCell) : ['', '', '']);
      return rows;
    }
    if (obj && Array.isArray(obj.board) && obj.board.length === 3) {
      const rows = obj.board.map(r => Array.isArray(r) ? r.map(normalizeCell) : ['', '', '']);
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
    return board;
  }

  // fallback char-by-char
  const tokens = [];
  for (let i=0;i<s.length && tokens.length<9;i++){
    const ch = s[i];
    if (ch === 'X' || ch === 'x') tokens.push('X');
    else if (ch === 'O' || ch === 'o') tokens.push('O');
  }
  while (tokens.length < 9) tokens.push('');
  return [tokens.slice(0,3), tokens.slice(3,6), tokens.slice(6,9)];
}

/**
 * Extract assigned tile (X/O) from create response text or JSON.
 */
export function parseAssignedTileFromResponse(text) {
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