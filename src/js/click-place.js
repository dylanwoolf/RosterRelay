/**
 * Click and Tap to Place
 *
 * Desktop (and anything wider than a phone): click a team in the tray to select it,
 * then click a slot to put it there. Drag and drop still works alongside.
 *
 * Phones: tap a slot first. The tray slides up as a picker sheet; tap a team
 * (or type to filter) to fill the slot, and the picker moves on to the next empty slot.
 */

import { createPlacedTeam, removePlacedTeam } from './drag-drop.js';
import { updateTrayVisibility } from './ui-controller.js';

const DEFAULT_HINT = 'Drag a team onto a slot, or click a team and then a slot. To remove one, click its × or drag it back here.';
const phoneLayout = window.matchMedia('(max-width: 600px)');

// Desktop: the selected tray team, { name, logo }, or null
let selectedTeam = null;
// Phones: the slot the picker is filling, or null
let activeZone = null;

/**
 * Wire up click/tap placement. Uses delegation so re-rendered trays and boards keep working.
 */
export function setupClickToPlace() {
    const teamList = document.getElementById('teamList');
    const board = document.getElementById('playerContainer');
    const filter = document.getElementById('teamFilter');

    teamList.addEventListener('click', handleTrayClick);
    board.addEventListener('click', handleBoardClick);
    teamList.addEventListener('keydown', event => activateOnKey(event, handleTrayClick));
    board.addEventListener('keydown', event => activateOnKey(event, handleBoardClick));

    document.getElementById('sheetClose').addEventListener('click', closePicker);
    document.getElementById('sheetRemove').addEventListener('click', removeFromActiveZone);

    filter.addEventListener('input', refreshTrayState);
    filter.addEventListener('keydown', event => {
        if (event.key !== 'Enter') return;
        event.preventDefault();
        const firstMatch = document.querySelector('#teamList .team-item:not([hidden])');
        if (firstMatch) handleTrayClick({ target: firstMatch });
    });

    // Esc cancels
    document.addEventListener('keydown', event => {
        if (event.key === 'Escape') resetPlacement();
    });

    // Clicking anywhere else cancels (the tray's own controls keep things open)
    document.addEventListener('click', event => {
        if (event.target.closest('.tray, .drop-zone')) return;
        resetPlacement();
    });

    // Starting a mouse drag cancels a desktop selection, so the two ways of placing never mix
    document.addEventListener('dragstart', clearSelection);

    // Rotating or resizing past the phone breakpoint switches modes cleanly
    phoneLayout.addEventListener('change', resetPlacement);
    window.addEventListener('resize', syncSheetSpace);

    setHint(DEFAULT_HINT);
}

/**
 * Cancel any selection and close the picker (new players, restart, Esc, clicking away)
 */
export function resetPlacement() {
    clearSelection();
    closePicker();
}

/**
 * Deselect the desktop selection, if any
 */
export function clearSelection() {
    if (!selectedTeam) return;
    selectedTeam = null;
    document.body.classList.remove('placing');
    document.documentElement.style.removeProperty('--selected-logo');
    refreshTrayState();
    setHint(DEFAULT_HINT);
}

/**
 * Re-apply the filter and the selected highlight, e.g. after the tray is re-rendered
 */
export function refreshTrayState() {
    updateTrayVisibility(document.getElementById('teamFilter').value);
    document.querySelectorAll('#teamList .team-item').forEach(item => {
        const isSelected = Boolean(selectedTeam) && item.dataset.teamName === selectedTeam.name;
        item.classList.toggle('selected', isSelected);
        item.setAttribute('aria-pressed', String(isSelected));
    });
}

// ==================== TRAY AND BOARD CLICKS ====================

function handleTrayClick(event) {
    const item = event.target.closest('.team-item');
    if (!item) return;

    const img = item.querySelector('img');
    const team = { name: img.alt, logo: img.src };

    if (activeZone) {
        pickTeam(team);
    } else if (selectedTeam && selectedTeam.name === team.name) {
        clearSelection();
    } else {
        selectTeam(team);
    }
}

function handleBoardClick(event) {
    const zone = event.target.closest('.drop-zone');

    if (phoneLayout.matches) {
        if (zone && canPickFor(zone)) openPicker(zone);
        return;
    }

    if (!selectedTeam || !zone || zone.classList.contains('locked')) return;
    placeTeamInZone(zone, selectedTeam);
    clearSelection();
}

/**
 * Put a team in a zone: replaces the slot's team in normal mode, adds to the lane in hard mode
 */
function placeTeamInZone(zone, team) {
    if (!zone.classList.contains('hard-mode-zone')) {
        zone.replaceChildren();
    }
    createPlacedTeam(zone, team.name, team.logo);
    zone.classList.remove('correct', 'incorrect', 'misplaced', 'drag-over');
    zone.classList.add('filled');
}

