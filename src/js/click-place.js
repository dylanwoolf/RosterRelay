/**
 * Click to Place
 * An alternative to drag and drop: click a team in the tray to select it,
 * then click a slot to put it there.
 */

import { createPlacedTeam } from './drag-drop.js';

const DEFAULT_HINT = 'Drag a team onto a slot, or click a team and then a slot. To remove one, click its × or drag it back here.';

// The selected team: { name, logo }, or null
let selectedTeam = null;

/**
 * Wire up click-to-place. Uses delegation so re-rendered trays and boards keep working.
 */
export function setupClickToPlace() {
    const teamList = document.getElementById('teamList');
    const board = document.getElementById('playerContainer');

    teamList.addEventListener('click', handleTrayClick);
    board.addEventListener('click', handleBoardClick);
    teamList.addEventListener('keydown', event => activateOnKey(event, handleTrayClick));
    board.addEventListener('keydown', event => activateOnKey(event, handleBoardClick));

    // Esc cancels
    document.addEventListener('keydown', event => {
        if (event.key === 'Escape') clearSelection();
    });

    // Clicking anywhere else cancels (switching trays keeps the selection)
    document.addEventListener('click', event => {
        if (!event.target.closest('.team-item, .drop-zone, .tray-header')) {
            clearSelection();
        }
    });

    // Starting a drag cancels, so the two ways of placing never mix
    document.addEventListener('dragstart', clearSelection);

    setHint(DEFAULT_HINT);
}

/**
 * Whether a team is selected and waiting to be placed
 */
export function hasSelection() {
    return selectedTeam !== null;
}

/**
 * Deselect the team, if any
 */
export function clearSelection() {
    if (!selectedTeam) return;
    selectedTeam = null;
    document.body.classList.remove('placing');
    document.documentElement.style.removeProperty('--selected-logo');
    refreshSelectionHighlight();
    setHint(DEFAULT_HINT);
}

/**
 * Re-apply the highlight after the tray is re-rendered
 */
export function refreshSelectionHighlight() {
    document.querySelectorAll('#teamList .team-item').forEach(item => {
        const isSelected = Boolean(selectedTeam) && item.dataset.teamName === selectedTeam.name;
        item.classList.toggle('selected', isSelected);
        item.setAttribute('aria-pressed', String(isSelected));
    });
}

function selectTeam(team) {
    selectedTeam = team;
    document.body.classList.add('placing');
    document.documentElement.style.setProperty('--selected-logo', `url("${team.logo}")`);
    refreshSelectionHighlight();
    const cancelTip = window.matchMedia('(pointer: fine)').matches ? ' Press Esc to cancel.' : '';
    setHint(`Choose a slot for the ${team.name}.${cancelTip}`);
}

function handleTrayClick(event) {
    const item = event.target.closest('.team-item');
    if (!item) return;

    const img = item.querySelector('img');
    const team = { name: img.alt, logo: img.src };

    if (selectedTeam && selectedTeam.name === team.name) {
        clearSelection();
    } else {
        selectTeam(team);
    }
}

function handleBoardClick(event) {
    if (!selectedTeam) return;

    const zone = event.target.closest('.drop-zone');
    if (!zone || zone.classList.contains('locked')) return;

    if (zone.classList.contains('hard-mode-zone')) {
        // Hard mode: add to the end of the player's lane
        createPlacedTeam(zone, selectedTeam.name, selectedTeam.logo);
    } else {
        // Normal mode: replace whatever is in the slot
        zone.replaceChildren();
        createPlacedTeam(zone, selectedTeam.name, selectedTeam.logo);
    }
    zone.classList.remove('correct', 'incorrect', 'misplaced', 'drag-over');
    zone.classList.add('filled');

    clearSelection();
}

function activateOnKey(event, handler) {
    if (event.key !== 'Enter' && event.key !== ' ') return;
    // Real buttons (like the remove x) handle their own keys
    if (event.target.closest('button')) return;
    if (!event.target.closest('.team-item, .drop-zone')) return;
    event.preventDefault();
    handler(event);
}

function setHint(text) {
    const hint = document.querySelector('.tray-hint');
    if (hint) hint.textContent = text;
}
