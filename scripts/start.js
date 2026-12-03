// Launches the app with Electron. Clears ELECTRON_RUN_AS_NODE, which some
// editors set and which would make Electron behave like plain Node.
'use strict';
const path = require('path');
const { spawn } = require('child_process');
const electron = require('electron'); // path to electron.exe when required from Node

const env = { ...process.env };
delete env.ELECTRON_RUN_AS_NODE;

const child = spawn(electron, ['.'], { cwd: path.join(__dirname, '..'), env, stdio: 'inherit' });
child.on('close', (code) => process.exit(code == null ? 0 : code));
