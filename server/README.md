# Planorwise room server

The online **Rooms** in Planorwise connect to this server. Friends in the same
room share card maps, notes, plan grids and a chat, and see who is studying
right now. It is one Node.js file with one dependency (`ws`). Rooms are saved
as JSON files in `data/`.

## Run it

Requires Node.js 18 or newer.

```bash
cd server
npm install
ROOM_KEY=choose-a-password PORT=8787 node server.js
```

| Setting | Default | What it does |
|---|---|---|
| `PORT` | `8787` | Port to listen on |
| `HOST` | `0.0.0.0` | Address to listen on (use `127.0.0.1` behind a proxy) |
| `ROOM_KEY` | *(none)* | Server password. Without it, anyone who finds the address can create rooms. |
| `DATA_DIR` | `./data` | Where rooms are saved |

Check it works by opening `http://your-server:8787/api/health`. You should see
`{"ok":true,"app":"planorwise-rooms",...}`.

## Use HTTPS (recommended)

Put the server behind a reverse proxy with a certificate, then give the
Planorwise app the `https://` address. The app switches to `wss://` for you.

**Caddy** (gets certificates automatically):

```
rooms.vayno.dev {
    reverse_proxy 127.0.0.1:8787
}
```

**nginx**:

```nginx
server {
    server_name rooms.vayno.dev;
    location / {
        proxy_pass http://127.0.0.1:8787;
        proxy_http_version 1.1;
        proxy_set_header Upgrade $http_upgrade;
        proxy_set_header Connection "upgrade";
        proxy_set_header Host $host;
        proxy_read_timeout 3600s;
    }
    # listen 443 ssl; ssl_certificate ...; (for example with certbot --nginx)
}
```

## Keep it running (systemd)

`/etc/systemd/system/planorwise-rooms.service`:

```ini
[Unit]
Description=Planorwise room server
After=network.target

[Service]
WorkingDirectory=/opt/planorwise/server
ExecStart=/usr/bin/node server.js
Environment=PORT=8787 HOST=127.0.0.1 ROOM_KEY=choose-a-password
Restart=always
User=www-data

[Install]
WantedBy=multi-user.target
```

```bash
sudo systemctl enable --now planorwise-rooms
```

(With pm2 instead: `ROOM_KEY=... pm2 start server.js --name planorwise-rooms`.)

## In the app

Open **Rooms**, enter the server address (e.g. `https://rooms.vayno.dev`), the
password and your name, then make a room. **Invite** gives you a text that
starts with `PW1.`. Send it to your friends: it contains the address, the
password and the room code, so they only need to paste it.

## Security

- Anyone with a room's code (or an invite) can read and change that room. Codes
  are 10 random characters. Share them only with friends.
- `ROOM_KEY` stops strangers from creating rooms or joining with a guessed code.
- Limits: 64 KB per item, 5,000 items per room, 60 messages per second per
  connection.
