import * as storage from "../../js/storage.js";

export class ScoreService {
  load(gameKey) {
    if (!gameKey) return { X: 0, O: 0, draws: 0 };
    return storage.loadScores(gameKey) || { X: 0, O: 0, draws: 0 };
  }

  save(gameKey, scores) {
    if (!gameKey) return;
    storage.saveScores(gameKey, scores);
  }

  update(gameKey, result) {
    if (!gameKey) return { X: 0, O: 0, draws: 0 };
    const scores = this.load(gameKey);
    if (result === "draw") scores.draws = (scores.draws || 0) + 1;
    if (result === "X" || result === "O") {
      scores[result] = (scores[result] || 0) + 1;
    }
    this.save(gameKey, scores);
    return scores;
  }
}
