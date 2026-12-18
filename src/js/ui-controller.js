/**
 * UI Controller
 * Handles all DOM manipulation and UI updates
 */

import { teams, historicalTeams, findTeam, currentPlayers, hardMode, testingMode, historicalLogos, rowBalls, MAX_BALLS, oneUseTeams } from './game-state.js';
import { setCurrentPlayers, setOneUseTeams } from './game-state.js';
import { buildFullRound } from './round-builder.js';
import { getRandomSubset, clearElement, getTestingPlayers } from './utils.js';
import {
    handleDragStart,
    handleDragEnd,
    handleDragOver,
    handleDragLeave,
    handleDrop,
    handleDropHardMode,
    handlePlacedTeamDragStart,
    handlePlacedTeamDragEnd,
    handleTeamListDragOver,
    handleTeamListDragLeave,
    handleTeamListDrop,
    handleTouchStart,
    handlePlacedTeamTouchStart,
    handleTouchMove,
    handleTouchEnd,
    handleTouchCancel,
    createPlacedTeam
} from './drag-drop.js';

/**
 * Display random players on the game board
 */
export function displayPlayers(players) {
    const container = document.getElementById('playerContainer');
    clearElement(container);
    
    // A full round uses all 30 teams once. Testing mode (or a failed search) falls back to 5 random players.
    const fullRound = testingMode ? null : buildFullRound(players, teams.map(team => team.name));
    if (!fullRound && !testingMode) console.warn('No full 30-team round found; using 5 random players');
    const availablePlayers = testingMode ? getTestingPlayers(players) : players;
    const selectedPlayers = fullRound || getRandomSubset(availablePlayers, 5);
    setOneUseTeams(Boolean(fullRound));
    setCurrentPlayers(selectedPlayers);

    renderPlayerRows(selectedPlayers, container);
    
    // Auto-fill correct answers in testing mode
    if (testingMode) {
        setTimeout(() => autoFillCorrectAnswers(), 100);
    }
}

/**
 * Display players without refreshing (keeps current players)
 */
export function displayPlayersWithoutRefresh() {
    const container = document.getElementById('playerContainer');
    clearElement(container);
    
    renderPlayerRows(currentPlayers, container);
    
    // Auto-fill correct answers in testing mode
    if (testingMode) {
        setTimeout(() => autoFillCorrectAnswers(), 100);
    }
}

/**
 * Render player rows in the container
 */
function renderPlayerRows(playersList, container) {
    playersList.forEach(player => {
        const playerRow = document.createElement('div');
        playerRow.className = 'player-row';
        
        const nameDiv = document.createElement('div');
        nameDiv.className = 'player-name';
        const nameText = document.createElement('span');
        nameText.className = 'player-name-text';
        nameText.textContent = player.name;
        nameDiv.appendChild(nameText);
        const years = careerYears(player);
        if (years) {
            const yearsText = document.createElement('span');
            yearsText.className = 'player-years';
            yearsText.textContent = years;
            yearsText.setAttribute('aria-label', `Played ${years.replace('–', ' to ')}`);
            nameDiv.appendChild(yearsText);
        }
        nameDiv.appendChild(createRowBallLights(rowBalls.get(player.name) || 0));
        
        const dropZonesDiv = document.createElement('div');
        dropZonesDiv.className = 'drop-zone-container';
        dropZonesDiv.dataset.playerName = player.name;
        dropZonesDiv.dataset.teamCount = player.teams.length;
        
        if (hardMode) {
            createHardModeDropZone(dropZonesDiv, player.name);
        } else {
            createNormalModeDropZones(dropZonesDiv, player);
        }
        
        playerRow.appendChild(nameDiv);
        playerRow.appendChild(dropZonesDiv);
        container.appendChild(playerRow);
    });
}

/**
 * A player's seasons as a hint, like "1986–2007" (or "2019" for one season)
 */
function careerYears(player) {
    if (!player.debut || !player.lastSeason) return '';
    return player.debut === player.lastSeason ? String(player.debut) : `${player.debut}–${player.lastSeason}`;
}

/**
 * The row's four ball lights, with the first `lit` turned on
 */
function createRowBallLights(lit) {
    const lights = document.createElement('span');
    lights.className = 'row-balls';
    lights.setAttribute('role', 'img');
    lights.setAttribute('aria-label', `Balls: ${lit} of ${MAX_BALLS}`);
    for (let i = 0; i < MAX_BALLS; i++) {
        const light = document.createElement('span');
        light.className = i < lit ? 'row-ball filled' : 'row-ball';
        lights.appendChild(light);
    }
    return lights;
}

/**
 * Create drop zones for normal mode
 */
