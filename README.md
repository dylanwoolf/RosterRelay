# ⚾ Roster Relay

> An interactive drag-and-drop game where players match MLB players to the teams they've played for throughout their careers!

[![Live Demo](https://img.shields.io/badge/demo-live-brightgreen)](https://roster-relay.netlify.app/)
[![License: MIT](https://img.shields.io/badge/License-MIT-blue.svg)](LICENSE)
[![JavaScript](https://img.shields.io/badge/JavaScript-ES6+-yellow.svg)](https://developer.mozilla.org/en-US/docs/Web/JavaScript)

[**🎮 Play Now**](https://roster-relay.netlify.app/) | [Report Bug](https://github.com/yourusername/RosterRelay/issues) | [Request Feature](https://github.com/yourusername/RosterRelay/issues)

---

## 📸 Screenshots

<!-- Add screenshots here once you have them -->
*Screenshots coming soon*

## ✨ Features

### Core Gameplay
- 🎯 **Interactive Drag & Drop** - Intuitive drag-and-drop interface for both desktop and mobile
- ⚡ **Real-Time Feedback** - Instant visual feedback for correct, incorrect, and misplaced team selections
- 🔄 **All 30 Teams** - Every round is seven players whose careers use each team exactly once, with at least four well-known players and each player's years shown as a hint
- 🎲 **Hard Mode** - Challenge yourself without knowing how many teams each player has played for
- 📊 **Balls & Strikes** - Strikes for the whole round, and four balls per player before a walk reveals them

### Technical Features
- 📱 **Fully Responsive** - Optimized for mobile, tablet, and desktop
- 🎨 **Modern UI/UX** - Beautiful gradient backgrounds and smooth animations
- 👆 **Touch-Optimized** - Long-press drag functionality for mobile devices
- 🚀 **Modular Code** - Clean, maintainable ES6 module architecture
- ♿ **Accessible** - Semantic HTML and keyboard-friendly interactions

## 🎮 How to Play

1. **View the Players** - Seven MLB players appear with empty drop zones for their career teams. Together their careers use all 30 teams, each exactly once
2. **Place Team Logos** - Drag team logos from the bottom list into the correct slots, or click a logo and then click a slot
   - **On phones** - Tap a slot and pick its team from the panel that slides up (or type to filter). The picker moves on to the next empty slot by itself
3. **Order Matters** - Place teams in chronological order from left to right
   - **Each team once** - A placed team leaves the tray, and the counter shows how many are left, so the last few can be worked out by elimination
4. **Submit Your Answer** - Click "Submit" to check your placements
5. **The Count** - Each submission is judged row by row:
   - **Strike** - At least one team a player never played for. One strike per submission; three strikes ends the round.
   - **Already guessed** - A strike takes its wrong teams off the board (their slots stay red). Putting one of those teams back anywhere in that player's row isn't another strike: it's taken off again and you're told you already guessed it. The rest of that submission still counts.
   - **Ball** - Each row whose teams are all right but out of order (or, in Hard Mode, the wrong number) gets a ball. Every player row has its own four ball lights.
   - **Walk** - A row's fourth ball reveals and locks that player's teams, and play continues.
   - **Foul** - You submitted a board you already submitted. No penalty.
   - **Strike three** - Ends the round and names the right team under every slot that wasn't green, by abbreviation (NYY, NYM, ...). In Hard Mode the whole career is listed under the lane.
   - **Results** - Show your strikes and one icon per player: ✅ solved, 🚶 revealed by a walk, ⬜ not solved.
6. **Hard Mode (Optional)** - Toggle for an extra challenge where you don't see the number of teams

### Game Controls

- **Get New Players** - Load a fresh set of players
- **Clear** - Remove incorrect answers while keeping correct ones
- **Restart** - Clear everything and start over with the same players
- **Submit** - Check your answers

## 🚀 Getting Started

### Prerequisites

You'll need a local web server because the app uses `fetch()` to load JSON data. Choose one of the methods below:

### Option 1: Python (Recommended)

```bash
# Clone the repository
git clone https://github.com/yourusername/RosterRelay.git
cd RosterRelay

# Start the server (same as npm start; turns off browser caching so edits show up)
python3 scripts/serve.py

# Open in browser
Visit http://localhost:8000
```

### Option 2: Node.js

```bash
# Using http-server
npx http-server -p 8000

# Or using live-server
npx live-server --port=8000
```

### Option 3: VS Code Live Server

1. Install the [Live Server extension](https://marketplace.visualstudio.com/items?itemName=ritwickdey.LiveServer)
2. Right-click on `index.html`
3. Select "Open with Live Server"

## 📁 Project Structure

```
RosterRelay/
├── index.html              # Main HTML entry point
├── src/
│   ├── js/                 # JavaScript modules
│   │   ├── main.js         # Application initialization
│   │   ├── game-state.js   # State management
│   │   ├── game-logic.js   # Game rules & validation
│   │   ├── drag-drop.js    # Drag & drop handlers
│   │   ├── ui-controller.js # DOM manipulation
│   │   └── utils.js        # Utility functions
│   ├── css/
│   │   └── style.css       # Styles & animations
│   └── data/
│       └── players.json    # MLB player data
├── assets/                 # Static assets
├── package.json           # Project metadata
└── LICENSE                # MIT License
```

See [STRUCTURE.md](STRUCTURE.md) for detailed architecture documentation.

## 🛠️ Built With

- **HTML5** - Semantic markup
- **CSS3** - Modern styling with flexbox/grid, animations, and gradients
- **JavaScript (ES6+)** - Modular architecture with ES6 modules
- **Drag and Drop API** - Native browser drag and drop
- **Touch Events API** - Mobile touch interactions

## 🧮 Player Data

`scripts/build_players.py` builds the player list from public data. It needs Python 3.9 or later and nothing to install:

```bash
python3 scripts/build_players.py
```

- **Sources:** career history comes from the [SABR Lahman Baseball Database](https://sabr.org/lahman-database/). Seasons newer than Lahman's latest release come from the MLB Stats API.
- **Who qualifies:** debut in 1980 or later; 2 to 8 team entries on the board; and at least one of: 2+ All-Star selections, an MVP, Cy Young or Rookie of the Year award, the Hall of Fame, or a long career. Run with `--help` to change the thresholds.
- **Output:** `src/data/players.generated.json` (the game's player format, plus difficulty and honors) and `scripts/output/candidates.csv` for reviewing in a spreadsheet.
- **Curating:** list players to drop, force in or rename (Lahman leaves out "Jr.") in `scripts/player-overrides.json`.

Downloads are cached in `scripts/.cache`; pass `--refresh` to fetch them again. When SABR publishes a new Lahman release, update `LAHMAN_SHARE` in the script.

## 🏗️ Architecture Highlights

The codebase has been refactored from a single 1264-line file into a clean, modular architecture:

- **Separation of Concerns** - Each module has a single responsibility
- **ES6 Modules** - Modern import/export system
- **State Management** - Centralized state in `game-state.js`
- **Event-Driven** - Clean event handling and delegation
- **Responsive Design** - Mobile-first approach with progressive enhancement

## 🤝 Contributing

Contributions are welcome! Feel free to:

1. Fork the project
2. Create a feature branch (`git checkout -b feature/AmazingFeature`)
3. Commit your changes (`git commit -m 'Add some AmazingFeature'`)
4. Push to the branch (`git push origin feature/AmazingFeature`)
5. Open a Pull Request

## 📝 License

This project is licensed under the MIT License - see the [LICENSE](LICENSE) file for details.

## 🎯 Roadmap

- [ ] Add player statistics and career highlights
- [ ] Implement difficulty levels
- [ ] Add global leaderboard
- [ ] Support for other sports leagues
- [ ] Dark mode toggle
- [ ] Player search and filter
- [ ] Achievement system
- [ ] Share results on social media

## 👤 Author

**Dylan Woolf**

- GitHub: [@yourusername](https://github.com/yourusername)

## 🙏 Acknowledgments

- Team logos provided by [Sports Reference](https://www.sports-reference.com/)
- Player data compiled from Baseball Reference
- Career data from the [SABR Lahman Baseball Database](https://sabr.org/lahman-database/), used under [CC BY-SA 3.0](https://creativecommons.org/licenses/by-sa/3.0/), and the MLB Stats API
- Inspired by popular sports trivia games

## 📊 Stats

![Code Size](https://img.shields.io/github/languages/code-size/yourusername/RosterRelay)
![Last Commit](https://img.shields.io/github/last-commit/yourusername/RosterRelay)

---

<p align="center">Made with ⚾ and ❤️</p>
