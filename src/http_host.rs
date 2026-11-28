use crate::config::{custom_hud_css_path, load_persistent_state, save_persistent_state};
use crate::contract::DEFAULT_FALLBACK_SCENE_JS;
use crate::daemon::UiAction;
use crate::ipc::ScreenshotResponse;
use std::collections::HashMap;
use std::fs;
use std::io::{Read, Write};
use std::net::TcpListener;
use std::path::{Path, PathBuf};
use std::sync::mpsc::Sender;
use std::sync::{Arc, Mutex, RwLock};
use std::thread;

const HOST_HTML: &[u8] = include_bytes!("../assets/host.html");
const SCENE_CHECKER_JS: &[u8] = include_bytes!("../assets/scene-checker.js");
const THREE_SHIM_JS: &[u8] = include_bytes!("../assets/vendor/three-wallrus-shim.js");
const THREE_MODULE_MIN: &[u8] = include_bytes!("../assets/vendor/three.module.min.js");
const ORBIT_CONTROLS: &[u8] = include_bytes!("../assets/vendor/addons/controls/OrbitControls.js");
const PASS_JS: &[u8] = include_bytes!("../assets/vendor/addons/postprocessing/Pass.js");
const EFFECT_COMPOSER: &[u8] =
    include_bytes!("../assets/vendor/addons/postprocessing/EffectComposer.js");
const RENDER_PASS: &[u8] = include_bytes!("../assets/vendor/addons/postprocessing/RenderPass.js");
const SHADER_PASS: &[u8] = include_bytes!("../assets/vendor/addons/postprocessing/ShaderPass.js");
const UNREAL_BLOOM_PASS: &[u8] =
    include_bytes!("../assets/vendor/addons/postprocessing/UnrealBloomPass.js");
const OUTPUT_PASS: &[u8] = include_bytes!("../assets/vendor/addons/postprocessing/OutputPass.js");
const MASK_PASS: &[u8] = include_bytes!("../assets/vendor/addons/postprocessing/MaskPass.js");
const COPY_SHADER: &[u8] = include_bytes!("../assets/vendor/addons/shaders/CopyShader.js");
const LUM_HIGH_PASS_SHADER: &[u8] =
    include_bytes!("../assets/vendor/addons/shaders/LuminosityHighPassShader.js");
const OUTPUT_SHADER: &[u8] = include_bytes!("../assets/vendor/addons/shaders/OutputShader.js");
const SKY_JS: &[u8] = include_bytes!("../assets/vendor/addons/objects/Sky.js");
const WATER_JS: &[u8] = include_bytes!("../assets/vendor/addons/objects/Water.js");
const ROUNDED_BOX_GEOM: &[u8] =
    include_bytes!("../assets/vendor/addons/geometries/RoundedBoxGeometry.js");
const BUFFER_GEOM_UTILS: &[u8] =
    include_bytes!("../assets/vendor/addons/utils/BufferGeometryUtils.js");

pub struct PendingShot {
    pub output_path: PathBuf,
    pub reply: Sender<ScreenshotResponse>,
}

#[derive(Default)]
pub struct SceneSourceState {
    pub active_path: Option<PathBuf>,
    pub staging_path: Option<PathBuf>,
    pub pending_shots: Mutex<HashMap<u64, PendingShot>>,
    pub backdrop_tx: Option<Sender<UiAction>>,
}

pub fn start_local_asset_server(scene_state: Arc<RwLock<SceneSourceState>>) -> Result<u16, String> {
    let listener = TcpListener::bind("127.0.0.1:0")
        .map_err(|e| format!("failed binding local asset server: {e}"))?;
    let port = listener
        .local_addr()
        .map_err(|e| format!("failed reading local port: {e}"))?
        .port();

    thread::spawn(move || {
        for stream in listener.incoming().flatten() {
            let state = Arc::clone(&scene_state);
            thread::spawn(move || {
                handle_http_conn(stream, state);
            });
        }
    });

    Ok(port)
}

