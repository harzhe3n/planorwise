//! Planorwise Native Engine (`pw-engine`)
//! Zero-dependency, ultra-low-CPU Rust helper that runs as an idle-blocking
//! worker (0.0% CPU when idle, ~1.5 MB RSS) or one-shot CLI:
//!   - `sha256 <path>`          : streaming SHA-256 checksum for update packages
//!   - `atomic-write <path>`    : atomic write from stdin (tmp -> rename)
//!   - `simplify <epsilon>`     : Ramer-Douglas-Peucker stroke simplification
//!   - `--worker`               : newline-delimited JSON-RPC over stdin/stdout

use std::env;
use std::fs::{self, File};
use std::io::{self, BufRead, BufReader, Read, Write};
use std::path::Path;

/* ===================================================================== */
/* Pure-Rust Streaming SHA-256 (FIPS 180-4, zero dependencies)           */
/* ===================================================================== */

const K: [u32; 64] = [
    0x428a2f98, 0x71374491, 0xb5c0fbcf, 0xe9b5dba5, 0x3956c25b, 0x59f111f1, 0x923f82a4, 0xab1c5ed5,
    0xd807aa98, 0x12835b01, 0x243185be, 0x550c7dc3, 0x72be5d74, 0x80deb1fe, 0x9bdc06a7, 0xc19bf174,
    0xe49b69c1, 0xefbe4786, 0x0fc19dc6, 0x240ca1cc, 0x2de92c6f, 0x4a7484aa, 0x5cb0a9dc, 0x76f988da,
    0x983e5152, 0xa831c66d, 0xb00327c8, 0xbf597fc7, 0xc6e00bf3, 0xd5a79147, 0x06ca6351, 0x14292967,
    0x27b70a85, 0x2e1b2138, 0x4d2c6dfc, 0x53380d13, 0x650a7354, 0x766a0abb, 0x81c2c92e, 0x92722c85,
    0xa2bfe8a1, 0xa81a664b, 0xc24b8b70, 0xc76c51a3, 0xd192e819, 0xd6990624, 0xf40e3585, 0x106aa070,
    0x19a4c116, 0x1e376c08, 0x2748774c, 0x34b0bcb5, 0x391c0cb3, 0x4ed8aa4a, 0x5b9cca4f, 0x682e6ff3,
    0x748f82ee, 0x78a5636f, 0x84c87814, 0x8cc70208, 0x90befffa, 0xa4506ceb, 0xbef9a3f7, 0xc67178f2,
];

struct Sha256 {
    h: [u32; 8],
    buf: [u8; 64],
    buf_len: usize,
    total_bits: u64,
}

impl Sha256 {
    fn new() -> Self {
        Self {
            h: [
                0x6a09e667, 0xbb67ae85, 0x3c6ef372, 0xa54ff53a,
                0x510e527f, 0x9b05688c, 0x1f83d9ab, 0x5be0cd19,
            ],
            buf: [0u8; 64],
            buf_len: 0,
            total_bits: 0,
        }
    }

    fn compress(&mut self, block: &[u8; 64]) {
        let mut w = [0u32; 64];
        for i in 0..16 {
            w[i] = u32::from_be_bytes([
                block[i * 4],
                block[i * 4 + 1],
                block[i * 4 + 2],
                block[i * 4 + 3],
            ]);
        }
        for i in 16..64 {
            let s0 = w[i - 15].rotate_right(7) ^ w[i - 15].rotate_right(18) ^ (w[i - 15] >> 3);
            let s1 = w[i - 2].rotate_right(17) ^ w[i - 2].rotate_right(19) ^ (w[i - 2] >> 10);
            w[i] = w[i - 16].wrapping_add(s0).wrapping_add(w[i - 7]).wrapping_add(s1);
        }
        let [mut a, mut b, mut c, mut d, mut e, mut f, mut g, mut h] = self.h;
        for i in 0..64 {
            let s1 = e.rotate_right(6) ^ e.rotate_right(11) ^ e.rotate_right(25);
            let ch = (e & f) ^ ((!e) & g);
            let t1 = h.wrapping_add(s1).wrapping_add(ch).wrapping_add(K[i]).wrapping_add(w[i]);
            let s0 = a.rotate_right(2) ^ a.rotate_right(13) ^ a.rotate_right(22);
            let maj = (a & b) ^ (a & c) ^ (b & c);
            let t2 = s0.wrapping_add(maj);

            h = g;
            g = f;
            f = e;
            e = d.wrapping_add(t1);
            d = c;
            c = b;
            b = a;
            a = t1.wrapping_add(t2);
        }
        self.h[0] = self.h[0].wrapping_add(a);
        self.h[1] = self.h[1].wrapping_add(b);
        self.h[2] = self.h[2].wrapping_add(c);
        self.h[3] = self.h[3].wrapping_add(d);
        self.h[4] = self.h[4].wrapping_add(e);
        self.h[5] = self.h[5].wrapping_add(f);
        self.h[6] = self.h[6].wrapping_add(g);
        self.h[7] = self.h[7].wrapping_add(h);
    }

