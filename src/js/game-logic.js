/**
 * Game Logic
 * Core game rules, validation, and scoring logic
 *
 * Count rules for each submission:
 * - Strike: at least one placed team the player never played for.
 * - Ball: every placed team is one the player played for, but the order
 *   (or, in hard mode, the number of teams) is wrong.
 * - Foul: the board is identical to one already submitted this round. No penalty.
 * - Fourth ball is a walk: the player whose order caused that ball is revealed
 *   and locked, balls reset to zero, and the round continues.
 * - Third strike ends the round.
 */

import { findTeam } from './game-state.js';
import { currentPlayers, strikes, balls, MAX_STRIKES, MAX_BALLS, hardMode, attemptHistory, gameWon, resultsReady, submittedBoards } from './game-state.js';
import { setStrikes, setBalls, addAttempt, resetAttemptHistory, setGameWon, setResultsReady, addSubmittedBoard, resetSubmittedBoards } from './game-state.js';
import { showModal } from './ui-controller.js';
import { createPlacedTeam } from './drag-drop.js';

const RESULT_CLASSES = ['correct', 'incorrect', 'misplaced'];
const TEAM_RESULT_CLASSES = ['correct-team', 'incorrect-team', 'misplaced-team'];

// Pending walk/win timers, cancelled if the round is reset
let pendingTimers = [];

function later(fn, ms) {
    pendingTimers.push(setTimeout(fn, ms));
}

/**
 * Check all player team placements and apply the count
 */
export function checkPlacements() {
    // If results are ready, show the modal again
    if (resultsReady) {
        viewResults();
        return;
    }

    // Don't allow checking if game is already won
    if (gameWon) {
        return;
    }

    const signature = getBoardSignature();
    const result = hardMode ? gradeHardMode() : gradeNormalMode();

    // Nothing on the board: nothing to call
    if (!result.anyPlaced) {
        return;
    }

    // Same board as an earlier submission: foul, no penalty
    if (submittedBoards.has(signature)) {
        showNotification('Foul ball!', 'You already submitted this board');
        return;
    }
    addSubmittedBoard(signature);

    if (result.allCorrect && result.allFilled) {
        winGame();
    } else if (result.hasIncorrect) {
        addAttempt('strike');
        addStrike();
    } else if (result.hasMisplaced) {
        addAttempt('ball');
        // Capture now: the board may change before the walk runs
        addBall(currentPlayers.filter(hasMisplacedTeam));
    }
}

/**
 * View the results modal (can be called multiple times)
 */
export function viewResults() {
    const shareText = attemptHistory.length > 0 ? generateShareableResults() : null;
    let message;

    if (gameWon) {
        message = "Congratulations! All answers are correct!";
    } else if (strikes >= MAX_STRIKES) {
        message = "Strike 3! Game Over!";
    } else {
        message = "Game Over!";
    }

    showModal(message, true, shareText);
}

/**
 * Get the drop zones belonging to a player, in order
 */
function getPlayerDropZones(player) {
    return Array.from(document.querySelectorAll('.drop-zone')).filter(
        zone => zone.dataset.playerName === player.name
    );
}

/**
 * Team names placed in a drop zone, in order
 */
function getPlacedNames(zone) {
    return Array.from(zone.querySelectorAll('.placed-team')).map(team => team.dataset.teamName);
}

/**
 * A string that identifies the current board, used to detect repeat submissions
 */
function getBoardSignature() {
    const board = currentPlayers.map(player =>
        getPlayerDropZones(player).map(zone => getPlacedNames(zone))
    );
    return JSON.stringify({ hardMode, board });
}

/**
 * Grade the board in normal mode: each slot is checked on its own
 */
function gradeNormalMode() {
    const result = { allCorrect: true, allFilled: true, hasIncorrect: false, hasMisplaced: false, anyPlaced: false };

    currentPlayers.forEach(player => {
        getPlayerDropZones(player).forEach((zone, index) => {
            zone.classList.remove(...RESULT_CLASSES);
            const [placed] = getPlacedNames(zone);

            if (!placed) {
                result.allFilled = false;
                result.allCorrect = false;
                return;
            }
            result.anyPlaced = true;

            if (placed === player.teams[index]) {
                zone.classList.add('correct');
            } else if (player.teams.includes(placed)) {
                zone.classList.add('misplaced');
                result.allCorrect = false;
                result.hasMisplaced = true;
            } else {
                zone.classList.add('incorrect');
                result.allCorrect = false;
                result.hasIncorrect = true;
            }
        });
    });

    return result;
}