fn handle_http_conn(mut stream: std::net::TcpStream, state: Arc<RwLock<SceneSourceState>>) {
    let mut buf = [0u8; 8192];
    let n = match stream.read(&mut buf) {
        Ok(n) if n > 0 => n,
        _ => return,
    };
    let header_end = buf[..n]
        .windows(4)
        .position(|w| w == b"\r\n\r\n")
        .map(|p| p + 4)
        .unwrap_or(n);
    let req = String::from_utf8_lossy(&buf[..header_end]);
    let first_line = req.lines().next().unwrap_or("");
    let mut parts = first_line.split_whitespace();
    let method = parts.next().unwrap_or("GET");
    let raw_target = parts.next().unwrap_or("/");
    let (path_only, query_str) = raw_target.split_once('?').unwrap_or((raw_target, ""));

    if method == "POST" && path_only == "/__screenshot" {
        let mut content_len = 0usize;
        for line in req.lines() {
            if let Some(rest) = line.to_ascii_lowercase().strip_prefix("content-length:") {
                content_len = rest.trim().parse::<usize>().unwrap_or(0);
            }
        }
        let mut body = Vec::with_capacity(content_len);
        body.extend_from_slice(&buf[header_end..n]);
        while body.len() < content_len {
            let mut chunk = [0u8; 16384];
            match stream.read(&mut chunk) {
                Ok(0) | Err(_) => break,
                Ok(k) => body.extend_from_slice(&chunk[..k]),
            }
        }
        let mut req_id = 0u64;
        let mut width = 0u32;
        let mut height = 0u32;
        for kv in query_str.split('&') {
            if let Some((k, v)) = kv.split_once('=') {
                match k {
                    "id" => req_id = v.parse().unwrap_or(0),
                    "w" => width = v.parse().unwrap_or(0),
                    "h" => height = v.parse().unwrap_or(0),
                    _ => {}
                }
            }
        }
        if let Some(shot) = state
            .read()
            .unwrap()
            .pending_shots
            .lock()
            .unwrap()
            .remove(&req_id)
        {
            if let Some(parent) = shot.output_path.parent() {
                if !parent.as_os_str().is_empty() {
                    let _ = fs::create_dir_all(parent);
                }
            }
            match fs::write(&shot.output_path, &body) {
                Ok(()) => {
                    let _ = shot.reply.send(ScreenshotResponse {
                        ok: true,
                        path: shot.output_path.display().to_string(),
                        width,
                        height,
                        bytes: body.len(),
                        message: "Captured pure WebGL canvas frame.".to_string(),
                    });
                }
                Err(e) => {
                    let _ = shot.reply.send(ScreenshotResponse {
                        ok: false,
                        path: shot.output_path.display().to_string(),
                        width,
                        height,
                        bytes: 0,
                        message: format!("Failed saving screenshot: {e}"),
                    });
                }
            }
        }
        write_response(&mut stream, "200 OK", "text/plain", b"OK");
        return;
    }

    if method == "POST" && path_only == "/__backdrop" {
        let tx = state.read().unwrap().backdrop_tx.clone();
        let status = handle_desktop_backdrop(&mut stream, tx, &req, query_str, &buf[header_end..n]);
        write_response(&mut stream, status, "text/plain", b"");
        return;
    }

    if path_only == "/" || path_only == "/index.html" {
        write_response(&mut stream, "200 OK", "text/html; charset=utf-8", HOST_HTML);
        return;
    }

    if let Some(vendor_bytes) = lookup_embedded_vendor(path_only) {
        write_response(
            &mut stream,
            "200 OK",
            "text/javascript; charset=utf-8",
            vendor_bytes,
        );
        return;
    }

    if path_only == "/custom-hud.css" {
        let css_path = custom_hud_css_path();
        if let Ok(bytes) = fs::read(&css_path) {
            write_response(&mut stream, "200 OK", "text/css; charset=utf-8", &bytes);
        } else {
            write_response(&mut stream, "200 OK", "text/css; charset=utf-8", b"");
        }
        return;
    }

    if path_only == "/hud-config.json" {
        let disk = load_persistent_state();
        let body = serde_json::json!({
            "position": disk.hud_position,
            "theme": disk.hud_theme,
            "parallax": disk.parallax,
            "parallax_strength": disk.parallax_strength,
            "wasd_speed": disk.wasd_speed,
        })
        .to_string();
        write_response(
            &mut stream,
            "200 OK",
            "application/json; charset=utf-8",
            body.as_bytes(),
        );
        return;
    }

    if path_only == "/__parallax" {
        let mut disk = load_persistent_state();
        for kv in query_str.split('&') {
            if let Some((k, v)) = kv.split_once('=') {
                match k {
                    "on" => disk.parallax = v != "0" && v != "false",
                    "strength" => {
                        if let Ok(f) = v.parse::<f32>() {
                            disk.parallax_strength = f.clamp(0.0, 2.5);
                        }
                    }
                    "wasd" => {
                        if let Ok(f) = v.parse::<f32>() {
                            disk.wasd_speed = f.clamp(0.1, 5.0);
                        }
                    }
                    _ => {}
                }
            }
        }
        save_persistent_state(&disk);
        let resp = serde_json::json!({
            "parallax": disk.parallax,
            "parallax_strength": disk.parallax_strength,
            "wasd_speed": disk.wasd_speed,
        })
        .to_string();
        write_response(&mut stream, "200 OK", "application/json", resp.as_bytes());
        return;
    }

    if path_only == "/__wallrus/three-shim.js" {
        let src = query_str
            .split('&')
            .find_map(|kv| kv.strip_prefix("src="))
            .map(percent_decode)
            .unwrap_or_default();
        let is_webgpu = query_str.split('&').any(|kv| kv == "webgpu=1");
        let src_js = serde_json::to_string(&src).unwrap_or_else(|_| "\"\"".into());
        let mut body = HTML_THREE_SHIM_BASE_JS.replace("__SRC__", &src_js);
        if is_webgpu {
            body.push_str(HTML_WEBGPU_EXPORT_JS);
        }
        write_response(
            &mut stream,
            "200 OK",
            "text/javascript; charset=utf-8",
            body.as_bytes(),
        );
        return;
    }

    if path_only == "/__wallrus/orbit-shim.js" {
        let src = query_str
            .split('&')
            .find_map(|kv| kv.strip_prefix("src="))
            .map(percent_decode)
            .unwrap_or_else(|| "/vendor/addons/controls/OrbitControls.js".into());
        let src_js = serde_json::to_string(&src).unwrap_or_else(|_| "\"\"".into());
        let body = HTML_ORBIT_SHIM_JS.replace("__SRC__", &src_js);
        write_response(
            &mut stream,
            "200 OK",
            "text/javascript; charset=utf-8",
            body.as_bytes(),
        );
        return;
    }

    if path_only == "/__wallrus/fpc-shim.js" {
        let src = query_str
            .split('&')
            .find_map(|kv| kv.strip_prefix("src="))
            .map(percent_decode)
            .unwrap_or_else(|| "/vendor/addons/controls/OrbitControls.js".into());
        let src_js = serde_json::to_string(&src).unwrap_or_else(|_| "\"\"".into());
        let body = HTML_FPC_SHIM_JS.replace("__SRC__", &src_js);
        write_response(
            &mut stream,
            "200 OK",
            "text/javascript; charset=utf-8",
            body.as_bytes(),
        );
        return;
    }

    if path_only == "/__wallrus/plc-shim.js" {
        write_response(
            &mut stream,
            "200 OK",
            "text/javascript; charset=utf-8",
            HTML_PLC_SHIM_JS.as_bytes(),
        );
        return;
    }

    if path_only == "/scene.html" {
        let target_path = {
            let guard = state.read().unwrap();
            guard
                .staging_path
                .clone()
                .or_else(|| guard.active_path.clone())
        };
        if let Some(p) = target_path {
            if let Ok(raw_html) = fs::read_to_string(&p) {
                let host = req
                    .lines()
                    .find_map(|l| {
                        let (k, v) = l.split_once(':')?;
                        k.trim()
                            .eq_ignore_ascii_case("host")
                            .then(|| v.trim().to_string())
                    })
                    .unwrap_or_else(|| "127.0.0.1".into());
                let html = shim_three_importmap(&raw_html, &host);
                let inject = format!(
                    "<style>{}</style><script>{}</script>",
                    HTML_ADAPTER_CSS, HTML_ADAPTER_JS
                );
                let patched = if let Some(b_idx) = html.to_ascii_lowercase().find("<base") {
                    let end = html[b_idx..].find('>').map(|j| b_idx + j + 1).unwrap_or(b_idx);
                    format!("{}{inject}{}", &html[..end], &html[end..])
                } else {
                    match html.to_ascii_lowercase().find("<head") {
                        Some(i) => {
                            let end = html[i..].find('>').map(|j| i + j + 1).unwrap_or(i);
                            format!("{}{inject}{}", &html[..end], &html[end..])
                        }
                        None => format!("{inject}{html}"),
                    }
                };
                write_response(
                    &mut stream,
                    "200 OK",
                    "text/html; charset=utf-8",
                    patched.as_bytes(),
                );
                return;
            }
        }
    }

    if path_only == "/scene.js" {
        let target_path = {
            let guard = state.read().unwrap();
            guard
                .staging_path
                .clone()
                .or_else(|| guard.active_path.clone())
        };
        let target_path = target_path.filter(|p| !crate::daemon::is_html_scene(p));
        if target_path.is_none() {
            write_response(
                &mut stream,
                "200 OK",
                "text/javascript; charset=utf-8",
                DEFAULT_FALLBACK_SCENE_JS.as_bytes(),
            );
            return;
        }
        if let Some(p) = target_path {
            match fs::read(&p) {
                Ok(bytes) => {
                    write_response(
                        &mut stream,
                        "200 OK",
                        "text/javascript; charset=utf-8",
                        &bytes,
                    );
                }
                Err(e) => {
                    let err_js = format!(
                        "throw new Error({:?});",
                        format!("Failed reading scene file {}: {}", p.display(), e)
                    );
                    write_response(
                        &mut stream,
                        "200 OK",
                        "text/javascript; charset=utf-8",
                        err_js.as_bytes(),
                    );
                }
            }
        } else {
            write_response(
                &mut stream,
                "200 OK",
                "text/javascript; charset=utf-8",
                DEFAULT_FALLBACK_SCENE_JS.as_bytes(),
            );
        }
        return;
    }

    // Serve relative assets sitting alongside the active scene file (textures, glb, sub-modules)
    let base_dir = {
        let guard = state.read().unwrap();
        guard
            .staging_path
            .as_ref()
            .or(guard.active_path.as_ref())
            .and_then(|p| p.parent().map(Path::to_path_buf))
    };
    if let Some(dir) = base_dir {
        let rel = path_only.trim_start_matches('/');
        if !rel.contains("..") {
            let candidate = dir.join(rel);
            if candidate.is_file() {
                if let Ok(bytes) = fs::read(&candidate) {
                    let mime = guess_mime(&candidate);
                    write_response(&mut stream, "200 OK", mime, &bytes);
                    return;
                }
            }
        }
    }

    write_response(&mut stream, "404 Not Found", "text/plain", b"Not Found");
}

fn lookup_embedded_vendor(path: &str) -> Option<&'static [u8]> {
    match path {
        "/vendor/scene-checker.js" => Some(SCENE_CHECKER_JS),
        "/vendor/three-wallrus-shim.js" => Some(THREE_SHIM_JS),
        "/vendor/three.module.min.js" | "/vendor/three.module.js" => Some(THREE_MODULE_MIN),
        "/vendor/addons/controls/OrbitControls.js" => Some(ORBIT_CONTROLS),
        "/vendor/addons/postprocessing/Pass.js" => Some(PASS_JS),
        "/vendor/addons/postprocessing/EffectComposer.js" => Some(EFFECT_COMPOSER),
        "/vendor/addons/postprocessing/RenderPass.js" => Some(RENDER_PASS),
        "/vendor/addons/postprocessing/ShaderPass.js" => Some(SHADER_PASS),
        "/vendor/addons/postprocessing/UnrealBloomPass.js" => Some(UNREAL_BLOOM_PASS),
        "/vendor/addons/postprocessing/OutputPass.js" => Some(OUTPUT_PASS),
        "/vendor/addons/postprocessing/MaskPass.js" => Some(MASK_PASS),
        "/vendor/addons/shaders/CopyShader.js" => Some(COPY_SHADER),
        "/vendor/addons/shaders/LuminosityHighPassShader.js" => Some(LUM_HIGH_PASS_SHADER),
        "/vendor/addons/shaders/OutputShader.js" => Some(OUTPUT_SHADER),
        "/vendor/addons/objects/Sky.js" => Some(SKY_JS),
        "/vendor/addons/objects/Water.js" => Some(WATER_JS),
        "/vendor/addons/geometries/RoundedBoxGeometry.js" => Some(ROUNDED_BOX_GEOM),
        "/vendor/addons/utils/BufferGeometryUtils.js" => Some(BUFFER_GEOM_UTILS),
        _ => None,
    }
}