function createNormalModeDropZones(container, player) {
    player.teams.forEach((_, index) => {
        const dropZone = document.createElement('div');
        dropZone.className = 'drop-zone';
        dropZone.dataset.playerName = player.name;
        dropZone.tabIndex = 0;
        dropZone.setAttribute('aria-label', `${player.name}, team ${index + 1}`);
        dropZone.addEventListener('dragover', handleDragOver);
        dropZone.addEventListener('dragleave', handleDragLeave);
        dropZone.addEventListener('drop', handleDrop);
        container.appendChild(dropZone);
    });
}

/**
 * Create drop zone for hard mode
 */
function createHardModeDropZone(container, playerName) {
    const dropZone = document.createElement('div');
    dropZone.className = 'drop-zone hard-mode-zone';
    dropZone.dataset.playerName = playerName;
    dropZone.tabIndex = 0;
    dropZone.setAttribute('aria-label', `${playerName}, teams`);
    dropZone.addEventListener('dragover', handleDragOver);
    dropZone.addEventListener('dragleave', handleDragLeave);
    dropZone.addEventListener('drop', handleDropHardMode);
    container.appendChild(dropZone);
}

/**
 * Set up the team tray once: drop/remove listeners, touch listeners, and the first render
 */
export function displayTeams() {
    const teamList = document.getElementById("teamList");
    
    // Setup team list as drop zone for removing teams
    teamList.addEventListener('dragover', handleTeamListDragOver);
    teamList.addEventListener('drop', handleTeamListDrop);
    teamList.addEventListener('dragleave', handleTeamListDragLeave);
    
    // Add touch listeners to document
    document.addEventListener('touchmove', handleTouchMove, { passive: false });
    document.addEventListener('touchend', handleTouchEnd, { passive: false });
    document.addEventListener('touchcancel', handleTouchCancel, { passive: false });

    renderTeamTray();
}

/**
 * Fill the team tray with every team, current and historical.
 * Which ones show is decided by updateTrayVisibility. Placed teams on the board are untouched.
 */
export function renderTeamTray() {
    const teamList = document.getElementById("teamList");
    clearElement(teamList);

    const trayTeams = [
        ...teams.map(team => ({ ...team, era: 'current' })),
        ...historicalTeams.map(team => ({ ...team, era: 'historical' }))
    ];
    trayTeams.forEach(team => {
        const teamDiv = document.createElement('div');
        teamDiv.className = 'team-item';
        teamDiv.draggable = true;
        teamDiv.dataset.teamName = team.name;
        teamDiv.dataset.era = team.era;
        teamDiv.tabIndex = 0;
        teamDiv.setAttribute('role', 'button');
        teamDiv.setAttribute('aria-label', team.name);
        teamDiv.setAttribute('aria-pressed', 'false');

        const teamLogo = document.createElement('img');
        teamLogo.src = team.logo;
        teamLogo.alt = team.name;
        teamLogo.className = 'team-logo';
        teamLogo.draggable = true;

        // Add drag event listeners
        teamDiv.addEventListener('dragstart', handleDragStart);
        teamDiv.addEventListener('dragend', handleDragEnd);
        teamDiv.addEventListener('dragover', handleDragOver);
        
        // Add touch event listeners for mobile
        teamDiv.addEventListener('touchstart', handleTouchStart, { passive: false });
        
        // Propagate dragstart from the image to the parent div
        teamLogo.addEventListener('dragstart', e => {
            e.stopPropagation();
            teamDiv.dispatchEvent(new DragEvent('dragstart', e));
        });

        teamDiv.appendChild(teamLogo);
        teamList.appendChild(teamDiv);
    });

    updateTrayVisibility();
}

/**
 * Show the tray's current or historical teams, or, while filtering,
 * every team (of either era) whose name matches the filter text.
 * In a full round, teams already on the board are taken out of the tray.
 */
export function updateTrayVisibility(filterText = '') {
    const query = normalizeName(filterText);
    const era = historicalLogos ? 'historical' : 'current';
    const onBoard = oneUseTeams ? teamsOnBoard() : new Set();
    document.querySelectorAll('#teamList .team-item').forEach(item => {
        const matches = query
            ? normalizeName(item.dataset.teamName).includes(query)
            : item.dataset.era === era;
        item.hidden = !matches || onBoard.has(item.dataset.teamName);
    });
    updateTeamsLeft(onBoard);
}

function teamsOnBoard() {
    const placed = document.querySelectorAll('#playerContainer .placed-team');
    return new Set([...placed].map(team => team.dataset.teamName));
}

function updateTeamsLeft(onBoard) {
    const counter = document.getElementById('teamsLeft');
    if (!counter) return;
    counter.hidden = !oneUseTeams;
    const left = teams.filter(team => !onBoard.has(team.name)).length;
    counter.textContent = left === 1 ? '1 team left' : `${left} teams left`;
}

// Lowercase, no accents or punctuation, so "st louis" matches "St. Louis Cardinals"
function normalizeName(text) {
    return text.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9 ]/g, '').trim();
}

/**
 * Clear all drop zones except correct answers
 */
