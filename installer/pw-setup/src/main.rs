//! Planorwise Animated Custom Installer (`Planorwise-Installer.exe`)
//! Tiny, zero-dependency Rust executable that opens the animated pencil/notes/nodes
//! setup wizard in a dedicated app window (Edge WebView / app-mode), downloads
//! or locates the offline Planorwise Setup package, installs silently with live
//! progress, and launches Planorwise when done.
#![windows_subsystem = "windows"]

use std::env;
use std::fs;
use std::io::{Read, Write};
use std::net::TcpListener;
use std::path::{Path, PathBuf};
use std::process::{Command, Stdio};
use std::sync::{Arc, Mutex};
use std::thread;

const SETUP_HTML: &str = include_str!("../../setup.html");
const RELEASE_URL: &str = "https://github.com/harzhe3n/planorwise/releases/latest/download/Planorwise-Setup-2.4.0.exe";

#[derive(Clone)]
struct Status {
    state: String, // idle | downloading | installing | done | error
    progress: u8,
    message: String,
    should_exit: bool,
}

fn find_local_setup() -> Option<PathBuf> {
    if let Ok(exe) = env::current_exe() {
        if let Some(dir) = exe.parent() {
            for name in ["Planorwise-Setup-2.4.0.exe", "Planorwise-Setup.exe"] {
                let cand = dir.join(name);
                if cand.exists() {
                    return Some(cand);
                }
            }
        }
    }
    None
}

fn find_installed_exe() -> Option<PathBuf> {
    if let Ok(local) = env::var("LOCALAPPDATA") {
        let p = PathBuf::from(&local).join("Programs").join("planorwise").join("Planorwise.exe");
        if p.exists() {
            return Some(p);
        }
        let p2 = PathBuf::from(&local).join("Programs").join("Planorwise").join("Planorwise.exe");
        if p2.exists() {
            return Some(p2);
        }
    }
    None
}

fn run_install(status: Arc<Mutex<Status>>, launch: bool) {
    let set = |state: &str, progress: u8, msg: &str| {
        if let Ok(mut s) = status.lock() {
            s.state = state.to_string();
            s.progress = progress;
            s.message = msg.to_string();
        }
    };

    let setup_path = if let Some(local) = find_local_setup() {
        set("installing", 45, "Found offline installer package…");
        local
    } else {
        set("downloading", 12, "Downloading Planorwise 2.4.0…");
        let dest = env::temp_dir().join("Planorwise-Setup-2.4.0.exe");
        let ps = format!(
            "$ProgressPreference='SilentlyContinue'; Invoke-WebRequest -UseBasicParsing -Uri '{}' -OutFile '{}'",
            RELEASE_URL,
            dest.to_string_lossy().replace('\'', "''")
        );
        let ok = Command::new("powershell")
            .args(["-NoProfile", "-WindowStyle", "Hidden", "-Command", &ps])
            .stdin(Stdio::null())
            .stdout(Stdio::null())
            .stderr(Stdio::null())
            .status()
            .map(|s| s.success())
            .unwrap_or(false);
        if !ok || !dest.exists() || fs::metadata(&dest).map(|m| m.len()).unwrap_or(0) < 1_000_000 {
            set("error", 0, "Could not download Planorwise installer. Please check your internet connection.");
            return;
        }
        set("installing", 65, "Installing Planorwise…");
        dest
    };

    set("installing", 78, "Setting up shortcuts & Rust engine…");
    let ok = Command::new(&setup_path)
        .arg("/S")
        .stdin(Stdio::null())
        .stdout(Stdio::null())
        .stderr(Stdio::null())
        .status()
        .map(|s| s.success())
        .unwrap_or(false);

    if !ok {
        set("error", 0, "Installer returned an error. Try running as administrator.");
        return;
    }

    set("done", 100, "Installed!");
    if launch {
        if let Some(app_exe) = find_installed_exe() {
            let _ = Command::new(app_exe).spawn();
        }
    }
}

