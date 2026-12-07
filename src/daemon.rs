use crate::config::{
    config_toml_path, custom_hud_css_path, ensure_default_ricing_files, load_persistent_state,
    save_persistent_state, SavedCameraPose,
};
use crate::http_host::{PendingShot, SceneSourceState};
use crate::ipc::{
    socket_path, DaemonRequest, DaemonResponse, DaemonStatus, InteractiveModeReq, LogEntry,
    SceneControlHint, ScreenshotResponse, SetSceneResponse, SystemSnapshot,
};
use serde::Deserialize;
use std::collections::{HashMap, VecDeque};
use std::fs;
use std::io::{BufRead, BufReader, Write};
use std::os::unix::net::{UnixListener, UnixStream};
use std::path::{Path, PathBuf};
use std::sync::mpsc::{self, Receiver, Sender};
use std::sync::{Arc, Mutex, RwLock};
use std::thread;
use std::time::{Duration, Instant, SystemTime, UNIX_EPOCH};

const MAX_LOGS: usize = 250;
const MAX_ERRORS: usize = 30;
/// Guardrail: reject huge bundled game files (> 1 MB source) so wallpapers remain lightweight.
pub const MAX_SCENE_SOURCE_BYTES: u64 = 1024 * 1024;

#[derive(Debug)]
#[allow(dead_code)]
pub enum UiAction {
    LoadScene {
        request_id: u64,
        is_html: bool,
        saved_pose: Option<SavedCameraPose>,
        filename: String,
    },
    SetInteractive(InteractiveModeReq),
    UpdateConfig {
        fps_limit: u32,
        pause_when_fullscreen: bool,
        pause_when_locked: bool,
    },
    RefreshHud {
        position: String,
        theme: String,
    },
    ForwardKey(String),
    /// A scene hotkey fired by user input on one display; replay it on the others.
    RelayKey {
        key: String,
        origin: String,
    },
    KeyState {
        key: String,
        down: bool,
    },
    DispatchEvent {
        name: String,
        payload: serde_json::Value,
    },
    CaptureScreenshot {
        request_id: u64,
    },
    SyncDesktopBackdrop {
        revision: u64,
        jpeg: Vec<u8>,
    },
    SyncCameraPose(Option<SavedCameraPose>),
    #[cfg(target_os = "macos")]
    SyncDisplayScene {
        display_id: u32,
    },
    #[cfg(target_os = "macos")]
    ToggleEnabled,
    #[cfg(target_os = "macos")]
    PickWallpaperFile,
    Shutdown,
}

pub fn create_action_channel() -> (Sender<UiAction>, Receiver<UiAction>) {
    mpsc::channel()
}

pub fn scene_filename(path: &Path) -> String {
    path.file_name()
        .map(|name| name.to_string_lossy().into_owned())
        .unwrap_or_else(|| "scene.js".to_string())
}

pub struct PendingLoad {
    pub candidate_path: PathBuf,
    pub reply: Option<Sender<SetSceneResponse>>,
}

pub struct SharedDaemonState {
    pub started_at: Instant,
    pub platform: String,
    pub monitor: String,
    pub width: i32,
    pub height: i32,
    pub current_layer: String,
    pub interactive: bool,
    pub host_ready: bool,
    pub active_scene: Option<PathBuf>,
    pub scene_title: Option<String>,
    pub fallback_active: bool,
    pub rolled_back_from: Option<String>,
    pub fps: f32,
    pub fps_limit: u32,
    pub pause_when_fullscreen: bool,
    pub pause_when_locked: bool,
    pub power_paused: bool,
    pub power_pause_reason: Option<String>,
    pub gpu_renderer: String,
    pub controls: Vec<SceneControlHint>,
    pub logs: VecDeque<LogEntry>,
    pub recent_errors: VecDeque<String>,
    pub system: SystemSnapshot,
    pub next_request_id: u64,
    pub pending_loads: HashMap<u64, PendingLoad>,
    pub initial_scene_queued: bool,
    pub last_interactive_toggle: Option<Instant>,
}