fn guess_mime(path: &Path) -> &'static str {
    match path
        .extension()
        .and_then(|e| e.to_str())
        .unwrap_or("")
        .to_ascii_lowercase()
        .as_str()
    {
        "js" | "mjs" => "text/javascript; charset=utf-8",
        "json" | "gltf" => "application/json",
        "glb" => "model/gltf-binary",
        "png" => "image/png",
        "jpg" | "jpeg" => "image/jpeg",
        "webp" => "image/webp",
        "hdr" => "application/octet-stream",
        "glsl" | "vert" | "frag" => "text/plain; charset=utf-8",
        _ => "application/octet-stream",
    }
}

fn handle_desktop_backdrop(
    stream: &mut std::net::TcpStream,
    tx: Option<Sender<UiAction>>,
    request: &str,
    query: &str,
    buffered_body: &[u8],
) -> &'static str {
    const MAX_BACKDROP_BYTES: usize = 12 * 1024 * 1024;
    let header = |name: &str| {
        request
            .lines()
            .skip(1)
            .filter_map(|line| line.split_once(':'))
            .find(|(key, _)| key.eq_ignore_ascii_case(name))
            .map(|(_, value)| value.trim())
    };
    let Ok(local_addr) = stream.local_addr() else {
        return "500 Internal Server Error";
    };
    if let Some(origin) = header("Origin") {
        let expected = format!("http://{local_addr}");
        if origin != expected && origin != "null" {
            return "403 Forbidden";
        }
    }
    if let Some(ct) = header("Content-Type") {
        if !ct.starts_with("image/jpeg") && !ct.starts_with("image/png") && !ct.starts_with("application/octet-stream") {
            return "415 Unsupported Media Type";
        }
    }
    let Some(length) = header("Content-Length").and_then(|value| value.parse::<usize>().ok())
    else {
        return "411 Length Required";
    };
    if length > MAX_BACKDROP_BYTES {
        return "413 Content Too Large";
    }
    let Some(revision) = query.strip_prefix("revision=").and_then(|v| v.parse().ok()) else {
        return "400 Bad Request";
    };
    if length < 8 || buffered_body.len() > length {
        return "400 Bad Request";
    }
    let mut img = vec![0; length];
    img[..buffered_body.len()].copy_from_slice(buffered_body);
    let _ = stream.set_read_timeout(Some(std::time::Duration::from_secs(2)));
    if stream.read_exact(&mut img[buffered_body.len()..]).is_err() {
        return "400 Bad Request";
    }
    let is_jpeg = img.starts_with(&[0xff, 0xd8]) && img.ends_with(&[0xff, 0xd9]);
    let is_png = img.starts_with(&[0x89, b'P', b'N', b'G']);
    if !is_jpeg && !is_png {
        return "400 Bad Request";
    }
    if tx.is_some_and(|tx| {
        tx.send(UiAction::SyncDesktopBackdrop {
            revision,
            jpeg: img,
        })
        .is_ok()
    }) {
        "204 No Content"
    } else {
        "503 Service Unavailable"
    }
}

fn write_response(stream: &mut std::net::TcpStream, status: &str, content_type: &str, body: &[u8]) {
    let header = format!(
        "HTTP/1.1 {status}\r\nContent-Type: {content_type}\r\nContent-Length: {}\r\nCache-Control: no-store\r\nAccess-Control-Allow-Origin: *\r\nConnection: close\r\n\r\n",
        body.len()
    );
    let _ = stream.write_all(header.as_bytes());
    let _ = stream.write_all(body);
    let _ = stream.flush();
}

// ───────────── Unified Standalone Three.js Scene Cleaner & 3D Camera Adapter ─────────────
// Normalizes any Three.js HTML page (e.g. threejs.org/examples/*.html or community uploads):
//  1. Strips overlays/GUI/Stats when pinned; reveals GUI cleanly in Interactive Mode without EVER hiding canvas.
//  2. Hooks WebGLRenderer / WebGPURenderer with idempotent per-frame save/restore (zero compounding spin!).
//  3. Computes true 3D focal depth D from OrbitControls target or scene bounds for genuine 3D depth parallax.
//  4. Normalizes OrbitControls, replaces drift-prone FirstPersonControls/FlyControls with damped Orbit+WASD,
//     suppresses conflicting hover mousemove handlers, and enforces anti-game guardrails (no pointer-lock/audio/abuse).

fn percent_encode(s: &str) -> String {
    s.bytes()
        .map(|b| match b {
            b'A'..=b'Z' | b'a'..=b'z' | b'0'..=b'9' | b'-' | b'_' | b'.' | b'~' | b'/' | b':' => {
                (b as char).to_string()
            }
            _ => format!("%{b:02X}"),
        })
        .collect()
}

fn percent_decode(s: &str) -> String {
    let b = s.as_bytes();
    let mut out = Vec::with_capacity(b.len());
    let mut i = 0;
    while i < b.len() {
        if b[i] == b'%' && i + 2 < b.len() {
            if let Ok(v) = u8::from_str_radix(&s[i + 1..i + 3], 16) {
                out.push(v);
                i += 3;
                continue;
            }
        }
        out.push(b[i]);
        i += 1;
    }
    String::from_utf8_lossy(&out).into_owned()
}

fn resolve_url(base: &str, rel: &str) -> String {
    if rel.contains("://") || base.is_empty() {
        return rel.to_string();
    }
    let (origin, path) = match base
        .find("://")
        .and_then(|i| base[i + 3..].find('/').map(|j| i + 3 + j))
    {
        Some(k) => (&base[..k], &base[k..]),
        None => (base, "/"),
    };
    if rel.starts_with('/') {
        return format!("{origin}{rel}");
    }
    let mut segs: Vec<&str> = path.split('/').collect();
    segs.pop();
    for part in rel.split('/') {
        match part {
            "." | "" => {}
            ".." => {
                if segs.len() > 1 {
                    segs.pop();
                }
            }
            p => segs.push(p),
        }
    }
    let mut joined = segs.join("/");
    if rel.ends_with('/') && !joined.ends_with('/') {
        joined.push('/');
    }
    format!(
        "{origin}{}{}",
        if joined.starts_with('/') { "" } else { "/" },
        joined
    )
}

