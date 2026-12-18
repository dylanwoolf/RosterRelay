/**
 * Game State Management
 * Manages all game state variables and constants
 */

// Game state variables
export let players = [];
export let currentPlayers = [];
export let strikes = 0;
export let rowBalls = new Map(); // Balls per player this round: name -> count
export let walkedPlayers = new Set(); // Players revealed by a walk this round
export let wrongGuesses = new Map(); // Teams ruled out by a strike this round: player name -> Set of team names
export let hardMode = false;
export let testingMode = false;
export let historicalLogos = false; // Team tray shows historical teams instead of current ones
export let oneUseTeams = false; // This round uses every team exactly once, so placed teams leave the tray
export let gameWon = false; // Track if game has been won
export let resultsReady = false; // Track if results are ready to view
export let submittedBoards = new Set(); // Every board submitted this round, to detect fouls

// Drag state
export let isDragging = false;
export let autoScrollInterval = null;

// Touch drag state
export let touchDragData = null;
export let touchDragElement = null;
export let touchGhostElement = null;
export let touchStartElement = null;
export let touchLongPressTimer = null;
export let touchStartX = 0;
export let touchStartY = 0;

// Constants
export const MAX_STRIKES = 3;
export const MAX_BALLS = 4; // A player's fourth ball is a walk
export const LONG_PRESS_DURATION = 200; // ms to hold before drag starts
export const TOUCH_MOVE_THRESHOLD = 10; // pixels of movement allowed during long press

// MLB Teams data with logos
export const teams = [
    { name: "Arizona Diamondbacks", abbr: "ARI", logo: "https://cdn.ssref.net/req/202409300/tlogo/br/ig/light/ARI.svg" },
    { name: "Atlanta Braves", abbr: "ATL", logo: "https://cdn.ssref.net/req/202409300/tlogo/br/ig/light/ATL.svg" },
    { name: "Baltimore Orioles", abbr: "BAL", logo: "https://cdn.ssref.net/req/202409300/tlogo/br/ig/light/BAL.svg" },
    { name: "Boston Red Sox", abbr: "BOS", logo: "https://cdn.ssref.net/req/202409300/tlogo/br/ig/light/BOS.svg" },
    { name: "Chicago Cubs", abbr: "CHC", logo: "https://cdn.ssref.net/req/202409300/tlogo/br/ig/light/CHC.svg" },
    { name: "Chicago White Sox", abbr: "CHW", logo: "https://cdn.ssref.net/req/202409300/tlogo/br/ig/light/CHW.svg" },
    { name: "Cincinnati Reds", abbr: "CIN", logo: "https://cdn.ssref.net/req/202409300/tlogo/br/ig/light/CIN.svg" },
    { name: "Cleveland Guardians", abbr: "CLE", logo: "https://cdn.ssref.net/req/202409300/tlogo/br/ig/light/CLE.svg" },
    { name: "Colorado Rockies", abbr: "COL", logo: "https://cdn.ssref.net/req/202409300/tlogo/br/ig/light/COL.svg" },
    { name: "Detroit Tigers", abbr: "DET", logo: "https://cdn.ssref.net/req/202409300/tlogo/br/ig/light/DET.svg" },
    { name: "Houston Astros", abbr: "HOU", logo: "https://cdn.ssref.net/req/202409300/tlogo/br/ig/light/HOU.svg" },
    { name: "Kansas City Royals", abbr: "KCR", logo: "https://cdn.ssref.net/req/202409300/tlogo/br/ig/light/KCR.svg" },
    { name: "Los Angeles Angels", abbr: "LAA", logo: "https://cdn.ssref.net/req/202409300/tlogo/br/ig/light/ANA.svg" },
    { name: "Los Angeles Dodgers", abbr: "LAD", logo: "https://cdn.ssref.net/req/202409300/tlogo/br/ig/light/LAD.svg" },
    { name: "Miami Marlins", abbr: "MIA", logo: "https://cdn.ssref.net/req/202409300/tlogo/br/ig/light/FLA.svg" },
    { name: "Milwaukee Brewers", abbr: "MIL", logo: "https://cdn.ssref.net/req/202409300/tlogo/br/ig/light/MIL.svg" },
    { name: "Minnesota Twins", abbr: "MIN", logo: "https://cdn.ssref.net/req/202409300/tlogo/br/ig/light/MIN.svg" },
    { name: "New York Mets", abbr: "NYM", logo: "https://cdn.ssref.net/req/202409300/tlogo/br/ig/light/NYM.svg" },
    { name: "New York Yankees", abbr: "NYY", logo: "https://cdn.ssref.net/req/202409300/tlogo/br/ig/light/NYY.svg" },
    { name: "Oakland Athletics", abbr: "OAK", logo: "https://cdn.ssref.net/req/202409300/tlogo/br/ig/light/OAK.svg" },
    { name: "Philadelphia Phillies", abbr: "PHI", logo: "https://cdn.ssref.net/req/202409300/tlogo/br/ig/light/PHI.svg" },
    { name: "Pittsburgh Pirates", abbr: "PIT", logo: "https://cdn.ssref.net/req/202409300/tlogo/br/ig/light/PIT.svg" },
    { name: "San Diego Padres", abbr: "SDP", logo: "https://cdn.ssref.net/req/202409300/tlogo/br/ig/light/SDP.svg" },
    { name: "San Francisco Giants", abbr: "SFG", logo: "https://cdn.ssref.net/req/202409300/tlogo/br/ig/light/SFG.svg" },
    { name: "Seattle Mariners", abbr: "SEA", logo: "https://cdn.ssref.net/req/202409300/tlogo/br/ig/light/SEA.svg" },
    { name: "St. Louis Cardinals", abbr: "STL", logo: "https://cdn.ssref.net/req/202409300/tlogo/br/ig/light/STL.svg" },
    { name: "Tampa Bay Rays", abbr: "TBR", logo: "https://cdn.ssref.net/req/202409300/tlogo/br/ig/light/TBR.svg" },
    { name: "Texas Rangers", abbr: "TEX", logo: "https://cdn.ssref.net/req/202409300/tlogo/br/ig/light/TEX.svg" },
    { name: "Toronto Blue Jays", abbr: "TOR", logo: "https://cdn.ssref.net/req/202409300/tlogo/br/ig/light/TOR.svg" },
    { name: "Washington Nationals", abbr: "WSN", logo: "https://cdn.ssref.net/req/202409300/tlogo/br/ig/light/WSN.svg" }
];

