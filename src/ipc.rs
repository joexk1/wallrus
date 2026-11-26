use serde::{Deserialize, Serialize};
use std::io::{BufRead, BufReader, Write};
use std::os::unix::net::UnixStream;
use std::path::PathBuf;
use std::time::Duration;

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "snake_case")]
pub enum InteractiveModeReq {
    Toggle,
    On,
    Off,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(tag = "cmd", rename_all = "snake_case")]
pub enum DaemonRequest {
    Ping,
    SetScene {
        path: String,
        wait_ms: u64,
    },
    SetConfig {
        fps_limit: Option<u32>,
        pause_when_fullscreen: Option<bool>,
        pause_when_locked: Option<bool>,
        #[serde(default)]
        parallax: Option<bool>,
        #[serde(default)]
        parallax_strength: Option<f32>,
        #[serde(default)]
        wasd_speed: Option<f32>,
        #[serde(default)]
        hud_position: Option<String>,
        #[serde(default)]
        hud_theme: Option<String>,
    },
    RefreshHud {
        position: Option<String>,
        #[serde(default)]
        theme: Option<String>,
    },
    GetStatus,
    GetLogs {
        lines: usize,
        clear: bool,
    },
    SetInteractive {
        mode: InteractiveModeReq,
    },
    SendEvent {
        name: String,
        payload: serde_json::Value,
    },
    Screenshot {
        path: String,
        wait_ms: u64,
    },
    Reload {
        wait_ms: u64,
    },
    Stop,
}

#[derive(Debug, Clone, Serialize, Deserialize, Default)]
pub struct SceneControlHint {
    pub key: String,
    pub label: String,
}

#[derive(Debug, Clone, Serialize, Deserialize, Default)]
pub struct SystemSnapshot {
    pub cpu_load: f32,
    pub mem_percent: f32,
    pub hour: u32,
    pub minute: u32,
    pub second: u32,
    pub day_progress: f32,
    pub is_night: bool,
    pub cursor_x: f32,
    pub cursor_y: f32,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct LogEntry {
    pub timestamp_ms: u64,
    pub level: String,
    pub message: String,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct DaemonStatus {
    pub ok: bool,
    pub pid: u32,
    pub uptime_secs: u64,
    pub platform: String,
    pub monitor: String,
    pub width: i32,
    pub height: i32,
    pub layer: String,
    pub interactive: bool,
    pub active_scene: Option<String>,
    pub scene_title: Option<String>,
    pub fallback_active: bool,
    pub rolled_back_from: Option<String>,
    pub fps: f32,
    pub fps_limit: u32,
    pub parallax: bool,
    pub parallax_strength: f32,
    pub wasd_speed: f32,
    pub hud_position: String,
    pub hud_theme: String,
    pub power_paused: bool,
    pub power_pause_reason: Option<String>,
    pub gpu_renderer: String,
    pub controls: Vec<SceneControlHint>,
    pub recent_errors: Vec<String>,
    pub logs: Vec<LogEntry>,
    pub system: SystemSnapshot,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct SetSceneResponse {
    pub ok: bool,
    pub active_scene: Option<String>,
    pub scene_title: Option<String>,
    pub rolled_back: bool,
    pub fps: f32,
    pub gpu_renderer: String,
    pub controls: Vec<SceneControlHint>,
    pub errors: Vec<String>,
    pub logs: Vec<LogEntry>,
    pub message: String,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct ScreenshotResponse {
    pub ok: bool,
    pub path: String,
    pub width: u32,
    pub height: u32,
    pub bytes: usize,
    pub message: String,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(tag = "kind", rename_all = "snake_case")]
pub enum DaemonResponse {
    Pong { pid: u32 },
    SceneResult(SetSceneResponse),
    ScreenshotResult(ScreenshotResponse),
    Status(DaemonStatus),
    Logs { entries: Vec<LogEntry> },
    Interactive { interactive: bool, layer: String },
    Ack { ok: bool, message: String },
    Error { message: String },
}

pub fn socket_path() -> PathBuf {
    if let Ok(dir) = std::env::var("XDG_RUNTIME_DIR") {
        PathBuf::from(dir).join("wallrus.sock")
    } else {
        let uid = unsafe { libc::getuid() };
        PathBuf::from(format!("/tmp/wallrus-{uid}.sock"))
    }
}

pub fn send_request(req: &DaemonRequest, timeout: Duration) -> Result<DaemonResponse, String> {
    let sock = socket_path();
    let mut stream = UnixStream::connect(&sock)
        .map_err(|e| format!("wallrus daemon not reachable at {}: {e}", sock.display()))?;
    let _ = stream.set_read_timeout(Some(timeout));
    let _ = stream.set_write_timeout(Some(Duration::from_secs(3)));

    let mut line = serde_json::to_string(req).map_err(|e| e.to_string())?;
    line.push('\n');
    stream
        .write_all(line.as_bytes())
        .map_err(|e| format!("failed sending request to daemon: {e}"))?;
    stream.flush().ok();

    let mut reader = BufReader::new(stream);
    let mut resp_line = String::new();
    reader
        .read_line(&mut resp_line)
        .map_err(|e| format!("failed reading response from daemon: {e}"))?;
    if resp_line.trim().is_empty() {
        return Err("daemon closed connection without responding".to_string());
    }
    serde_json::from_str::<DaemonResponse>(resp_line.trim())
        .map_err(|e| format!("invalid daemon response: {e} (raw: {})", resp_line.trim()))
}

pub fn is_daemon_running() -> bool {
    matches!(
        send_request(&DaemonRequest::Ping, Duration::from_millis(400)),
        Ok(DaemonResponse::Pong { .. })
    )
}
