// Storage for scores using localStorage
export function getStorageKey(gameKey){ if (!gameKey) return null; return 'tictactoe:scores:' + gameKey; }
export function loadScores(gameKey){
  const sk = getStorageKey(gameKey);
  if (!sk) return { X:0, O:0, draws:0 };
  try { const raw = localStorage.getItem(sk); return raw ? JSON.parse(raw) : { X:0, O:0, draws:0 }; } catch(e){ return { X:0, O:0, draws:0 }; }
}
export function saveScores(gameKey, scores){
  const sk = getStorageKey(gameKey);
  if (!sk) return;
  try { localStorage.setItem(sk, JSON.stringify(scores)); } catch(e){}
}