export function clearDropZones() {
    const dropZones = document.querySelectorAll('.drop-zone');
    
    dropZones.forEach((zone) => {
        const isCorrect = zone.classList.contains('correct');
        
        if (!isCorrect) {
            const placedTeams = zone.querySelectorAll('.placed-team');
            placedTeams.forEach(team => {
                team.classList.remove('correct-team', 'incorrect-team', 'misplaced-team');
            });
            
            clearElement(zone);
            // Clear all validation and state classes
            zone.classList.remove('correct', 'incorrect', 'misplaced', 'filled', 'drag-over');
            zone.textContent = "";
        }
    });
}

/**
 * Clear all drop zones including correct answers
 */
export function clearAllDropZones() {
    const dropZones = document.querySelectorAll('.drop-zone');
    
    dropZones.forEach((zone) => {
        const placedTeams = zone.querySelectorAll('.placed-team');
        placedTeams.forEach(team => {
            team.classList.remove('correct-team', 'incorrect-team', 'misplaced-team');
        });
        
        clearElement(zone);
        zone.classList.remove('correct', 'incorrect', 'misplaced', 'filled', 'drag-over', 'locked');
        zone.textContent = "";
    });
    document.querySelectorAll('.player-row.walked').forEach(row => row.classList.remove('walked'));
}

// ==================== MODAL FUNCTIONS ====================

const modal = document.getElementById('congratulationsModal');
const closeButton = document.getElementById('closeModal');

/**
 * Show modal with message
 */
export function showModal(message, showButtons = false, shareText = null, subtitle = null) {
    const modalMessage = document.getElementById('modalMessage');
    const modalButtons = document.getElementById('modalButtons');
    
    // Always get share elements
    const shareDisplay = document.getElementById('shareDisplay');
    const shareTextElement = document.getElementById('shareText');
    const copyButton = document.getElementById('copyResultsButton');
    
    // Message, with an optional subtitle underneath
    modalMessage.textContent = message;
    if (subtitle) {
        const subtitleEl = document.createElement('span');
        subtitleEl.className = 'modal-subtitle';
        subtitleEl.textContent = subtitle;
        modalMessage.appendChild(subtitleEl);
    }
    
    // Show share text if provided (for all end-game scenarios)
    if (shareText) {
        shareTextElement.textContent = shareText;
        shareDisplay.style.display = 'block';
        
        // Setup copy button
        copyButton.onclick = () => copyResults(shareText, copyButton);
    } else {
        shareDisplay.style.display = 'none';
    }
    
    if (showButtons) {
        modalButtons.style.display = 'flex';
    } else {
        modalButtons.style.display = 'none';
    }
    
    modal.style.display = 'block';
}

/**
 * Copy results to clipboard
 */
async function copyResults(text, button) {
    try {
        await navigator.clipboard.writeText(text);
        const originalText = button.textContent;
        button.textContent = 'Copied';
        
        setTimeout(() => {
            button.textContent = originalText;
        }, 2000);
    } catch (err) {
        console.error('Failed to copy:', err);
        button.textContent = "Couldn't copy. Select the text instead.";
        setTimeout(() => {
            button.textContent = 'Copy results';
        }, 2000);
    }
}

/**
 * Hide modal
 */
export function hideModal() {
    modal.style.display = 'none';
    
    // Hide share display when closing
    const shareDisplay = document.getElementById('shareDisplay');
    if (shareDisplay) {
        shareDisplay.style.display = 'none';
    }
    
    // After closing, ensure View Results button stays visible if results are ready
    // (This allows users to reopen the modal if they dismissed it)
}

/**
 * Initialize modal event listeners
 */
export function initializeModal() {
    closeButton.addEventListener('click', hideModal);
    
    window.addEventListener('click', (event) => {
        if (event.target === modal) {
            hideModal();
        }
    });
}

/**
 * Auto-fill all drop zones with correct answers (testing mode only)
 */
function autoFillCorrectAnswers() {
    currentPlayers.forEach(player => {
        const dropZones = document.querySelectorAll(`.drop-zone[data-player-name="${player.name}"]`);
        
        if (hardMode) {
            // Hard mode: fill the single drop zone with all teams
            const hardModeZone = dropZones[0];
            if (hardModeZone && hardModeZone.classList.contains('hard-mode-zone')) {
                player.teams.forEach(teamName => {
                    const team = findTeam(teamName);
                    if (team) {
                        createPlacedTeam(hardModeZone, team.name, team.logo);
                    }
                });
                hardModeZone.classList.add('filled');
            }
        } else {
            // Normal mode: fill each drop zone with correct team
            dropZones.forEach((dropZone, index) => {
                if (index < player.teams.length) {
                    const teamName = player.teams[index];
                    const team = findTeam(teamName);
                    if (team) {
                        createPlacedTeam(dropZone, team.name, team.logo);
                        dropZone.classList.add('filled');
                    }
                }
            });
        }
    });
}