// Historical teams, shown in the tray when "Historical logos" is on
export const historicalTeams = [
    { name: "Montreal Expos", abbr: "MON", logo: "https://cdn.ssref.net/req/202409300/tlogo/br/MON-1969.png" }
];

/**
 * Look up a team by name across current and historical teams
 */
export function findTeam(name) {
    return teams.find(team => team.name === name) || historicalTeams.find(team => team.name === name);
}

// State setters
export function setPlayers(newPlayers) {
    players = newPlayers;
}

export function setCurrentPlayers(newCurrentPlayers) {
    currentPlayers = newCurrentPlayers;
}

export function setStrikes(newStrikes) {
    strikes = newStrikes;
}

export function addRowBall(playerName) {
    const count = (rowBalls.get(playerName) || 0) + 1;
    rowBalls.set(playerName, count);
    return count;
}

export function addWalkedPlayer(playerName) {
    walkedPlayers.add(playerName);
}

export function addWrongGuess(playerName, teamName) {
    if (!wrongGuesses.has(playerName)) wrongGuesses.set(playerName, new Set());
    wrongGuesses.get(playerName).add(teamName);
}

export function isWrongGuess(playerName, teamName) {
    return wrongGuesses.get(playerName)?.has(teamName) || false;
}

export function resetWrongGuesses() {
    wrongGuesses = new Map();
}

export function resetRowBalls() {
    rowBalls = new Map();
    walkedPlayers = new Set();
}

export function setGameWon(won) {
    gameWon = won;
}

export function setResultsReady(ready) {
    resultsReady = ready;
}

export function addSubmittedBoard(signature) {
    submittedBoards.add(signature);
}

export function resetSubmittedBoards() {
    submittedBoards = new Set();
}

export function setHardMode(mode) {
    hardMode = mode;
}

export function setTestingMode(mode) {
    testingMode = mode;
}

export function setOneUseTeams(on) {
    oneUseTeams = on;
}

export function setHistoricalLogos(on) {
    historicalLogos = on;
}

export function setIsDragging(dragging) {
    isDragging = dragging;
}

export function setAutoScrollInterval(interval) {
    autoScrollInterval = interval;
}

export function setTouchDragData(data) {
    touchDragData = data;
}

export function setTouchDragElement(element) {
    touchDragElement = element;
}

export function setTouchGhostElement(element) {
    touchGhostElement = element;
}

export function setTouchStartElement(element) {
    touchStartElement = element;
}

export function setTouchLongPressTimer(timer) {
    touchLongPressTimer = timer;
}

export function setTouchStartPosition(x, y) {
    touchStartX = x;
    touchStartY = y;
}
