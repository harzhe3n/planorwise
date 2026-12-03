// Planorwise translations: English and Kurdish (Sorani, right-to-left).
// Works in the main process (require) and in windows (window.I18N).
// "one|many" strings pick a form from {n}.
(function (root, factory) {
  const m = factory();
  if (typeof module === 'object' && module.exports) module.exports = m;
  else root.I18N = m;
}(typeof self !== 'undefined' ? self : this, () => {
  'use strict';

  const en = {
    'sessionN': 'Session {n}',
    'task.general': 'General',

    'common.add': 'Add', 'common.all': 'All', 'common.back': 'Back', 'common.cancel': 'Cancel', 'common.close': 'Close',
    'common.color': 'Colour', 'common.confirmDelete': 'Delete “{name}”?', 'common.custom': 'Custom', 'common.delete': 'Delete',
    'common.done': 'Done', 'common.edit': 'Edit', 'common.hoursN': '{n}h', 'common.name': 'Name', 'common.none': 'None',
    'common.off': 'Off', 'common.rename': 'Rename', 'common.save': 'Save', 'common.search': 'Search', 'common.undo': 'Undo',

    'dur.h': 'h', 'dur.m': 'm', 'dur.s': 's',
    'unit.sec': 'sec', 'unit.min': 'min', 'unit.hr': 'hr',
    'time.am': 'AM', 'time.pm': 'PM',
    'ago.min': '1 min ago|{n} min ago', 'ago.hour': '1 hour ago|{n} hours ago', 'ago.day': 'yesterday|{n} days ago',

    'about.text': 'Plan your work, focus with the timer, study your documents and see how you improve.',
    'about.version': 'Version {v}',

    'act.start': 'Start', 'act.break': 'Pause (break)', 'act.resume': 'Resume', 'act.timestamp': 'Add timestamp',
    'act.end': 'End & save session', 'act.rewind': 'Back {d}', 'act.forward': 'Forward {d}',

    'app.dark': 'Dark', 'app.light': 'Light', 'app.auto': 'System',

    'status.idle': 'Ready', 'status.focus': 'Focus', 'status.break': 'Break', 'status.paused': 'Paused', 'status.ready': 'Break over',

    'mode.stopwatch': 'Stopwatch', 'mode.countdown': 'Countdown', 'mode.pomodoro': 'Pomodoro',
    'mode.stopwatch.d': 'Counts up from zero, with an optional target.',
    'mode.countdown.d': 'Counts down and saves the session when time is up.',
    'mode.pomodoro.d': 'Focus blocks with short and long breaks.',

    'nav.home': 'Home', 'nav.timer': 'Timer', 'nav.planner': 'Planner', 'nav.study': 'Study', 'nav.cards': 'Flashcards',
    'nav.tasks': 'Tasks', 'nav.stats': 'Statistics', 'nav.shortcuts': 'Shortcuts', 'nav.settings': 'Settings',

    'tray.hideWidget': 'Hide widget', 'tray.showWidget': 'Show widget', 'tray.openApp': 'Open Planorwise',
    'tray.resetPos': 'Move widget to the corner', 'tray.quit': 'Quit',

    'n.pomoDone': 'Pomodoro {n} done', 'n.takeLong': 'Take a long break ({n} min).', 'n.takeShort': 'Take a short break ({n} min).',
    'n.breakOver': 'Break is over', 'n.backToFocus': 'Back to focus.', 'n.pressResume': 'Press play when you are ready.',
    'n.sessionDone': 'Session finished', 'n.sessionRestarted': '{n} hours reached. “{name}” was saved and a new session started from zero.',
    'n.timeUp': 'Time is up', 'n.countdownDone': '“{name}” finished and was saved.',
    'n.targetHit': 'Target reached', 'n.targetHitBody': 'You focused for {d}. Keep going or take a break.',
    'n.eyes': 'Rest your eyes', 'n.eyesBody': 'Look at something far away for 20 seconds.',
    'n.paused': 'Timer paused', 'n.pausedSleep': 'The PC went to sleep, so the session was paused. Press play to continue.',
    'n.stillRunning': 'Planorwise is still running', 'n.trayHint': 'Click the Planorwise icon near the clock (bottom-right) to show the widget again.',

    'w.timestamp': 'Timestamp', 'w.clickHere': 'Click here', 'w.clickHereN': 'Click here · {n}', 'w.target': 'Target Time: {d}',
    'w.targetDone': 'Target reached: {d}', 'w.endsAt': 'Ends at {t}', 'w.left': '{d} left', 'w.countdownOf': 'Countdown: {d}',
    'w.pomoFocus': 'Focus {n} of {m}', 'w.short': 'Short break', 'w.long': 'Long break', 'w.breakFor': 'Break · {d}',
    'w.breakOver': 'Break over · press play', 'w.marked': 'Marked · {t}', 'w.saved': 'Saved · {d}', 'w.today': 'Today {d} of {g}',
    'w.pickTask': 'Switch task', 'w.newTask': 'New task…', 'w.menu': 'More', 'w.hide': 'Hide (keeps running)',
    'w.openApp': 'Open Planorwise', 'w.locked': 'Locked: clicks pass through. Unlock from the tray icon.',
    'w.endTip': 'End & save session', 'w.endAgain': 'Click again to end', 'w.dblCompact': 'Double-click for compact view',

    'set.lock': 'Lock widget (clicks go through)', 'set.theme': 'Theme', 'set.layout': 'Clock style', 'set.compact': 'Compact widget',
    'set.sub': 'Make Planorwise yours.', 'set.language': 'Language', 'set.look': 'Look & theme',
    'set.themeHint': 'Themes change the widget, the flashcards and the accent colour.',
    'set.widget': 'Floating widget', 'set.layoutHint': 'Stacked shows seconds over minutes; classic shows 00:00.',
    'set.opacity': 'Background opacity', 'set.opacityHint': 'Lower = more see-through.', 'set.scale': 'Widget size',
    'set.compactHint': 'Just the time and a play button. Double-click the digits to switch.',
    'set.onTop': 'Always on top', 'set.autoHide': 'Show buttons only on hover', 'set.lockHint': 'Unlock here or from the tray icon.',
    'set.lockedToast': 'Widget locked. Unlock it from the tray icon.',
    'set.day': 'Days & goal', 'set.goal': 'Daily goal', 'set.goalHint': 'Focus time you want each day.',
    'set.dayStart': 'Day starts at', 'set.dayStartHint': 'For late nights: work after midnight counts for the day before.',
    'set.weekStart': 'Week starts on', 'set.clock24': '24-hour clock',
    'set.alerts': 'Sounds & reminders', 'set.sound': 'Chime sounds', 'set.soundHint': 'Plays when a block or a break ends.',
    'set.notifications': 'Desktop notifications', 'set.eye': 'Eye-rest reminder', 'set.eyeHint': 'A gentle reminder to look away from the screen.',
    'set.every': 'every {n} min', 'set.login': 'Start with Windows', 'set.loginHint': 'Open the widget when you turn on your PC.',
    'set.data': 'Data & backup', 'set.dataHint': 'Everything stays on this PC. Back up to move it to another PC or keep it safe.',

    'layout.stacked': 'Stacked', 'layout.classic': 'Classic 00:00',
    'theme.violet': 'Planorwise', 'theme.glass': 'Glass', 'theme.ocean': 'Ocean', 'theme.aurora': 'Aurora', 'theme.midnight': 'Midnight',
    'theme.sunset': 'Sunset', 'theme.forest': 'Forest', 'theme.rose': 'Rose', 'theme.neon': 'Neon', 'theme.paper': 'Paper',
    'theme.sand': 'Sand', 'theme.mono': 'Mono', 'theme.clear': 'Clear',

    'data.exportCsv': 'Export CSV (Excel)', 'data.backup': 'Back up data', 'data.restore': 'Restore backup', 'data.folder': 'Open data folder',
    'data.restored': 'Backup restored', 'data.invalid': 'That file is not a Planorwise backup.',

    'period.day': 'Today', 'period.week': 'This week', 'period.month': 'This month', 'period.year': 'This year',
    'period.rename': 'Name this period', 'period.renameTitle': 'Give it a name', 'period.weekName': 'Week {n} · {a} – {b}',
    'period.vs.day': 'vs yesterday by now', 'period.vs.week': 'vs last week by now', 'period.vs.month': 'vs last month by now', 'period.vs.year': 'vs last year by now',

    'home.morning': 'Good morning', 'home.afternoon': 'Good afternoon', 'home.evening': 'Good evening', 'home.night': 'Working late',
    'home.streak': 'day streak', 'home.streakTip': 'Days in a row you reached your daily goal',
    'home.started': 'Started {t}', 'home.idleHint': 'Press play or the pill to start a session.', 'home.setup': 'Timer setup',
    'home.todayByTask': 'Today by task', 'home.ofGoal': 'of {g}', 'home.noFocusToday': 'No focus time yet today.',
    'home.thisWeek': 'This week', 'home.allStats': 'All statistics', 'home.noPlans': 'Make a plan grid in Planner.',
    'home.cardsDue': 'cards to review', 'home.continue': 'Continue studying', 'home.noDocs': 'Open a PDF, Word or PowerPoint file in Study.',

    'timer.mode': 'Timer type', 'timer.sub': 'Choose how the timer works.', 'timer.modeLive': 'Changing it applies to the running session.',
    'timer.target': 'Target', 'timer.targetHint': 'Get a chime when you reach it.', 'timer.restart': 'Restart after',
    'timer.restartHint': 'Long sessions are saved and restarted from zero.', 'timer.never': 'Never',
    'timer.duration': 'Countdown length', 'timer.durationHint': 'The session ends and is saved at zero.', 'timer.customHint': 'Hours and minutes',
    'timer.focusLen': 'Focus', 'timer.shortLen': 'Short break', 'timer.longLen': 'Long break', 'timer.longEvery': 'Long break after',
    'timer.blocks': 'blocks', 'timer.cycleTotal': 'One full cycle: {d}', 'timer.autoFocus': 'Start the next focus block automatically after a break',
    'timer.options': 'Options', 'timer.skipStep': 'Skip step', 'timer.skipHint': 'How far the back and forward buttons jump.',
    'timer.ambient': 'Background sound', 'timer.ambientHint': 'Noise or rain to help you focus.', 'timer.volume': 'Volume',
    'timer.onlyFocus': 'Only while focusing', 'timer.nextSession': 'Next session', 'timer.sessionName': 'Session name',
    'timer.nextHint': 'Leave it empty to use “Session N”.', 'timer.thisSession': 'This session', 'timer.started': 'Started',
    'timer.breaks': 'Breaks', 'timer.timestamps': 'Timestamps', 'timer.noMarks': 'Press the flag pill to mark moments in the session.',
    'timer.endTitle': 'End this session?', 'timer.endText': 'Save “{name}” with {d} of focus and reset the timer to zero?',
    'timer.taskSet': 'Now working on “{name}”',

    'sound.off': 'Off', 'sound.white': 'White noise', 'sound.pink': 'Pink noise', 'sound.brown': 'Brown noise', 'sound.rain': 'Rain',

    'plan.sub': 'Turn a goal into a grid of cells and fill it as you go.', 'plan.new': 'New plan', 'plan.create': 'Create',
    'plan.created': 'Plan created', 'plan.deleted': 'Plan deleted', 'plan.duplicate': 'Duplicate',
    'plan.emptyTitle': 'Plan something',
    'plan.emptyText': 'A plan is a grid of cells. Each cell is a piece of work; more cells means more work. Fill them as you go and watch the percentage grow.',
    'plan.cellsDone': '{n} of {m} cells', 'plan.cellsTotal': '{n} cells of work', 'plan.hoursTotal': '{d} of focus',
    'plan.of': 'of {n} cells done', 'plan.left': '{n} left', 'plan.half': '{n} in progress',
    'plan.daysLeft': '1 day left|{n} days left', 'plan.perDay': '{n} cells a day to finish', 'plan.overdue': 'Past the deadline',
    'plan.cellIs': '1 cell = {d} on {task}', 'plan.size': 'Size', 'plan.rows': 'Rows', 'plan.cols': 'Columns',
    'plan.hint': 'Click or drag to fill cells. Right-click marks a cell as in progress. Double-click a row or column name to rename it.',
    'plan.autoHint': 'This plan fills itself: every block of focus time on the linked task fills one cell.',
    'plan.manual': 'Fill by hand', 'plan.timed': 'Fill from focus time', 'plan.task': 'Linked task', 'plan.cellMin': 'Minutes per cell',
    'plan.deadline': 'Deadline', 'plan.fillAll': 'Fill all', 'plan.clear': 'Clear all', 'plan.clearConfirm': 'Empty every cell in this plan?',
    'plan.startTask': 'Start the timer on this task', 'plan.note': 'Notes', 'plan.renameRow': 'Rename row', 'plan.renameCol': 'Rename column',
    'plan.namePh': 'e.g. Biology final exam',
    'plan.tpl.blank': 'Blank grid', 'plan.tpl.blank.d': 'Any rows × columns',
    'plan.tpl.course': 'Book or course', 'plan.tpl.course.d': 'Chapters × read, notes, practice, review',
    'plan.tpl.habit': 'Habit tracker', 'plan.tpl.habit.d': '4 weeks × 7 days',
    'plan.tpl.exam': 'Exam prep', 'plan.tpl.exam.d': 'Subjects × units',
    'plan.tpl.hours': 'Hours goal', 'plan.tpl.hours.d': 'Fills from focus time: 1 cell = 30 min',
    'plan.tpl.read': 'Read', 'plan.tpl.notes': 'Notes', 'plan.tpl.practice': 'Practice', 'plan.tpl.review': 'Review',
    'plan.tpl.chapter': 'Chapter {n}', 'plan.tpl.week': 'Week {n}', 'plan.tpl.subject': 'Subject {n}', 'plan.tpl.unit': 'Unit {n}',

    'study.sub': 'Read slides, PDFs and Word files. Highlight, take notes, make flashcards.', 'study.openDoc': 'Open document',
    'study.allDocs': 'All documents', 'study.docs': 'Documents', 'study.dropTitle': 'Drop files here',
    'study.dropText': 'PDF, Word (.docx, .doc) and PowerPoint (.pptx, .ppt), or click to choose.',
    'study.emptyTitle': 'Your study shelf is empty',
    'study.emptyText': 'Open slides, PDFs or Word files. Highlight, take notes and turn highlights into flashcards.',
    'study.converting': 'Preparing…', 'study.failed': 'Could not convert', 'study.missing': 'File missing', 'study.simple': 'Simplified view',
    'study.retry': 'Try again', 'study.openOriginal': 'Open in its own app', 'study.reveal': 'Show in folder',
    'study.remove': 'Remove from library', 'study.removeConfirm': 'Remove “{name}” with its highlights and notes? The original file is not deleted.',
    'study.added': '1 document added|{n} documents added', 'study.unsupported': 'Those files are not supported.',
    'study.notReady': 'Still preparing this file…', 'study.never': 'Not opened yet', 'study.pageOf': 'Page {n} of {m}',
    'study.pageN': 'Page {n}', 'study.slideN': 'Slide {n}', 'study.loading': 'Opening…', 'study.cantOpen': 'Could not open this document',
    'study.zoomIn': 'Zoom in', 'study.zoomOut': 'Zoom out', 'study.fit': 'Fit to width', 'study.slides': 'Slide view',
    'study.marker': 'Highlighter: selected text is highlighted at once. Right-click to change colour.',
    'study.markerOn': 'Highlighter on', 'study.markerOff': 'Highlighter off', 'study.studiedTip': 'Time spent reading this document',
    'study.withTimer': 'Study with timer', 'study.togglePanel': 'Show or hide notes', 'study.notes': 'Notes', 'study.highlights': 'Highlights',
    'study.notesPh': 'Notes for this document. Select text and use the quote button to add it here.',
    'study.addNote': 'Add a note', 'study.notePh': 'Your note about this part…', 'study.makeCard': 'Make a flashcard',
    'study.toNotes': 'Quote in notes', 'study.copy': 'Copy', 'study.copied': 'Copied', 'study.hlDeleted': 'Highlight removed',
    'study.noHl': 'Select text in the document to highlight it.', 'study.allToNotes': 'All to notes',
    'study.simpleNote': 'Microsoft Office was not found, so this is a simplified view (text and pictures). Install Office for the full layout.',

    'nav.rooms': 'Rooms',
    'room.sub': 'Study together: share card maps, notes and plans with friends, live.',
    'room.setupTitle': 'Connect to your room server', 'room.setupText': 'Paste an invite from a friend, or enter the address of your Planorwise room server.',
    'room.invite': 'Invite', 'room.invitePh': 'Paste an invite (starts with PW1.)', 'room.orManual': 'or enter it yourself',
    'room.server': 'Server address', 'room.password': 'Server password', 'room.optional': '(if it has one)',
    'room.yourName': 'Your name', 'room.namePh': 'How friends see you', 'room.yourColor': 'Your colour', 'room.connect': 'Connect',
    'room.helpTitle': 'How do I run a room server?', 'room.helpText': 'Copy the "server" folder from Planorwise to your server, then run these commands (Node.js 18 or newer). Put it behind HTTPS (for example with nginx or Caddy) and use that address here.',
    'room.testing': 'Checking the server…', 'room.connected': 'Connected',
    'room.joinTitle': 'Join a room', 'room.joinText': 'Paste a room code or an invite from a friend.', 'room.codePh': 'ABCDE-12345 or PW1.…', 'room.join': 'Join',
    'room.yourRooms': 'Your rooms', 'room.forget': 'Remove from this list', 'room.noRooms': 'No rooms yet',
    'room.noRoomsText': 'Make a room, then send the invite to your friends.', 'room.new': 'New room', 'room.roomNamePh': 'e.g. Biology study group',
    'room.connectedAs': 'Server {host} · you are {name}', 'room.change': 'Change', 'room.badCode': 'That is not a room code or an invite.',
    'room.joining': 'Joining the room…', 'room.createdText': 'Your room is ready. Send this invite to your friends so they can join.',
    'room.inviteTitle': 'Invite friends', 'room.inviteLabel': 'Invite', 'room.inviteHint': 'The invite contains the server address, its password and the room code. Anyone with it can join, so share it only with friends.',
    'room.code': 'Room code', 'room.copyInvite': 'Copy invite', 'room.copyCode': 'Copy the room code', 'room.inviteBtn': 'Invite',
    'room.leave': 'Leave room', 'room.leaveConfirm': 'Leave this room? You can come back from “Your rooms”.',
    'room.st.live': 'Live', 'room.st.offline': 'Reconnecting…', 'room.st.connecting': 'Connecting…',
    'room.tab.maps': 'Card maps', 'room.tab.notes': 'Notes', 'room.tab.plans': 'Plans', 'room.tab.chat': 'Chat',
    'room.online': '1 online|{n} online', 'room.focusingN': '1 person is focusing right now|{n} people are focusing right now', 'room.you': '(you)',
    'room.focusing': 'Focusing', 'room.onBreak': 'On a break', 'room.idle': 'Not studying',
    'room.importMap': 'Share my map', 'room.noMaps': 'No shared maps yet', 'room.noMapsText': 'Make a map together, or share one of your card maps.',
    'room.delMap': 'Delete the shared map “{name}” for everyone?', 'room.mapEmpty': 'Add a card, or double-click anywhere. Everyone in the room sees it live.',
    'room.saveMap': 'Save to my cards', 'room.saveMapHint': 'Copy this map and its cards into your own flashcards',
    'room.savedMine': '{n} cards saved to your deck “{name}”', 'room.nothingToImport': 'You have nothing to share here yet.',
    'room.importNote': 'Share a note', 'room.noNotes': 'No shared notes yet', 'room.noNotesText': 'Write notes together. Everyone sees the changes.',
    'room.editedBy': 'last edit: {name}',
    'room.importPlan': 'Share my plan', 'room.noPlans': 'No shared plans yet', 'room.noPlansText': 'Plan a project together and fill the cells as you go.',
    'room.planHint': 'Click a cell when it is done · right-click for in progress. Everyone sees it live.',
    'room.chatPh': 'Write a message…', 'room.chatEmpty': 'No messages yet. Say hi!',
    'room.sys.map': 'made the map “{name}”', 'room.sys.note': 'shared the note “{name}”', 'room.sys.plan': 'made the plan “{name}”', 'room.sys.shared': 'shared “{name}”',
    'room.err.key': 'Wrong server password.', 'room.err.notfound': 'No room with that code on this server.', 'room.err.notserver': 'That address is not a Planorwise room server.',
    'room.err.full': 'The server or room is full.', 'room.err.network': 'Can\'t reach the server. Check the address and your internet.', 'room.err.other': 'Something went wrong. Try again.',

    'map.decksTab': 'Decks', 'map.tab': 'Card map', 'map.sub': 'Put flashcards on a map and connect the ideas that belong together.',
    'map.none': 'No maps yet', 'map.new': 'New map', 'map.namePh': 'e.g. Cell biology overview', 'map.delete': 'Delete map',
    'map.deleteConfirm': 'Delete the map “{name}”? The cards themselves are kept.',
    'map.libHint': 'Drag a card onto the map, or click it.', 'map.noMatch': 'No cards match.', 'map.noCards': 'You have no flashcards yet. Add one with “Add card”.',
    'map.addCard': 'Add card', 'map.count': '{n} cards · {m} links', 'map.fit': 'Show everything', 'map.study': 'Study this map',
    'map.emptyTitle': 'Your map is empty', 'map.emptyText': 'Drag cards here from the list, or double-click anywhere to write a new card.',
    'map.hint': 'Drag the dot on a card to another card to connect them · double-click a card to flip it · drag the background to move · scroll to zoom',
    'map.firstTitle': 'Map your knowledge', 'map.firstText': 'Make a map, place your flashcards on it and draw lines between cards that are related.',
    'map.flip': 'Flip (show the answer)', 'map.remove': 'Take off the map (the card is kept)', 'map.connect': 'Drag to another card to connect',
    'map.labelPh': 'Name this link, e.g. "causes"', 'map.unlink': 'Remove link', 'map.makeFirst': 'Make a map first.',

    'subj.title': 'Subjects', 'subj.sub': 'Make a subject, upload its lectures, and see how much you have finished.',
    'subj.new': 'New subject', 'subj.edit': 'Edit subject', 'subj.upload': 'Upload lectures', 'subj.namePh': 'e.g. Biology, Anatomy, English',
    'subj.lectures': '1 lecture|{n} lectures', 'subj.doneOf': '{n} of {m} lectures finished', 'subj.next': 'Next:',
    'subj.allDone': 'All lectures finished!', 'subj.other': 'Other documents',
    'subj.emptyTitle': 'Start with a subject', 'subj.emptyText': 'Make a subject (like Biology), then upload its lectures: PDF, Word or PowerPoint. Each subject shows how much you have finished.',
    'subj.dropTitle': 'Drop lectures for {name} here', 'subj.markDone': 'Mark finished', 'subj.markUndone': 'Mark not finished',
    'subj.finished': 'Finished', 'subj.up': 'Move up', 'subj.down': 'Move down', 'subj.move': 'Move to subject',
    'subj.studied': '{d} studied', 'subj.continue': 'Continue', 'subj.noLectures': 'No lectures yet',
    'subj.noLecturesText': 'Upload the lectures of this subject. Reaching the last page marks a lecture as finished.',
    'subj.allDoneToast': 'Subject complete! Every lecture is finished.', 'subj.lectureDone': '“{name}” finished · {n} of {m} lectures',
    'subj.delete': 'Delete subject', 'subj.created': 'Subject “{name}” created. Now upload its lectures.',
    'subj.deleteConfirm': 'Delete the subject “{name}”? Its lectures are kept under Other documents.',

    'color.yellow': 'Yellow', 'color.green': 'Green', 'color.blue': 'Blue', 'color.pink': 'Pink', 'color.purple': 'Purple',

    'note.placeholder': 'Start typing your notes…', 'note.saved': 'Saved', 'note.bold': 'Bold', 'note.italic': 'Italic',
    'note.underline': 'Underline', 'note.strike': 'Strikethrough', 'note.h1': 'Heading', 'note.h2': 'Subheading', 'note.quote': 'Quote',
    'note.list': 'Bullet list', 'note.olist': 'Numbered list', 'note.checklist': 'Checklist', 'note.highlighter': 'Highlight',
    'note.eraser': 'Clear formatting',

    'nb.title': 'Notebook', 'nb.new': 'New note', 'nb.untitled': 'Untitled note', 'nb.emptyTitle': 'Your notebook is empty',
    'nb.emptyText': 'Write anything: summaries, to-dos, ideas. Notes save by themselves.',

    'cards.sub': 'Learn with flip cards. Cards you know come back less often.', 'cards.newDeck': 'New deck', 'cards.deck': 'Deck',
    'cards.deckPh': 'e.g. Biology, English words', 'cards.editDeck': 'Edit deck', 'cards.deleteDeck': 'Delete “{name}” and its {n} cards?',
    'cards.reset': 'Reset progress', 'cards.resetDone': 'Progress reset', 'cards.emptyTitle': 'No decks yet',
    'cards.emptyText': 'Make a deck, add question-and-answer cards, and study them with spaced repetition.',
    'cards.dueUnit': 'due', 'cards.cardsUnit': 'cards', 'cards.study': 'Study now', 'cards.practice': 'Practice',
    'cards.studyAll': 'Study all ({n})', 'cards.studyN': 'Study {n}', 'cards.browse': 'Browse cards', 'cards.add': 'Add card',
    'cards.added': 'Card added', 'cards.deleted': 'Card deleted', 'cards.editCard': 'Edit card', 'cards.addMore': 'Keep adding after saving',
    'cards.front': 'Question', 'cards.back': 'Answer', 'cards.frontPh': 'A question or a term…', 'cards.backPh': 'The answer…',
    'cards.newDeckNamed': 'New deck: {name}', 'cards.import': 'Import',
    'cards.importHelp': 'One card per line. Separate the question and the answer with a tab, |, ; or " - ". You can paste from Excel.',
    'cards.importPh': 'photosynthesis | how plants make food\nmitochondria | the power plant of the cell',
    'cards.importCount': '1 card found|{n} cards found', 'cards.imported': '1 card imported|{n} cards imported',
    'cards.deckLine': '{n} cards · {d} due · {l} learned', 'cards.box': 'Box {n}', 'cards.newBox': 'New cards',
    'cards.everyDays': 'Reviewed every {n} days', 'cards.dueNow': 'Due now', 'cards.inMin': 'in {n} min', 'cards.inHours': 'in {n}h',
    'cards.inDays': 'in 1 day|in {n} days', 'cards.noCards': 'No cards in this deck',
    'cards.noCardsText': 'Add cards one by one, import a list, or make them from highlights in Study.',
    'cards.nothingDue': 'Nothing to review right now', 'cards.allDecks': 'All decks', 'cards.tapFlip': 'Click or press Space to flip',
    'cards.again': 'Again', 'cards.hard': 'Hard', 'cards.good': 'Good', 'cards.easy': 'Easy',
    'cards.keysHint': 'Space flips · 1–4 rates · Esc stops', 'cards.doneTitle': 'Session complete!',
    'cards.doneText': 'You reviewed {n} cards in {m} min.', 'cards.right': 'Right', 'cards.wrong': 'Wrong', 'cards.accuracy': 'Accuracy',

    'tasks.sub': 'Name your tasks and pick their colours.', 'tasks.addPh': 'New task name, e.g. Math, Reading, Project',
    'tasks.added': 'Task “{name}” added', 'tasks.archive': 'Archive', 'tasks.unarchive': 'Restore', 'tasks.current': 'Now',
    'tasks.total': 'All time', 'tasks.last14': 'Last 14 days', 'tasks.startWith': 'Start the timer on this task',
    'tasks.showArchived': 'Show archived ({n})', 'tasks.emptyTitle': 'No tasks yet',
    'tasks.emptyText': 'Name what you work on. Each task gets its own colour in every chart.',

    'stats.sub': 'See how you are doing, and whether you are getting better or slower.',
    'stats.k.day': 'Day', 'stats.k.week': 'Week', 'stats.k.month': 'Month', 'stats.k.year': 'Year',
    'stats.prev': 'Previous', 'stats.next': 'Next', 'stats.current': 'Back to now', 'stats.total': 'Total focus', 'stats.vsPrev': 'vs the one before',
    'stats.avg': 'Daily average', 'stats.perDay': 'per day', 'stats.goalDays': 'Goal days', 'stats.goalOf': 'days with {d} or more',
    'stats.best': 'Best day', 'stats.sessions': 'Sessions', 'stats.breaks': 'Breaks: {d}', 'stats.focusOver': 'Focus over time',
    'stats.byTaskNote': 'Bars are split by task colour. Click a bar to see that day.', 'stats.goalLine': 'Goal {d}',
    'stats.noData': 'No focus time here yet', 'stats.noDataText': 'Start a session and your chart will grow here.',
    'stats.byTask': 'By task', 'stats.whenFocus': 'When you focus', 'stats.peak': 'You focus most around {h}.',
    'stats.consistency': 'Consistency', 'stats.last26': 'Last 6 months', 'stats.less': 'Less', 'stats.more': 'More',
    'stats.history': 'Named history', 'stats.showMore': 'Show more', 'stats.sessionsIn': 'Sessions', 'stats.noSessions': 'No sessions in this period',
    'stats.live': 'Running', 'stats.deleteSession': 'Delete session “{name}”?', 'stats.sessionDeleted': 'Session deleted',
    'stats.new': 'new', 'stats.same': 'same',

    'keys.sub': 'Hotkeys, quick launch and keyboard tips.', 'keys.global': 'Global hotkeys',
    'keys.globalHint': 'They work even when Planorwise is in the background.', 'keys.change': 'Change', 'keys.clear': 'Remove',
    'keys.none': 'Not set', 'keys.press': 'Press keys…', 'keys.taken': 'In use',
    'keys.takenTip': 'Another app already uses this hotkey. Pick a different one.', 'keys.saved': 'Saved: {k}',
    'keys.needMod': 'Use Ctrl or Alt with a key (or an F key).',
    'keys.a.toggle': 'Start / pause', 'keys.a.timestamp': 'Add timestamp', 'keys.a.widget': 'Show / hide widget',
    'keys.a.app': 'Open Planorwise', 'keys.a.end': 'End & save session',
    'keys.d.toggle': 'Starts the timer, or pauses it for a break.', 'keys.d.timestamp': 'Marks the current time in the session.',
    'keys.d.widget': 'Puts the floating timer on screen or hides it.', 'keys.d.app': 'Brings this window to the front.',
    'keys.d.end': 'Saves the session and resets to zero.',
    'keys.launch': 'Quick launch', 'keys.addLaunch': 'Add shortcut', 'keys.editLaunch': 'Edit shortcut',
    'keys.launchHint': 'One click opens it. Mark one as auto to open it every time you start a session.',
    'keys.launchEmpty': 'No shortcuts yet', 'keys.launchEmptyText': 'Add websites, apps, files or folders you use while studying.',
    'keys.autoBadge': 'Auto', 'keys.target': 'Website or path', 'keys.namePh': 'e.g. Class notes',
    'keys.pickFile': 'File', 'keys.pickApp': 'App', 'keys.pickFolder': 'Folder', 'keys.auto': 'Open automatically when a session starts',
    'keys.inApp': 'Keys inside the app', 'keys.r.nav': 'Switch section', 'keys.r.space': 'Start / pause the timer',
    'keys.r.esc': 'Close a dialog', 'keys.r.zoom': 'Zoom documents', 'keys.r.hl': 'Highlight the selected text',
    'keys.r.slides': 'Next / previous slide', 'keys.r.grade': 'Rate a flashcard', 'keys.r.save': 'Save notes now', 'keys.r.addCard': 'Save a card',
  };

  const ckb = {
    'sessionN': 'دانیشتنی {n}',
    'task.general': 'گشتی',

    'common.add': 'زیادکردن', 'common.all': 'هەموو', 'common.back': 'گەڕانەوە', 'common.cancel': 'پاشگەزبوونەوە', 'common.close': 'داخستن',
    'common.color': 'ڕەنگ', 'common.confirmDelete': '«{name}» بسڕدرێتەوە؟', 'common.custom': 'دڵخواز', 'common.delete': 'سڕینەوە',
    'common.done': 'تەواو', 'common.edit': 'دەستکاری', 'common.hoursN': '{n} کاتژمێر', 'common.name': 'ناو', 'common.none': 'هیچ',
    'common.off': 'کوژاوە', 'common.rename': 'گۆڕینی ناو', 'common.save': 'پاشەکەوت', 'common.search': 'گەڕان', 'common.undo': 'گەڕاندنەوە',

    'dur.h': 'ک', 'dur.m': 'خ', 'dur.s': 'چ',
    'unit.sec': 'چرکە', 'unit.min': 'خولەک', 'unit.hr': 'کاتژمێر',
    'time.am': 'پ.ن', 'time.pm': 'د.ن',
    'ago.min': 'پێش {n} خولەک', 'ago.hour': 'پێش {n} کاتژمێر', 'ago.day': 'پێش {n} ڕۆژ',

    'about.text': 'کارەکانت پلان بکە، بە کاتژمێرەکە سەرنج بدە، بەڵگەنامەکانت بخوێنەوە و ببینە چۆن باشتر دەبیت.',
    'about.version': 'وەشانی {v}',

    'act.start': 'دەستپێکردن', 'act.break': 'وەستان (پشوو)', 'act.resume': 'بەردەوامبوون', 'act.timestamp': 'تۆمارکردنی کات',
    'act.end': 'کۆتایی و پاشەکەوتی دانیشتن', 'act.rewind': '{d} بۆ دواوە', 'act.forward': '{d} بۆ پێشەوە',

    'app.dark': 'تاریک', 'app.light': 'ڕووناک', 'app.auto': 'وەک سیستەم',

    'status.idle': 'ئامادە', 'status.focus': 'سەرنج', 'status.break': 'پشوو', 'status.paused': 'وەستاوە', 'status.ready': 'پشوو تەواو',

    'mode.stopwatch': 'کاتپێو', 'mode.countdown': 'ژمێرەری پێچەوانە', 'mode.pomodoro': 'پۆمۆدۆرۆ',
    'mode.stopwatch.d': 'لە سفرەوە دەژمێرێت، دەتوانیت ئامانجیش دابنێیت.',
    'mode.countdown.d': 'بە پێچەوانە دەژمێرێت و کە کات تەواو بوو دانیشتنەکە پاشەکەوت دەکات.',
    'mode.pomodoro.d': 'بلۆکی سەرنج لەگەڵ پشووی کورت و درێژ.',

    'nav.home': 'سەرەکی', 'nav.timer': 'کاتژمێر', 'nav.planner': 'پلاندانان', 'nav.study': 'خوێندن', 'nav.cards': 'کارتەکان',
    'nav.tasks': 'ئەرکەکان', 'nav.stats': 'ئامار', 'nav.shortcuts': 'کورتەڕێکان', 'nav.settings': 'ڕێکخستنەکان',

    'tray.hideWidget': 'شاردنەوەی ویجێت', 'tray.showWidget': 'پیشاندانی ویجێت', 'tray.openApp': 'کردنەوەی Planorwise',
    'tray.resetPos': 'گەڕاندنەوەی شوێنی ویجێت', 'tray.quit': 'داخستنی تەواو',

    'n.pomoDone': 'پۆمۆدۆرۆی {n} تەواو بوو', 'n.takeLong': 'پشوویەکی درێژ بدە ({n} خولەک).', 'n.takeShort': 'پشوویەکی کورت بدە ({n} خولەک).',
    'n.breakOver': 'پشوو تەواو بوو', 'n.backToFocus': 'بگەڕێوە بۆ سەرنج.', 'n.pressResume': 'کاتێک ئامادە بوویت دوگمەی دەستپێکردن دابگرە.',
    'n.sessionDone': 'دانیشتن تەواو بوو', 'n.sessionRestarted': 'گەیشتە {n} کاتژمێر. «{name}» پاشەکەوت کرا و دانیشتنێکی نوێ لە سفرەوە دەستی پێکرد.',
    'n.timeUp': 'کات تەواو بوو', 'n.countdownDone': '«{name}» تەواو بوو و پاشەکەوت کرا.',
    'n.targetHit': 'گەیشتیتە ئامانج', 'n.targetHitBody': '{d} سەرنجت دا. بەردەوام بە یان پشوو بدە.',
    'n.eyes': 'چاوەکانت پشوو پێبدە', 'n.eyesBody': 'بۆ 20 چرکە سەیری شتێکی دوور بکە.',
    'n.paused': 'کاتژمێر وەستا', 'n.pausedSleep': 'کۆمپیوتەرەکە چووە دۆخی خەو، بۆیە دانیشتنەکە وەستا. بۆ بەردەوامبوون دوگمەی دەستپێکردن دابگرە.',
    'n.stillRunning': 'Planorwise هێشتا کار دەکات', 'n.trayHint': 'بۆ پیشاندانەوەی ویجێت، کرتە لە ئایکۆنی Planorwise بکە لە تەنیشت کاتژمێری ویندۆز.',

    'w.timestamp': 'تۆماری کات', 'w.clickHere': 'لێرە کرتە بکە', 'w.clickHereN': 'لێرە کرتە بکە · {n}', 'w.target': 'کاتی ئامانج: {d}',
    'w.targetDone': 'گەیشتیتە ئامانج: {d}', 'w.endsAt': 'کۆتایی: {t}', 'w.left': '{d} ماوە', 'w.countdownOf': 'ژمێرەر: {d}',
    'w.pomoFocus': 'سەرنجی {n} لە {m}', 'w.short': 'پشووی کورت', 'w.long': 'پشووی درێژ', 'w.breakFor': 'پشوو · {d}',
    'w.breakOver': 'پشوو تەواو · دەستپێبکە', 'w.marked': 'تۆمارکرا · {t}', 'w.saved': 'پاشەکەوت کرا · {d}', 'w.today': 'ئەمڕۆ {d} لە {g}',
    'w.pickTask': 'گۆڕینی ئەرک', 'w.newTask': 'ئەرکی نوێ…', 'w.menu': 'زیاتر', 'w.hide': 'شاردنەوە (بەردەوام دەبێت)',
    'w.openApp': 'کردنەوەی Planorwise', 'w.locked': 'قوفڵە: کرتەکان تێدەپەڕن. لە ئایکۆنەکەی تەنیشت کاتژمێری ویندۆز بیکەرەوە.',
    'w.endTip': 'کۆتایی و پاشەکەوتی دانیشتن', 'w.endAgain': 'دووبارە کرتە بکە بۆ کۆتایی', 'w.dblCompact': 'دوو کرتە بۆ بینینی بچووک',

    'set.lock': 'قوفڵکردنی ویجێت (کرتەکان تێدەپەڕن)', 'set.theme': 'ڕووکار', 'set.layout': 'شێوازی کاتژمێر', 'set.compact': 'ویجێتی بچووک',
    'set.sub': 'Planorwise بکە بە هی خۆت.', 'set.language': 'زمان', 'set.look': 'شێوە و ڕووکار',
    'set.themeHint': 'ڕووکارەکان ویجێت، کارتەکان و ڕەنگی سەرەکی دەگۆڕن.',
    'set.widget': 'ویجێتی سەر شاشە', 'set.layoutHint': 'ستوونی چرکە لە سەر خولەک پیشان دەدات؛ ئاسایی 00:00 پیشان دەدات.',
    'set.opacity': 'چڕی پاشبنەما', 'set.opacityHint': 'کەمتر = ڕوونتر.', 'set.scale': 'قەبارەی ویجێت',
    'set.compactHint': 'تەنها کات و دوگمەی دەستپێکردن. دوو کرتە لەسەر ژمارەکان بۆ گۆڕین.',
    'set.onTop': 'هەمیشە لە سەرەوە', 'set.autoHide': 'دوگمەکان تەنها کاتی هێنانە سەری ماوس', 'set.lockHint': 'لێرە یان لە ئایکۆنەکەی تەنیشت کاتژمێری ویندۆز بیکەرەوە.',
    'set.lockedToast': 'ویجێت قوفڵ کرا. لە ئایکۆنەکەی تەنیشت کاتژمێری ویندۆز بیکەرەوە.',
    'set.day': 'ڕۆژ و ئامانج', 'set.goal': 'ئامانجی ڕۆژانە', 'set.goalHint': 'ئەو کاتی سەرنجەی ڕۆژانە دەتەوێت.',
    'set.dayStart': 'ڕۆژ دەست پێدەکات لە', 'set.dayStartHint': 'بۆ شەوانی درەنگ: کارکردن دوای نیوەشەو بۆ ڕۆژی پێشوو حیساب دەکرێت.',
    'set.weekStart': 'هەفتە دەست پێدەکات بە', 'set.clock24': 'کاتی 24 کاتژمێری',
    'set.alerts': 'دەنگ و بیرخستنەوە', 'set.sound': 'دەنگی زەنگ', 'set.soundHint': 'کاتێک بلۆکێک یان پشوویەک تەواو دەبێت لێدەدرێت.',
    'set.notifications': 'ئاگادارکردنەوەی سەر مێز', 'set.eye': 'بیرخستنەوەی پشووی چاو', 'set.eyeHint': 'بیرخستنەوەیەکی نەرم بۆ ئەوەی چاو لە شاشە لابدەیت.',
    'set.every': 'هەر {n} خولەک', 'set.login': 'دەستپێکردن لەگەڵ ویندۆز', 'set.loginHint': 'کاتێک کۆمپیوتەرەکەت هەڵدەکەیت ویجێتەکە بکرێتەوە.',
    'set.data': 'داتا و یەدەگ', 'set.dataHint': 'هەموو شتێک لەسەر ئەم کۆمپیوتەرە دەمێنێتەوە. یەدەگ بگرە بۆ گواستنەوە بۆ کۆمپیوتەرێکی تر یان بۆ پاراستنی.',

    'layout.stacked': 'ستوونی', 'layout.classic': 'ئاسایی 00:00',
    'theme.violet': 'Planorwise', 'theme.glass': 'شووشە', 'theme.ocean': 'زەریا', 'theme.aurora': 'ئەورۆرا', 'theme.midnight': 'نیوەشەو',
    'theme.sunset': 'ئاوابوون', 'theme.forest': 'دارستان', 'theme.rose': 'گوڵ', 'theme.neon': 'نیۆن', 'theme.paper': 'کاغەز',
    'theme.sand': 'لم', 'theme.mono': 'ڕەش و سپی', 'theme.clear': 'ڕوون',

    'data.exportCsv': 'هەناردەی CSV (ئێکسڵ)', 'data.backup': 'یەدەگگرتنی داتا', 'data.restore': 'گەڕاندنەوەی یەدەگ', 'data.folder': 'کردنەوەی فۆڵدەری داتا',
    'data.restored': 'یەدەگ گەڕێنرایەوە', 'data.invalid': 'ئەو فایلە یەدەگی Planorwise نییە.',

    'period.day': 'ئەمڕۆ', 'period.week': 'ئەم هەفتەیە', 'period.month': 'ئەم مانگە', 'period.year': 'ئەمساڵ',
    'period.rename': 'ناونانی ئەم ماوەیە', 'period.renameTitle': 'ناوێکی لێبنێ', 'period.weekName': 'هەفتەی {n} · {a} – {b}',
    'period.vs.day': 'بەراورد بە دوێنێ تا ئەم کاتە', 'period.vs.week': 'بەراورد بە هەفتەی ڕابردوو تا ئێستا', 'period.vs.month': 'بەراورد بە مانگی ڕابردوو تا ئێستا', 'period.vs.year': 'بەراورد بە پار تا ئێستا',

    'home.morning': 'بەیانیت باش', 'home.afternoon': 'نیوەڕۆت باش', 'home.evening': 'ئێوارەت باش', 'home.night': 'شەوت باش',
    'home.streak': 'ڕۆژ بە دوای یەکدا', 'home.streakTip': 'ئەو ڕۆژانەی بە دوای یەکدا گەیشتیتە ئامانجی ڕۆژانە',
    'home.started': 'دەستی پێکرد {t}', 'home.idleHint': 'بۆ دەستپێکردنی دانیشتن دوگمەی دەستپێکردن دابگرە.', 'home.setup': 'ڕێکخستنی کاتژمێر',
    'home.todayByTask': 'ئەمڕۆ بەپێی ئەرک', 'home.ofGoal': 'لە {g}', 'home.noFocusToday': 'ئەمڕۆ هێشتا هیچ کاتێکی سەرنجت نییە.',
    'home.thisWeek': 'ئەم هەفتەیە', 'home.allStats': 'هەموو ئامارەکان', 'home.noPlans': 'لە پلاندانان خشتەیەکی پلان دروست بکە.',
    'home.cardsDue': 'کارت بۆ پێداچوونەوە', 'home.continue': 'بەردەوامبوون لە خوێندن', 'home.noDocs': 'لە بەشی خوێندن فایلێکی PDF، Word یان PowerPoint بکەرەوە.',

    'timer.mode': 'جۆری کاتژمێر', 'timer.sub': 'هەڵبژێرە کاتژمێرەکە چۆن کار بکات.', 'timer.modeLive': 'گۆڕینی لەسەر دانیشتنی ئێستاش جێبەجێ دەبێت.',
    'timer.target': 'ئامانج', 'timer.targetHint': 'کاتێک گەیشتیتێ زەنگێک لێدەدرێت.', 'timer.restart': 'دەستپێکردنەوە دوای',
    'timer.restartHint': 'دانیشتنە درێژەکان پاشەکەوت دەکرێن و لە سفرەوە دەست پێدەکەنەوە.', 'timer.never': 'هەرگیز',
    'timer.duration': 'درێژی ژمێرەر', 'timer.durationHint': 'دانیشتنەکە لە سفردا کۆتایی دێت و پاشەکەوت دەکرێت.', 'timer.customHint': 'کاتژمێر و خولەک',
    'timer.focusLen': 'سەرنج', 'timer.shortLen': 'پشووی کورت', 'timer.longLen': 'پشووی درێژ', 'timer.longEvery': 'پشووی درێژ دوای',
    'timer.blocks': 'بلۆک', 'timer.cycleTotal': 'خولێکی تەواو: {d}', 'timer.autoFocus': 'دوای پشوو بلۆکی سەرنجی داهاتوو خۆکارانە دەست پێبکات',
    'timer.options': 'هەڵبژاردنەکان', 'timer.skipStep': 'هەنگاوی بازدان', 'timer.skipHint': 'دوگمەکانی دواوە و پێشەوە چەند باز دەدەن.',
    'timer.ambient': 'دەنگی پاشبنەما', 'timer.ambientHint': 'دەنگی ژاوەژاو یان باران بۆ یارمەتیدانی سەرنج.', 'timer.volume': 'بەرزی دەنگ',
    'timer.onlyFocus': 'تەنها لە کاتی سەرنجدا', 'timer.nextSession': 'دانیشتنی داهاتوو', 'timer.sessionName': 'ناوی دانیشتن',
    'timer.nextHint': 'بەتاڵی بهێڵەوە بۆ بەکارهێنانی «دانیشتنی N».', 'timer.thisSession': 'ئەم دانیشتنە', 'timer.started': 'دەستی پێکرد',
    'timer.breaks': 'پشووەکان', 'timer.timestamps': 'کاتە تۆمارکراوەکان', 'timer.noMarks': 'دوگمەی ئاڵا دابگرە بۆ تۆمارکردنی ساتەکانی دانیشتنەکە.',
    'timer.endTitle': 'ئەم دانیشتنە کۆتایی پێبهێنرێت؟', 'timer.endText': '«{name}» بە {d} سەرنجەوە پاشەکەوت بکرێت و کاتژمێرەکە بگەڕێتەوە سفر؟',
    'timer.taskSet': 'ئێستا کار لەسەر «{name}» دەکەیت',

    'sound.off': 'کوژاوە', 'sound.white': 'دەنگی سپی', 'sound.pink': 'دەنگی پەمەیی', 'sound.brown': 'دەنگی قاوەیی', 'sound.rain': 'باران',

    'plan.sub': 'ئامانجێک بکە بە خشتەیەک لە خانە و لە کاتی کارکردندا پڕی بکەرەوە.', 'plan.new': 'پلانی نوێ', 'plan.create': 'دروستکردن',
    'plan.created': 'پلان دروستکرا', 'plan.deleted': 'پلان سڕایەوە', 'plan.duplicate': 'لەبەرگرتنەوە',
    'plan.emptyTitle': 'شتێک پلان بکە',
    'plan.emptyText': 'پلان خشتەیەکە لە خانە. هەر خانەیەک بەشێکە لە کار؛ خانەی زیاتر واتە کاری زیاتر. لە کاتی کارکردندا پڕیان بکەرەوە و سەیری زیادبوونی ڕێژەکە بکە.',
    'plan.cellsDone': '{n} لە {m} خانە', 'plan.cellsTotal': '{n} خانە کار', 'plan.hoursTotal': '{d} سەرنج',
    'plan.of': 'لە {n} خانە تەواو بووە', 'plan.left': '{n} ماوە', 'plan.half': '{n} لە ژێر کاردا',
    'plan.daysLeft': '{n} ڕۆژ ماوە', 'plan.perDay': 'ڕۆژانە {n} خانە بۆ تەواوکردن', 'plan.overdue': 'دواوادە بەسەرچووە',
    'plan.cellIs': '1 خانە = {d} لەسەر {task}', 'plan.size': 'قەبارە', 'plan.rows': 'ڕیز', 'plan.cols': 'ستوون',
    'plan.hint': 'بۆ پڕکردنەوەی خانەکان کرتە بکە یان ڕایبکێشە. کرتەی ڕاست خانەکە وەک «لە ژێر کاردا» نیشان دەکات. دوو کرتە لەسەر ناوی ڕیز یان ستوون بۆ گۆڕینی ناوەکەی.',
    'plan.autoHint': 'ئەم پلانە خۆی پڕ دەبێتەوە: هەر بڕێک کاتی سەرنج لەسەر ئەرکە بەستراوەکە خانەیەک پڕ دەکاتەوە.',
    'plan.manual': 'پڕکردنەوە بە دەست', 'plan.timed': 'پڕکردنەوە لە کاتی سەرنج', 'plan.task': 'ئەرکی بەستراو', 'plan.cellMin': 'خولەک بۆ هەر خانەیەک',
    'plan.deadline': 'دواوادە', 'plan.fillAll': 'پڕکردنەوەی هەموو', 'plan.clear': 'پاککردنەوەی هەموو', 'plan.clearConfirm': 'هەموو خانەکانی ئەم پلانە بەتاڵ بکرێنەوە؟',
    'plan.startTask': 'دەستپێکردنی کاتژمێر لەسەر ئەم ئەرکە', 'plan.note': 'تێبینی', 'plan.renameRow': 'گۆڕینی ناوی ڕیز', 'plan.renameCol': 'گۆڕینی ناوی ستوون',
    'plan.namePh': 'بۆ نموونە: تاقیکردنەوەی کۆتایی بایۆلۆژی',
    'plan.tpl.blank': 'خشتەی بەتاڵ', 'plan.tpl.blank.d': 'هەر ژمارەیەک ڕیز × ستوون',
    'plan.tpl.course': 'کتێب یان کۆرس', 'plan.tpl.course.d': 'بەشەکان × خوێندنەوە، تێبینی، ڕاهێنان، پێداچوونەوە',
    'plan.tpl.habit': 'بەدواداچوونی خوو', 'plan.tpl.habit.d': '4 هەفتە × 7 ڕۆژ',
    'plan.tpl.exam': 'ئامادەکاری تاقیکردنەوە', 'plan.tpl.exam.d': 'بابەتەکان × یەکەکان',
    'plan.tpl.hours': 'ئامانجی کاتژمێر', 'plan.tpl.hours.d': 'لە کاتی سەرنج پڕ دەبێتەوە: 1 خانە = 30 خولەک',
    'plan.tpl.read': 'خوێندنەوە', 'plan.tpl.notes': 'تێبینی', 'plan.tpl.practice': 'ڕاهێنان', 'plan.tpl.review': 'پێداچوونەوە',
    'plan.tpl.chapter': 'بەشی {n}', 'plan.tpl.week': 'هەفتەی {n}', 'plan.tpl.subject': 'بابەتی {n}', 'plan.tpl.unit': 'یەکەی {n}',

    'study.sub': 'سلاید، PDF و فایلی Word بخوێنەوە. نیشان بکە، تێبینی بنووسە، کارت دروست بکە.', 'study.openDoc': 'کردنەوەی بەڵگەنامە',
    'study.allDocs': 'هەموو بەڵگەنامەکان', 'study.docs': 'بەڵگەنامەکان', 'study.dropTitle': 'فایلەکان لێرە دابنێ',
    'study.dropText': 'PDF، Word (.docx، .doc) و PowerPoint (.pptx، .ppt)، یان کرتە بکە بۆ هەڵبژاردن.',
    'study.emptyTitle': 'ڕەفەی خوێندنەکەت بەتاڵە',
    'study.emptyText': 'سلاید، PDF یان فایلی Word بکەرەوە. نیشانی بکە، تێبینی بنووسە و نیشانەکراوەکان بکە بە کارت.',
    'study.converting': 'ئامادەکردن…', 'study.failed': 'نەتوانرا بگۆڕدرێت', 'study.missing': 'فایلەکە نەماوە', 'study.simple': 'بینینی سادە',
    'study.retry': 'دووبارە هەوڵبدەرەوە', 'study.openOriginal': 'کردنەوە لە بەرنامەی خۆی', 'study.reveal': 'پیشاندان لە فۆڵدەر',
    'study.remove': 'لابردن لە کتێبخانە', 'study.removeConfirm': '«{name}» لەگەڵ نیشانە و تێبینییەکانی لابدرێت؟ فایلە ڕەسەنەکە ناسڕدرێتەوە.',
    'study.added': '{n} بەڵگەنامە زیادکرا', 'study.unsupported': 'ئەو فایلانە پشتگیری ناکرێن.',
    'study.notReady': 'هێشتا ئەم فایلە ئامادە دەکرێت…', 'study.never': 'هێشتا نەکراوەتەوە', 'study.pageOf': 'لاپەڕەی {n} لە {m}',
    'study.pageN': 'لاپەڕەی {n}', 'study.slideN': 'سلایدی {n}', 'study.loading': 'کردنەوە…', 'study.cantOpen': 'نەتوانرا ئەم بەڵگەنامەیە بکرێتەوە',
    'study.zoomIn': 'گەورەکردن', 'study.zoomOut': 'بچووککردن', 'study.fit': 'گونجاندن لەگەڵ پانی', 'study.slides': 'بینینی سلاید',
    'study.marker': 'نیشانکەر: دەقی هەڵبژێردراو یەکسەر نیشان دەکرێت. کرتەی ڕاست بۆ گۆڕینی ڕەنگ.',
    'study.markerOn': 'نیشانکەر هەڵکرا', 'study.markerOff': 'نیشانکەر کوژایەوە', 'study.studiedTip': 'ئەو کاتەی بە خوێندنەوەی ئەم بەڵگەنامەیە بەسەرت برد',
    'study.withTimer': 'خوێندن لەگەڵ کاتژمێر', 'study.togglePanel': 'پیشاندان یان شاردنەوەی تێبینی', 'study.notes': 'تێبینی', 'study.highlights': 'نیشانەکان',
    'study.notesPh': 'تێبینی بۆ ئەم بەڵگەنامەیە. دەق هەڵبژێرە و دوگمەی وتە بەکاربهێنە بۆ ئەوەی لێرە زیاد بکرێت.',
    'study.addNote': 'زیادکردنی تێبینی', 'study.notePh': 'تێبینییەکەت دەربارەی ئەم بەشە…', 'study.makeCard': 'دروستکردنی کارت',
    'study.toNotes': 'وەک وتە بۆ تێبینی', 'study.copy': 'لەبەرگرتنەوە', 'study.copied': 'لەبەرگیرایەوە', 'study.hlDeleted': 'نیشانە لابرا',
    'study.noHl': 'دەق لە بەڵگەنامەکەدا هەڵبژێرە بۆ نیشانکردنی.', 'study.allToNotes': 'هەمووی بۆ تێبینی',
    'study.simpleNote': 'Microsoft Office نەدۆزرایەوە، بۆیە ئەمە بینینێکی سادەیە (دەق و وێنە). بۆ شێوەی تەواو Office دابمەزرێنە.',

    'nav.rooms': 'ژوورەکان',
    'room.sub': 'پێکەوە بخوێنن: نەخشەی کارت، تێبینی و پلان لەگەڵ هاوڕێکانت بە زیندوویی هاوبەش بکە.',
    'room.setupTitle': 'پەیوەندی بە ڕاژەکاری ژوورەکەتەوە بکە', 'room.setupText': 'بانگهێشتێک لە هاوڕێیەکەوە بلکێنە، یان ناونیشانی ڕاژەکاری ژووری Planorwise بنووسە.',
    'room.invite': 'بانگهێشت', 'room.invitePh': 'بانگهێشتێک بلکێنە (بە PW1. دەست پێدەکات)', 'room.orManual': 'یان خۆت بینووسە',
    'room.server': 'ناونیشانی ڕاژەکار', 'room.password': 'وشەی نهێنی ڕاژەکار', 'room.optional': '(ئەگەر هەیبێت)',
    'room.yourName': 'ناوەکەت', 'room.namePh': 'هاوڕێکانت چۆن دەتبینن', 'room.yourColor': 'ڕەنگەکەت', 'room.connect': 'پەیوەندیکردن',
    'room.helpTitle': 'چۆن ڕاژەکاری ژوور کار پێبکەم؟', 'room.helpText': 'فۆڵدەری "server" لە Planorwise کۆپی بکە بۆ ڕاژەکارەکەت، پاشان ئەم فەرمانانە جێبەجێ بکە (Node.js 18 یان نوێتر). لە پشت HTTPS دایبنێ (بۆ نموونە بە nginx یان Caddy) و ئەو ناونیشانە لێرە بەکاربهێنە.',
    'room.testing': 'پشکنینی ڕاژەکار…', 'room.connected': 'پەیوەندی کرا',
    'room.joinTitle': 'چوونە ناو ژوورێک', 'room.joinText': 'کۆدی ژوورێک یان بانگهێشتێک لە هاوڕێیەکەوە بلکێنە.', 'room.codePh': 'ABCDE-12345 یان PW1.…', 'room.join': 'چوونەژوورەوە',
    'room.yourRooms': 'ژوورەکانت', 'room.forget': 'لابردن لەم لیستە', 'room.noRooms': 'هێشتا هیچ ژوورێک نییە',
    'room.noRoomsText': 'ژوورێک دروست بکە، پاشان بانگهێشتەکە بۆ هاوڕێکانت بنێرە.', 'room.new': 'ژووری نوێ', 'room.roomNamePh': 'بۆ نموونە: گرووپی خوێندنی بایۆلۆژی',
    'room.connectedAs': 'ڕاژەکار {host} · تۆ {name}یت', 'room.change': 'گۆڕین', 'room.badCode': 'ئەمە کۆدی ژوور یان بانگهێشت نییە.',
    'room.joining': 'چوونە ناو ژوورەکە…', 'room.createdText': 'ژوورەکەت ئامادەیە. ئەم بانگهێشتە بۆ هاوڕێکانت بنێرە بۆ ئەوەی بێنە ژوورەوە.',
    'room.inviteTitle': 'بانگهێشتکردنی هاوڕێکان', 'room.inviteLabel': 'بانگهێشت', 'room.inviteHint': 'بانگهێشتەکە ناونیشانی ڕاژەکار، وشەی نهێنییەکەی و کۆدی ژوورەکەی تێدایە. هەرکەسێک هەیبێت دەتوانێت بێتە ژوورەوە، بۆیە تەنها لەگەڵ هاوڕێکانت هاوبەشی بکە.',
    'room.code': 'کۆدی ژوور', 'room.copyInvite': 'کۆپیکردنی بانگهێشت', 'room.copyCode': 'کۆپیکردنی کۆدی ژوور', 'room.inviteBtn': 'بانگهێشت',
    'room.leave': 'جێهێشتنی ژوور', 'room.leaveConfirm': 'ئەم ژوورە جێدەهێڵیت؟ دەتوانیت لە «ژوورەکانت»ەوە بگەڕێیتەوە.',
    'room.st.live': 'زیندوو', 'room.st.offline': 'پەیوەندیکردنەوە…', 'room.st.connecting': 'پەیوەندیکردن…',
    'room.tab.maps': 'نەخشەی کارت', 'room.tab.notes': 'تێبینی', 'room.tab.plans': 'پلان', 'room.tab.chat': 'گفتوگۆ',
    'room.online': '{n} سەرهێڵ', 'room.focusingN': '{n} کەس ئێستا سەرنج دەدەن', 'room.you': '(تۆ)',
    'room.focusing': 'سەرنج دەدات', 'room.onBreak': 'لە پشوودایە', 'room.idle': 'ناخوێنێت',
    'room.importMap': 'هاوبەشکردنی نەخشەکەم', 'room.noMaps': 'هێشتا هیچ نەخشەیەکی هاوبەش نییە', 'room.noMapsText': 'پێکەوە نەخشەیەک دروست بکەن، یان یەکێک لە نەخشەکانت هاوبەش بکە.',
    'room.delMap': 'نەخشەی هاوبەشی «{name}» بۆ هەمووان بسڕدرێتەوە؟', 'room.mapEmpty': 'کارتێک زیاد بکە، یان لە هەر شوێنێک دوو کرتە بکە. هەموو کەسی ژوورەکە بە زیندوویی دەیبینێت.',
    'room.saveMap': 'پاشەکەوت بۆ کارتەکانم', 'room.saveMapHint': 'ئەم نەخشەیە و کارتەکانی بۆ کارتەکانی خۆت کۆپی بکە',
    'room.savedMine': '{n} کارت پاشەکەوت کرا لە دەستەی «{name}»', 'room.nothingToImport': 'هێشتا هیچ شتێکت نییە بۆ هاوبەشکردن.',
    'room.importNote': 'هاوبەشکردنی تێبینی', 'room.noNotes': 'هێشتا هیچ تێبینییەکی هاوبەش نییە', 'room.noNotesText': 'پێکەوە تێبینی بنووسن. هەمووان گۆڕانکارییەکان دەبینن.',
    'room.editedBy': 'دوا دەستکاری: {name}',
    'room.importPlan': 'هاوبەشکردنی پلانەکەم', 'room.noPlans': 'هێشتا هیچ پلانێکی هاوبەش نییە', 'room.noPlansText': 'پێکەوە پرۆژەیەک پلان بکەن و خانەکان پڕ بکەنەوە.',
    'room.planHint': 'کرتە لە خانەیەک بکە کاتێک تەواو بوو · کرتەی ڕاست بۆ لە ژێر کاردا. هەمووان بە زیندوویی دەیبینن.',
    'room.chatPh': 'نامەیەک بنووسە…', 'room.chatEmpty': 'هێشتا هیچ نامەیەک نییە. سڵاو بکە!',
    'room.sys.map': 'نەخشەی «{name}»ی دروست کرد', 'room.sys.note': 'تێبینی «{name}»ی هاوبەش کرد', 'room.sys.plan': 'پلانی «{name}»ی دروست کرد', 'room.sys.shared': '«{name}»ی هاوبەش کرد',
    'room.err.key': 'وشەی نهێنی ڕاژەکار هەڵەیە.', 'room.err.notfound': 'هیچ ژوورێک بەم کۆدە لەم ڕاژەکارەدا نییە.', 'room.err.notserver': 'ئەم ناونیشانە ڕاژەکاری ژووری Planorwise نییە.',
    'room.err.full': 'ڕاژەکار یان ژوورەکە پڕە.', 'room.err.network': 'ناگاتە ڕاژەکار. ناونیشان و ئینتەرنێتەکەت بپشکنە.', 'room.err.other': 'هەڵەیەک ڕوویدا. دووبارە هەوڵ بدەرەوە.',

    'map.decksTab': 'دەستەکان', 'map.tab': 'نەخشەی کارت', 'map.sub': 'کارتەکان لەسەر نەخشەیەک دابنێ و ئەو بیرۆکانەی پەیوەندییان پێکەوە هەیە بیانبەستەوە.',
    'map.none': 'هێشتا هیچ نەخشەیەک نییە', 'map.new': 'نەخشەی نوێ', 'map.namePh': 'بۆ نموونە: پوختەی بایۆلۆژی خانە', 'map.delete': 'سڕینەوەی نەخشە',
    'map.deleteConfirm': 'نەخشەی «{name}» بسڕدرێتەوە؟ کارتەکان خۆیان دەمێننەوە.',
    'map.libHint': 'کارتێک ڕابکێشە سەر نەخشەکە، یان کرتەی لێ بکە.', 'map.noMatch': 'هیچ کارتێک نەدۆزرایەوە.', 'map.noCards': 'هێشتا هیچ کارتێکت نییە. بە «زیادکردنی کارت» یەکێک زیاد بکە.',
    'map.addCard': 'زیادکردنی کارت', 'map.count': '{n} کارت · {m} بەستەر', 'map.fit': 'پیشاندانی هەموو', 'map.study': 'خوێندنی ئەم نەخشەیە',
    'map.emptyTitle': 'نەخشەکەت بەتاڵە', 'map.emptyText': 'کارتەکان لە لیستەکەوە ڕابکێشە ئێرە، یان لە هەر شوێنێک دوو کرتە بکە بۆ نووسینی کارتێکی نوێ.',
    'map.hint': 'خاڵی سەر کارتێک ڕابکێشە بۆ کارتێکی تر بۆ بەستنەوەیان · دوو کرتە لەسەر کارت بۆ وەرگێڕان · پاشبنەما ڕابکێشە بۆ جووڵاندن · سکڕۆڵ بۆ گەورەکردن',
    'map.firstTitle': 'نەخشەی زانیارییەکانت بکێشە', 'map.firstText': 'نەخشەیەک دروست بکە، کارتەکانت لەسەری دابنێ و هێڵ لە نێوان کارتە پەیوەندیدارەکاندا بکێشە.',
    'map.flip': 'وەرگێڕان (پیشاندانی وەڵام)', 'map.remove': 'لابردن لە نەخشە (کارتەکە دەمێنێت)', 'map.connect': 'ڕایبکێشە بۆ کارتێکی تر بۆ بەستنەوە',
    'map.labelPh': 'ناوێک بۆ ئەم بەستەرە، بۆ نموونە «دەبێتە هۆی»', 'map.unlink': 'لابردنی بەستەر', 'map.makeFirst': 'سەرەتا نەخشەیەک دروست بکە.',

    'subj.title': 'بابەتەکان', 'subj.sub': 'بابەتێک دروست بکە، لێکچەرەکانی باربکە و ببینە چەندت تەواو کردووە.',
    'subj.new': 'بابەتی نوێ', 'subj.edit': 'دەستکاریکردنی بابەت', 'subj.upload': 'بارکردنی لێکچەر', 'subj.namePh': 'بۆ نموونە: بایۆلۆژی، توێکاری، ئینگلیزی',
    'subj.lectures': '{n} لێکچەر', 'subj.doneOf': '{n} لە {m} لێکچەر تەواو بووە', 'subj.next': 'داهاتوو:',
    'subj.allDone': 'هەموو لێکچەرەکان تەواو بوون!', 'subj.other': 'بەڵگەنامەکانی تر',
    'subj.emptyTitle': 'بە بابەتێک دەست پێبکە', 'subj.emptyText': 'بابەتێک دروست بکە (وەک بایۆلۆژی)، پاشان لێکچەرەکانی باربکە: PDF، Word یان PowerPoint. هەر بابەتێک پیشانی دەدات چەندت تەواو کردووە.',
    'subj.dropTitle': 'لێکچەرەکانی {name} لێرە دابنێ', 'subj.markDone': 'نیشانکردن وەک تەواو', 'subj.markUndone': 'نیشانکردن وەک تەواونەبوو',
    'subj.finished': 'تەواو بووە', 'subj.up': 'بۆ سەرەوە', 'subj.down': 'بۆ خوارەوە', 'subj.move': 'گواستنەوە بۆ بابەت',
    'subj.studied': '{d} خوێندن', 'subj.continue': 'بەردەوامبوون', 'subj.noLectures': 'هێشتا هیچ لێکچەرێک نییە',
    'subj.noLecturesText': 'لێکچەرەکانی ئەم بابەتە باربکە. گەیشتن بە دوا لاپەڕە لێکچەرەکە وەک تەواو نیشان دەکات.',
    'subj.allDoneToast': 'بابەتەکە تەواو بوو! هەموو لێکچەرەکان تەواو بوون.', 'subj.lectureDone': '«{name}» تەواو بوو · {n} لە {m} لێکچەر',
    'subj.delete': 'سڕینەوەی بابەت', 'subj.created': 'بابەتی «{name}» دروستکرا. ئێستا لێکچەرەکانی باربکە.',
    'subj.deleteConfirm': 'بابەتی «{name}» بسڕدرێتەوە؟ لێکچەرەکانی لە بەڵگەنامەکانی تر دەمێنێنەوە.',

    'color.yellow': 'زەرد', 'color.green': 'سەوز', 'color.blue': 'شین', 'color.pink': 'پەمەیی', 'color.purple': 'مۆر',

    'note.placeholder': 'دەست بکە بە نووسینی تێبینییەکانت…', 'note.saved': 'پاشەکەوت کرا', 'note.bold': 'تۆخ', 'note.italic': 'لار',
    'note.underline': 'هێڵ بەژێردا', 'note.strike': 'هێڵ پێدا', 'note.h1': 'سەردێڕ', 'note.h2': 'ژێرسەردێڕ', 'note.quote': 'وتەی وەرگیراو',
    'note.list': 'لیستی خاڵدار', 'note.olist': 'لیستی ژمارەدار', 'note.checklist': 'لیستی پشکنین', 'note.highlighter': 'نیشانکردن',
    'note.eraser': 'لابردنی شێواز',

    'nb.title': 'دەفتەر', 'nb.new': 'تێبینی نوێ', 'nb.untitled': 'تێبینی بێ ناو', 'nb.emptyTitle': 'دەفتەرەکەت بەتاڵە',
    'nb.emptyText': 'هەر شتێک بنووسە: پوختە، کارەکان، بیرۆکە. تێبینییەکان خۆیان پاشەکەوت دەبن.',

    'cards.sub': 'بە کارتی وەرگێڕاو فێربە. ئەو کارتانەی دەیانزانیت کەمتر دەگەڕێنەوە.', 'cards.newDeck': 'دەستەی نوێ', 'cards.deck': 'دەستە',
    'cards.deckPh': 'بۆ نموونە: بایۆلۆژی، وشەی ئینگلیزی', 'cards.editDeck': 'دەستکاریکردنی دەستە', 'cards.deleteDeck': '«{name}» و {n} کارتەکەی بسڕدرێنەوە؟',
    'cards.reset': 'سفرکردنەوەی پێشکەوتن', 'cards.resetDone': 'پێشکەوتن سفر کرایەوە', 'cards.emptyTitle': 'هێشتا هیچ دەستەیەک نییە',
    'cards.emptyText': 'دەستەیەک دروست بکە، کارتی پرسیار و وەڵام زیاد بکە و بە دووبارەکردنەوەی ماوەدار بیانخوێنە.',
    'cards.dueUnit': 'بۆ پێداچوونەوە', 'cards.cardsUnit': 'کارت', 'cards.study': 'ئێستا بخوێنە', 'cards.practice': 'ڕاهێنان',
    'cards.studyAll': 'خوێندنی هەموو ({n})', 'cards.studyN': 'خوێندنی {n}', 'cards.browse': 'بینینی کارتەکان', 'cards.add': 'زیادکردنی کارت',
    'cards.added': 'کارت زیادکرا', 'cards.deleted': 'کارت سڕایەوە', 'cards.editCard': 'دەستکاریکردنی کارت', 'cards.addMore': 'دوای پاشەکەوت بەردەوام بە لە زیادکردن',
    'cards.front': 'پرسیار', 'cards.back': 'وەڵام', 'cards.frontPh': 'پرسیارێک یان زاراوەیەک…', 'cards.backPh': 'وەڵامەکە…',
    'cards.newDeckNamed': 'دەستەی نوێ: {name}', 'cards.import': 'هاوردەکردن',
    'cards.importHelp': 'هەر دێڕێک کارتێکە. پرسیار و وەڵام بە تاب، |، ; یان " - " لێک جیا بکەرەوە. دەتوانیت لە ئێکسڵەوە بیلکێنیت.',
    'cards.importPh': 'فۆتۆسینتێز | ڕووەک چۆن خۆراک دروست دەکات\nمایتۆکۆندریا | وێستگەی وزەی خانە',
    'cards.importCount': '{n} کارت دۆزرایەوە', 'cards.imported': '{n} کارت هاوردە کرا',
    'cards.deckLine': '{n} کارت · {d} بۆ پێداچوونەوە · {l} فێربوو', 'cards.box': 'سندوقی {n}', 'cards.newBox': 'کارتە نوێیەکان',
    'cards.everyDays': 'هەر {n} ڕۆژ جارێک پێداچوونەوە', 'cards.dueNow': 'ئێستا', 'cards.inMin': 'دوای {n} خولەک', 'cards.inHours': 'دوای {n} کاتژمێر',
    'cards.inDays': 'دوای {n} ڕۆژ', 'cards.noCards': 'هیچ کارتێک لەم دەستەیەدا نییە',
    'cards.noCardsText': 'کارت یەک بە یەک زیاد بکە، لیستێک هاوردە بکە، یان لە نیشانەکانی بەشی خوێندن دروستیان بکە.',
    'cards.nothingDue': 'ئێستا هیچ شتێک بۆ پێداچوونەوە نییە', 'cards.allDecks': 'هەموو دەستەکان', 'cards.tapFlip': 'کرتە بکە یان Space دابگرە بۆ وەرگێڕان',
    'cards.again': 'دووبارە', 'cards.hard': 'قورس', 'cards.good': 'باش', 'cards.easy': 'ئاسان',
    'cards.keysHint': 'Space وەریدەگێڕێت · 1–4 هەڵدەسەنگێنێت · Esc دەوەستێنێت', 'cards.doneTitle': 'دانیشتنەکە تەواو بوو!',
    'cards.doneText': '{n} کارتت لە {m} خولەکدا پێداچوویەوە.', 'cards.right': 'ڕاست', 'cards.wrong': 'هەڵە', 'cards.accuracy': 'وردی',

    'tasks.sub': 'ناو لە ئەرکەکانت بنێ و ڕەنگیان هەڵبژێرە.', 'tasks.addPh': 'ناوی ئەرکی نوێ، بۆ نموونە: بیرکاری، خوێندنەوە، پرۆژە',
    'tasks.added': 'ئەرکی «{name}» زیادکرا', 'tasks.archive': 'ئەرشیفکردن', 'tasks.unarchive': 'گەڕاندنەوە', 'tasks.current': 'ئێستا',
    'tasks.total': 'هەموو کات', 'tasks.last14': '14 ڕۆژی ڕابردوو', 'tasks.startWith': 'دەستپێکردنی کاتژمێر لەسەر ئەم ئەرکە',
    'tasks.showArchived': 'پیشاندانی ئەرشیفکراوەکان ({n})', 'tasks.emptyTitle': 'هێشتا هیچ ئەرکێک نییە',
    'tasks.emptyText': 'ناو لەو شتانە بنێ کە کاریان لەسەر دەکەیت. هەر ئەرکێک ڕەنگی خۆی لە هەموو هێڵکارییەکاندا هەیە.',

    'stats.sub': 'ببینە چۆن دەڕۆیت، ئایا باشتر دەبیت یان خاوتر.',
    'stats.k.day': 'ڕۆژ', 'stats.k.week': 'هەفتە', 'stats.k.month': 'مانگ', 'stats.k.year': 'ساڵ',
    'stats.prev': 'پێشوو', 'stats.next': 'دواتر', 'stats.current': 'گەڕانەوە بۆ ئێستا', 'stats.total': 'کۆی سەرنج', 'stats.vsPrev': 'بەراورد بە پێشوو',
    'stats.avg': 'تێکڕای ڕۆژانە', 'stats.perDay': 'لە ڕۆژێکدا', 'stats.goalDays': 'ڕۆژانی ئامانج', 'stats.goalOf': 'ڕۆژانی {d} یان زیاتر',
    'stats.best': 'باشترین ڕۆژ', 'stats.sessions': 'دانیشتنەکان', 'stats.breaks': 'پشوو: {d}', 'stats.focusOver': 'سەرنج بە درێژایی کات',
    'stats.byTaskNote': 'ستوونەکان بەپێی ڕەنگی ئەرک دابەش کراون. کرتە لە ستوونێک بکە بۆ بینینی ئەو ڕۆژە.', 'stats.goalLine': 'ئامانج {d}',
    'stats.noData': 'هێشتا هیچ کاتێکی سەرنج لێرە نییە', 'stats.noDataText': 'دانیشتنێک دەست پێبکە و هێڵکارییەکەت لێرە گەورە دەبێت.',
    'stats.byTask': 'بەپێی ئەرک', 'stats.whenFocus': 'کەی سەرنج دەدەیت', 'stats.peak': 'زۆرترین سەرنجت لە دەوروبەری {h}دایە.',
    'stats.consistency': 'بەردەوامی', 'stats.last26': '6 مانگی ڕابردوو', 'stats.less': 'کەمتر', 'stats.more': 'زیاتر',
    'stats.history': 'مێژووی ناونراو', 'stats.showMore': 'زیاتر پیشان بدە', 'stats.sessionsIn': 'دانیشتنەکان', 'stats.noSessions': 'هیچ دانیشتنێک لەم ماوەیەدا نییە',
    'stats.live': 'لە کاردایە', 'stats.deleteSession': 'دانیشتنی «{name}» بسڕدرێتەوە؟', 'stats.sessionDeleted': 'دانیشتن سڕایەوە',
    'stats.new': 'نوێ', 'stats.same': 'وەک خۆی',

    'keys.sub': 'کلیلە خێراکان، کردنەوەی خێرا و ئامۆژگاری تەختەکلیل.', 'keys.global': 'کلیلە گشتییەکان',
    'keys.globalHint': 'کار دەکەن تەنانەت کاتێک Planorwise لە پشتەوەیە.', 'keys.change': 'گۆڕین', 'keys.clear': 'لابردن',
    'keys.none': 'دیاری نەکراوە', 'keys.press': 'کلیلەکان دابگرە…', 'keys.taken': 'بەکارهاتووە',
    'keys.takenTip': 'بەرنامەیەکی تر ئەم کلیلە بەکاردەهێنێت. یەکێکی تر هەڵبژێرە.', 'keys.saved': 'پاشەکەوت کرا: {k}',
    'keys.needMod': 'Ctrl یان Alt لەگەڵ کلیلێک بەکاربهێنە (یان کلیلێکی F).',
    'keys.a.toggle': 'دەستپێکردن / وەستان', 'keys.a.timestamp': 'تۆمارکردنی کات', 'keys.a.widget': 'پیشاندان / شاردنەوەی ویجێت',
    'keys.a.app': 'کردنەوەی Planorwise', 'keys.a.end': 'کۆتایی و پاشەکەوتی دانیشتن',
    'keys.d.toggle': 'کاتژمێرەکە دەست پێدەکات، یان بۆ پشوو دەیوەستێنێت.', 'keys.d.timestamp': 'کاتی ئێستا لە دانیشتنەکەدا تۆمار دەکات.',
    'keys.d.widget': 'کاتژمێرە بزۆزەکە پیشان دەدات یان دەیشارێتەوە.', 'keys.d.app': 'ئەم پەنجەرەیە دەهێنێتە پێشەوە.',
    'keys.d.end': 'دانیشتنەکە پاشەکەوت دەکات و دەگەڕێتەوە سفر.',
    'keys.launch': 'کردنەوەی خێرا', 'keys.addLaunch': 'زیادکردنی کورتەڕێ', 'keys.editLaunch': 'دەستکاریکردنی کورتەڕێ',
    'keys.launchHint': 'بە یەک کرتە دەکرێتەوە. ئەگەر خۆکار بێت، لەگەڵ هەر دەستپێکردنێکی دانیشتن دەکرێتەوە.',
    'keys.launchEmpty': 'هێشتا هیچ کورتەڕێیەک نییە', 'keys.launchEmptyText': 'ماڵپەڕ، بەرنامە، فایل یان فۆڵدەر زیاد بکە کە لە کاتی خوێندندا بەکاریان دەهێنیت.',
    'keys.autoBadge': 'خۆکار', 'keys.target': 'ماڵپەڕ یان ڕێڕەو', 'keys.namePh': 'بۆ نموونە: تێبینییەکانی پۆل',
    'keys.pickFile': 'فایل', 'keys.pickApp': 'بەرنامە', 'keys.pickFolder': 'فۆڵدەر', 'keys.auto': 'خۆکارانە بکرێتەوە کاتێک دانیشتن دەست پێدەکات',
    'keys.inApp': 'کلیلەکانی ناو بەرنامە', 'keys.r.nav': 'گۆڕینی بەش', 'keys.r.space': 'دەستپێکردن / وەستانی کاتژمێر',
    'keys.r.esc': 'داخستنی پەنجەرەی بچووک', 'keys.r.zoom': 'گەورەکردنی بەڵگەنامە', 'keys.r.hl': 'نیشانکردنی دەقی هەڵبژێردراو',
    'keys.r.slides': 'سلایدی دواتر / پێشوو', 'keys.r.grade': 'هەڵسەنگاندنی کارت', 'keys.r.save': 'ئێستا تێبینی پاشەکەوت بکە', 'keys.r.addCard': 'پاشەکەوتی کارت',
  };

  const DICT = { en, ckb };

  const MONTHS = {
    en: ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'],
    ckb: ['کانوونی دووەم', 'شوبات', 'ئازار', 'نیسان', 'ئایار', 'حوزەیران', 'تەممووز', 'ئاب', 'ئەیلوول', 'تشرینی یەکەم', 'تشرینی دووەم', 'کانوونی یەکەم'],
  };
  const MONTHS_SHORT = {
    en: ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'],
    ckb: MONTHS.ckb,
  };
  const DAYS = {
    en: ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'],
    ckb: ['یەکشەممە', 'دووشەممە', 'سێشەممە', 'چوارشەممە', 'پێنجشەممە', 'هەینی', 'شەممە'],
  };
  const DAYS_SHORT = {
    en: ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'],
    ckb: ['یەک', 'دوو', 'سێ', 'چوار', 'پێنج', 'هەینی', 'شەممە'],
  };

  let lang = 'en';

  function setLang(l) { lang = DICT[l] ? l : 'en'; }
  function getLang() { return lang; }
  function dir() { return lang === 'ckb' ? 'rtl' : 'ltr'; }

  function t(key, vars) {
    let s = DICT[lang][key];
    if (s == null) s = en[key];
    if (s == null) return key;
    if (s.includes('|') && vars && vars.n != null) {
      const [one, many] = s.split('|');
      s = Number(vars.n) === 1 ? one : many;
    }
    if (vars) s = s.replace(/\{(\w+)\}/g, (m, k) => (vars[k] != null ? String(vars[k]) : m));
    return s;
  }

  const month = (i) => MONTHS[lang][i];
  const monthShort = (i) => MONTHS_SHORT[lang][i];
  const weekday = (i) => DAYS[lang][i];
  const weekdayShort = (i) => DAYS_SHORT[lang][i];

  // long: Wednesday, 3 December 2026 · dayMonth: 3 Dec · monthYear: December 2026
  function fmtDate(ts, style) {
    const d = new Date(ts);
    const day = d.getDate();
    const m = d.getMonth();
    const y = d.getFullYear();
    if (lang === 'ckb') {
      if (style === 'dayMonth') return `${day}ی ${MONTHS.ckb[m]}`;
      if (style === 'monthYear') return `${MONTHS.ckb[m]}ی ${y}`;
      return `${DAYS.ckb[d.getDay()]}، ${day}ی ${MONTHS.ckb[m]}ی ${y}`;
    }
    if (style === 'dayMonth') return `${day} ${MONTHS_SHORT.en[m]}`;
    if (style === 'monthYear') return `${MONTHS.en[m]} ${y}`;
    return `${DAYS.en[d.getDay()]}, ${day} ${MONTHS.en[m]} ${y}`;
  }

  return { t, setLang, getLang, dir, fmtDate, month, monthShort, weekday, weekdayShort, keys: () => Object.keys(en), dict: DICT };
}));
