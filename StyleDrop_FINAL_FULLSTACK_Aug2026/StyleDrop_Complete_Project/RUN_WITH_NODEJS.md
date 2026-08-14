# Run StyleDrop with Node.js

## Requirements
- Node.js 18 or newer
- npm

## Start on Windows
Open Command Prompt/PowerShell in the StyleDrop project folder:

```bash
npm install
npm start
```

Then open:

http://localhost:3000

You can also double-click `start-styledrop.bat`.

## Start on macOS/Linux

```bash
npm install
npm start
```

Then open:

http://localhost:3000

## Stop
Press `Ctrl+C` in the terminal.

## Important
This Node.js server currently serves the existing StyleDrop frontend. Browser localStorage/sessionStorage data is still frontend data. For a production store, authentication, admin credentials, orders, users, payments and WhatsApp automation should be moved to a secure backend/database.
