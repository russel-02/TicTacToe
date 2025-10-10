import { createInitialState, createHistoryState } from "./state.js";
import { getDomRefs } from "./domRefs.js";
import { bindUnloadHandlers } from "./unload.js";
import { updateUI, showMenuView } from "./ui.js";

import { SessionController } from "./controllers/SessionController.js";
import { ReplayController } from "./controllers/ReplayController.js";
import { HistoryController } from "./controllers/HistoryController.js";

(function bootstrap() {
  const state = createInitialState();
  const historyState = createHistoryState();
  const refs = getDomRefs();

  // Controllers
  const session = new SessionController(state, refs);
  const replay = new ReplayController(historyState, refs);
  const history = new HistoryController(state, historyState, refs, replay);

  // Wire buttons that belong to history/replay (kept near bootstrap for clarity)
  refs.historyBtn.addEventListener("click", () => history.openHistory());
  refs.historyBackBtn.addEventListener("click", () =>
    showMenuView(refs.appRoot)
  );

  refs.playReplayBtn.addEventListener("click", () => replay.start());
  refs.replayBackBtn.addEventListener("click", () => replay.stop(false, true));

  // Unload handling
  bindUnloadHandlers(state, () => session.resetLocalState());

  // Initial UI
  updateUI(state, refs);
})();
