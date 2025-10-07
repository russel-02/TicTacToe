export const DEBUG = false; // set false for less console noise

export const FINAL_DISPLAY_MS = 2000; //delay on the final display of winner/draw
export const DROP_CONFIRM_MS = 1200; //delay on the confirm drop (exit) action
export const EXIT_ON_PLAYER_LEAVE_IMMEDIATE = true;  // if true, exit immediately when a player leaves; if false, wait for them to rejoin

export const MAX_CREATE_RETRIES = 4; // how many times to retry create/join on failure
export const CREATE_RETRY_DELAY = 250; // delay between create/join retries

export const BASE_SERVER = 'http://localhost:8080/TicTacToe/tictactoeserver';
export const ENDPOINTS = {
  create: `${BASE_SERVER}/createGame`,
  move:   `${BASE_SERVER}/move`,
  reset:  `${BASE_SERVER}/reset`,
  check:  `${BASE_SERVER}/check`,
  board:  `${BASE_SERVER}/board`
};

export const WS_BASE = 'http://localhost:8080/TicTacToeWebService/v1';
export const WS_ENDPOINTS = {
  save:      `${WS_BASE}/save`,
  listgames: `${WS_BASE}/listgames`,
  getgame:   `${WS_BASE}/getgame`
};