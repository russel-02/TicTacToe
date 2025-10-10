export function getDomRefs() {
  const $ = (id) => document.getElementById(id);
  return {
    // inputs/buttons
    gameKeyInput: $("gameKey"),
    playerNameInput: $("playerName"),
    copyKeyBtn: $("copyKey"),
    createBtn: $("createBtn"),
    joinBtn: $("joinBtn"),
    exitBtn: $("exitBtn"),
    historyBtn: $("historyBtn"),
    // info areas
    yourRoleEl: $("yourRole"),
    turnInfoEl: $("turnInfo"),
    playersInfoEl: $("playersInfo"),
    boardEl: $("board"),
    scoresEl: $("scores"),
    yourKeyEl: $("yourKey"),
    yourNameEl: $("yourName"),
    // history
    historyBackBtn: $("historyBackBtn"),
    historyTbody: $("historyTbody"),
    historyAreaEl: $("historyArea"),
    movesTbody: $("movesTbody"),
    movesWrap: $("movesScrollWrap"),
    // replay
    replayAreaEl: $("replayArea"),
    replayBoardEl: $("replayBoard"),
    playReplayBtn: $("playReplayBtn"),
    replayBackBtn: $("replayBackBtn"),
    // root
    appRoot: document.querySelector(".app"),
  };
}