impl SharedDaemonState {
    pub fn new(
        platform: &str,
        monitor: &str,
        resting_layer: &str,
        initial_scene: Option<PathBuf>,
        fps_limit: u32,
        pause_when_fullscreen: bool,
        pause_when_locked: bool,
    ) -> Self {
        ensure_default_ricing_files();
        Self {
            started_at: Instant::now(),
            platform: platform.to_string(),
            monitor: monitor.to_string(),
            width: 1920,
            height: 1080,
            current_layer: resting_layer.to_string(),
            interactive: false,
            host_ready: false,
            active_scene: initial_scene,
            scene_title: None,
            fallback_active: true,
            rolled_back_from: None,
            fps: 0.0,
            fps_limit,
            pause_when_fullscreen,
            pause_when_locked,
            power_paused: false,
            power_pause_reason: None,
            gpu_renderer: "initializing...".to_string(),
            controls: Vec::new(),
            logs: VecDeque::with_capacity(MAX_LOGS),
            recent_errors: VecDeque::with_capacity(MAX_ERRORS),
            system: SystemSnapshot::default(),
            next_request_id: 1,
            pending_loads: HashMap::new(),
            initial_scene_queued: false,
            last_interactive_toggle: None,
        }
    }

    pub fn push_log(&mut self, level: &str, message: String) {
        let ts = SystemTime::now()
            .duration_since(UNIX_EPOCH)
            .map(|d| d.as_millis() as u64)
            .unwrap_or(0);
        if self.logs.len() >= MAX_LOGS {
            self.logs.pop_front();
        }
        self.logs.push_back(LogEntry {
            timestamp_ms: ts,
            level: level.to_string(),
            message: message.clone(),
        });
        if level == "error" {
            if self.recent_errors.len() >= MAX_ERRORS {
                self.recent_errors.pop_front();
            }
            self.recent_errors.push_back(message);
        }
    }

    pub fn snapshot_status(&self) -> DaemonStatus {
        let disk = load_persistent_state();
        DaemonStatus {
            ok: self.recent_errors.is_empty(),
            pid: std::process::id(),
            uptime_secs: self.started_at.elapsed().as_secs(),
            platform: self.platform.clone(),
            monitor: self.monitor.clone(),
            width: self.width,
            height: self.height,
            layer: self.current_layer.clone(),
            interactive: self.interactive,
            active_scene: self.active_scene.as_ref().map(|p| p.display().to_string()),
            scene_title: self.scene_title.clone(),
            fallback_active: self.fallback_active,
            rolled_back_from: self.rolled_back_from.clone(),
            fps: self.fps,
            fps_limit: self.fps_limit,
            parallax: disk.parallax,
            parallax_strength: disk.parallax_strength,
            wasd_speed: disk.wasd_speed,
            hud_position: disk.hud_position,
            hud_theme: disk.hud_theme,
            power_paused: self.power_paused,
            power_pause_reason: self.power_pause_reason.clone(),
            gpu_renderer: self.gpu_renderer.clone(),
            controls: self.controls.clone(),
            recent_errors: self.recent_errors.iter().cloned().collect(),
            logs: self.logs.iter().rev().take(30).rev().cloned().collect(),
            system: self.system.clone(),
        }
    }
}

pub fn is_html_scene(path: &Path) -> bool {
    matches!(
        path.extension()
            .and_then(|e| e.to_str())
            .unwrap_or("")
            .to_ascii_lowercase()
            .as_str(),
        "html" | "htm"
    )
}

pub fn lookup_saved_pose(path: &Path) -> Option<SavedCameraPose> {
    let key = path.display().to_string();
    load_persistent_state().saved_cameras.get(&key).cloned()
}

#[derive(Debug, Deserialize)]
#[serde(tag = "type", rename_all = "snake_case")]
pub enum WebviewIpcMsg {
    HostReady {
        gpu_renderer: Option<String>,
    },
    SceneLoaded {
        request_id: u64,
        ok: bool,
        title: Option<String>,
        controls: Option<Vec<SceneControlHint>>,
        error: Option<String>,
        rolled_back: Option<bool>,
        gpu_renderer: Option<String>,
    },
    Telemetry {
        fps: f32,
        gpu_renderer: Option<String>,
    },
    CameraParked {
        position: [f64; 3],
        target: [f64; 3],
        #[serde(default)]
        yaw: Option<f64>,
        #[serde(default)]
        pitch: Option<f64>,
        #[serde(default)]
        dolly: Option<f64>,
        #[serde(default)]
        wasd: Option<[f64; 3]>,
    },
    CameraReset,
    Log {
        level: String,
        message: String,
    },
    RuntimeError {
        message: String,
    },
    ScreenshotError {
        request_id: u64,
        error: String,
    },
    ExitInteractive,
    CameraLive {
        position: [f64; 3],
        target: [f64; 3],
    },
    SceneKey {
        key: String,
        origin: String,
    },
}

