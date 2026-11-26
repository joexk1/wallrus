//! Persistent user configuration (`~/.config/wallrus/config.toml`), runtime state (`state.json`),
//! HUD theming (`hud.css`), and systemd/LaunchAgent autostart management.
use serde::{Deserialize, Serialize};
use std::collections::HashMap;
use std::fs;
use std::path::PathBuf;
#[cfg(target_os = "linux")]
use std::process::Command;

#[derive(Debug, Clone, Serialize, Deserialize, Default)]
pub struct SavedCameraPose {
    pub position: [f64; 3],
    pub target: [f64; 3],
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub yaw: Option<f64>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub pitch: Option<f64>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub dolly: Option<f64>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub wasd: Option<[f64; 3]>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct WallrusPersistentState {
    #[serde(default)]
    pub last_scene: Option<String>,
    #[serde(default = "default_layer")]
    pub layer: String,
    #[serde(default = "default_fps_limit")]
    pub fps_limit: u32,
    #[serde(default = "default_true")]
    pub pause_when_fullscreen: bool,
    #[serde(default = "default_true")]
    pub pause_when_locked: bool,
    #[serde(default)]
    pub monitor: Option<String>,
    #[serde(default = "default_hud_position")]
    pub hud_position: String,
    #[serde(default = "default_hud_theme")]
    pub hud_theme: String,
    #[serde(default)]
    pub saved_cameras: HashMap<String, SavedCameraPose>,
    /// Cursor 3D depth parallax while pinned (toggle with [p] in Interactive Mode).
    #[serde(default = "default_true")]
    pub parallax: bool,
    /// Multiplier for 3D depth parallax intensity (0.0 .. 2.5, default 1.0 = 100%).
    #[serde(default = "default_one")]
    pub parallax_strength: f32,
    /// Multiplier for WASD camera flight speed in Interactive Mode (0.1 .. 5.0, default 1.0).
    #[serde(default = "default_one")]
    pub wasd_speed: f32,
    /// Global Interactive Mode shortcut chord (e.g. "ctrl+opt+i" on macOS, "CTRL ALT, I" on Hyprland).
    #[serde(default = "default_shortcut")]
    pub shortcut: String,
}

fn default_shortcut() -> String {
    if cfg!(target_os = "macos") {
        "ctrl+opt+i".to_string()
    } else {
        "CTRL ALT, I".to_string()
    }
}

fn default_hud_position() -> String {
    "bottom".to_string()
}
fn default_hud_theme() -> String {
    "default".to_string()
}
fn default_layer() -> String {
    "background".to_string()
}
fn default_fps_limit() -> u32 {
    60
}
fn default_true() -> bool {
    true
}
fn default_one() -> f32 {
    1.0
}

impl Default for WallrusPersistentState {
    fn default() -> Self {
        Self {
            last_scene: None,
            layer: default_layer(),
            fps_limit: default_fps_limit(),
            pause_when_fullscreen: true,
            pause_when_locked: true,
            monitor: None,
            hud_position: default_hud_position(),
            hud_theme: default_hud_theme(),
            saved_cameras: HashMap::new(),
            parallax: true,
            parallax_strength: 1.0,
            wasd_speed: 1.0,
            shortcut: default_shortcut(),
        }
    }
}

pub fn config_dir() -> PathBuf {
    if let Ok(xdg) = std::env::var("XDG_CONFIG_HOME") {
        PathBuf::from(xdg).join("wallrus")
    } else if let Ok(home) = std::env::var("HOME") {
        PathBuf::from(home).join(".config/wallrus")
    } else {
        PathBuf::from("/tmp/wallrus-config")
    }
}

pub fn cache_dir() -> PathBuf {
    if let Ok(xdg) = std::env::var("XDG_CACHE_HOME") {
        PathBuf::from(xdg).join("wallrus")
    } else if let Ok(home) = std::env::var("HOME") {
        PathBuf::from(home).join(".cache/wallrus")
    } else {
        PathBuf::from("/tmp/wallrus-cache")
    }
}

pub fn state_file_path() -> PathBuf {
    config_dir().join("state.json")
}

pub fn config_toml_path() -> PathBuf {
    config_dir().join("config.toml")
}

pub fn custom_hud_css_path() -> PathBuf {
    config_dir().join("hud.css")
}

pub const VALID_HUD_POSITIONS: &[&str] = &[
    "bottom",
    "top",
    "bottom-left",
    "bottom-right",
    "top-left",
    "top-right",
    "bar",
    "hidden",
];

pub const VALID_HUD_THEMES: &[&str] = &[
    "default",
    "catppuccin",
    "tokyo-night",
    "gruvbox",
    "nord",
    "rose-pine",
    "kanagawa",
    "transparent",
];

pub const DEFAULT_HUD_CSS_TEMPLATE: &str = r#"/* ~/.config/wallrus/hud.css
 * Customize the Wallrus Interactive Mode HUD, Slider & Toast to match your WM / terminal rice!
 * Edits to this file hot-reload automatically within 250ms while wallrus is running.
 *
 * Tip for pywal / wallust / matugen users:
 *   @import url("file:///home/USER/.cache/wal/colors.css");
 *   :root { --wallrus-bg: var(--background); --wallrus-fg: var(--foreground); --wallrus-accent: var(--color4); }
 */
:root {
  --wallrus-font: "JetBrains Mono", "Fira Code", "Iosevka", "SFMono-Regular", ui-monospace, monospace;
  --wallrus-font-size: 11.5px;
  --wallrus-bg: rgba(10, 12, 16, 0.92);
  --wallrus-fg: #e4e4e7;
  --wallrus-muted: #71717a;
  --wallrus-key: #a1a1aa;
  --wallrus-accent: #38bdf8;
  --wallrus-border: rgba(255, 255, 255, 0.14);
  --wallrus-border-width: 1px;
  --wallrus-hover-bg: rgba(255, 255, 255, 0.08);
  --wallrus-radius: 2px;
  --wallrus-padding: 6px 12px;
  --wallrus-gap: 10px;
  --wallrus-margin: 16px;
  --wallrus-backdrop-blur: 10px;
}

/* Semantic selectors available for full ricing:
 *   #hud                  - main interactive statusbar container
 *   #hud .hud-id          - "wallrus // scene_name" label
 *   #hud .hint            - "wasd:move drag:orbit scroll:zoom" navigation hint
 *   #hud .chip            - clickable preset & action buttons ([1]..[9], [r], [p], [esc])
 *   #hud .parallax-wrap   - parallax toggle + strength slider group
 *   #hud #parallax-slider - range input for 3D depth parallax intensity
 *   #toast                - top-right notification banner
 */
"#;

pub fn format_config_toml(st: &WallrusPersistentState) -> String {
    let mon_line = match &st.monitor {
        Some(m) if !m.is_empty() => format!("monitor = {:?}", m),
        _ => "# monitor = \"DP-1\"          # Optional connector name or index (0, 1)".to_string(),
    };
    format!(
        "# ~/.config/wallrus/config.toml\n\
         # Wallrus live configuration — edits to this file hot-reload automatically!\n\n\
         [general]\n\
         layer = {:?}              # \"background\" or \"bottom\"\n\
         fps_limit = {}                    # Background FPS cap (5..240)\n\
         {mon_line}\n\n\
         [power]\n\
         pause_when_fullscreen = {}      # 0% GPU when a fullscreen game/video covers display\n\
         pause_when_locked = {}          # 0% GPU when screen is locked or DPMS off\n\n\
         [camera]\n\
         parallax = {}                   # 3D cursor depth parallax while pinned ([p] in HUD)\n\
         parallax_strength = {:.2}          # Depth parallax intensity (0.0 .. 2.5, 1.0 = 100%)\n\
         wasd_speed = {:.2}                 # WASD fly/walk speed multiplier in Interactive Mode\n\n\
         [hud]\n\
         # Positions: bottom | top | bottom-left | bottom-right | top-left | top-right | bar | hidden\n\
         position = {:?}\n\
         # Themes: default | catppuccin | tokyo-night | gruvbox | nord | rose-pine | kanagawa | transparent\n\
         theme = {:?}\n\
         shortcut = {:?}\n",
        st.layer,
        st.fps_limit,
        st.pause_when_fullscreen,
        st.pause_when_locked,
        st.parallax,
        st.parallax_strength,
        st.wasd_speed,
        st.hud_position,
        st.hud_theme,
        st.shortcut,
    )
}

fn apply_config_toml_overrides(st: &mut WallrusPersistentState, raw: &str) {
    for line in raw.lines() {
        let trimmed = line.split('#').next().unwrap_or("").trim();
        if trimmed.is_empty() || trimmed.starts_with('[') {
            continue;
        }
        let Some((k, v)) = trimmed.split_once('=') else {
            continue;
        };
        let key = k.trim();
        let val = v.trim();
        let unquoted = val.trim_matches('"').trim_matches('\'');
        match key {
            "layer" if !unquoted.is_empty() => st.layer = unquoted.to_string(),
            "fps_limit" | "fps" => {
                if let Ok(n) = val.parse::<u32>() {
                    st.fps_limit = n.clamp(5, 240);
                }
            }
            "monitor" => {
                if unquoted.is_empty() || unquoted == "auto" || unquoted == "null" {
                    st.monitor = None;
                } else {
                    st.monitor = Some(unquoted.to_string());
                }
            }
            "pause_when_fullscreen" => {
                if let Ok(b) = val.parse::<bool>() {
                    st.pause_when_fullscreen = b;
                }
            }
            "pause_when_locked" => {
                if let Ok(b) = val.parse::<bool>() {
                    st.pause_when_locked = b;
                }
            }
            "parallax" => {
                if let Ok(b) = val.parse::<bool>() {
                    st.parallax = b;
                }
            }
            "parallax_strength" => {
                if let Ok(f) = val.parse::<f32>() {
                    st.parallax_strength = f.clamp(0.0, 2.5);
                }
            }
            "wasd_speed" => {
                if let Ok(f) = val.parse::<f32>() {
                    st.wasd_speed = f.clamp(0.1, 5.0);
                }
            }
            "position" | "hud_position" if !unquoted.is_empty() => {
                st.hud_position = unquoted.to_string();
            }
            "theme" | "hud_theme" if !unquoted.is_empty() => {
                st.hud_theme = unquoted.to_string();
            }
            "shortcut" if !unquoted.is_empty() => {
                st.shortcut = unquoted.to_string();
            }
            _ => {}
        }
    }
}

pub fn load_persistent_state() -> WallrusPersistentState {
    let mut st = if let Ok(raw) = fs::read_to_string(state_file_path()) {
        serde_json::from_str::<WallrusPersistentState>(&raw).unwrap_or_default()
    } else {
        WallrusPersistentState::default()
    };

    let toml_p = config_toml_path();
    if let Ok(raw_toml) = fs::read_to_string(&toml_p) {
        apply_config_toml_overrides(&mut st, &raw_toml);
    } else {
        // Auto-create clean commented config.toml on first load so users can easily rice/configure!
        let dir = config_dir();
        let _ = fs::create_dir_all(&dir);
        let _ = fs::write(&toml_p, format_config_toml(&st));
    }

    st.parallax_strength = st.parallax_strength.clamp(0.0, 2.5);
    st.wasd_speed = st.wasd_speed.clamp(0.1, 5.0);
    st.fps_limit = st.fps_limit.clamp(5, 240);
    st
}

pub fn save_persistent_state(st: &WallrusPersistentState) {
    let dir = config_dir();
    let _ = fs::create_dir_all(&dir);
    if let Ok(json) = serde_json::to_string_pretty(st) {
        let tmp = dir.join("state.json.tmp");
        if fs::write(&tmp, json).is_ok() {
            let _ = fs::rename(&tmp, state_file_path());
        }
    }
    let toml_tmp = dir.join("config.toml.tmp");
    if fs::write(&toml_tmp, format_config_toml(st)).is_ok() {
        let _ = fs::rename(&toml_tmp, config_toml_path());
    }
}

pub fn ensure_default_ricing_files() {
    let _ = load_persistent_state();
    let css_p = custom_hud_css_path();
    if !css_p.exists() {
        if let Some(parent) = css_p.parent() {
            let _ = fs::create_dir_all(parent);
        }
        let _ = fs::write(&css_p, DEFAULT_HUD_CSS_TEMPLATE);
    }
}

#[cfg(target_os = "linux")]
pub fn systemd_unit_path() -> PathBuf {
    if let Ok(xdg) = std::env::var("XDG_CONFIG_HOME") {
        PathBuf::from(xdg).join("systemd/user/wallrus.service")
    } else if let Ok(home) = std::env::var("HOME") {
        PathBuf::from(home).join(".config/systemd/user/wallrus.service")
    } else {
        PathBuf::from("/tmp/wallrus.service")
    }
}

pub fn install_autostart_service() -> Result<String, String> {
    let exe =
        std::env::current_exe().map_err(|e| format!("cannot locate wallrus binary: {e}"))?;

    #[cfg(target_os = "linux")]
    {
        let unit_path = systemd_unit_path();
        if let Some(parent) = unit_path.parent() {
            fs::create_dir_all(parent)
                .map_err(|e| format!("failed creating {}: {e}", parent.display()))?;
        }
        let unit = format!(
            "[Unit]\n\
Description=Wallrus — Live Interactive Three.js Wallpaper Daemon\n\
PartOf=graphical-session.target\n\
After=graphical-session.target\n\n\
[Service]\n\
Type=simple\n\
ExecStart={} daemon --restore\n\
Restart=on-failure\n\
RestartSec=2\n\n\
[Install]\n\
WantedBy=graphical-session.target\n",
            exe.display()
        );
        fs::write(&unit_path, unit)
            .map_err(|e| format!("failed writing {}: {e}", unit_path.display()))?;

        let _ = Command::new("systemctl")
            .args(["--user", "daemon-reload"])
            .status();
        let status = Command::new("systemctl")
            .args(["--user", "enable", "wallrus.service"])
            .status()
            .map_err(|e| format!("failed running systemctl --user enable: {e}"))?;
        if !status.success() {
            return Err("systemctl --user enable wallrus.service returned non-zero".to_string());
        }
        Ok(unit_path.display().to_string())
    }

    #[cfg(target_os = "macos")]
    {
        let home = std::env::var("HOME").map_err(|_| "HOME not set".to_string())?;
        let plist_path =
            PathBuf::from(home).join("Library/LaunchAgents/dev.wallrus.daemon.plist");
        if let Some(parent) = plist_path.parent() {
            let _ = fs::create_dir_all(parent);
        }
        let plist = format!(
            r#"<?xml version="1.0" encoding="UTF-8"?>
<!DOCTYPE plist PUBLIC "-//Apple//DTD PLIST 1.0//EN" "http://www.apple.com/DTDs/PropertyList-1.0.dtd">
<plist version="1.0">
<dict>
  <key>Label</key>
  <string>dev.wallrus.daemon</string>
  <key>ProgramArguments</key>
  <array>
    <string>{}</string>
    <string>daemon</string>
    <string>--restore</string>
  </array>
  <key>RunAtLoad</key>
  <true/>
  <key>KeepAlive</key>
  <true/>
</dict>
</plist>
"#,
            exe.display()
        );
        fs::write(&plist_path, plist)
            .map_err(|e| format!("failed writing {}: {e}", plist_path.display()))?;
        return Ok(plist_path.display().to_string());
    }

    #[cfg(not(any(target_os = "linux", target_os = "macos")))]
    {
        let _ = exe;
        Err("Autostart not supported on this OS".to_string())
    }
}

pub fn autostart_unit_path() -> PathBuf {
    #[cfg(target_os = "macos")]
    {
        let home = std::env::var("HOME").unwrap_or_else(|_| "/tmp".to_string());
        PathBuf::from(home).join("Library/LaunchAgents/dev.wallrus.daemon.plist")
    }
    #[cfg(not(target_os = "macos"))]
    {
        systemd_unit_path()
    }
}

pub fn remove_autostart_service() -> Result<(), String> {
    #[cfg(target_os = "linux")]
    {
        let _ = Command::new("systemctl")
            .args(["--user", "disable", "wallrus.service"])
            .status();
        let unit_path = systemd_unit_path();
        if unit_path.exists() {
            let _ = fs::remove_file(&unit_path);
        }
        let _ = Command::new("systemctl")
            .args(["--user", "daemon-reload"])
            .status();
    }
    #[cfg(target_os = "macos")]
    {
        let plist = autostart_unit_path();
        if plist.exists() {
            let _ = fs::remove_file(&plist);
        }
    }
    Ok(())
}
