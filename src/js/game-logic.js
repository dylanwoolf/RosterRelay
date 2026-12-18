/**
 * Game Logic
 * Core game rules, validation, and scoring logic
 *
 * Each row (player) is judged on its own when the board is submitted:
 * - A row with a team the player never played for is wrong. If any row is wrong,
 *   the submission is a strike (one per submission). Third strike ends the round.
 * - A row whose placed teams are all right, but in the wrong order (or, in hard
 *   mode, the wrong number), gets a ball. Several rows can get a ball at once,
 *   including on a submission that is also a strike.
 * - A row's fourth ball is a walk: its teams are revealed and locked.
 * - Foul: the board is identical to one already submitted this round. No penalty.
 * - A strike takes the wrong teams off the board. Putting one of them back in
 *   that player's row is an "already guessed": it's taken off again with no
 *   strike, and the rest of the submission is judged as usual.
 */

import { findTeam } from './game-state.js';
import { currentPlayers, strikes, MAX_STRIKES, MAX_BALLS, hardMode, gameWon, resultsReady, submittedBoards, walkedPlayers } from './game-state.js';
import { setStrikes, setGameWon, setResultsReady, addSubmittedBoard, resetSubmittedBoards, addRowBall, addWalkedPlayer, resetRowBalls } from './game-state.js';
import { addWrongGuess, isWrongGuess, resetWrongGuesses } from './game-state.js';
import { showModal } from './ui-controller.js';
import { createPlacedTeam, removePlacedTeam } from './drag-drop.js';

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

    // Teams a strike already ruled out for a player come straight back off, with no strike
    const repeats = takeOffRepeatGuesses();

    const signature = getBoardSignature();
    const result = hardMode ? gradeHardMode() : gradeNormalMode();

    // Nothing (else) on the board: nothing to call
    if (!result.anyPlaced) {
        if (repeats.length > 0) notifyRepeats(repeats);
        return;
    }

    // Same board as an earlier submission: foul, no penalty
    if (submittedBoards.has(signature)) {
        if (repeats.length > 0) notifyRepeats(repeats);
        else showNotification('Foul ball!', 'You already submitted this board');
        return;
    }
    addSubmittedBoard(signature);
    if (repeats.length > 0) notifyRepeats(repeats);

    if (result.allCorrect && result.allFilled) {
        winGame();
        return;
    }

    // Balls: every row that is only out of order gets one
    const walkers = currentPlayers
        .filter(isRowOutOfOrder)
        .filter(player => giveRowBall(player) >= MAX_BALLS);

    // Strike: any row with a wrong team
    if (result.hasIncorrect) {
        const misses = recordWrongGuesses();
        addStrike();
        if (strikes >= MAX_STRIKES) return; // struck out: no walks after the round ends; wrong teams stay to show the answers
        // Let the red show for a moment, then take the wrong teams off
        later(() => takeOffWrongTeams(misses), 700);
    }

    if (walkers.length > 0) {
        // Let the fourth light come on before the walk fills the row
        later(() => takeWalks(walkers), 450);
    }
}

/**
 * Every placed team that isn't in its player's career, as { player, team, element }
 */
function findWrongPlacements() {
    const wrong = [];
    currentPlayers.forEach(player => {
        getPlayerDropZones(player).forEach(zone => {
            zone.querySelectorAll('.placed-team').forEach(element => {
                const team = element.dataset.teamName;
                if (!player.teams.includes(team)) wrong.push({ player, team, element });
            });
        });
    });
    return wrong;
}

/**
 * Remember this submission's wrong teams, so putting one back isn't another strike
 */
function recordWrongGuesses() {
    const misses = findWrongPlacements();
    misses.forEach(({ player, team }) => addWrongGuess(player.name, team));
    return misses;
}

/**
 * Take a strike's wrong teams off the board. Their slots stay red until something new goes in.
 */
function takeOffWrongTeams(misses) {
    misses.forEach(({ element }) => {
        const zone = element.closest('.drop-zone');
        if (!zone || zone.classList.contains('locked')) return;
        element.remove();
        if (!zone.querySelector('.placed-team')) zone.classList.remove('filled');
    });
    // The board as it is now came from a judged submission, so resubmitting it is a foul
    addSubmittedBoard(getBoardSignature());
}

/**
 * Take off teams a strike already ruled out for that player. Returns what was taken off.
 */
function takeOffRepeatGuesses() {
    const repeats = findWrongPlacements().filter(({ player, team }) => isWrongGuess(player.name, team));
    repeats.forEach(({ element }) => removePlacedTeam(element));
    return repeats;
}

function notifyRepeats(repeats) {
    const [{ player, team }] = repeats;
    const detail = repeats.length === 1
        ? `You already ruled out the ${team} for ${player.name}. No strike.`
        : `${repeats.length} teams you already ruled out were taken off. No strike.`;
    showNotification('Already guessed', detail);
}

/**
 * View the results modal (can be called multiple times)
 */