pub fn handle_webview_ipc(
    raw: &str,
    state: &Arc<Mutex<SharedDaemonState>>,
    scene_source: &Arc<RwLock<SceneSourceState>>,
    ui_tx: &Sender<UiAction>,
) {
    let Ok(msg) = serde_json::from_str::<WebviewIpcMsg>(raw) else {
        return;
    };

    match msg {
        WebviewIpcMsg::HostReady { gpu_renderer } => {
            let mut st = state.lock().unwrap();
            st.host_ready = true;
            if let Some(gpu) = gpu_renderer {
                st.gpu_renderer = gpu;
            }
            if !st.initial_scene_queued {
                st.initial_scene_queued = true;
                if let Some(path) = st.active_scene.clone() {
                    let req_id = st.next_request_id;
                    st.next_request_id += 1;
                    let html = is_html_scene(&path);
                    let pose = lookup_saved_pose(&path);
                    let filename = scene_filename(&path);
                    st.pending_loads.insert(
                        req_id,
                        PendingLoad {
                            candidate_path: path,
                            reply: None,
                        },
                    );
                    let _ = ui_tx.send(UiAction::LoadScene {
                        request_id: req_id,
                        is_html: html,
                        saved_pose: pose,
                        filename,
                    });
                } else {
                    let req_id = st.next_request_id;
                    st.next_request_id += 1;
                    let _ = ui_tx.send(UiAction::LoadScene {
                        request_id: req_id,
                        is_html: false,
                        saved_pose: None,
                        filename: "scene.js".to_string(),
                    });
                }
            }
        }
        WebviewIpcMsg::SceneLoaded {
            request_id,
            ok,
            title,
            controls,
            error,
            rolled_back,
            gpu_renderer,
        } => {
            if request_id == 0 {
                return;
            }
            let mut st = state.lock().unwrap();
            if let Some(gpu) = gpu_renderer {
                st.gpu_renderer = gpu;
            }
            let pending = st.pending_loads.remove(&request_id);
            if ok {
                if let Some(ref p) = pending {
                    if !p.candidate_path.as_os_str().is_empty() {
                        st.active_scene = Some(p.candidate_path.clone());
                        st.fallback_active = false;
                        let mut src = scene_source.write().unwrap();
                        src.active_path = Some(p.candidate_path.clone());
                        src.staging_path = None;

                        let mut disk = load_persistent_state();
                        disk.last_scene = Some(p.candidate_path.display().to_string());
                        save_persistent_state(&disk);
                    }
                }
                st.scene_title = title;
                st.controls = controls.unwrap_or_default();
                st.rolled_back_from = None;
                st.recent_errors.clear();
                let active_str = st.active_scene.as_ref().map(|p| p.display().to_string());
                st.push_log(
                    "info",
                    format!(
                        "Scene active: {}",
                        active_str.as_deref().unwrap_or("<builtin-fallback>")
                    ),
                );

                if let Some(PendingLoad {
                    reply: Some(tx), ..
                }) = pending
                {
                    let _ = tx.send(SetSceneResponse {
                        ok: true,
                        active_scene: active_str,
                        scene_title: st.scene_title.clone(),
                        rolled_back: false,
                        fps: st.fps,
                        gpu_renderer: st.gpu_renderer.clone(),
                        controls: st.controls.clone(),
                        errors: Vec::new(),
                        logs: st.logs.iter().rev().take(15).rev().cloned().collect(),
                        message: "Scene compiled and running cleanly.".to_string(),
                    });
                }
            } else {
                {
                    let mut src = scene_source.write().unwrap();
                    src.staging_path = None;
                }
                let err_str = error.unwrap_or_else(|| "Unknown scene error".to_string());
                let failed_path = pending
                    .as_ref()
                    .map(|p| p.candidate_path.display().to_string());
                st.rolled_back_from = failed_path;
                st.push_log("error", err_str.clone());

                if let Some(PendingLoad {
                    reply: Some(tx), ..
                }) = pending
                {
                    let _ = tx.send(SetSceneResponse {
                        ok: false,
                        active_scene: st.active_scene.as_ref().map(|p| p.display().to_string()),
                        scene_title: st.scene_title.clone(),
                        rolled_back: rolled_back.unwrap_or(true),
                        fps: st.fps,
                        gpu_renderer: st.gpu_renderer.clone(),
                        controls: st.controls.clone(),
                        errors: vec![err_str.clone()],
                        logs: st.logs.iter().rev().take(20).rev().cloned().collect(),
                        message: format!(
                            "Scene load failed (desktop safely rolled back): {err_str}"
                        ),
                    });
                }
            }
        }
        WebviewIpcMsg::Telemetry { fps, gpu_renderer } => {
            let mut st = state.lock().unwrap();
            st.fps = fps;
            if let Some(gpu) = gpu_renderer {
                st.gpu_renderer = gpu;
            }
        }
        WebviewIpcMsg::CameraParked {
            position,
            target,
            yaw,
            pitch,
            dolly,
            wasd,
        } => {
            let active_key = state
                .lock()
                .unwrap()
                .active_scene
                .as_ref()
                .map(|p| p.display().to_string());
            if let Some(key) = active_key {
                let mut disk = load_persistent_state();
                let pose = SavedCameraPose {
                    position,
                    target,
                    yaw,
                    pitch,
                    dolly,
                    wasd,
                };
                disk.saved_cameras.insert(key, pose.clone());
                save_persistent_state(&disk);
                let _ = ui_tx.send(UiAction::SyncCameraPose(Some(pose)));
            }
        }
        WebviewIpcMsg::CameraReset => {
            let active_key = state
                .lock()
                .unwrap()
                .active_scene
                .as_ref()
                .map(|p| p.display().to_string());
            if let Some(key) = active_key {
                let mut disk = load_persistent_state();
                if disk.saved_cameras.remove(&key).is_some() {
                    save_persistent_state(&disk);
                }
            }
            let _ = ui_tx.send(UiAction::SyncCameraPose(None));
        }
        WebviewIpcMsg::Log { level, message } => {
            let mut st = state.lock().unwrap();
            st.push_log(&level, message);
        }
        WebviewIpcMsg::RuntimeError { message } => {
            let mut st = state.lock().unwrap();
            st.push_log("error", message);
        }
        WebviewIpcMsg::ScreenshotError { request_id, error } => {
            if let Some(shot) = scene_source
                .read()
                .unwrap()
                .pending_shots
                .lock()
                .unwrap()
                .remove(&request_id)
            {
                let _ = shot.reply.send(ScreenshotResponse {
                    ok: false,
                    path: shot.output_path.display().to_string(),
                    width: 0,
                    height: 0,
                    bytes: 0,
                    message: error,
                });
            }
        }
        WebviewIpcMsg::ExitInteractive => {
            let _ = ui_tx.send(UiAction::SetInteractive(InteractiveModeReq::Off));
        }
        WebviewIpcMsg::CameraLive { position, target } => {
            // Live follow for the other displays; nothing is persisted until the camera is pinned.
            let _ = ui_tx.send(UiAction::SyncCameraPose(Some(SavedCameraPose {
                position,
                target,
                yaw: None,
                pitch: None,
                dolly: None,
                wasd: None,
            })));
        }
        WebviewIpcMsg::SceneKey { key, origin } => {
            let _ = ui_tx.send(UiAction::RelayKey { key, origin });
        }
    }
}