fn shim_three_importmap(html: &str, host: &str) -> String {
    let lower = html.to_ascii_lowercase();
    let base = lower
        .find("<base href=\"")
        .map(|i| {
            let s = &html[i + 12..];
            s[..s.find('"').unwrap_or(0)].to_string()
        })
        .unwrap_or_default();
    let Some(tag) = lower.find("type=\"importmap\"").or_else(|| lower.find("type='importmap'")) else {
        return html.to_string();
    };
    let Some(open_end) = html[tag..].find('>').map(|j| tag + j + 1) else {
        return html.to_string();
    };
    let Some(close) = lower[open_end..].find("</script>").map(|j| open_end + j) else {
        return html.to_string();
    };
    let Ok(mut map) = serde_json::from_str::<serde_json::Value>(&html[open_end..close]) else {
        return html.to_string();
    };
    let mut changed = false;
    if let Some(imports) = map.get_mut("imports").and_then(|v| v.as_object_mut()) {
        // Resolve all relative paths against <base href> first
        for (_, v) in imports.iter_mut() {
            if let Some(s) = v.as_str().map(str::to_string) {
                if !s.starts_with("http://") && !s.starts_with("https://") && !s.starts_with('/') {
                    *v = resolve_url(&base, &s).into();
                } else if s.starts_with('/') && !base.is_empty() {
                    *v = resolve_url(&base, &s).into();
                }
            }
        }

        // Hook 'three' and 'three/webgpu'
        for key in ["three", "three/webgpu"] {
            if let Some(abs) = imports.get(key).and_then(|v| v.as_str()).map(str::to_string) {
                let webgpu_flag = if key == "three/webgpu" || abs.contains("webgpu") {
                    "&webgpu=1"
                } else {
                    ""
                };
                imports.insert(
                    key.into(),
                    format!(
                        "http://{host}/__wallrus/three-shim.js?src={}{webgpu_flag}",
                        percent_encode(&abs)
                    )
                    .into(),
                );
                changed = true;
            }
        }

        // Hook addons controls via exact specifier precedence over "three/addons/" prefix!
        let addons_prefix = imports
            .get("three/addons/")
            .or_else(|| imports.get("three/examples/jsm/"))
            .and_then(|v| v.as_str())
            .map(str::to_string);

        if let Some(prefix) = addons_prefix {
            let base_addons = if prefix.ends_with('/') {
                prefix
            } else {
                format!("{prefix}/")
            };
            let orbit_src = format!("{base_addons}controls/OrbitControls.js");
            let map_src = format!("{base_addons}controls/MapControls.js");
            let enc_orbit = percent_encode(&orbit_src);
            let enc_map = percent_encode(&map_src);

            for pfx in ["three/addons/", "three/examples/jsm/"] {
                imports.insert(
                    format!("{pfx}controls/OrbitControls.js"),
                    format!("http://{host}/__wallrus/orbit-shim.js?src={enc_orbit}").into(),
                );
                imports.insert(
                    format!("{pfx}controls/MapControls.js"),
                    format!("http://{host}/__wallrus/orbit-shim.js?src={enc_map}").into(),
                );
                imports.insert(
                    format!("{pfx}controls/FirstPersonControls.js"),
                    format!("http://{host}/__wallrus/fpc-shim.js?src={enc_orbit}").into(),
                );
                imports.insert(
                    format!("{pfx}controls/FlyControls.js"),
                    format!("http://{host}/__wallrus/fpc-shim.js?src={enc_orbit}").into(),
                );
                imports.insert(
                    format!("{pfx}controls/PointerLockControls.js"),
                    format!("http://{host}/__wallrus/plc-shim.js").into(),
                );
            }
            changed = true;
        }
    }
    if !changed {
        return html.to_string();
    }
    format!("{}{}{}", &html[..open_end], map, &html[close..])
}

const HTML_THREE_SHIM_BASE_JS: &str = r#"import * as T from __SRC__;
export * from __SRC__;

const _fwd = new T.Vector3();
const _right = new T.Vector3();
const _up = new T.Vector3();
const _worldUp = new T.Vector3(0, 1, 0);
const _focal = new T.Vector3();
const _offset = new T.Vector3();
const _qYaw = new T.Quaternion();
const _qPitch = new T.Quaternion();
const _qOrbit = new T.Quaternion();
const _tmpPos = new T.Vector3();
const _box = new T.Box3();
const _sphere = new T.Sphere();

function isMainViewportCamera(cam) {
  if (!cam || (!cam.isPerspectiveCamera && !cam.isOrthographicCamera)) return false;
  const S = window.__wallrusCam;
  if (S && S.controls && S.controls.object) {
    return cam === S.controls.object;
  }
  if (cam.isPerspectiveCamera) {
    const viewAspect = window.innerWidth / Math.max(1, window.innerHeight);
    if (Math.abs(cam.aspect - viewAspect) > 0.18) return false;
  }
  return true;
}

// Samples scene depth & obstacle clearance ONLY during initial load (frames 1, 12, 40, 100, 220)
// or when scene child count changes — NEVER re-sorts moving meshes mid-animation so parallax never twitches!
function measureSceneFocal(scene, cam, S) {
  if (cam.isOrthographicCamera && Math.abs((cam.top - cam.bottom) - 2) < 0.05 && cam.position.lengthSq() <= 4) {
    S.isFullscreenQuad = true;
    S.isPanorama = false;
    S.focalDist = 0;
    return;
  }
  S.isFullscreenQuad = false;

  const ctrlDist = (S.controls && S.controls.target) ? cam.position.distanceTo(S.controls.target) : null;
  if (ctrlDist !== null && ctrlDist < 0.25) {
    S.isPanorama = true;
    S.focalDist = 0;
    return;
  }

  const camDistOrigin = cam.position.length();
  if (ctrlDist === null && camDistOrigin < 0.25 && cam.isPerspectiveCamera) {
    S.isPanorama = true;
    S.focalDist = 0;
    return;
  }
  S.isPanorama = false;

  const f = S.renderFrames || 1;
  const childCount = scene && scene.children ? scene.children.length : 0;
  const shouldSample =
    !S.targetFocalDist ||
    f === 1 || f === 12 || f === 40 || f === 100 || f === 220 ||
    childCount !== S.lastChildCount;

  if (shouldSample) {
    S.lastChildCount = childCount;
    _fwd.set(0, 0, -1).applyQuaternion(cam.quaternion).normalize();
    const refScale = ctrlDist || camDistOrigin || 20;
    const maxValidRadius = Math.max(refScale * 3.0, (cam.far || 2000) * 0.35);
    const depths = [];
    let minClear = Infinity;
    let visited = 0;

    if (scene && typeof scene.traverse === 'function') {
      scene.traverse((obj) => {
        if (visited > 180 || !obj.visible) return;
        if (obj.isMesh || obj.isPoints || obj.isInstancedMesh) {
          visited++;
          const mat = Array.isArray(obj.material) ? obj.material[0] : obj.material;
          if (mat && mat.side === T.BackSide) return;
          const geom = obj.geometry;
          let surfRadius = 0;
          if (geom) {
            if (!geom.boundingSphere) {
              try { geom.computeBoundingSphere(); } catch (_) {}
            }
            if (geom.boundingSphere) {
              const me = obj.matrixWorld.elements;
              const worldScale = Math.max(
                Math.hypot(me[0], me[1], me[2]),
                Math.hypot(me[4], me[5], me[6]),
                Math.hypot(me[8], me[9], me[10])
              ) || 1;
              surfRadius = geom.boundingSphere.radius * worldScale;
              if (!isFinite(surfRadius) || surfRadius > maxValidRadius) return;
              _tmpPos.copy(geom.boundingSphere.center).applyMatrix4(obj.matrixWorld);
            } else {
              obj.getWorldPosition(_tmpPos);
            }
          } else {
            obj.getWorldPosition(_tmpPos);
          }
          const rel = _tmpPos.sub(cam.position);
          const centerDist = rel.length();
          // Only clamp lateral clearance against large solid nearby walls/cliffs, NEVER particles or small GLTF props!
          if (obj.isMesh && !obj.isInstancedMesh && !(mat && mat.transparent) && surfRadius > centerDist * 0.48 && surfRadius < centerDist * 0.95) {
            const clear = Math.max(0.6, centerDist - surfRadius * 0.65);
            if (clear < minClear) minClear = clear;
          }
          const t = rel.dot(_fwd);
          if (t > (cam.near || 0.1) * 1.2 && t < (cam.far || 100000) * 0.92) {
            depths.push(t);
          }
        }
      });
    }

    let fgDepth = null;
    if (depths.length > 0) {
      depths.sort((a, b) => a - b);
      fgDepth = depths[Math.floor(depths.length * 0.3)];
    }

    if (ctrlDist !== null) {
      // Clamp far-horizon OrbitControls targets (e.g. down a narrow canyon/street) to 1.65x foreground depth!
      S.targetFocalDist = fgDepth !== null ? Math.min(ctrlDist, Math.max(fgDepth * 1.65, ctrlDist * 0.28)) : ctrlDist;
    } else if (fgDepth !== null) {
      S.targetFocalDist = fgDepth;
    } else {
      const originProj = -cam.position.dot(_fwd);
      S.targetFocalDist = originProj > 0.25
        ? camDistOrigin
        : Math.min(Math.max((cam.near || 0.1) * 30, 10), (cam.far || 1000) * 0.25);
    }
    S.minClearance = isFinite(minClear) ? minClear : S.targetFocalDist;
    if (!S.focalDist) S.focalDist = S.targetFocalDist;
  }

  // Smoothly glide focalDist if async GLTF/PLY models refined targetFocalDist during warmup
  S.focalDist += (S.targetFocalDist - S.focalDist) * 0.08;
}