export function viewResults() {
    const walks = walkedPlayers.size;
    let message;
    let subtitle = null;

    if (gameWon) {
        message = walks > 0 ? "Board complete!" : "Congratulations! All answers are correct!";
        subtitle = strikes === 0 && walks === 0 ? 'Perfect score! 🏆' : `Solved with ${describeCount()}`;
    } else if (strikes >= MAX_STRIKES) {
        message = "Strike 3! Game Over!";
    } else {
        message = "Game Over!";
    }

    showModal(message, true, generateShareableResults(), subtitle);
}

/**
 * "1 strike and 2 walks", "no strikes and 1 walk", ...
 */
function describeCount() {
    const plural = (n, word) => `${n === 0 ? 'no' : n} ${word}${n === 1 ? '' : 's'}`;
    return `${plural(strikes, 'strike')} and ${plural(walkedPlayers.size, 'walk')}`;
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
 * A row earns a ball when it has a team in the wrong spot and no team the player never played for
 */
function isRowOutOfOrder(player) {
    const zones = getPlayerDropZones(player);
    return zones.some(zone => zone.classList.contains('misplaced')) &&
        !zones.some(zone => zone.classList.contains('incorrect'));
}

/**
 * Mark the round as won and show results
 */
function winGame() {
    if (gameWon) return;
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
 * Give a row one ball and light it. Returns the row's new ball count.
 */
function giveRowBall(player) {
    const count = Math.min(addRowBall(player.name), MAX_BALLS);
    const row = getPlayerDropZones(player)[0]?.closest('.player-row');
    const lights = row ? row.querySelectorAll('.row-ball') : [];
    if (lights[count - 1]) lights[count - 1].classList.add('filled');
    row?.querySelector('.row-balls')?.setAttribute('aria-label', `Balls: ${count} of ${MAX_BALLS}`);
    return count;
}

/**
 * Walk: reveal and lock each row that reached four balls, then keep playing
 */
function takeWalks(players) {
    const toReveal = players.filter(player => !isPlayerSolved(player));
    if (toReveal.length === 0) return;

    toReveal.forEach(player => {
        revealPlayer(player);
        addWalkedPlayer(player.name);
    });
    const names = toReveal.map(player => player.name);
    const detail = names.length === 1 ? `${names[0]} revealed` : `${names.slice(0, -1).join(', ')} and ${names.at(-1)} revealed`;
    showNotification('Walk!', detail);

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
 * Clear every row's balls and walks, and turn off the lights
 */
function resetBalls() {
    resetRowBalls();
    document.querySelectorAll('.row-ball').forEach(light => light.classList.remove('filled'));
    document.querySelectorAll('.row-balls').forEach(lights => lights.setAttribute('aria-label', `Balls: 0 of ${MAX_BALLS}`));
}

/**
 * End the game when the player strikes out
 */
export function endGame() {
    setResultsReady(true); // Enable view results
    updateSubmitButton(); // Change button to "View results"
    showAnswers(); // Name the right team under every slot that isn't green
    viewResults(); // Automatically show results modal
}

/**
 * After a strikeout, write the right team's abbreviation (NYY, NYM, ...) under
 * each slot that isn't correct. In hard mode, write the whole career under the lane.
 * CSS shows it from the zone's data-answer attribute, so the board itself is untouched.
 */
function showAnswers() {
    const abbr = name => findTeam(name)?.abbr || name;
    currentPlayers.forEach(player => {
        const zones = getPlayerDropZones(player);
        let shown = false;
        if (hardMode) {
            const [zone] = zones;
            if (zone && !zone.classList.contains('correct')) {
                zone.dataset.answer = player.teams.map(abbr).join(' › ');
                zone.setAttribute('aria-description', `Answer: ${player.teams.join(', ')}`);
                shown = true;
            }
        } else {
            zones.forEach((zone, index) => {
                if (zone.classList.contains('correct')) return;
                zone.dataset.answer = abbr(player.teams[index]);
                zone.setAttribute('aria-description', `Answer: ${player.teams[index]}`);
                shown = true;
            });
        }
        zones[0]?.closest('.player-row')?.classList.toggle('answers-shown', shown);
    });
}

/**
 * Take the strikeout answers off the board (restart, clear, new players)
 */
export function hideAnswers() {
    document.querySelectorAll('.drop-zone[data-answer]').forEach(zone => {
        delete zone.dataset.answer;
        zone.removeAttribute('aria-description');
    });
    document.querySelectorAll('.player-row.answers-shown').forEach(row => row.classList.remove('answers-shown'));
}

/**
 * Reset the count and round state to zero
 */
export function resetStrikes() {
    const strikeDots = document.querySelectorAll('.strike-dot');

    pendingTimers.forEach(clearTimeout);
    pendingTimers = [];
    hideAnswers();
    resetWrongGuesses();
    setStrikes(0);
    resetBalls();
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
 * Shareable results: strikes, then one icon per player in board order
 * (✅ solved, 🚶 revealed by a walk, ⬜ not solved)
 */
function generateShareableResults() {
    const mode = hardMode ? " (Hard Mode)" : "";
    const strikeLine = strikes > 0 ? '⚾'.repeat(strikes) : 'none';
    const players = currentPlayers.map(player => {
        if (walkedPlayers.has(player.name)) return '🚶';
        return isPlayerSolved(player) ? '✅' : '⬜';
    }).join(' ');

    return `Roster Relay${mode}\nStrikes: ${strikeLine}\n${players}`;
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
