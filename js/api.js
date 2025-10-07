// add WS_ENDPOINTS to your import
import { ENDPOINTS, CREATE_RETRY_DELAY, MAX_CREATE_RETRIES, DEBUG, WS_ENDPOINTS } from './config.js';
import { wait } from './utils.js';

// keep your existing fetchGet...

async function fetchPostJson(url, bodyObj) {
  try {
    const res = await fetch(url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(bodyObj),
    });
    const txt = await res.text();
    return { ok: res.ok, res, text: txt, status: res.status };
  } catch (e) {
    if (DEBUG) console.warn('[fetchPostJson] network error', e);
    return { ok:false, res:null, text:'', error:e };
  }
}

// ---- WebService helpers ----
// Save a move
export async function wsSaveMove(gameid, playerid, symbol, location, datesave = null) {
  const payload = { gameid, playerid, symbol, location };
  if (datesave) payload.datesave = datesave; // optional
  return await fetchPostJson(WS_ENDPOINTS.save, payload);
}

// List games by playerId (free-text)
export async function wsListGames(playerid) {
  const url = `${WS_ENDPOINTS.listgames}/${encodeURIComponent(playerid)}`;
  return await fetchGet(url);
}

// Get game details by gameId
export async function wsGetGame(gameid) {
  const url = `${WS_ENDPOINTS.getgame}/${encodeURIComponent(gameid)}`;
  return await fetchGet(url);
}

// keep the rest of your existing api.js (createGame, moveGame, etc.)...
async function fetchGet(url) {
  try {
    const res = await fetch(url, { method:'GET' });
    const txt = await res.text();
    return { ok: res.ok, res, text: txt, status: res.status };
  } catch (e) {
    if (DEBUG) console.warn('[fetchGet] network error', e);
    return { ok:false, res:null, text: '', error: e };
  }
}

export async function createGame(key){
  const url = `${ENDPOINTS.create}?key=${encodeURIComponent(key)}`;
  return await fetchGet(url);
}
export async function resetGame(key){
  const url = `${ENDPOINTS.reset}?key=${encodeURIComponent(key)}`;
  return await fetchGet(url);
}
export async function moveGame(key, tile, y, x){
  const url = `${ENDPOINTS.move}?key=${encodeURIComponent(key)}&tile=${encodeURIComponent(tile)}&y=${y}&x=${x}`;
  return await fetchGet(url);
}
export async function checkGame(key){
  const url = `${ENDPOINTS.check}?key=${encodeURIComponent(key)}`;
  return await fetchGet(url);
}
export async function boardGame(key){
  const url = `${ENDPOINTS.board}?key=${encodeURIComponent(key)}`;
  return await fetchGet(url);
}

/**
 * Tries to create/join a game via the create endpoint with simple retry logic.
 * Returns {ok, text, res}
 */
export async function safeCreate(key, retries = MAX_CREATE_RETRIES) {
  let lastText = '';
  for (let i=0;i<retries;i++){
    try {
      const res = await createGame(key);
      lastText = res.text;
      if (res.ok) return res;
      if (DEBUG) console.warn('[safeCreate] create returned non-ok, retrying...', res.status, res.text);
    } catch (e) {
      if (DEBUG) console.warn('[safeCreate] create error, retrying...', e);
    }
    await wait(CREATE_RETRY_DELAY);
  }
  return { ok:false, text: lastText };
}