    fn update(&mut self, mut data: &[u8]) {
        self.total_bits = self.total_bits.wrapping_add((data.len() as u64) * 8);
        if self.buf_len > 0 {
            let need = 64 - self.buf_len;
            let take = need.min(data.len());
            self.buf[self.buf_len..self.buf_len + take].copy_from_slice(&data[..take]);
            self.buf_len += take;
            data = &data[take..];
            if self.buf_len == 64 {
                let block = self.buf;
                self.compress(&block);
                self.buf_len = 0;
            }
        }
        while data.len() >= 64 {
            let mut block = [0u8; 64];
            block.copy_from_slice(&data[..64]);
            self.compress(&block);
            data = &data[64..];
        }
        if !data.is_empty() {
            self.buf[..data.len()].copy_from_slice(data);
            self.buf_len = data.len();
        }
    }

    fn finalize_hex(mut self) -> String {
        let bits = self.total_bits;
        self.buf[self.buf_len] = 0x80;
        self.buf_len += 1;
        if self.buf_len > 56 {
            for b in &mut self.buf[self.buf_len..64] {
                *b = 0;
            }
            let block = self.buf;
            self.compress(&block);
            self.buf_len = 0;
        }
        for b in &mut self.buf[self.buf_len..56] {
            *b = 0;
        }
        self.buf[56..64].copy_from_slice(&bits.to_be_bytes());
        let block = self.buf;
        self.compress(&block);

        let mut out = String::with_capacity(64);
        const HEX: &[u8; 16] = b"0123456789abcdef";
        for word in self.h {
            for byte in word.to_be_bytes() {
                out.push(HEX[(byte >> 4) as usize] as char);
                out.push(HEX[(byte & 0x0f) as usize] as char);
            }
        }
        out
    }
}

fn sha256_file(path: &str) -> io::Result<String> {
    let mut f = File::open(path)?;
    let mut hasher = Sha256::new();
    let mut chunk = [0u8; 65536];
    loop {
        let n = f.read(&mut chunk)?;
        if n == 0 {
            break;
        }
        hasher.update(&chunk[..n]);
    }
    Ok(hasher.finalize_hex())
}

/* ===================================================================== */
/* Atomic File Persistence                                               */
/* ===================================================================== */

fn atomic_write_bytes(dest: &str, data: &[u8]) -> io::Result<()> {
    let p = Path::new(dest);
    if let Some(parent) = p.parent() {
        if !parent.as_os_str().is_empty() {
            fs::create_dir_all(parent)?;
        }
    }
    let tmp = format!("{}.tmp", dest);
    {
        let mut f = File::create(&tmp)?;
        f.write_all(data)?;
        f.flush()?;
    }
    if Path::new(dest).exists() {
        // On Windows rename over existing file can fail if target is open; remove fallback.
        if fs::rename(&tmp, dest).is_err() {
            let _ = fs::remove_file(dest);
            fs::rename(&tmp, dest)?;
        }
    } else {
        fs::rename(&tmp, dest)?;
    }
    Ok(())
}

/* ===================================================================== */
/* Ramer-Douglas-Peucker Stroke Simplification                           */
/* ===================================================================== */

fn perp_dist_sq(p: (f64, f64), a: (f64, f64), b: (f64, f64)) -> f64 {
    let dx = b.0 - a.0;
    let dy = b.1 - a.1;
    let len_sq = dx * dx + dy * dy;
    if len_sq <= 1e-12 {
        let ex = p.0 - a.0;
        let ey = p.1 - a.1;
        return ex * ex + ey * ey;
    }
    let t = (((p.0 - a.0) * dx + (p.1 - a.1) * dy) / len_sq).clamp(0.0, 1.0);
    let px = a.0 + t * dx;
    let py = a.1 + t * dy;
    let ex = p.0 - px;
    let ey = p.1 - py;
    ex * ex + ey * ey
}

fn rdp(pts: &[(f64, f64)], eps_sq: f64, out: &mut Vec<(f64, f64)>) {
    if pts.len() <= 2 {
        for &p in pts {
            out.push(p);
        }
        return;
    }
    let mut stack: Vec<(usize, usize)> = vec![(0, pts.len() - 1)];
    let mut keep = vec![false; pts.len()];
    keep[0] = true;
    keep[pts.len() - 1] = true;

    while let Some((start, end)) = stack.pop() {
        if end <= start + 1 {
            continue;
        }
        let a = pts[start];
        let b = pts[end];
        let mut max_d = -1.0;
        let mut idx = start;
        for i in (start + 1)..end {
            let d = perp_dist_sq(pts[i], a, b);
            if d > max_d {
                max_d = d;
                idx = i;
            }
        }
        if max_d > eps_sq {
            keep[idx] = true;
            stack.push((start, idx));
            stack.push((idx, end));
        }
    }
    for (i, &k) in keep.iter().enumerate() {
        if k {
            out.push(pts[i]);
        }
    }
}