pub fn spawn_ipc_server(
    state: Arc<Mutex<SharedDaemonState>>,
    scene_source: Arc<RwLock<SceneSourceState>>,
    ui_tx: Sender<UiAction>,
) -> Result<(), String> {
    let sock = socket_path();
    if sock.exists() {
        let _ = fs::remove_file(&sock);
    }
    let listener =
        UnixListener::bind(&sock).map_err(|e| format!("failed binding {}: {e}", sock.display()))?;

    thread::spawn(move || {
        for stream in listener.incoming().flatten() {
            let st = Arc::clone(&state);
            let src = Arc::clone(&scene_source);
            let tx = ui_tx.clone();
            thread::spawn(move || {
                handle_ipc_client(stream, st, src, tx);
            });
        }
    });

    Ok(())
}

fn handle_ipc_client(
    mut stream: UnixStream,
    state: Arc<Mutex<SharedDaemonState>>,
    scene_source: Arc<RwLock<SceneSourceState>>,
    ui_tx: Sender<UiAction>,
) {
    let mut reader = BufReader::new(match stream.try_clone() {
        Ok(s) => s,
        Err(_) => return,
    });
    let mut line = String::new();
    if reader.read_line(&mut line).is_err() || line.trim().is_empty() {
        return;
    }

    let resp = match serde_json::from_str::<DaemonRequest>(line.trim()) {
        Ok(req) => process_request(req, &state, &scene_source, &ui_tx),
        Err(e) => DaemonResponse::Error {
            message: format!("invalid JSON request: {e}"),
        },
    };

    if let Ok(mut json) = serde_json::to_string(&resp) {
        json.push('\n');
        let _ = stream.write_all(json.as_bytes());
        let _ = stream.flush();
    }
}

