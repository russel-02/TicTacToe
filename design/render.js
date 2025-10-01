
import { TicTacToeComponent } from './initialize.js';

const ui = new TicTacToeComponent();
// Render into the existing .app container.
ui.render('.apptictactoe', { replace: true });

// optional: notify other scripts that the UI is mounted
window.dispatchEvent(new CustomEvent('tic-ui-mounted'));