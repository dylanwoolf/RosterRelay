/**
 * Main Application Entry Point
 * Initializes the game and sets up event listeners
 */

import { setPlayers, setHardMode, setTestingMode } from './game-state.js';
import { loadPlayerData } from './utils.js';
import {
    displayPlayers,
    displayPlayersWithoutRefresh,
    displayTeams,
    clearDropZones,
    clearAllDropZones,
    initializeModal,
    hideModal
} from './ui-controller.js';
import { checkPlacements, resetStrikes, enableSubmitButton, hideAnswers } from './game-logic.js';
import { setupScrollHandling } from './drag-drop.js';
import { setupClickToPlace, resetPlacement, refreshTrayState } from './click-place.js';

/**
 * Initialize the application
 */
async function initialize() {
    console.log('Initializing Roster Relay...');
    
    // Load player data
    const loadedPlayers = await loadPlayerData();
    setPlayers(loadedPlayers);
    console.log('Players loaded successfully:', loadedPlayers.length, 'players');
    
    // Display initial game state
    displayPlayers(loadedPlayers);
    displayTeams();
    setupScrollHandling();
    setupClickToPlace();
    watchBoard();
    
    // Initialize modal
    initializeModal();
    
    // Setup all event listeners
    setupEventListeners();
}

/**
 * Setup all event listeners
 */
function setupEventListeners() {
    // Hard mode toggle
    document.getElementById('hardModeToggle').addEventListener('change', handleHardModeToggle);
    
    // Testing mode toggle
    document.getElementById('testingModeToggle').addEventListener('change', handleTestingModeToggle);
    
    // Button event listeners
    document.getElementById('newPlayersButton').addEventListener('click', handleNewPlayers);
    document.getElementById('clearButton').addEventListener('click', handleClear);
    document.getElementById('restartButton').addEventListener('click', handleRestart);
    document.getElementById('submitButton').addEventListener('click', handleSubmit);
    
    // Modal button event listeners
    document.getElementById('modalNewPlayersButton').addEventListener('click', handleModalNewPlayers);
    document.getElementById('modalRestartButton').addEventListener('click', handleModalRestart);
}

/**
 * Handle hard mode toggle
 */
function handleHardModeToggle(e) {
    resetPlacement();
    setHardMode(e.target.checked);
    
    // Clear all drop zones
    const dropZones = document.querySelectorAll('.drop-zone');
    dropZones.forEach((zone) => {
        const placedTeams = zone.querySelectorAll('.placed-team');
        placedTeams.forEach(team => {
            team.classList.remove('correct-team', 'incorrect-team', 'misplaced-team');
        });
        while (zone.firstChild) {
            zone.removeChild(zone.firstChild);
        }
        zone.classList.remove('correct', 'incorrect', 'misplaced', 'filled', 'drag-over');
    });
    
    // Redisplay the same players in the new mode
    displayPlayersWithoutRefresh();
}

/**
 * Every team is used once per round, so whenever a team goes on or comes off
 * the board (drag, click, ×, clear, walk, new round), refresh the tray
 */
function watchBoard() {
    const board = document.getElementById('playerContainer');
    new MutationObserver(refreshTrayState).observe(board, { childList: true, subtree: true });
    refreshTrayState();
}

/**
 * Handle testing mode toggle
 */
function handleTestingModeToggle(e) {
    resetPlacement();
    setTestingMode(e.target.checked);
    
    // Clear all drop zones
    const dropZones = document.querySelectorAll('.drop-zone');
    dropZones.forEach((zone) => {
        const placedTeams = zone.querySelectorAll('.placed-team');
        placedTeams.forEach(team => {
            team.classList.remove('correct-team', 'incorrect-team', 'misplaced-team');
        });
        while (zone.firstChild) {
            zone.removeChild(zone.firstChild);
        }
        zone.classList.remove('correct', 'incorrect', 'misplaced', 'filled', 'drag-over');
    });
    
    // Redisplay with testing mode settings
    displayPlayersWithoutRefresh();
}

/**
 * Handle "Get New Players" button
 */
async function handleNewPlayers() {
    resetPlacement();
    resetStrikes();
    enableSubmitButton();
    const loadedPlayers = await loadPlayerData();
    setPlayers(loadedPlayers);
    displayPlayers(loadedPlayers);
}

/**
 * Handle "Clear" button - clears everything except correct answers
 */
function handleClear() {
    hideAnswers();
    clearDropZones();
}

/**
 * Handle "Restart" button - clears board and strikes, keeps same players
 */
function handleRestart() {
    resetPlacement();
    resetStrikes();
    enableSubmitButton();
    clearAllDropZones();
}

/**
 * Handle "Submit" button
 */
function handleSubmit() {
    checkPlacements();
}

/**
 * Handle "Get New Players" button in modal
 */
async function handleModalNewPlayers() {
    hideModal();
    resetPlacement();
    resetStrikes();
    enableSubmitButton();
    const loadedPlayers = await loadPlayerData();
    setPlayers(loadedPlayers);
    displayPlayers(loadedPlayers);
}

/**
 * Handle "Restart" button in modal
 */
function handleModalRestart() {
    hideModal();
    resetPlacement();
    resetStrikes();
    enableSubmitButton();
    clearAllDropZones();
}

// Initialize the application when DOM is ready
document.addEventListener('DOMContentLoaded', initialize);