function applyWallrusRigBeforeRender(renderer, scene, cam) {
  const S = window.__wallrusCam;
  if (!S || S.appliedThisFrame || !isMainViewportCamera(cam)) return;

  // Anti-game complexity guardrail after initial 3s shader/asset warmup
  S.renderFrames = (S.renderFrames || 0) + 1;
  if (S.renderFrames > 180 && renderer.info && renderer.info.render) {
    const calls = renderer.info.render.calls || 0;
    const tris = renderer.info.render.triangles || 0;
    if (calls > 3500 || tris > 10000000) {
      if (!S.guardrailWarned) {
        S.guardrailWarned = true;
        console.error(`[wallrus guardrail] Scene exceeds wallpaper complexity budget (${calls} draw calls, ${tris} triangles).`);
      }
    }
  }

  S.lastRenderer = renderer;
  S.lastScene = scene;
  if (!S.cam) {
    S.cam = cam;
    S.initialRawPos = cam.position.clone();
    S.initialRawQuat = cam.quaternion.clone();
    try { window.parent.postMessage({ wallrusHtml: 'hooked' }, '*'); } catch (_) {}
  } else {
    S.cam = cam;
  }

  cam.updateMatrixWorld();
  measureSceneFocal(scene, cam, S);
  if (S.isFullscreenQuad) return;

  if (!S.basePos) {
    S.basePos = new T.Vector3();
    S.baseQuat = new T.Quaternion();
  }
  S.basePos.copy(cam.position);
  S.baseQuat.copy(cam.quaternion);
  S.baseNear = cam.near;
  S.baseFar = cam.far;
  S.appliedThisFrame = true;

  // 1. Apply WASD offset when no OrbitControls owns the camera
  if (!S.controls && (S.wasdX || S.wasdY || S.wasdZ)) {
    cam.position.x += S.wasdX;
    cam.position.y += S.wasdY;
    cam.position.z += S.wasdZ;
  }

  // 2. Compute combined orbital angles: user drag (when !S.controls) + calm 3D depth parallax (when pinned)
  // Calibrated to ~0.030 rad (~1.7 deg) @ 100%: zero motion sickness on background horizon while giving crisp 3D depth!
  const userYaw = S.controls ? 0 : S.yaw;
  const userPitch = S.controls ? 0 : S.pitch;
  const userDolly = S.controls ? 0 : S.dolly;

  const softX = S.px * (1.12 - 0.12 * S.px * S.px);
  const softY = S.py * (1.12 - 0.12 * S.py * S.py);
  let parYaw = (!S.interactive && !S.parallaxOff) ? (softX * 0.072 * S.parallaxStrength) : 0;
  let parPitch = (!S.interactive && !S.parallaxOff) ? (softY * 0.045 * S.parallaxStrength) : 0;

  // Pivot 42% behind the foreground subject (window-parallax geometry) so floating dioramas & studio models
  // both translate gracefully across the frame AND reveal 3D side perspective without horizon sickness!
  const subjectD = Math.max(0.5, S.focalDist || 12);
  const D = (parYaw || parPitch) && !userYaw && !userPitch ? subjectD * 1.42 : subjectD;
  // Obstacle/wall clearance clamp so tight rooms and caves never clip solid walls
  if (parYaw || parPitch) {
    const maxDisp = Math.max(0.35, (S.minClearance || D) * 0.55);
    const curDisp = D * Math.hypot(parYaw, parPitch);
    if (curDisp > maxDisp) {
      const scale = maxDisp / curDisp;
      parYaw *= scale;
      parPitch *= scale;
    }
  }

  const totalYaw = userYaw + parYaw;
  const totalPitch = userPitch + parPitch;

  if (Math.abs(totalYaw) < 1e-6 && Math.abs(totalPitch) < 1e-6 && Math.abs(userDolly) < 1e-6) {
    if (!S.controls && (S.wasdX || S.wasdY || S.wasdZ)) cam.updateMatrixWorld(true);
    return;
  }

  _fwd.set(0, 0, -1).applyQuaternion(cam.quaternion).normalize();
  _right.set(1, 0, 0).applyQuaternion(cam.quaternion).normalize();
  _up.set(0, 1, 0).applyQuaternion(cam.quaternion).normalize();
  const upAxis = Math.abs(_fwd.y) > 0.92 ? _up : _worldUp;

  if (S.isPanorama) {
    // Inside a skybox/panorama: subtle local look-around with zero translation so cube/sphere never clips
    _qYaw.setFromAxisAngle(upAxis, -totalYaw * 0.55);
    _qPitch.setFromAxisAngle(_right, -totalPitch * 0.45);
    _qOrbit.multiplyQuaternions(_qYaw, _qPitch);
    cam.quaternion.premultiply(_qOrbit);
    cam.updateMatrixWorld(true);
    return;
  }

  if (cam.isOrthographicCamera) {
    const span = Math.max(0.5, (cam.top - cam.bottom) || 2);
    cam.position.addScaledVector(_right, totalYaw * span * 0.9);
    cam.position.addScaledVector(_up, totalPitch * span * 0.7);
    cam.updateMatrixWorld(true);
    return;
  }

  // True 3D Rigid Spherical Parallax & Orbit around the 3D focal point F = P0 + forward * D!
  _focal.copy(cam.position).addScaledVector(_fwd, D);
  _offset.copy(cam.position).sub(_focal);
  if (Math.abs(userDolly) > 1e-6) {
    _offset.multiplyScalar(Math.exp(userDolly));
  }

  _qYaw.setFromAxisAngle(upAxis, totalYaw);
  _qPitch.setFromAxisAngle(_right, -totalPitch);
  _qOrbit.multiplyQuaternions(_qYaw, _qPitch);

  _offset.applyQuaternion(_qOrbit);
  cam.position.copy(_focal).add(_offset);
  // Anti-dunk floor/water guard for low-angle cameras hovering just above ground/ocean
  if (!S.interactive && S.basePos.y > 0.05 && S.basePos.y < D * 0.28) {
    const minY = S.basePos.y * 0.45;
    if (cam.position.y < minY) cam.position.y = minY;
  }
  cam.quaternion.premultiply(_qOrbit);

  // Near/Far frustum safety so models never get sliced when zooming/WASDing close or far
  const newDist = _offset.length();
  const safeNear = Math.min(S.baseNear, Math.max(newDist * 0.0025, S.baseFar / 90000));
  const safeFar = Math.max(S.baseFar, newDist * 6.0);
  if (safeNear !== cam.near || safeFar !== cam.far) {
    cam.near = safeNear;
    cam.far = safeFar;
    cam.updateProjectionMatrix();
    S.nearFarModified = true;
  }

  cam.updateMatrixWorld(true);
}

function flushHtmlScreenshot(renderer) {
  const S = window.__wallrusCam;
  if (!S || !renderer || !renderer.domElement) return;
  const c = renderer.domElement;
  if (S.pendingBackdropRevision) {
    const revision = S.pendingBackdropRevision;
    S.pendingBackdropRevision = null;
    try {
      const dataUrl = c.toDataURL('image/jpeg', 0.92);
      const b64 = dataUrl.split(',')[1] || '';
      const bin = atob(b64);
      const bytes = new Uint8Array(bin.length);
      for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
      fetch(`${window.location.origin}/__backdrop?revision=${revision}`, {
        method: 'POST',
        headers: { 'Content-Type': 'image/jpeg' },
        body: bytes
      }).catch(() => {});
    } catch (_) {}
  }
  if (!S.pendingShotId) return;
  const reqId = S.pendingShotId;
  S.pendingShotId = null;
  try {
    const dataUrl = c.toDataURL('image/png');
    const b64 = dataUrl.split(',')[1] || '';
    const bin = atob(b64);
    const bytes = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
    fetch(`${window.location.origin}/__screenshot?id=${reqId}&w=${c.width}&h=${c.height}`, { method: 'POST', body: bytes })
      .catch((err) => {
        try { window.parent.ipc?.postMessage(JSON.stringify({ type: 'screenshot_error', request_id: reqId, error: String(err) })); } catch (_) {}
      });
  } catch (err) {
    try { window.parent.ipc?.postMessage(JSON.stringify({ type: 'screenshot_error', request_id: reqId, error: String(err) })); } catch (_) {}
  }
}