// ==================== DESKTOP: SELECT A TEAM, THEN A SLOT ====================

function selectTeam(team) {
    selectedTeam = team;
    document.body.classList.add('placing');
    document.documentElement.style.setProperty('--selected-logo', `url("${team.logo}")`);
    refreshTrayState();
    const cancelTip = window.matchMedia('(pointer: fine)').matches ? ' Press Esc to cancel.' : '';
    setHint(`Choose a slot for the ${team.name}.${cancelTip}`);
}

function setHint(text) {
    const hint = document.querySelector('.tray-hint');
    if (hint) hint.textContent = text;
}

// ==================== PHONES: TAP A SLOT, THEN PICK A TEAM ====================

/**
 * Slots that can still change: not locked by a walk and not already green
 */
function canPickFor(zone) {
    return !zone.classList.contains('locked') && !zone.classList.contains('correct');
}

function openPicker(zone) {
    activeZone?.classList.remove('active-slot');
    activeZone = zone;
    zone.classList.add('active-slot');
    document.body.classList.add('picking');
    updateSheetHeader();
    syncSheetSpace();
    revealZone(zone);
}

export function closePicker() {
    if (!activeZone) return;
    activeZone.classList.remove('active-slot');
    activeZone = null;
    document.body.classList.remove('picking');
    const filter = document.getElementById('teamFilter');
    filter.value = '';
    filter.blur();
    refreshTrayState();
}

function pickTeam(team) {
    const zone = activeZone;
    placeTeamInZone(zone, team);

    // Ready for the next pick: clear the filter but keep the keyboard up if it was
    document.getElementById('teamFilter').value = '';
    refreshTrayState();

    if (zone.classList.contains('hard-mode-zone')) {
        // Hard mode: keep adding to the same lane until the player closes the picker
        updateSheetHeader();
        return;
    }

    const next = findNextOpenSlot(zone);
    if (next) {
        openPicker(next);
    } else {
        closePicker();
    }
}

/**
 * The next empty, changeable slot after this one, wrapping around to the top
 */
function findNextOpenSlot(fromZone) {
    const slots = Array.from(document.querySelectorAll('.drop-zone:not(.hard-mode-zone)'));
    const start = slots.indexOf(fromZone);
    const ordered = [...slots.slice(start + 1), ...slots.slice(0, start)];
    return ordered.find(slot => canPickFor(slot) && !slot.querySelector('.placed-team')) || null;
}

function removeFromActiveZone() {
    const placed = activeZone?.querySelector('.placed-team');
    if (placed) removePlacedTeam(placed);
    updateSheetHeader();
}

function updateSheetHeader() {
    if (!activeZone) return;
    const row = activeZone.closest('.drop-zone-container');
    const playerName = activeZone.dataset.playerName;
    const title = document.getElementById('sheetTitle');
    const remove = document.getElementById('sheetRemove');

    if (activeZone.classList.contains('hard-mode-zone')) {
        title.textContent = `${playerName}: add teams in order`;
        remove.hidden = true;
    } else {
        const slots = Array.from(row.querySelectorAll('.drop-zone'));
        title.textContent = `${playerName}: team ${slots.indexOf(activeZone) + 1} of ${slots.length}`;
        remove.hidden = !activeZone.querySelector('.placed-team');
    }
}

/**
 * Leave room under the board for the open sheet, so every slot can scroll above it
 */
function syncSheetSpace() {
    const tray = document.querySelector('.tray');
    document.documentElement.style.setProperty('--sheet-height', `${tray.offsetHeight}px`);
}

/**
 * Scroll so the active slot sits between the sticky top bar and the sheet
 */
function revealZone(zone) {
    requestAnimationFrame(() => {
        const rect = zone.getBoundingClientRect();
        const sheetTop = window.innerHeight - document.querySelector('.tray').offsetHeight;
        const barBottom = document.querySelector('.topbar').getBoundingClientRect().bottom;
        const margin = 12;

        if (rect.bottom > sheetTop - margin) {
            window.scrollBy({ top: rect.bottom - (sheetTop - margin), behavior: 'smooth' });
        } else if (rect.top < barBottom + margin) {
            window.scrollBy({ top: rect.top - (barBottom + margin), behavior: 'smooth' });
        }
    });
}

function activateOnKey(event, handler) {
    if (event.key !== 'Enter' && event.key !== ' ') return;
    // Real buttons (like the remove x) handle their own keys
    if (event.target.closest('button')) return;
    if (!event.target.closest('.team-item, .drop-zone')) return;
    event.preventDefault();
    handler(event);
}