fn open_setup_window(url: &str) {
    let edge_paths = [
        r"C:\Program Files (x86)\Microsoft\Edge\Application\msedge.exe",
        r"C:\Program Files\Microsoft\Edge\Application\msedge.exe",
    ];
    for edge in edge_paths {
        if Path::new(edge).exists() {
            let _ = Command::new(edge)
                .args([
                    &format!("--app={}", url),
                    "--window-size=680,540",
                    "--disable-extensions",
                ])
                .spawn();
            return;
        }
    }
    let _ = Command::new("cmd").args(["/C", "start", "", url]).spawn();
}

fn main() {
    let listener = match TcpListener::bind("127.0.0.1:0") {
        Ok(l) => l,
        Err(_) => return,
    };
    let port = listener.local_addr().unwrap().port();
    let url = format!("http://127.0.0.1:{}/", port);

    let status = Arc::new(Mutex::new(Status {
        state: "idle".to_string(),
        progress: 0,
        message: "Ready".to_string(),
        should_exit: false,
    }));

    open_setup_window(&url);

    for stream in listener.incoming().flatten() {
        let st = Arc::clone(&status);
        let mut s = stream;
        let mut buf = [0u8; 4096];
        let n = s.read(&mut buf).unwrap_or(0);
        let req = String::from_utf8_lossy(&buf[..n]);
        let first_line = req.lines().next().unwrap_or("");
        let mut parts = first_line.split_whitespace();
        let method = parts.next().unwrap_or("GET");
        let path = parts.next().unwrap_or("/");

        if method == "GET" && path == "/" {
            let resp = format!(
                "HTTP/1.1 200 OK\r\nContent-Type: text/html; charset=utf-8\r\nContent-Length: {}\r\nConnection: close\r\n\r\n{}",
                SETUP_HTML.len(),
                SETUP_HTML
            );
            let _ = s.write_all(resp.as_bytes());
        } else if method == "GET" && path == "/api/status" {
            let cur = st.lock().unwrap().clone();
            let body = format!(
                "{{\"state\":\"{}\",\"progress\":{},\"message\":\"{}\"}}",
                cur.state,
                cur.progress,
                cur.message.replace('"', "'")
            );
            let resp = format!(
                "HTTP/1.1 200 OK\r\nContent-Type: application/json\r\nContent-Length: {}\r\nConnection: close\r\n\r\n{}",
                body.len(),
                body
            );
            let _ = s.write_all(resp.as_bytes());
        } else if method == "POST" && path == "/api/install" {
            let launch = !req.contains("\"launch\":false");
            let st_clone = Arc::clone(&st);
            let should_start = {
                let mut g = st.lock().unwrap();
                if g.state == "idle" || g.state == "error" {
                    g.state = "downloading".to_string();
                    g.progress = 5;
                    g.message = "Starting installer…".to_string();
                    true
                } else {
                    false
                }
            };
            if should_start {
                thread::spawn(move || run_install(st_clone, launch));
            }
            let body = "{\"ok\":true}";
            let resp = format!(
                "HTTP/1.1 200 OK\r\nContent-Type: application/json\r\nContent-Length: {}\r\nConnection: close\r\n\r\n{}",
                body.len(),
                body
            );
            let _ = s.write_all(resp.as_bytes());
        } else if method == "POST" && path == "/api/close" {
            if let Ok(mut g) = st.lock() {
                g.should_exit = true;
            }
            let _ = s.write_all(b"HTTP/1.1 200 OK\r\nContent-Length: 2\r\nConnection: close\r\n\r\n{}");
            break;
        } else {
            let _ = s.write_all(b"HTTP/1.1 404 Not Found\r\nContent-Length: 0\r\nConnection: close\r\n\r\n");
        }

        if st.lock().map(|g| g.should_exit).unwrap_or(false) {
            break;
        }
    }
}