function hookRendererInstance(inst) {
  if (!inst || inst.__wallrusHooked) return;
  inst.__wallrusHooked = true;
  const S = window.__wallrusCam;
  if (S) {
    S.lastRenderer = inst;
    S.armStaticFallbackTicker();
  }
  // CRITICAL: THREE.WebGLRenderer defines `this.render`, `this.setAnimationLoop`, and `this.setPixelRatio`
  // as OWN instance properties inside `super(params)`, shadowing ES6 subclass prototype methods!
  // Wrapping own properties on `inst` after `super(params)` hooks 100% of Three.js versions & examples.
  if (typeof inst.setPixelRatio === 'function') {
    const origPR = inst.setPixelRatio.bind(inst);
    inst.setPixelRatio = function (value) {
      return origPR(Math.min(value || 1, 2));
    };
  }
  if (typeof inst.setAnimationLoop === 'function') {
    const origLoop = inst.setAnimationLoop.bind(inst);
    inst.setAnimationLoop = function (callback) {
      const st = window.__wallrusCam;
      if (!callback) {
        if (st) st.hasAnimLoop = false;
        return origLoop(null);
      }
      if (st) st.hasAnimLoop = true;
      return origLoop(function (time, frame) {
        if (st) st.beforeFrame(time);
        callback(time, frame);
      });
    };
  }
  if (typeof inst.render === 'function') {
    const origRender = inst.render.bind(inst);
    inst.render = function (scene, camera) {
      applyWallrusRigBeforeRender(inst, scene, camera);
      const out = origRender(scene, camera);
      flushHtmlScreenshot(inst);
      return out;
    };
  }
  if (typeof inst.renderAsync === 'function') {
    const origRenderAsync = inst.renderAsync.bind(inst);
    inst.renderAsync = async function (scene, camera) {
      applyWallrusRigBeforeRender(inst, scene, camera);
      const out = await origRenderAsync(scene, camera);
      flushHtmlScreenshot(inst);
      return out;
    };
  }
}

export class WebGLRenderer extends T.WebGLRenderer {
  constructor(params = {}) {
    super(params);
    hookRendererInstance(this);
  }
}
"#;

const HTML_WEBGPU_EXPORT_JS: &str = r#"
export class WebGPURenderer extends T.WebGPURenderer {
  constructor(params = {}) {
    super(params);
    hookRendererInstance(this);
  }
}
"#;

const HTML_ORBIT_SHIM_JS: &str = r#"import * as OC from __SRC__;
export * from __SRC__;

function enhanceControls(ctrl) {
  ctrl.enableDamping = true;
  if (!ctrl.dampingFactor || ctrl.dampingFactor > 0.12) ctrl.dampingFactor = 0.065;
  const S = window.__wallrusCam;
  if (S && typeof S.registerControls === 'function') {
    S.registerControls(ctrl);
  }
}

export class OrbitControls extends OC.OrbitControls {
  constructor(object, domElement) {
    super(object, domElement);
    enhanceControls(this);
  }
}

export const MapControls = OC.MapControls
  ? class MapControls extends OC.MapControls {
      constructor(object, domElement) {
        super(object, domElement);
        enhanceControls(this);
      }
    }
  : undefined;
"#;

const HTML_FPC_SHIM_JS: &str = r#"import { OrbitControls } from __SRC__;
import * as THREE from 'three';

// Clean wallpaper replacement for FirstPersonControls & FlyControls:
// Eliminates continuous edge-of-screen spinning into fog while giving smooth drag-orbit + WASD flight!
export class FirstPersonControls {
  constructor(object, domElement) {
    this.object = object;
    this.domElement = domElement || document.body;
    this.enabled = true;
    this.movementSpeed = 1.0;
    this.lookSpeed = 0.005;
    this.lookVertical = true;
    this.autoForward = false;
    this.activeLook = true;
    this.heightSpeed = false;
    this.heightCoef = 1.0;
    this.heightMin = 0.0;
    this.heightMax = 1.0;
    this.constrainVertical = false;
    this.verticalMin = 0;
    this.verticalMax = Math.PI;
    this.mouseDragOn = false;
    this.dragToLook = true;

    const fwd = new THREE.Vector3(0, 0, -1).applyQuaternion(object.quaternion);
    this._orbit = new OrbitControls(object, this.domElement);
    this._orbit.target.copy(object.position).addScaledVector(fwd, 10);
    this._orbit.enableDamping = true;
    this._orbit.dampingFactor = 0.065;
    this._orbit.rotateSpeed = 0.65;
    this._orbit.zoomSpeed = 0.85;
    this._orbit.update();

    const S = window.__wallrusCam;
    if (S && typeof S.registerControls === 'function') {
      S.registerControls(this._orbit);
    }
  }
  handleResize() {}
  lookAt(x, y, z) {
    if (x && x.isVector3) this._orbit.target.copy(x);
    else this._orbit.target.set(x, y, z);
    this._orbit.update();
    return this;
  }
  update() {
    if (window.__wallrusCam && window.__wallrusCam.interactive) {
      this._orbit.update();
    }
  }
  dispose() {
    this._orbit.dispose();
  }
}

export { FirstPersonControls as FlyControls };
"#;

const HTML_PLC_SHIM_JS: &str = r#"import { EventDispatcher } from 'three';

// Wallpaper Anti-Game Guardrail: PointerLockControls mouse-trapping is neutralized.
export class PointerLockControls extends EventDispatcher {
  constructor(camera, domElement) {
    super();
    this.camera = camera;
    this.domElement = domElement || document.body;
    this.isLocked = false;
    this.minPolarAngle = 0;
    this.maxPolarAngle = Math.PI;
    this.pointerSpeed = 1.0;
    console.warn('[wallrus guardrail] PointerLockControls blocked (wallpapers cannot trap the desktop cursor).');
  }
  getObject() { return this.camera; }
  getDirection(v) { return v.set(0, 0, -1).applyQuaternion(this.camera.quaternion); }
  moveForward(d) { this.camera.translateZ(-d); }
  moveRight(d) { this.camera.translateX(d); }
  lock() {}
  unlock() {}
  connect() {}
  disconnect() {}
  dispose() {}
}
"#;

const HTML_ADAPTER_CSS: &str = r#"
html:not(.wallrus-interactive) .wallrus-overlay { display: none !important; }
#info, .wallrus-info, a.logo-link { display: none !important; }
html, body { overflow: hidden !important; margin: 0; padding: 0; }
html.wallrus-interactive.wallrus-orbit, html.wallrus-interactive.wallrus-orbit canvas { cursor: grab; }
html.wallrus-interactive.wallrus-orbit.wallrus-drag, html.wallrus-interactive.wallrus-orbit.wallrus-drag canvas { cursor: grabbing; }
"#;

