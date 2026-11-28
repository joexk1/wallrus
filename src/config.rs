//! Persistent user configuration (`~/.config/wallrus/config.toml`), runtime state (`state.json`),
//! HUD theming (`hud.css`), and systemd/LaunchAgent autostart management.
use serde::{Deserialize, Serialize};
use std::collections::HashMap;
use std::fs;
#[cfg(target_os = "linux")]
use std::path::Path;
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
    /// Automatically sync a snapshot of the pinned camera position to the OS wallpaper & lockscreen.
    #[serde(default = "default_true")]
    pub sync_system_wallpaper: bool,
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
            sync_system_wallpaper: true,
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
         sync_system_wallpaper = {}      # Sync pinned 3D view to OS wallpaper & lockscreen\n\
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
        st.sync_system_wallpaper,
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
            "sync_system_wallpaper" => {
                if let Ok(b) = val.parse::<bool>() {
                    st.sync_system_wallpaper = b;
                }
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

#[cfg(target_os = "linux")]
pub fn xdg_autostart_desktop_path() -> PathBuf {
    if let Ok(xdg) = std::env::var("XDG_CONFIG_HOME") {
        PathBuf::from(xdg).join("autostart/wallrus.desktop")
    } else if let Ok(home) = std::env::var("HOME") {
        PathBuf::from(home).join(".config/autostart/wallrus.desktop")
    } else {
        PathBuf::from("/tmp/wallrus.desktop")
    }
}

/// Prefer `~/.local/bin/wallrus` when it resolves to our binary so rebuilds/symlinks stay stable.
pub fn preferred_wallrus_exe() -> Result<PathBuf, String> {
    let cur = std::env::current_exe().map_err(|e| format!("cannot locate wallrus binary: {e}"))?;
    if let Ok(home) = std::env::var("HOME") {
        let local_bin = PathBuf::from(home).join(".local/bin/wallrus");
        if local_bin.exists() {
            let cur_canon = fs::canonicalize(&cur).unwrap_or_else(|_| cur.clone());
            let lb_canon = fs::canonicalize(&local_bin).unwrap_or_else(|_| local_bin.clone());
            if cur_canon == lb_canon {
                return Ok(local_bin);
            }
        }
    }
    Ok(cur)
}

#[cfg(target_os = "linux")]
pub fn update_hyprland_wallrus_conf(
    bind_rule: Option<&str>,
    autostart_exe: Option<Option<&Path>>,
) -> std::io::Result<Option<PathBuf>> {
    let base = std::env::var_os("XDG_CONFIG_HOME")
        .map(PathBuf::from)
        .or_else(|| std::env::var_os("HOME").map(|h| PathBuf::from(h).join(".config")))
        .ok_or_else(|| std::io::Error::other("no HOME"))?;
    let hypr = base.join("hypr");
    let main_conf = hypr.join("hyprland.conf");
    if !main_conf.exists() {
        return Ok(None);
    }
    let ours = hypr.join("wallrus.conf");
    let existing = fs::read_to_string(&ours).unwrap_or_default();

    let mut cur_bind: Option<String> = existing
        .lines()
        .find(|l| l.trim_start().starts_with("bind =") || l.trim_start().starts_with("bind="))
        .map(|l| l.trim().to_string());
    let mut cur_exec: Option<String> = existing
        .lines()
        .find(|l| {
            l.trim_start().starts_with("exec-once =") || l.trim_start().starts_with("exec-once=")
        })
        .map(|l| l.trim().to_string());

    if let Some(r) = bind_rule {
        cur_bind = Some(format!("bind = {r}"));
    }
    if let Some(auto_opt) = autostart_exe {
        cur_exec = auto_opt.map(|exe| format!("exec-once = {} daemon --restore", exe.display()));
    }

    let mut content =
        String::from("# Managed by `wallrus` — Interactive Mode shortcut & boot autostart\n");
    if let Some(b) = cur_bind {
        content.push_str(&b);
        content.push('\n');
    }
    if let Some(e) = cur_exec {
        content.push_str(&e);
        content.push('\n');
    }
    fs::write(&ours, content)?;

    let src_line = format!("source = {}", ours.display());
    let text = fs::read_to_string(&main_conf)?;
    if !text.lines().any(|l| l.trim() == src_line) {
        let mut f = fs::OpenOptions::new().append(true).open(&main_conf)?;
        use std::io::Write;
        let sep = if text.ends_with('\n') { "" } else { "\n" };
        writeln!(f, "{sep}\n# wallrus wallpaper engine\n{src_line}")?;
    }
    Ok(Some(ours))
}

#[cfg(target_os = "linux")]
fn update_sway_autostart(autostart_exe: Option<&Path>) {
    let Some(base) = std::env::var_os("XDG_CONFIG_HOME")
        .map(PathBuf::from)
        .or_else(|| std::env::var_os("HOME").map(|h| PathBuf::from(h).join(".config")))
    else {
        return;
    };
    let sway_dir = base.join("sway");
    let main_conf = sway_dir.join("config");
    if !main_conf.is_file() {
        return;
    }
    let ours = sway_dir.join("wallrus.conf");
    if let Some(exe) = autostart_exe {
        let _ = fs::write(
            &ours,
            format!(
                "# Managed by `wallrus enable`\nexec {} daemon --restore\n",
                exe.display()
            ),
        );
        if let Ok(text) = fs::read_to_string(&main_conf) {
            let inc_line = format!("include {}", ours.display());
            if !text.lines().any(|l| l.trim() == inc_line) {
                if let Ok(mut f) = fs::OpenOptions::new().append(true).open(&main_conf) {
                    use std::io::Write;
                    let _ = writeln!(f, "\n# wallrus wallpaper engine\n{inc_line}");
                }
            }
        }
    } else if ours.exists() {
        let _ = fs::write(&ours, "# wallrus autostart disabled\n");
    }
}

pub fn install_autostart_service() -> Result<String, String> {
    let exe = preferred_wallrus_exe()?;

    #[cfg(target_os = "linux")]
    {
        let mut installed_locations = Vec::new();

        // 1. systemd user service (for GNOME, KDE Plasma, UWSM, and systemd graphical sessions)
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
        if Command::new("systemctl")
            .args(["--user", "enable", "wallrus.service"])
            .status()
            .is_ok_and(|s| s.success())
        {
            installed_locations.push(unit_path.display().to_string());
        }

        // 2. Universal XDG Autostart desktop entry (XFCE, Cinnamon, MATE, LXQt, GNOME, KDE, Budgie, COSMIC)
        let desktop_path = xdg_autostart_desktop_path();
        if let Some(parent) = desktop_path.parent() {
            let _ = fs::create_dir_all(parent);
        }
        let desktop_entry = format!(
            "[Desktop Entry]\n\
Type=Application\n\
Version=1.0\n\
Name=Wallrus\n\
Comment=Live Interactive Three.js 3D Wallpaper Engine\n\
Exec={} daemon --restore\n\
TryExec={}\n\
Terminal=false\n\
Hidden=false\n\
StartupNotify=false\n\
X-GNOME-Autostart-enabled=true\n\
X-KDE-autostart-after=panel\n",
            exe.display(),
            exe.display()
        );
        if fs::write(&desktop_path, desktop_entry).is_ok() {
            installed_locations.push(desktop_path.display().to_string());
        }

        // 3. Hyprland & Sway native compositor startup hooks (for TTY / start-hyprland / sway sessions!)
        if let Ok(Some(hypr_conf)) = update_hyprland_wallrus_conf(None, Some(Some(&exe))) {
            installed_locations.push(hypr_conf.display().to_string());
        }
        update_sway_autostart(Some(&exe));

        if installed_locations.is_empty() {
            return Err("failed configuring any Linux autostart target".to_string());
        }
        Ok(installed_locations.join(", "))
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
        let uid = unsafe { libc::getuid() };
        let domain = format!("gui/{uid}");
        let _ = std::process::Command::new("launchctl")
            .args(["enable", &format!("{domain}/dev.wallrus.daemon")])
            .output();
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
    #[cfg(target_os = "linux")]
    {
        let desktop = xdg_autostart_desktop_path();
        if desktop.exists() {
            desktop
        } else {
            systemd_unit_path()
        }
    }
    #[cfg(not(any(target_os = "linux", target_os = "macos")))]
    {
        PathBuf::from("/tmp/wallrus.service")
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

        let desktop_path = xdg_autostart_desktop_path();
        if desktop_path.exists() {
            let _ = fs::remove_file(&desktop_path);
        }

        let _ = update_hyprland_wallrus_conf(None, Some(None));
        update_sway_autostart(None);
    }
    #[cfg(target_os = "macos")]
    {
        let uid = unsafe { libc::getuid() };
        let _ = std::process::Command::new("launchctl")
            .args(["bootout", &format!("gui/{uid}/dev.wallrus.daemon")])
            .output();
        let plist = autostart_unit_path();
        if plist.exists() {
            let _ = fs::remove_file(&plist);
        }
    }
    Ok(())
}
