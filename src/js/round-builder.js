/**
 * Round Builder
 *
 * Picks a round where every one of the 30 teams is used exactly once: a set of
 * players whose careers, together, cover each team one time with no team
 * repeated. Placed teams leave the tray, so the last few placements can be
 * worked out by elimination.
 *
 * This is an exact-cover search: take the team with the fewest players who
 * could fill it, try those players (better-known players first, with some
 * randomness), and backtrack on dead ends.
 */

export const ROUND_SIZE = 7;
const MIN_TEAMS = 2;
const MAX_TEAMS = 8;
const STEP_BUDGET = 20000; // search steps per attempt before starting over
const ATTEMPTS = 25;
// A round should be mostly recognizable: at least this many easy players, at most this many hard.
// 4 and 1 are met about 99.5% of the time; stricter mixes repeat the same players more often.
const MIN_EASY = 4;
const MAX_HARD = 1;
const ROUND_TRIES = 40;

/**
 * Players who can appear in a full round: no team twice, every team in the tray
 */
export function eligiblePlayers(players, teamNames) {
    const known = new Set(teamNames);
    return players.filter(player =>
        player.teams.length >= MIN_TEAMS &&
        player.teams.length <= MAX_TEAMS &&
        new Set(player.teams).size === player.teams.length &&
        player.teams.every(team => known.has(team))
    );
}

/**
 * Build a round of `size` players that uses every team exactly once, with a
 * recognizable mix (see MIN_EASY / MAX_HARD). If no round meets the mix after
 * a few tries, returns the most recognizable one found.
 * Returns the players in a random order, or null if no round was found at all.
 */
export function buildFullRound(players, teamNames, size = ROUND_SIZE) {
    let best = null;
    let bestScore = -Infinity;
    for (let i = 0; i < ROUND_TRIES; i++) {
        const round = findCover(players, teamNames, size);
        if (!round) break;
        const easy = round.filter(p => p.difficulty === 'easy').length;
        const hard = round.filter(p => p.difficulty === 'hard').length;
        if (easy >= MIN_EASY && hard <= MAX_HARD) return round;
        if (easy - hard > bestScore) {
            best = round;
            bestScore = easy - hard;
        }
    }
    return best;
}

function findCover(players, teamNames, size) {
    const bit = new Map(teamNames.map((name, i) => [name, i]));
    const full = 2 ** teamNames.length - 1;
    const candidates = eligiblePlayers(players, teamNames).map(player => ({
        player,
        mask: player.teams.reduce((mask, team) => mask | (1 << bit.get(team)), 0),
        weight: 1 + (player.fame || 0) / 5
    }));

    for (let attempt = 0; attempt < ATTEMPTS; attempt++) {
        // Weighted random order: famous players tend to come first, but not always
        const ranked = candidates
            .map(c => ({ ...c, key: Math.random() ** (1 / c.weight) }))
            .sort((a, b) => b.key - a.key);
        const byTeam = teamNames.map((_, i) => ranked.filter(c => c.mask & (1 << i)));

        let steps = 0;
        const chosen = [];
        const search = used => {
            if (used === full) return chosen.length === size;
            const slotsLeft = size - chosen.length;
            const open = countBits(full & ~used);
            if (slotsLeft === 0 || open > slotsLeft * MAX_TEAMS || open < slotsLeft * MIN_TEAMS) return false;
            if (++steps > STEP_BUDGET) return false;

            // The open team with the fewest players who still fit
            let options = null;
            for (let i = 0; i < teamNames.length; i++) {
                if (used & (1 << i)) continue;
                const fits = byTeam[i].filter(c => !(c.mask & used));
                if (fits.length === 0) return false;
                if (!options || fits.length < options.length) options = fits;
            }
            for (const option of options) {
                chosen.push(option.player);
                if (search(used | option.mask)) return true;
                chosen.pop();
                if (steps > STEP_BUDGET) return false;
            }
            return false;
        };

        if (search(0)) return shuffle(chosen);
    }
    return null;
}

function countBits(n) {
    let count = 0;
    while (n) {
        n &= n - 1;
        count++;
    }
    return count;
}

function shuffle(array) {
    const out = [...array];
    for (let i = out.length - 1; i > 0; i--) {
        const j = Math.floor(Math.random() * (i + 1));
        [out[i], out[j]] = [out[j], out[i]];
    }
    return out;
}