fn process_request(
    req: DaemonRequest,
    state: &Arc<Mutex<SharedDaemonState>>,
    scene_source: &Arc<RwLock<SceneSourceState>>,
    ui_tx: &Sender<UiAction>,
) -> DaemonResponse {
    match req {
        DaemonRequest::Ping => DaemonResponse::Pong {
            pid: std::process::id(),
        },
        DaemonRequest::GetStatus => {
            let st = state.lock().unwrap();
            DaemonResponse::Status(st.snapshot_status())
        }
        DaemonRequest::SetConfig {
            fps_limit,
            pause_when_fullscreen,
            pause_when_locked,
            parallax,
            parallax_strength,
            wasd_speed,
            hud_position,
            hud_theme,
        } => {
            let (new_fps, new_fs, new_lock) = {
                let mut st = state.lock().unwrap();
                if let Some(f) = fps_limit {
                    st.fps_limit = f.clamp(5, 240);
                }
                if let Some(pfs) = pause_when_fullscreen {
                    st.pause_when_fullscreen = pfs;
                }
                if let Some(plk) = pause_when_locked {
                    st.pause_when_locked = plk;
                }
                (st.fps_limit, st.pause_when_fullscreen, st.pause_when_locked)
            };
            let mut disk = load_persistent_state();
            disk.fps_limit = new_fps;
            disk.pause_when_fullscreen = new_fs;
            disk.pause_when_locked = new_lock;
            if let Some(p) = parallax {
                disk.parallax = p;
            }
            if let Some(ps) = parallax_strength {
                disk.parallax_strength = ps.clamp(0.0, 2.5);
            }
            if let Some(ws) = wasd_speed {
                disk.wasd_speed = ws.clamp(0.1, 5.0);
            }
            if let Some(pos) = hud_position {
                disk.hud_position = pos;
            }
            if let Some(thm) = hud_theme {
                disk.hud_theme = thm;
            }
            save_persistent_state(&disk);

            let _ = ui_tx.send(UiAction::UpdateConfig {
                fps_limit: new_fps,
                pause_when_fullscreen: new_fs,
                pause_when_locked: new_lock,
            });
            let _ = ui_tx.send(UiAction::RefreshHud {
                position: disk.hud_position.clone(),
                theme: disk.hud_theme.clone(),
            });
            DaemonResponse::Ack {
                ok: true,
                message: format!(
                    "Updated config: fps={new_fps}, parallax={} ({:.0}%), wasd={:.1}x, hud={} ({})",
                    disk.parallax,
                    disk.parallax_strength * 100.0,
                    disk.wasd_speed,
                    disk.hud_position,
                    disk.hud_theme
                ),
            }
        }
        DaemonRequest::RefreshHud { position, theme } => {
            let mut disk = load_persistent_state();
            let mut changed = false;
            if let Some(pos) = position {
                disk.hud_position = pos;
                changed = true;
            }
            if let Some(thm) = theme {
                disk.hud_theme = thm;
                changed = true;
            }
            if changed {
                save_persistent_state(&disk);
            }
            let _ = ui_tx.send(UiAction::RefreshHud {
                position: disk.hud_position.clone(),
                theme: disk.hud_theme.clone(),
            });
            DaemonResponse::Ack {
                ok: true,
                message: format!(
                    "HUD updated (position: {}, theme: {})",
                    disk.hud_position, disk.hud_theme
                ),
            }
        }
        DaemonRequest::GetLogs { lines, clear } => {
            let mut st = state.lock().unwrap();
            let entries: Vec<LogEntry> =
                st.logs.iter().rev().take(lines).rev().cloned().collect();
            if clear {
                st.logs.clear();
                st.recent_errors.clear();
            }
            DaemonResponse::Logs { entries }
        }
        DaemonRequest::SetScene { path, wait_ms } => {
            let candidate = PathBuf::from(&path);
            if !candidate.exists() {
                return DaemonResponse::Error {
                    message: format!("scene file does not exist: {}", candidate.display()),
                };
            }
            if let Ok(meta) = fs::metadata(&candidate) {
                if meta.len() > MAX_SCENE_SOURCE_BYTES {
                    return DaemonResponse::Error {
                        message: format!(
                            "scene exceeds 1 MB wallpaper guardrail ({} KB): full games/bundles are not allowed on desktop wallpapers",
                            meta.len() / 1024
                        ),
                    };
                }
            }
            let canonical = fs::canonicalize(&candidate).unwrap_or(candidate);

            let boot_deadline = Instant::now() + Duration::from_secs(3);
            while !state.lock().unwrap().host_ready && Instant::now() < boot_deadline {
                thread::sleep(Duration::from_millis(25));
            }

            let html = is_html_scene(&canonical);
            let pose = lookup_saved_pose(&canonical);

            let (reply_tx, reply_rx) = mpsc::channel();
            let req_id = {
                let mut st = state.lock().unwrap();
                let id = st.next_request_id;
                st.next_request_id += 1;
                st.initial_scene_queued = true;
                st.pending_loads.insert(
                    id,
                    PendingLoad {
                        candidate_path: canonical.clone(),
                        reply: Some(reply_tx),
                    },
                );
                id
            };
            {
                let mut src = scene_source.write().unwrap();
                src.staging_path = Some(canonical.clone());
            }
            let _ = ui_tx.send(UiAction::LoadScene {
                request_id: req_id,
                is_html: html,
                saved_pose: pose,
                filename: scene_filename(&canonical),
            });

            let timeout = Duration::from_millis(wait_ms.clamp(400, 10_000));
            match reply_rx.recv_timeout(timeout) {
                Ok(mut scene_res) => {
                    thread::sleep(Duration::from_millis(120));
                    let st = state.lock().unwrap();
                    if scene_res.ok && !st.recent_errors.is_empty() {
                        scene_res.ok = false;
                        scene_res.errors = st.recent_errors.iter().cloned().collect();
                        scene_res.message = format!(
                            "Scene threw runtime error in tick(): {}",
                            scene_res.errors.join(" | ")
                        );
                    }
                    if scene_res.fps == 0.0 {
                        scene_res.fps = st.fps;
                    }
                    DaemonResponse::SceneResult(scene_res)
                }
                Err(_) => DaemonResponse::Error {
                    message: format!(
                        "timed out waiting {}ms for WebGL validation of {}",
                        timeout.as_millis(),
                        canonical.display()
                    ),
                },
            }
        }
        DaemonRequest::Reload { wait_ms } => {
            let active = state.lock().unwrap().active_scene.clone();
            if let Some(p) = active {
                process_request(
                    DaemonRequest::SetScene {
                        path: p.display().to_string(),
                        wait_ms,
                    },
                    state,
                    scene_source,
                    ui_tx,
                )
            } else {
                DaemonResponse::Error {
                    message: "no active scene to reload".to_string(),
                }
            }
        }
        DaemonRequest::SetInteractive { mode } => {
            if matches!(mode, InteractiveModeReq::Toggle) {
                let mut st = state.lock().unwrap();
                if let Some(prev) = st.last_interactive_toggle {
                    if prev.elapsed() < Duration::from_millis(280) {
                        return DaemonResponse::Interactive {
                            interactive: st.interactive,
                            layer: st.current_layer.clone(),
                        };
                    }
                }
                st.last_interactive_toggle = Some(Instant::now());
            }
            let _ = ui_tx.send(UiAction::SetInteractive(mode));
            thread::sleep(Duration::from_millis(60));
            let st = state.lock().unwrap();
            DaemonResponse::Interactive {
                interactive: st.interactive,
                layer: st.current_layer.clone(),
            }
        }
        DaemonRequest::SendEvent { name, payload } => {
            let _ = ui_tx.send(UiAction::DispatchEvent {
                name: name.clone(),
                payload,
            });
            DaemonResponse::Ack {
                ok: true,
                message: format!("dispatched event '{name}'"),
            }
        }
        DaemonRequest::Screenshot { path, wait_ms } => {
            let out_path = PathBuf::from(&path);
            let (reply_tx, reply_rx) = mpsc::channel();
            let req_id = {
                let mut st = state.lock().unwrap();
                let id = st.next_request_id;
                st.next_request_id += 1;
                id
            };
            scene_source
                .read()
                .unwrap()
                .pending_shots
                .lock()
                .unwrap()
                .insert(
                    req_id,
                    PendingShot {
                        output_path: out_path,
                        reply: reply_tx,
                    },
                );
            let _ = ui_tx.send(UiAction::CaptureScreenshot { request_id: req_id });
            let timeout = Duration::from_millis(wait_ms.clamp(500, 10_000));
            match reply_rx.recv_timeout(timeout) {
                Ok(shot_res) => DaemonResponse::ScreenshotResult(shot_res),
                Err(_) => {
                    scene_source
                        .read()
                        .unwrap()
                        .pending_shots
                        .lock()
                        .unwrap()
                        .remove(&req_id);
                    DaemonResponse::Error {
                        message: format!(
                            "timed out waiting {}ms for WebGL screenshot",
                            timeout.as_millis()
                        ),
                    }
                }
            }
        }
        DaemonRequest::Stop => {
            let _ = ui_tx.send(UiAction::Shutdown);
            DaemonResponse::Ack {
                ok: true,
                message: "wallrus daemon stopping".to_string(),
            }
        }
    }
}