/**
 * Grade the board in hard mode: each player's whole lane is checked,
 * and each placed team is marked so the player can see which ones are off
 */
function gradeHardMode() {
    const result = { allCorrect: true, allFilled: true, hasIncorrect: false, hasMisplaced: false, anyPlaced: false };

    currentPlayers.forEach(player => {
        const [zone] = getPlayerDropZones(player);
        if (!zone) return;

        zone.classList.remove(...RESULT_CLASSES);
        const placedTeams = Array.from(zone.querySelectorAll('.placed-team'));
        const placedNames = placedTeams.map(team => team.dataset.teamName);

        if (placedNames.length === 0) {
            result.allFilled = false;
            result.allCorrect = false;
            return;
        }
        result.anyPlaced = true;

        placedTeams.forEach((team, index) => {
            team.classList.remove(...TEAM_RESULT_CLASSES);
            const name = placedNames[index];
            if (!player.teams.includes(name)) {
                team.classList.add('incorrect-team');
            } else if (name === player.teams[index]) {
                team.classList.add('correct-team');
            } else {
                team.classList.add('misplaced-team');
            }
        });

        const isExact = placedNames.length === player.teams.length &&
            placedNames.every((name, index) => name === player.teams[index]);
        const hasWrongTeam = placedNames.some(name => !player.teams.includes(name));

        if (isExact) {
            zone.classList.add('correct');
        } else if (hasWrongTeam) {
            zone.classList.add('incorrect');
            result.allCorrect = false;
            result.hasIncorrect = true;
        } else {
            // Every team is right; only the order or the count is off
            zone.classList.add('misplaced');
            result.allCorrect = false;
            result.hasMisplaced = true;
        }
    });

    return result;
}

/**
 * A player is solved when every one of their zones is graded correct
 */
function isPlayerSolved(player) {
    const zones = getPlayerDropZones(player);
    return zones.length > 0 && zones.every(zone => zone.classList.contains('correct'));
}

/**
 * A player caused a ball when any of their placed teams is in the wrong spot
 */
function hasMisplacedTeam(player) {
    return getPlayerDropZones(player).some(zone => zone.classList.contains('misplaced'));
}

/**
 * Mark the round as won and show results
 */
function winGame() {
    if (gameWon) return;
    addAttempt('success');
    setGameWon(true);
    setResultsReady(true);
    updateSubmitButton();
    viewResults();
}

/**
 * Add a strike and update the UI
 */
export function addStrike() {
    const strikeDots = document.querySelectorAll('.strike-dot');

    if (strikes < MAX_STRIKES) {
        strikeDots[strikes].classList.remove('empty');
        strikeDots[strikes].classList.add('filled');
        setStrikes(strikes + 1);
    }

    if (strikes >= MAX_STRIKES) {
        endGame();
    }
}

/**
 * Add a ball and update the UI. The fourth ball is a walk.
 */
export function addBall(culprits = []) {
    const ballDots = document.querySelectorAll('.ball-dot');

    if (balls < MAX_BALLS) {
        ballDots[balls].classList.remove('empty');
        ballDots[balls].classList.add('filled');
        setBalls(balls + 1);
    }

    if (balls >= MAX_BALLS) {
        // Let the fourth bulb light up before the walk resets the count
        later(() => takeWalk(culprits), 450);
    }
}

/**
 * Walk: reveal and lock the player who caused the fourth ball, reset balls, keep playing.
 * If several players caused it, one of them is picked at random.
 */
