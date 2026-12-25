# Common Ground: Street Tactics

A small, real-time top-down strategy game set in a fictional city. Command either the police units or the rioters' groups in a contest for three public spaces. Units move in real time, opponents respond, objectives can be contested, and stylized, non-graphic clashes affect group cohesion.

## Play

Open `index.html` in a modern browser. No build step or package installation is required.

- Choose which side to command. The other side is controlled by the game.
- Select one or more groups on the map or in the roster. Hold Shift to add or remove groups.
- Choose **Move** and click a destination. **Hold** keeps selected groups where they are; **Regroup** sends them to their starting area.
- Capture and hold the Market, Harbor Square, and Civic Steps to earn points.
- Pause or switch between 1x and 2x simulation speed at any time.

The scenario ends when a side reaches 100 control points or the three-minute timer expires. Clashes are depicted with simple, non-graphic figures; cohesion is tracked, but injuries and casualties are not.

## Files

- `index.html` — scenario UI and controls
- `style.css` — responsive tactical interface
- `game.js` — canvas map, unit movement, opponent behavior, and scoring