fn file_stamp(p: &Path) -> Option<(SystemTime, u64)> {
    let meta = fs::metadata(p).ok()?;
    Some((meta.modified().ok()?, meta.len()))
}

pub fn spawn_file_hot_reloader(
    state: Arc<Mutex<SharedDaemonState>>,
    scene_source: Arc<RwLock<SceneSourceState>>,
    ui_tx: Sender<UiAction>,
) {
    thread::spawn(move || {
        let mut tracked_path: Option<PathBuf> = None;
        let mut tracked_stamp: Option<(SystemTime, u64)> = None;
        let toml_path = config_toml_path();
        let css_path = custom_hud_css_path();
        let mut last_toml_stamp = file_stamp(&toml_path);
        let mut last_css_stamp = file_stamp(&css_path);

        loop {
            thread::sleep(Duration::from_millis(250));

            // Live hot-reload config.toml and hud.css for effortless WM ricing!
            let cur_toml = file_stamp(&toml_path);
            let cur_css = file_stamp(&css_path);
            if cur_toml != last_toml_stamp || cur_css != last_css_stamp {
                last_toml_stamp = cur_toml;
                last_css_stamp = cur_css;
                let disk = load_persistent_state();
                {
                    let mut st = state.lock().unwrap();
                    st.fps_limit = disk.fps_limit;
                    st.pause_when_fullscreen = disk.pause_when_fullscreen;
                    st.pause_when_locked = disk.pause_when_locked;
                }
                let _ = ui_tx.send(UiAction::UpdateConfig {
                    fps_limit: disk.fps_limit,
                    pause_when_fullscreen: disk.pause_when_fullscreen,
                    pause_when_locked: disk.pause_when_locked,
                });
                let _ = ui_tx.send(UiAction::RefreshHud {
                    position: disk.hud_position,
                    theme: disk.hud_theme,
                });
            }

            let current = state.lock().unwrap().active_scene.clone();
            let Some(path) = current else {
                tracked_path = None;
                tracked_stamp = None;
                continue;
            };

            let Some(stamp) = file_stamp(&path) else {
                continue;
            };

            if tracked_path.as_ref() != Some(&path) {
                tracked_path = Some(path);
                tracked_stamp = Some(stamp);
                continue;
            }

            if tracked_stamp != Some(stamp) {
                tracked_stamp = Some(stamp);
                let html = is_html_scene(&path);
                let pose = lookup_saved_pose(&path);
                let filename = scene_filename(&path);
                let req_id = {
                    let mut st = state.lock().unwrap();
                    let id = st.next_request_id;
                    st.next_request_id += 1;
                    st.push_log(
                        "info",
                        format!("Detected file edit -> hot-reloading {}", path.display()),
                    );
                    st.pending_loads.insert(
                        id,
                        PendingLoad {
                            candidate_path: path.clone(),
                            reply: None,
                        },
                    );
                    id
                };
                {
                    let mut src = scene_source.write().unwrap();
                    src.staging_path = Some(path);
                }
                let _ = ui_tx.send(UiAction::LoadScene {
                    request_id: req_id,
                    is_html: html,
                    saved_pose: pose,
                    filename,
                });
            }
        }
    });
}
