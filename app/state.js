import * as utils from "../js/utils.js";

export function createInitialState() {
  return {
    gameKey: null,
    myTile: null,
    isSpectator: false,
    started: false,
    gameOver: null,
    board: utils.emptyBoard(),
    pollInterval: null,
    pollMs: 900,
    scores: { X: 0, O: 0, draws: 0 },
    playersPresent: 0,
    prevPlayers: 0,
    playersLastDropTime: null,
    playerId: null,
  };
}

export function createHistoryState() {
  return {
    selectedGameId: null,
    selectedMoves: [],
    gameIds: [],
    selectedIdx: -1,
  };
}