function takeWalk(culprits) {
    addAttempt('walk');
    resetBalls();

    const unsolved = currentPlayers.filter(player => !isPlayerSolved(player));
    const unsolvedCulprits = culprits.filter(player => unsolved.includes(player));
    const pool = unsolvedCulprits.length > 0 ? unsolvedCulprits : unsolved;
    if (pool.length === 0) return;

    const player = pool[Math.floor(Math.random() * pool.length)];
    revealPlayer(player);
    showNotification('Walk!', `${player.name} revealed`);

    if (currentPlayers.every(isPlayerSolved)) {
        later(winGame, 1200);
    }
}

/**
 * Fill a player's zones with their real career, mark it correct, and lock it
 */
function revealPlayer(player) {
    const zones = getPlayerDropZones(player);

    const placeTeam = (zone, teamName) => {
        const team = findTeam(teamName);
        if (!team) return;
        const placed = createPlacedTeam(zone, team.name, team.logo);
        placed.draggable = false;
        if (hardMode) placed.classList.add('correct-team');
    };

    if (hardMode) {
        const [zone] = zones;
        if (!zone) return;
        zone.replaceChildren();
        player.teams.forEach(teamName => placeTeam(zone, teamName));
    } else {
        zones.forEach((zone, index) => {
            zone.replaceChildren();
            placeTeam(zone, player.teams[index]);
        });
    }

    zones.forEach(zone => {
        zone.classList.remove('incorrect', 'misplaced');
        zone.classList.add('filled', 'correct', 'locked');
    });
    zones[0]?.closest('.player-row')?.classList.add('walked');
}

/**
 * Empty the ball bulbs
 */
function resetBalls() {
    setBalls(0);
    document.querySelectorAll('.ball-dot').forEach(dot => {
        dot.classList.remove('filled');
        dot.classList.add('empty');
    });
}

/**
 * End the game when the player strikes out
 */
export function endGame() {
    setResultsReady(true); // Enable view results
    updateSubmitButton(); // Change button to "View results"
    viewResults(); // Automatically show results modal
}

/**
 * Reset the count and round state to zero
 */
export function resetStrikes() {
    const strikeDots = document.querySelectorAll('.strike-dot');

    pendingTimers.forEach(clearTimeout);
    pendingTimers = [];
    setStrikes(0);
    resetBalls();
    resetAttemptHistory();
    resetSubmittedBoards();
    setGameWon(false);
    setResultsReady(false);

    strikeDots.forEach(dot => {
        dot.classList.remove('filled');
        dot.classList.add('empty');
    });

    updateSubmitButton(); // Reset button to "Submit"
}

/**
 * Enable the submit button
 */
export function enableSubmitButton() {
    const submitButton = document.querySelector('#submitButton');
    submitButton.disabled = false;
    updateSubmitButton(); // Reset button text
}

/**
 * Update submit button text based on game state
 */
function updateSubmitButton() {
    const submitButton = document.querySelector('#submitButton');
    if (resultsReady) {
        submitButton.textContent = 'View results';
        submitButton.classList.add('view-results');
    } else {
        submitButton.textContent = 'Submit';
        submitButton.classList.remove('view-results');
    }
}

/**
 * Generate shareable results in Wordle-style format
 */
function generateShareableResults() {
    const mode = hardMode ? " (Hard Mode)" : "";
    const icons = { success: '✅', strike: '⚾', ball: '🟡', walk: '🚶' };

    // Build the result string with ball-strike count (baseball style)
    let result = `Roster Relay${mode} (${balls}-${strikes})\n\n`;
    attemptHistory.forEach(attemptType => {
        result += icons[attemptType] || '';
    });

    return result;
}

/**
 * Flash a call (foul, walk) in the middle of the screen
 */
function showNotification(title, detail = '') {
    const notification = document.getElementById('foulBallNotification');

    notification.replaceChildren(document.createTextNode(title));
    if (detail) {
        const detailEl = document.createElement('span');
        detailEl.className = 'notification-detail';
        detailEl.textContent = detail;
        notification.appendChild(detailEl);
    }

    // Restart the animation
    notification.classList.remove('show');
    void notification.offsetWidth;
    notification.classList.add('show');

    clearTimeout(showNotification.timer);
    showNotification.timer = setTimeout(() => {
        notification.classList.remove('show');
    }, 2000);
}
