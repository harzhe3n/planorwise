// Icon set drawn for Planorwise (24×24, 2px round strokes). Used by the
// widget and the main app: ICONS.svg('play') returns inline SVG markup.
(function (root) {
  'use strict';
  const F = 'fill="currentColor" stroke="none"';
  const P = {
    home: '<path d="M4 11.2 12 4.5l8 6.7"/><path d="M6 9.8V19a1 1 0 0 0 1 1h3.5v-5.5h3V20H17a1 1 0 0 0 1-1V9.8"/>',
    timer: '<circle cx="12" cy="13.5" r="7.2"/><path d="M12 13.5V9.8M9.5 3.5h5M18.6 6.9l-1.3 1.3"/>',
    grid: '<rect x="3.5" y="3.5" width="17" height="17" rx="3"/><path d="M3.5 9.2h17M3.5 14.8h17M9.2 3.5v17M14.8 3.5v17"/>',
    book: '<path d="M12 6.6C10.2 5 7.5 4.5 3.8 4.8v13.6c3.7-.3 6.4.2 8.2 1.8 1.8-1.6 4.5-2.1 8.2-1.8V4.8c-3.7-.3-6.4.2-8.2 1.8z"/><path d="M12 6.6v13.3"/>',
    cards: '<rect x="3" y="7.5" width="13.5" height="13" rx="2.5"/><path d="M7.5 4.2h10.8A2.7 2.7 0 0 1 21 6.9v10.3"/><path d="M7 12.5h5.5M7 16h3.5"/>',
    tasks: '<path d="M10 6.5h10M10 12h10M10 17.5h10"/><path d="M3.6 6.4l1.4 1.4 2.4-2.6M3.6 11.9l1.4 1.4 2.4-2.6"/><circle cx="5.3" cy="17.5" r="1.4"/>',
    chart: '<path d="M4 20h16"/><rect x="5.5" y="11" width="3" height="6" rx="1"/><rect x="10.5" y="5" width="3" height="12" rx="1"/><rect x="15.5" y="8.5" width="3" height="8.5" rx="1"/>',
    keyboard: '<rect x="2.5" y="6" width="19" height="12" rx="2.6"/><path d="M6.5 10h.01M10 10h.01M14 10h.01M17.5 10h.01M7.5 14h9"/>',
    sliders: '<path d="M4 7h9M17 7h3M4 12h3M11 12h9M4 17h11M19 17h1"/><circle cx="15" cy="7" r="2"/><circle cx="9" cy="12" r="2"/><circle cx="17" cy="17" r="2"/>',
    play: `<path ${F} d="M8 5.6v12.8c0 .9 1 1.4 1.7.9l9.6-6.4c.7-.4.7-1.4 0-1.8L9.7 4.7C9 4.2 8 4.7 8 5.6z"/>`,
    pause: `<rect ${F} x="6.3" y="4.8" width="4.2" height="14.4" rx="1.5"/><rect ${F} x="13.5" y="4.8" width="4.2" height="14.4" rx="1.5"/>`,
    stop: `<rect ${F} x="6" y="6" width="12" height="12" rx="2.8"/>`,
    flag: '<path d="M5.5 21V4"/><path d="M5.5 4.5c2.2-1.3 4.4-1.3 6.5 0s4.3 1.3 6.5 0v8.5c-2.2 1.3-4.4 1.3-6.5 0s-4.3-1.3-6.5 0"/><path fill="currentColor" stroke="none" d="M5.5 4.5c1.1-.6 2.2-1 3.3-1v4.4c-1.1 0-2.2.3-3.3 1zM12 4.5c1.1.6 2.2 1 3.2 1v4.3c-1-.1-2.1-.4-3.2-1zM8.8 7.9c1.1 0 2.2.3 3.2.9v4.2c-1-.6-2.1-.9-3.2-.9zM15.2 9.8c1.1.1 2.2-.2 3.3-.8v4c-1.1.6-2.2.9-3.3.9z"/>',
    tag: '<path d="M4 12.6V5.2C4 4.5 4.5 4 5.2 4h7.4l7.4 7.4-8.6 8.6z"/><circle cx="8.4" cy="8.4" r="1.5" fill="currentColor" stroke="none"/>',
    plus: '<path d="M12 5v14M5 12h14"/>',
    minus: '<path d="M5 12h14"/>',
    close: '<path d="M6.5 6.5l11 11M17.5 6.5l-11 11"/>',
    check: '<path d="M5 12.5l4.2 4.2L19 7"/>',
    trash: '<path d="M4.5 6.5h15M9.5 6.5V4.5h5v2M6.5 6.5l.9 12.6a1.6 1.6 0 0 0 1.6 1.4h6a1.6 1.6 0 0 0 1.6-1.4l.9-12.6M10 10.5v6M14 10.5v6"/>',
    edit: '<path d="M14.5 5.5l4 4M4 20l1-4.6L15.6 4.8a1.9 1.9 0 0 1 2.7 0l.9.9a1.9 1.9 0 0 1 0 2.7L8.6 19z"/>',
    more: `<circle ${F} cx="5.5" cy="12" r="1.8"/><circle ${F} cx="12" cy="12" r="1.8"/><circle ${F} cx="18.5" cy="12" r="1.8"/>`,
    moreV: `<circle ${F} cx="12" cy="5.5" r="1.8"/><circle ${F} cx="12" cy="12" r="1.8"/><circle ${F} cx="12" cy="18.5" r="1.8"/>`,
    hide: '<path d="M6 12h12"/>',
    window: '<rect x="3" y="4.5" width="18" height="15" rx="2.6"/><path d="M3 9h18M6.5 6.8h.01M9 6.8h.01"/>',
    external: '<path d="M14 4.5h5.5V10M19.5 4.5 11 13M18 14v4.2a1.8 1.8 0 0 1-1.8 1.8H5.8A1.8 1.8 0 0 1 4 18.2V7.8A1.8 1.8 0 0 1 5.8 6H10"/>',
    chevL: '<path d="M14.5 5.5 8 12l6.5 6.5"/>',
    chevR: '<path d="M9.5 5.5 16 12l-6.5 6.5"/>',
    chevD: '<path d="M6 9.5l6 6 6-6"/>',
    chevU: '<path d="M6 14.5l6-6 6 6"/>',
    arrowUp: '<path d="M12 19V5M6 11l6-6 6 6"/>',
    arrowDown: '<path d="M12 5v14M6 13l6 6 6-6"/>',
    refresh: '<path d="M19.5 12a7.5 7.5 0 1 1-2.2-5.3"/><path d="M19.5 4.5v4h-4"/>',
    shuffle: '<path d="M4 7h3.2c2 0 3.2 1 4.3 2.6l1 1.5c1.1 1.6 2.3 2.6 4.3 2.6H20M4 17h3.2c1.3 0 2.3-.5 3.1-1.3M20 7h-3.2c-1.3 0-2.3.5-3.1 1.3M17.5 4.5 20 7l-2.5 2.5M17.5 14.2l2.5 2.5-2.5 2.5"/>',
    flip: '<path d="M4 12a8 8 0 0 1 13.7-5.6L20 8.7M20 4.5v4.2h-4.2M20 12a8 8 0 0 1-13.7 5.6L4 15.3M4 19.5v-4.2h4.2"/>',
    star: '<path d="M12 4l2.4 5 5.4.6-4 3.7 1.1 5.3L12 16l-4.9 2.6 1.1-5.3-4-3.7 5.4-.6z"/>',
    fire: '<path d="M12 21c3.9 0 6.5-2.6 6.5-6.2 0-3.3-2.2-5.3-3.6-7.8-.4 1.8-1.3 3-2.7 3.6.3-2.7-.7-5.4-3.3-7.1.1 2.9-1.4 4.6-2.8 6.3S4.5 13 5.5 16c.9 3 3.4 5 6.5 5z"/><path d="M12 21c-1.7 0-3-1.3-3-3 0-1.9 1.6-2.6 2.2-4.4 1.7 1 3.8 2.6 3.8 4.4 0 1.7-1.3 3-3 3z" fill="currentColor" stroke="none" opacity=".45"/>',
    target: '<circle cx="12" cy="12" r="8"/><circle cx="12" cy="12" r="4.3"/><circle cx="12" cy="12" r="1" fill="currentColor"/>',
    cup: '<path d="M5 9h11v4.6A5.4 5.4 0 0 1 10.6 19h-.2A5.4 5.4 0 0 1 5 13.6zM16 10.5h1.2a2.6 2.6 0 0 1 0 5.2H16M8.5 3.8v2.4M12 3.8v2.4"/>',
    sun: '<circle cx="12" cy="12" r="4"/><path d="M12 2.8v2M12 19.2v2M2.8 12h2M19.2 12h2M5.5 5.5l1.4 1.4M17.1 17.1l1.4 1.4M5.5 18.5l1.4-1.4M17.1 6.9l1.4-1.4"/>',
    moon: '<path d="M19.5 14.6A8 8 0 0 1 9.4 4.5a8 8 0 1 0 10.1 10.1z"/>',
    monitor: '<rect x="3" y="4" width="18" height="12.5" rx="2.4"/><path d="M8.5 20h7M12 16.5V20"/>',
    users: '<circle cx="9" cy="8" r="3.5"/><path d="M2.5 20c0-3.6 2.9-6.5 6.5-6.5s6.5 2.9 6.5 6.5"/><path d="M16 4.7a3.5 3.5 0 0 1 0 6.6M18.5 13.9c1.8.9 3 2.9 3 5.1"/>',
    send: '<path d="M21 3L10 14"/><path d="M21 3l-7 18-4-7-7-4z"/>',
    chat: '<path d="M20 15a2 2 0 0 1-2 2H8l-4 4V5a2 2 0 0 1 2-2h12a2 2 0 0 1 2 2z"/>',
    door: '<path d="M14 3H6a1 1 0 0 0-1 1v16a1 1 0 0 0 1 1h8"/><path d="M14 3l5 2v14l-5 2z"/><path d="M11 12h.01"/>',
    globe: '<circle cx="12" cy="12" r="8.5"/><path d="M3.5 12h17M12 3.5c2.4 2.4 3.4 5.4 3.4 8.5s-1 6.1-3.4 8.5c-2.4-2.4-3.4-5.4-3.4-8.5s1-6.1 3.4-8.5z"/>',
    palette: '<path d="M12 3.5a8.5 8.5 0 0 0 0 17c1.3 0 1.9-.9 1.6-2-.4-1.5.4-2.8 2-2.8h1.6c1.9 0 3.3-1.4 3.3-3.6 0-4.8-3.8-8.6-8.5-8.6z"/><circle cx="7.8" cy="11" r="1.3" fill="currentColor" stroke="none"/><circle cx="10.5" cy="7.4" r="1.3" fill="currentColor" stroke="none"/><circle cx="15" cy="7.8" r="1.3" fill="currentColor" stroke="none"/>',
    bell: '<path d="M6 16.5V11a6 6 0 0 1 12 0v5.5l1.5 2h-15zM10 20.5a2.2 2.2 0 0 0 4 0"/>',
    volume: '<path d="M4 9.5h3.5L12 5.5v13l-4.5-4H4z"/><path d="M15.5 9a4.2 4.2 0 0 1 0 6M18 6.5a7.8 7.8 0 0 1 0 11"/>',
    mute: '<path d="M4 9.5h3.5L12 5.5v13l-4.5-4H4z"/><path d="M16 9.5l5 5M21 9.5l-5 5"/>',
    wave: '<path d="M3 12c1.5 0 1.5-4 3-4s1.5 8 3 8 1.5-10 3-10 1.5 12 3 12 1.5-8 3-8 1.5 4 3 4"/>',
    rain: '<path d="M7.5 15.5A4.5 4.5 0 0 1 7 6.6a5.5 5.5 0 0 1 10.4 1.6 3.7 3.7 0 0 1-.4 7.3"/><path d="M9 18l-1 2.5M13 17.5l-1 2.5M16.5 18l-1 2.5"/>',
    eye: '<path d="M2.5 12S6 5.5 12 5.5 21.5 12 21.5 12 18 18.5 12 18.5 2.5 12 2.5 12z"/><circle cx="12" cy="12" r="3"/>',
    lock: '<rect x="5" y="10.5" width="14" height="9.5" rx="2.4" fill="currentColor" stroke="none"/><path d="M8.2 10.5V8a3.8 3.8 0 0 1 7.6 0v2.5"/>',
    unlock: '<rect x="5" y="10.5" width="14" height="9.5" rx="2.4"/><path d="M8.2 10.5V8a3.8 3.8 0 0 1 7.3-1.4"/>',
    pin: '<path d="M14.5 4.5l5 5-3 1.2-3.3 3.3-.5 4.5-8.2-8.2 4.5-.5 3.3-3.3zM8.5 15.5 4 20"/>',
    download: '<path d="M12 4v11M7 10.5l5 5 5-5M4.5 19.5h15"/>',
    upload: '<path d="M12 15.5V4.5M7 9.5l5-5 5 5M4.5 19.5h15"/>',
    folder: '<path d="M3.5 7.2c0-1 .8-1.7 1.7-1.7h4l2 2.2h7.6c1 0 1.7.8 1.7 1.7v8.4c0 1-.8 1.7-1.7 1.7H5.2c-1 0-1.7-.8-1.7-1.7z"/>',
    file: '<path d="M14 3.5H7.2c-1 0-1.7.8-1.7 1.7v13.6c0 1 .8 1.7 1.7 1.7h9.6c1 0 1.7-.8 1.7-1.7V8z"/><path d="M14 3.5V8h4.5"/>',
    link: '<path d="M10 14a4.2 4.2 0 0 0 6 0l3-3a4.2 4.2 0 0 0-6-6l-1 1M14 10a4.2 4.2 0 0 0-6 0l-3 3a4.2 4.2 0 0 0 6 6l1-1"/>',
    app: '<rect x="4" y="4" width="7" height="7" rx="2"/><rect x="13" y="4" width="7" height="7" rx="2"/><rect x="4" y="13" width="7" height="7" rx="2"/><rect x="13" y="13" width="7" height="7" rx="2"/>',
    zoomIn: '<circle cx="10.5" cy="10.5" r="6.5"/><path d="M15.5 15.5 20 20M10.5 7.8v5.4M7.8 10.5h5.4"/>',
    zoomOut: '<circle cx="10.5" cy="10.5" r="6.5"/><path d="M15.5 15.5 20 20M7.8 10.5h5.4"/>',
    fit: '<path d="M4 9V5.5C4 4.7 4.7 4 5.5 4H9M15 4h3.5c.8 0 1.5.7 1.5 1.5V9M20 15v3.5c0 .8-.7 1.5-1.5 1.5H15M9 20H5.5c-.8 0-1.5-.7-1.5-1.5V15M8 12h8M10 10l-2 2 2 2M14 10l2 2-2 2"/>',
    highlighter: '<path d="M14.8 4.6l4.6 4.6-7.6 7.6-4.6-4.6zM7.2 12.2l-1.6 4.6 1.6 1.6 4.6-1.6M5.6 16.8 3.5 19h4"/>',
    note: '<path d="M5.5 4h13c.8 0 1.5.7 1.5 1.5V14l-6 6H5.5c-.8 0-1.5-.7-1.5-1.5v-13C4 4.7 4.7 4 5.5 4z"/><path d="M20 14h-4.5c-.8 0-1.5.7-1.5 1.5V20M8 9h8M8 12.5h4.5"/>',
    notebook: '<rect x="5" y="3.5" width="14" height="17" rx="2"/><path d="M9 3.5v17M3.5 7.5H6M3.5 12H6M3.5 16.5H6M12 8h4M12 11.5h4"/>',
    bold: '<path d="M7 5h6a3.5 3.5 0 0 1 0 7H7zM7 12h7a3.5 3.5 0 0 1 0 7H7z" stroke-width="2.4"/>',
    italic: '<path d="M10.5 5H18M6 19h7.5M14.5 5l-5 14"/>',
    underline: '<path d="M7 4.5V11a5 5 0 0 0 10 0V4.5M5.5 20h13"/>',
    strike: '<path d="M4.5 12h15M16.5 7.2C15.8 5.6 14 4.8 12 4.8c-2.6 0-4.4 1.3-4.4 3.3 0 1.4.8 2.4 2.4 3M8 16.6c.7 1.7 2.4 2.6 4.4 2.6 2.7 0 4.4-1.4 4.4-3.5 0-.9-.3-1.6-.9-2.2"/>',
    h1: '<path d="M4 5.5v13M12 5.5v13M4 12h8M16.5 9.5l2.5-2v11"/>',
    h2: '<path d="M4 5.5v13M11 5.5v13M4 12h7M15 10a2.5 2.5 0 0 1 5 .3c0 2.6-5 4.4-5 8.2h5"/>',
    list: '<path d="M9.5 6.5h10M9.5 12h10M9.5 17.5h10"/><circle cx="5" cy="6.5" r="1.2" fill="currentColor" stroke="none"/><circle cx="5" cy="12" r="1.2" fill="currentColor" stroke="none"/><circle cx="5" cy="17.5" r="1.2" fill="currentColor" stroke="none"/>',
    olist: '<path d="M10 6.5h10M10 12h10M10 17.5h10M4.2 5.2l1.3-.7v4M3.8 14.3c.2-.6.8-1 1.4-1 .8 0 1.3.5 1.3 1.1 0 1.1-2.7 1.8-2.7 3h2.8" stroke-width="1.6"/>',
    checklist: '<rect x="3.5" y="4.5" width="6" height="6" rx="1.5"/><path d="M4.9 7.6l1.3 1.3 2-2.2M13 7.5h7.5M13 16.5h7.5"/><rect x="3.5" y="13.5" width="6" height="6" rx="1.5"/>',
    quote: '<path d="M6 17.5c-1.5-1-2-2.6-2-4.4C4 9.6 6 7 9 6.2M15 17.5c-1.5-1-2-2.6-2-4.4C13 9.6 15 7 18 6.2"/><circle cx="7" cy="14.5" r="2.5" fill="currentColor" stroke="none"/><circle cx="16" cy="14.5" r="2.5" fill="currentColor" stroke="none"/>',
    eraser: '<path d="M8.5 19.5 4 15a1.6 1.6 0 0 1 0-2.3l8.6-8.6a1.6 1.6 0 0 1 2.3 0l4.6 4.6a1.6 1.6 0 0 1 0 2.3l-8 8.5zM9 19.5h11M8 9l7 7"/>',
    copy: '<rect x="8.5" y="8.5" width="11.5" height="11.5" rx="2.2"/><path d="M15.5 8.5V5.7c0-1-.8-1.7-1.7-1.7H5.7c-1 0-1.7.8-1.7 1.7v8.1c0 1 .8 1.7 1.7 1.7h2.8"/>',
    search: '<circle cx="10.5" cy="10.5" r="6.5"/><path d="M15.5 15.5 20 20"/>',
    calendar: '<rect x="3.5" y="5" width="17" height="15.5" rx="2.6"/><path d="M3.5 10h17M8 3v4M16 3v4"/>',
    clock: '<circle cx="12" cy="12" r="8.5"/><path d="M12 7.5V12l3 2"/>',
    hourglass: '<path d="M6.5 3.5h11M6.5 20.5h11M7.5 3.5c0 4 1.5 6.2 4.5 8.5 3-2.3 4.5-4.5 4.5-8.5M7.5 20.5c0-4 1.5-6.2 4.5-8.5 3 2.3 4.5 4.5 4.5 8.5"/><path d="M9.5 18.5c.6-1.5 1.4-2.3 2.5-3 1.1.7 1.9 1.5 2.5 3z" fill="currentColor" stroke="none"/>',
    stopwatch: '<circle cx="12" cy="13.5" r="7.2"/><path d="M12 13.5l3-3M9.5 3.5h5M12 3.5v2.8"/>',
    tomato: '<path d="M12 7.2c4.6 0 7.8 2.8 7.8 6.6 0 3.9-3.4 6.7-7.8 6.7s-7.8-2.8-7.8-6.7c0-3.8 3.2-6.6 7.8-6.6z" fill="currentColor" stroke="none"/><path d="M12 7.4V4.2M8.6 6.4 12 7.6l3.4-1.2M12 7.6l-1.6 2.2M12 7.6l1.6 2.2"/>',
    trophy: '<path d="M8 4.5h8v5a4 4 0 0 1-8 0zM8 6.5H5.5a3 3 0 0 0 3 4M16 6.5h2.5a3 3 0 0 1-3 4M12 13.5v3.5M8.5 20h7M9.5 17h5"/>',
    layers: '<path d="M12 4 3.5 8.5 12 13l8.5-4.5z"/><path d="M3.5 12.5 12 17l8.5-4.5M3.5 16.5 12 21l8.5-4.5"/>',
    bulb: '<path d="M9 17.5h6M10 20.5h4M12 3.5a6 6 0 0 0-3.5 10.9c.4.3.5.7.5 1.2v1.9h6v-1.9c0-.5.2-.9.5-1.2A6 6 0 0 0 12 3.5z"/>',
    info: '<circle cx="12" cy="12" r="8.5"/><path d="M12 11v5.5M12 7.7h.01"/>',
    warn: '<path d="M12 4.5 2.8 19.5h18.4z"/><path d="M12 10v4.5M12 17.2h.01"/>',
    rocket: '<path d="M14 4.5c3-1 5.5-1 5.5-1s0 2.5-1 5.5c-.8 2.4-3 4.8-6.5 6.8L9.2 13c2-3.5 4.4-5.7 6.8-6.5z"/><path d="M9.2 13 6 12.5l2.5-3.3 3.4-.2M11 14.8l.5 3.2 3.3-2.5.2-3.4M7 17l-2.5 2.5"/><circle cx="15.2" cy="8.8" r="1.4"/>',
    sparkle: '<path d="M12 3.5c.6 4.1 2.5 6 6.5 6.5-4 .6-5.9 2.5-6.5 6.5-.6-4-2.5-5.9-6.5-6.5 4-.5 5.9-2.4 6.5-6.5zM18.5 15.5c.3 1.9 1.1 2.7 3 3-1.9.3-2.7 1.1-3 3-.3-1.9-1.1-2.7-3-3 1.9-.3 2.7-1.1 3-3z"/>',
    menu: '<path d="M4 7h16M4 12h16M4 17h16"/>',
    drag: `<circle ${F} cx="9" cy="6" r="1.5"/><circle ${F} cx="15" cy="6" r="1.5"/><circle ${F} cx="9" cy="12" r="1.5"/><circle ${F} cx="15" cy="12" r="1.5"/><circle ${F} cx="9" cy="18" r="1.5"/><circle ${F} cx="15" cy="18" r="1.5"/>`,
    sidebar: '<rect x="3" y="4.5" width="18" height="15" rx="2.6"/><path d="M15 4.5v15"/>',
    expand: '<path d="M14 4.5h5.5V10M10 19.5H4.5V14M19.5 4.5l-6 6M4.5 19.5l6-6"/>',
    word: '<path d="M14 3.5H7.2c-1 0-1.7.8-1.7 1.7v13.6c0 1 .8 1.7 1.7 1.7h9.6c1 0 1.7-.8 1.7-1.7V8z"/><path d="M14 3.5V8h4.5M8.5 11.5l1.2 5 1.6-4 1.5 4 1.4-5"/>',
    ppt: '<path d="M14 3.5H7.2c-1 0-1.7.8-1.7 1.7v13.6c0 1 .8 1.7 1.7 1.7h9.6c1 0 1.7-.8 1.7-1.7V8z"/><path d="M14 3.5V8h4.5M10 17v-5.5h2.3a1.8 1.8 0 0 1 0 3.6H10"/>',
    pdf: '<path d="M14 3.5H7.2c-1 0-1.7.8-1.7 1.7v13.6c0 1 .8 1.7 1.7 1.7h9.6c1 0 1.7-.8 1.7-1.7V8z"/><path d="M14 3.5V8h4.5M8.8 16.5c1.8-.9 3.6-3.4 3.8-5.4.1-1-1.3-1.3-1.4-.2-.2 2 2.2 4.6 4 4.7.9 0 .9-1.1-.1-1.2-2-.2-4.6.7-6.3 2.1z" stroke-width="1.5"/>',
    text: '<path d="M14 3.5H7.2c-1 0-1.7.8-1.7 1.7v13.6c0 1 .8 1.7 1.7 1.7h9.6c1 0 1.7-.8 1.7-1.7V8z"/><path d="M14 3.5V8h4.5M8.5 12h7M8.5 15h7M8.5 18h4"/>',
    inbox: '<path d="M4 13V6.5A2.5 2.5 0 0 1 6.5 4h11A2.5 2.5 0 0 1 20 6.5V13"/><path d="M4 13h4.5l1.8 2.5h3.4l1.8-2.5H20v4.5a2.5 2.5 0 0 1-2.5 2.5h-11A2.5 2.5 0 0 1 4 17.5z"/>',
    pen: '<path d="M12 20h9"/><path d="M16.5 3.5a2.1 2.1 0 0 1 3 3L7 19l-4 1 1-4z"/>',
    ruler: '<rect x="3" y="8" width="18" height="8" rx="2"/><path d="M7 8v3M11 8v4M15 8v3M19 8v3"/>',
    speaker: '<path d="M4 9.5h3.5L12 5.5v13l-4.5-4H4z"/><path d="M15.5 9.5a3.5 3.5 0 0 1 0 5M18 7a7 7 0 0 1 0 10"/>',
    cpu: '<rect x="7" y="7" width="10" height="10" rx="2"/><path d="M9.5 3.5v3.5M14.5 3.5v3.5M9.5 17v3.5M14.5 17v3.5M3.5 9.5H7M3.5 14.5H7M17 9.5h3.5M17 14.5h3.5"/>',
    undo: '<path d="M9 14 4 9l5-5"/><path d="M4 9h10.5a5.5 5.5 0 0 1 0 11H11"/>',
    redo: '<path d="m15 14 5-5-5-5"/><path d="M20 9H9.5a5.5 5.5 0 0 0 0 11H13"/>',
    rect: '<rect x="4" y="5" width="16" height="14" rx="2.5"/>',
    line: '<path d="M5 19 19 5"/>',
    code: '<path d="m8 8-4 4 4 4M16 8l4 4-4 4M13.5 5.5l-3 13"/>',
    help: '<circle cx="12" cy="12" r="8.5"/><path d="M9.5 9.5a2.6 2.6 0 0 1 5 .8c0 1.8-2.5 2.2-2.5 3.7M12 17.5h.01"/>',
    bookmark: '<path d="M6.5 4.5h11a1 1 0 0 1 1 1v14.5l-6.5-4-6.5 4V5.5a1 1 0 0 1 1-1z"/>',
    bolt: '<path d="M13 3.5 5.5 13h6l-1 7.5 8-9.5h-6z"/>',
  };

  function svg(name, cls) {
    return `<svg class="i${cls ? ` ${cls}` : ''}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${P[name] || ''}</svg>`;
  }

  // ↺ 15 / ↻ 15 — circular arrow with the step number inside.
  function skip(dir, label, cls) {
    const back = dir < 0;
    const arc = back ? 'M12 5A8 8 0 1 1 5.07 9' : 'M12 5A8 8 0 1 0 18.93 9';
    const head = back ? 'M14.6 2.4 12 5l2.6 2.6' : 'M9.4 2.4 12 5 9.4 7.6';
    const txt = String(label);
    const size = txt.length > 2 ? 6 : 7.6;
    return `<svg class="i${cls ? ` ${cls}` : ''}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">`
      + `<path d="${arc}"/><path d="${head}"/>`
      + `<text x="12" y="${(13 + size * 0.36).toFixed(2)}" text-anchor="middle" font-size="${size}" font-weight="700" fill="currentColor" stroke="none" style="font-family:inherit">${txt}</text></svg>`;
  }

  // Planorwise mark: a "P" whose counter holds a staircase.
  let logoN = 0;
  function logo(cls) {
    const n = ++logoN;
    return `<svg class="logo${cls ? ` ${cls}` : ''}" viewBox="0 0 100 100" aria-hidden="true"><defs>`
      + `<linearGradient id="pwL${n}" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#fff"/><stop offset=".5" stop-color="#e4dcff"/><stop offset="1" stop-color="#a78bfa"/></linearGradient>`
      + `<linearGradient id="pwV${n}" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#a98bff"/><stop offset="1" stop-color="#6a2fe0"/></linearGradient>`
      + `<linearGradient id="pwD${n}" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#0b0918"/><stop offset="1" stop-color="#2b1f5c"/></linearGradient></defs>`
      + `<path fill="url(#pwD${n})" d="M20 24h46v36H20z"/>`
      + `<path fill="url(#pwV${n})" d="M20 48h15v-9h15v-9h16v29H36v27.5L20 92z"/>`
      + '<path fill="#e4dcff" opacity=".92" d="M20 48h15v3H20zM35 39h15v3H35zM50 30h16v3H50z"/>'
      + `<path fill="url(#pwL${n})" d="M26 12h32c15.5 0 26 11 26 25.5S73.5 63 58 63h-8V50.5h7c7 0 12-5.5 12-13s-5-12.5-12-12.5H20v-7c0-3.3 2.7-6 6-6z"/></svg>`;
  }
  const wordmark = '<span class="wordmark"><span class="wm-a">Planor</span><span class="wm-b">wise</span></span>';

  root.ICONS = { svg, skip, logo, wordmark, names: Object.keys(P) };
})(typeof self !== 'undefined' ? self : this);
