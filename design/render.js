// adjust path if you put tic-tac-toe-ui.js somewhere else
import { TicTacToeComponent } from './initialize.js';

const ui = new TicTacToeComponent();
// Render into the existing .app container. Use { replace: true } if you want to clear existing contents first.
ui.render('.apptictactoe', { replace: true });

// optional: notify other scripts that the UI is mounted
window.dispatchEvent(new CustomEvent('tic-ui-mounted'));