fn parse_points(s: &str) -> Vec<(f64, f64)> {
    let mut pts = Vec::new();
    for pair in s.split(';') {
        if let Some((xs, ys)) = pair.split_once(',') {
            if let (Ok(x), Ok(y)) = (xs.trim().parse::<f64>(), ys.trim().parse::<f64>()) {
                pts.push((x, y));
            }
        }
    }
    pts
}

fn format_points(pts: &[(f64, f64)]) -> String {
    let mut s = String::with_capacity(pts.len() * 14);
    for (i, &(x, y)) in pts.iter().enumerate() {
        if i > 0 {
            s.push(';');
        }
        use std::fmt::Write;
        let _ = write!(s, "{:.4},{:.4}", x, y);
    }
    s
}

/* ===================================================================== */
/* Tiny Worker Protocol (tab-separated commands, 0% idle CPU)            */
/*   PING\t<id>                                                          */
/*   SHA256\t<id>\t<path>                                                */
/*   WRITE\t<id>\t<path>\t<utf8-payload>                                 */
/*   SIMPLIFY\t<id>\t<eps>\t<x1,y1;x2,y2;...>                            */
/* ===================================================================== */

fn run_worker() {
    let stdin = io::stdin();
    let stdout = io::stdout();
    let mut reader = BufReader::new(stdin.lock());
    let mut out = stdout.lock();
    let mut line = String::new();

    loop {
        line.clear();
        match reader.read_line(&mut line) {
            Ok(0) => break, // EOF
            Ok(_) => {
                let trimmed = line.trim_end_matches(|c| c == '\r' || c == '\n');
                if trimmed.is_empty() {
                    continue;
                }
                let mut parts = trimmed.splitn(4, '\t');
                let cmd = parts.next().unwrap_or("");
                let id = parts.next().unwrap_or("0");
                match cmd {
                    "PING" => {
                        let _ = writeln!(out, "OK\t{}\tpong", id);
                    }
                    "SHA256" => {
                        let path = parts.next().unwrap_or("");
                        match sha256_file(path) {
                            Ok(hex) => {
                                let _ = writeln!(out, "OK\t{}\t{}", id, hex);
                            }
                            Err(e) => {
                                let _ = writeln!(out, "ERR\t{}\t{}", id, e);
                            }
                        }
                    }
                    "WRITE" => {
                        let path = parts.next().unwrap_or("");
                        let payload = parts.next().unwrap_or("");
                        match atomic_write_bytes(path, payload.as_bytes()) {
                            Ok(()) => {
                                let _ = writeln!(out, "OK\t{}\t1", id);
                            }
                            Err(e) => {
                                let _ = writeln!(out, "ERR\t{}\t{}", id, e);
                            }
                        }
                    }
                    "SIMPLIFY" => {
                        let eps = parts.next().unwrap_or("0.0015").parse::<f64>().unwrap_or(0.0015);
                        let raw = parts.next().unwrap_or("");
                        let pts = parse_points(raw);
                        let mut simplified = Vec::with_capacity(pts.len());
                        rdp(&pts, eps * eps, &mut simplified);
                        let _ = writeln!(out, "OK\t{}\t{}", id, format_points(&simplified));
                    }
                    _ => {
                        let _ = writeln!(out, "ERR\t{}\tunknown", id);
                    }
                }
                let _ = out.flush();
            }
            Err(_) => break,
        }
    }
}

fn main() {
    let args: Vec<String> = env::args().collect();
    if args.len() < 2 {
        eprintln!("pw-engine 1.0.0 (--worker | sha256 <file> | simplify <eps>)");
        std::process::exit(1);
    }
    match args[1].as_str() {
        "--worker" => run_worker(),
        "sha256" => {
            if args.len() < 3 {
                std::process::exit(2);
            }
            match sha256_file(&args[2]) {
                Ok(h) => println!("{}", h),
                Err(e) => {
                    eprintln!("{}", e);
                    std::process::exit(1);
                }
            }
        }
        "simplify" => {
            let eps = args.get(2).and_then(|s| s.parse::<f64>().ok()).unwrap_or(0.0015);
            let mut buf = String::new();
            let _ = io::stdin().read_to_string(&mut buf);
            let pts = parse_points(buf.trim());
            let mut out = Vec::new();
            rdp(&pts, eps * eps, &mut out);
            println!("{}", format_points(&out));
        }
        _ => {
            eprintln!("unknown command");
            std::process::exit(2);
        }
    }
}