const HTML_ADAPTER_JS: &str = r#"(function () {
  // --- 1. Wallpaper Anti-Game & Desktop Safety Guardrails ---
  try {
    if (Element.prototype.requestPointerLock) Element.prototype.requestPointerLock = function () {};
    if (Element.prototype.requestFullscreen) Element.prototype.requestFullscreen = function () { return Promise.resolve(); };
    window.open = function () { return null; };
    window.alert = function () {};
    window.confirm = function () { return false; };
    window.prompt = function () { return null; };
    if (navigator.getGamepads) navigator.getGamepads = function () { return []; };
    // Silence game/demo audio on wallpapers
    const OrigPlay = HTMLMediaElement.prototype.play;
    HTMLMediaElement.prototype.play = function () {
      this.muted = true;
      this.volume = 0;
      return OrigPlay.apply(this, arguments);
    };
    for (const AC of ['AudioContext', 'webkitAudioContext']) {
      if (window[AC]) {
        const OrigAC = window[AC];
        window[AC] = function () {
          const ctx = new OrigAC();
          try { ctx.suspend(); } catch (_) {}
          return ctx;
        };
      }
    }
  } catch (_) {}

  // --- 2. Unified Camera, 3D Parallax & WASD State ---
  var heldKeys = new Set();
  var S = window.__wallrusCam = {
    yaw: 0, pitch: 0, dolly: 0,
    wasdX: 0, wasdY: 0, wasdZ: 0,
    px: 0, py: 0, tx: 0, ty: 0,
    parallaxOff: false,
    parallaxStrength: 1.0,
    wasdSpeed: 1.0,
    interactive: false,
    controls: null,
    initialCtrlPos: null,
    initialCtrlTarget: null,
    pendingSavedPose: null,
    focalDist: 12,
    isPanorama: false,
    isFullscreenQuad: false,
    appliedThisFrame: false,
    hasAnimLoop: false,
    lastBeforeFrameMs: -1,
    beforeFrame: function (nowMs) {
      if (typeof nowMs === 'number' && Math.abs(nowMs - S.lastBeforeFrameMs) < 2) return;
      S.lastBeforeFrameMs = typeof nowMs === 'number' ? nowMs : performance.now();
      if (S.appliedThisFrame && S.cam && S.basePos && S.baseQuat) {
        S.cam.position.copy(S.basePos);
        S.cam.quaternion.copy(S.baseQuat);
        if (S.nearFarModified) {
          S.cam.near = S.baseNear;
          S.cam.far = S.baseFar;
          S.cam.updateProjectionMatrix();
          S.nearFarModified = false;
        }
        S.cam.updateMatrixWorld(true);
        S.appliedThisFrame = false;
      }
    },
    registerControls: function (ctrl) {
      S.controls = ctrl;
      ctrl.enabled = S.interactive;
      root.classList.remove('wallrus-orbit');
      setTimeout(function () {
        if (!S.initialCtrlPos && ctrl.object) {
          S.initialCtrlPos = ctrl.object.position.clone();
          S.initialCtrlTarget = ctrl.target.clone();
        }
        if (S.pendingSavedPose) {
          S.applyPose(S.pendingSavedPose);
          S.pendingSavedPose = null;
        }
      }, 60);
    },
    applyPose: function (pose) {
      if (!pose) return;
      if (S.controls && S.controls.object && Array.isArray(pose.position) && Array.isArray(pose.target)) {
        // Ignore legacy dummy [0,4,12] poses recorded before iframe camera persistence
        var isDummy = pose.position[0] === 0 && pose.position[1] === 4 && pose.position[2] === 12 &&
                      pose.target[0] === 0 && pose.target[1] === 0 && pose.target[2] === 0;
        if (!isDummy) {
          S.controls.object.position.fromArray(pose.position);
          S.controls.target.fromArray(pose.target);
          S.controls.update();
        }
      }
      if (typeof pose.yaw === 'number') S.yaw = pose.yaw;
      if (typeof pose.pitch === 'number') S.pitch = pose.pitch;
      if (typeof pose.dolly === 'number') S.dolly = pose.dolly;
      if (Array.isArray(pose.wasd)) {
        S.wasdX = pose.wasd[0] || 0;
        S.wasdY = pose.wasd[1] || 0;
        S.wasdZ = pose.wasd[2] || 0;
      }
      S.requestStaticRender();
    },
    resetCamera: function () {
      S.yaw = 0; S.pitch = 0; S.dolly = 0;
      S.wasdX = 0; S.wasdY = 0; S.wasdZ = 0;
      if (S.controls && S.initialCtrlPos && S.initialCtrlTarget) {
        S.controls.object.position.copy(S.initialCtrlPos);
        S.controls.target.copy(S.initialCtrlTarget);
        S.controls.update();
      } else if (S.cam && S.initialRawPos && S.initialRawQuat) {
        S.beforeFrame();
        S.cam.position.copy(S.initialRawPos);
        S.cam.quaternion.copy(S.initialRawQuat);
        S.cam.updateMatrixWorld(true);
      }
      S.requestStaticRender();
    },
    requestStaticRender: function () {
      if (!S.hasAnimLoop && S.lastRenderer && S.lastScene && S.cam) {
        S.beforeFrame(performance.now());
        try { S.lastRenderer.render(S.lastScene, S.cam); } catch (_) {}
      }
    },
    armStaticFallbackTicker: function () {
      if (S._staticTickerArmed) return;
      S._staticTickerArmed = true;
    }
  };

  var root = document.documentElement;
  root.classList.add('wallrus-orbit');

  function postParent(m) {
    try { window.parent.ipc && window.parent.ipc.postMessage(JSON.stringify(m)); } catch (_) {}
  }
  window.addEventListener('error', function (e) {
    postParent({ type: 'log', level: 'error', message: '[html] ' + (e.error && e.error.stack ? e.error.stack : e.message) });
  });
  window.addEventListener('unhandledrejection', function (e) {
    postParent({ type: 'log', level: 'error', message: '[html promise] ' + String(e.reason && e.reason.stack ? e.reason.stack : e.reason) });
  });
  var origConsoleErr = console.error.bind(console);
  console.error = function () {
    origConsoleErr.apply(console, arguments);
    try {
      var msg = Array.from(arguments).map(function (a) { return a && a.stack ? a.stack : String(a); }).join(' ');
      postParent({ type: 'log', level: 'error', message: '[html] ' + msg });
    } catch (_) {}
  };

  // Wrap window.requestAnimationFrame so classic non-setAnimationLoop scenes also run beforeFrame()!
  var origRAF = window.requestAnimationFrame.bind(window);
  window.requestAnimationFrame = function (cb) {
    return origRAF(function (t) {
      if (!cb.__wallrusInternal) {
        S.hasAnimLoop = true;
        S.beforeFrame(t);
      }
      cb(t);
    });
  };

  // Suppress passive hover mousemove camera hijackers (e.g. Lucy cubemap refraction) so orbit/WASD never jump!
  function suppressPassiveHover(e) {
    if (e.target && e.target.closest && e.target.closest('.wallrus-overlay, .lil-gui')) return;
    if (!S.interactive || (!S.controls && e.buttons === 0)) {
      e.stopImmediatePropagation();
    }
  }
  window.addEventListener('mousemove', suppressPassiveHover, true);
  document.addEventListener('mousemove', suppressPassiveHover, true);

  // --- 3. Bulletproof Overlay Classifier (NEVER hides <canvas> or #container!) ---
  function isTinyStatsCanvas(c) {
    return c && c.tagName === 'CANVAS' && c.width > 0 && c.width <= 160 && c.height > 0 && c.height <= 100;
  }
  function containsMainSceneCanvas(el) {
    if (!el) return false;
    if (el.tagName === 'CANVAS') return !isTinyStatsCanvas(el);
    if (el.id === 'container' || el.id === 'app' || el.id === 'canvas-container') return true;
    var canvases = el.querySelectorAll ? el.querySelectorAll('canvas') : [];
    for (var i = 0; i < canvases.length; i++) {
      if (!isTinyStatsCanvas(canvases[i])) return true;
    }
    return false;
  }
  function mark() {
    if (!document.body) return;
    for (var el of document.body.children) {
      if (el.tagName === 'SCRIPT' || el.tagName === 'STYLE' || el.tagName === 'LINK') continue;
      if (containsMainSceneCanvas(el)) {
        el.classList.remove('wallrus-overlay');
      } else {
        el.classList.add('wallrus-overlay');
      }
    }
    // Also tag Stats.js / lil-gui / Inspector panels nested inside #container
    var nestedUi = document.querySelectorAll('.lil-gui, .tp-dfwv, three-inspector, #gui, [id*="stats"]');
    for (var u of nestedUi) u.classList.add('wallrus-overlay');
    var allCanvases = document.querySelectorAll('canvas');
    for (var c of allCanvases) {
      if (isTinyStatsCanvas(c) && c.parentElement && c.parentElement !== document.body && !containsMainSceneCanvas(c.parentElement)) {
        c.parentElement.classList.add('wallrus-overlay');
      } else if (isTinyStatsCanvas(c) && c.parentElement && c.parentElement.children.length === 1 && c.parentElement.id !== 'container') {
        c.parentElement.classList.add('wallrus-overlay');
      } else if (isTinyStatsCanvas(c)) {
        c.classList.add('wallrus-overlay');
      }
    }
  }

  document.addEventListener('DOMContentLoaded', function () {
    mark();
    new MutationObserver(mark).observe(document.body, { childList: true, subtree: true });
    window.addEventListener('resize', mark);
    setInterval(mark, 800);
  });

  // --- 4. Parent Bridge Messages ---
  window.addEventListener('message', function (e) {
    var d = e.data || {};
    if (d.wallrus === 'interactive') {
      var wasInter = S.interactive;
      S.interactive = !!d.on;
      root.classList.toggle('wallrus-interactive', S.interactive);
      if (S.controls) S.controls.enabled = S.interactive;
      if (S.interactive) {
        S.tx = 0; S.ty = 0;
      } else {
        heldKeys.clear();
        if (wasInter) {
          var pos = S.controls && S.controls.object ? S.controls.object.position.toArray() : (S.cam ? S.cam.position.toArray() : [0, 0, 0]);
          var tgt = S.controls && S.controls.target ? S.controls.target.toArray() : [0, 0, 0];
          postParent({
            type: 'camera_parked',
            position: pos,
            target: tgt,
            yaw: S.yaw,
            pitch: S.pitch,
            dolly: S.dolly,
            wasd: [S.wasdX, S.wasdY, S.wasdZ]
          });
        }
      }
      S.requestStaticRender();
    } else if (d.wallrus === 'cursor' && !S.interactive && !S.parallaxOff) {
      S.tx = d.x;
      S.ty = -d.y;
    } else if (d.wallrus === 'parallax') {
      S.parallaxOff = !d.on;
      if (typeof d.strength === 'number') S.parallaxStrength = d.strength;
      if (!d.on) { S.tx = 0; S.ty = 0; }
      S.requestStaticRender();
    } else if (d.wallrus === 'wasd_speed') {
      if (typeof d.speed === 'number') S.wasdSpeed = d.speed;
    } else if (d.wallrus === 'pose') {
      if (S.controls || S.cam) S.applyPose(d.pose);
      else S.pendingSavedPose = d.pose;
    } else if (d.wallrus === 'reset') {
      S.resetCamera();
    } else if (d.wallrus === 'keystate') {
      if (d.down) heldKeys.add(String(d.key).toLowerCase());
      else heldKeys.delete(String(d.key).toLowerCase());
    } else if (d.wallrus === 'screenshot') {
      S.pendingShotId = d.requestId;
      S.requestStaticRender();
    } else if (d.wallrus === 'backdrop_sync' && e.source === window.parent && e.origin === location.origin) {
      S.pendingBackdropRevision = d.revision;
      S.requestStaticRender();
    }
  });

  // --- 5. Built-in Smooth Orbit + Scroll Zoom (for scenes without OrbitControls) ---
  var drag = null;
  var targetYaw = 0, targetPitch = 0, targetDolly = 0;

  window.addEventListener('pointerdown', function (e) {
    if (!S.interactive || S.controls || e.button !== 0) return;
    if (e.target && e.target.closest && e.target.closest('.wallrus-overlay, .lil-gui')) return;
    targetYaw = S.yaw;
    targetPitch = S.pitch;
    drag = { x: e.clientX, y: e.clientY };
    root.classList.add('wallrus-drag');
    e.stopImmediatePropagation();
  }, true);

  window.addEventListener('pointermove', function (e) {
    if (!drag) return;
    targetYaw -= (e.clientX - drag.x) * 0.0052;
    targetPitch = Math.max(-1.35, Math.min(1.35, targetPitch + (e.clientY - drag.y) * 0.0052));
    drag = { x: e.clientX, y: e.clientY };
    e.stopImmediatePropagation();
  }, true);

  window.addEventListener('pointerup', function (e) {
    if (!drag) return;
    drag = null;
    root.classList.remove('wallrus-drag');
    e.stopImmediatePropagation();
  }, true);

  window.addEventListener('wheel', function (e) {
    if (!S.interactive || S.controls) return;
    if (e.target && e.target.closest && e.target.closest('.wallrus-overlay, .lil-gui')) return;
    targetDolly = Math.max(-2.2, Math.min(1.6, S.dolly + e.deltaY * 0.0011));
    S.dolly = targetDolly;
    S.requestStaticRender();
    e.stopImmediatePropagation();
  }, { passive: true, capture: true });

  // --- 6. Keyboard & Continuous WASD Flight ---
  function isMoveKey(k) {
    return k === 'w' || k === 'a' || k === 's' || k === 'd' || k === 'q' || k === 'e' ||
           k === 'shift' || k === 'arrowup' || k === 'arrowdown' || k === 'arrowleft' || k === 'arrowright';
  }
  window.addEventListener('keydown', function (e) {
    if (e.key === 'Escape') {
      heldKeys.clear();
      postParent({ type: 'exit_interactive' });
      return;
    }
    if (e.target && e.target.closest && e.target.closest('input, textarea, select')) return;
    var kl = e.key.toLowerCase();
    if (S.interactive && isMoveKey(kl)) {
      heldKeys.add(kl);
      return;
    }
    if ((kl === 'p') && S.interactive) {
      try { window.parent.postMessage({ wallrusHtml: 'key', key: 'p' }, '*'); } catch (_) {}
    }
    if ((kl === 'r') && S.interactive) {
      targetYaw = 0; targetPitch = 0; targetDolly = 0;
      S.resetCamera();
      postParent({ type: 'camera_reset' });
      window.parent.postMessage({ wallrusHtml: 'backdrop_change' }, location.origin);
    }
  }, true);

  window.addEventListener('keyup', function (e) {
    heldKeys.delete(e.key.toLowerCase());
  }, true);
  window.addEventListener('blur', function () { heldKeys.clear(); });

  var lastTick = performance.now();
  function internalTick(now) {
    origRAF(internalTick);
    var dt = Math.min(0.05, Math.max(0.001, (now - lastTick) * 0.001));
    lastTick = now;

    var prevPx = S.px, prevPy = S.py;
    var targetX = (S.interactive || S.parallaxOff) ? 0 : S.tx;
    var targetY = (S.interactive || S.parallaxOff) ? 0 : S.ty;
    var rate = 1.0 - Math.exp(-dt * 6.5);
    S.px += (targetX - S.px) * rate;
    S.py += (targetY - S.py) * rate;

    if (!S.controls && drag) {
      S.yaw += (targetYaw - S.yaw) * 0.35;
      S.pitch += (targetPitch - S.pitch) * 0.35;
    }

    var moved = Math.abs(S.px - prevPx) > 1e-4 || Math.abs(S.py - prevPy) > 1e-4;

    // Continuous WASD 3D camera flight scaled to scene focal distance!
    if (S.interactive && heldKeys.size > 0 && S.cam && !S.isPanorama && !S.isFullscreenQuad) {
      var fwdIn = (heldKeys.has('w') || heldKeys.has('arrowup') ? 1 : 0) - (heldKeys.has('s') || heldKeys.has('arrowdown') ? 1 : 0);
      var strIn = (heldKeys.has('d') || heldKeys.has('arrowright') ? 1 : 0) - (heldKeys.has('a') || heldKeys.has('arrowleft') ? 1 : 0);
      var upIn  = (heldKeys.has('e') ? 1 : 0) - (heldKeys.has('q') ? 1 : 0);
      if (fwdIn || strIn || upIn) {
        var boost = heldKeys.has('shift') ? 2.6 : 1.0;
        var scaleDist = S.controls && S.controls.target
          ? Math.max(1.0, S.cam.position.distanceTo(S.controls.target))
          : Math.max(1.0, S.focalDist || 12);
        var step = scaleDist * 0.85 * S.wasdSpeed * boost * dt;

        var q = S.cam.quaternion;
        // Quaternion basis extraction without allocating THREE vectors
        var x = q.x, y = q.y, z = q.z, w = q.w;
        var rx = 1 - 2 * (y * y + z * z), ry = 2 * (x * y + w * z), rz = 2 * (x * z - w * y);
        var fx = -2 * (x * z + w * y), fy = -2 * (y * z - w * x), fz = -(1 - 2 * (x * x + y * y));

        var dx = fx * fwdIn * step + rx * strIn * step;
        var dy = fy * fwdIn * step + ry * strIn * step + upIn * step;
        var dz = fz * fwdIn * step + rz * strIn * step;

        if (S.controls && S.controls.object) {
          S.controls.object.position.x += dx;
          S.controls.object.position.y += dy;
          S.controls.object.position.z += dz;
          S.controls.target.x += dx;
          S.controls.target.y += dy;
          S.controls.target.z += dz;
          S.controls.update();
        } else {
          S.wasdX += dx;
          S.wasdY += dy;
          S.wasdZ += dz;
        }
        moved = true;
      }
    }

    // Drive static/on-demand scenes (like transmission/gltf examples with no RAF loop) smoothly!
    if (moved && !S.hasAnimLoop) {
      S.requestStaticRender();
    }
  }
  internalTick.__wallrusInternal = true;
  origRAF(internalTick);
})();"#;
