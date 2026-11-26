//! Smart GPU & battery power management across Linux (Wayland/Hyprland/Sway) and macOS (CoreGraphics/IOKit).
#[cfg(target_os = "linux")]
use std::fs;
#[cfg(target_os = "linux")]
use std::io::{Read, Write};
#[cfg(target_os = "linux")]
use std::os::unix::net::UnixStream;
use std::path::PathBuf;
use std::process::Command;
#[cfg(target_os = "linux")]
use std::time::Duration;
#[cfg(target_os = "macos")]
use std::time::{Duration, Instant};

#[cfg(target_os = "macos")]
#[link(name = "CoreGraphics", kind = "framework")]
extern "C" {
    fn CGMainDisplayID() -> u32;
    fn CGDisplayIsAsleep(display: u32) -> u32;
}

#[derive(Debug, Clone, Default)]
pub struct PowerState {
    pub paused: bool,
    pub reason: Option<String>,
    pub suggested_fps: u32,
}

pub struct PowerMonitor {
    #[allow(dead_code)]
    hypr_socket: Option<PathBuf>,
    #[allow(dead_code)]
    sway_socket: Option<PathBuf>,
    pub pause_when_fullscreen: bool,
    pub pause_when_locked: bool,
    pub base_fps: u32,
    #[cfg(target_os = "macos")]
    last_batt_check: Option<(Instant, bool)>,
}

impl PowerMonitor {
    pub fn new(base_fps: u32, pause_when_fullscreen: bool, pause_when_locked: bool) -> Self {
        #[cfg(target_os = "linux")]
        let (hypr_socket, sway_socket) = {
            let hypr = std::env::var("HYPRLAND_INSTANCE_SIGNATURE")
                .ok()
                .and_then(|sig| {
                    let runtime = std::env::var("XDG_RUNTIME_DIR").unwrap_or_else(|_| "/tmp".into());
                    let p = PathBuf::from(&runtime)
                        .join("hypr")
                        .join(&sig)
                        .join(".socket.sock");
                    if p.exists() {
                        Some(p)
                    } else {
                        let fb = PathBuf::from("/tmp/hypr").join(&sig).join(".socket.sock");
                        fb.exists().then_some(fb)
                    }
                });
            let sway = std::env::var("SWAYSOCK")
                .ok()
                .map(PathBuf::from)
                .filter(|p| p.exists());
            (hypr, sway)
        };

        #[cfg(not(target_os = "linux"))]
        let (hypr_socket, sway_socket) = (None, None);

        Self {
            hypr_socket,
            sway_socket,
            pause_when_fullscreen,
            pause_when_locked,
            base_fps,
            #[cfg(target_os = "macos")]
            last_batt_check: None,
        }
    }

    pub fn evaluate(&mut self, interactive: bool) -> PowerState {
        let on_battery = self.is_discharging_battery();
        let suggested_fps = if interactive {
            self.base_fps.max(60)
        } else if on_battery {
            self.base_fps.min(30)
        } else {
            self.base_fps
        };

        if interactive {
            return PowerState {
                paused: false,
                reason: None,
                suggested_fps,
            };
        }

        if self.pause_when_locked && Self::is_screen_locked_or_asleep() {
            return PowerState {
                paused: true,
                reason: Some("display_asleep_or_locked".to_string()),
                suggested_fps: 0,
            };
        }

        #[cfg(target_os = "linux")]
        {
            if let Some(ref sock) = self.hypr_socket {
                if Self::hypr_dpms_off(sock) {
                    return PowerState {
                        paused: true,
                        reason: Some("dpms_off".to_string()),
                        suggested_fps: 0,
                    };
                }
                if self.pause_when_fullscreen && Self::hypr_has_true_fullscreen_window(sock) {
                    return PowerState {
                        paused: true,
                        reason: Some("fullscreen_app".to_string()),
                        suggested_fps: 0,
                    };
                }
            } else if self.pause_when_fullscreen
                && self.sway_socket.is_some()
                && Self::sway_has_fullscreen_window()
            {
                return PowerState {
                    paused: true,
                    reason: Some("fullscreen_app".to_string()),
                    suggested_fps: 0,
                };
            }
        }

        PowerState {
            paused: false,
            reason: None,
            suggested_fps,
        }
    }

    #[cfg(target_os = "linux")]
    fn is_discharging_battery(&mut self) -> bool {
        let Ok(entries) = fs::read_dir("/sys/class/power_supply") else {
            return false;
        };
        for entry in entries.flatten() {
            let name = entry.file_name().to_string_lossy().to_string();
            if name.starts_with("BAT") {
                if let Ok(status) = fs::read_to_string(entry.path().join("status")) {
                    if status.trim().eq_ignore_ascii_case("Discharging") {
                        return true;
                    }
                }
            }
        }
        false
    }

    #[cfg(target_os = "macos")]
    fn is_discharging_battery(&mut self) -> bool {
        if let Some((ts, val)) = self.last_batt_check {
            if ts.elapsed() < Duration::from_secs(15) {
                return val;
            }
        }
        let discharging = Command::new("pmset")
            .args(["-g", "batt"])
            .output()
            .ok()
            .map(|o| String::from_utf8_lossy(&o.stdout).contains("Battery Power"))
            .unwrap_or(false);
        self.last_batt_check = Some((Instant::now(), discharging));
        discharging
    }

    #[cfg(not(any(target_os = "linux", target_os = "macos")))]
    fn is_discharging_battery(&mut self) -> bool {
        false
    }

    #[cfg(target_os = "linux")]
    fn is_screen_locked_or_asleep() -> bool {
        let our_wayland = std::env::var("WAYLAND_DISPLAY").ok();
        let our_uid = unsafe { libc::getuid() };
        let lockers = ["hyprlock", "swaylock", "gtklock", "waylock", "i3lock"];
        if let Ok(entries) = fs::read_dir("/proc") {
            for entry in entries.flatten() {
                let fname = entry.file_name();
                let Some(s) = fname.to_str() else { continue };
                if !s.bytes().all(|b| b.is_ascii_digit()) {
                    continue;
                }
                let proc_path = entry.path();
                if let Ok(meta) = fs::metadata(&proc_path) {
                    if std::os::unix::fs::MetadataExt::uid(&meta) != our_uid {
                        continue;
                    }
                }
                if let Ok(comm) = fs::read_to_string(proc_path.join("comm")) {
                    let c = comm.trim();
                    if lockers.contains(&c) {
                        if let Some(ref wd) = our_wayland {
                            if let Ok(env_bytes) = fs::read(proc_path.join("environ")) {
                                let needle = format!("WAYLAND_DISPLAY={wd}");
                                let matches_display = env_bytes
                                    .split(|&b| b == 0)
                                    .any(|kv| kv == needle.as_bytes());
                                if !matches_display {
                                    continue;
                                }
                            }
                        }
                        if let Ok(out) = Command::new("hyprctl").args(["layers"]).output() {
                            let layers = String::from_utf8_lossy(&out.stdout);
                            if !layers.contains("hyprlock") && c == "hyprlock" {
                                continue;
                            }
                        }
                        return true;
                    }
                }
            }
        }
        false
    }

    #[cfg(target_os = "macos")]
    fn is_screen_locked_or_asleep() -> bool {
        unsafe { CGDisplayIsAsleep(CGMainDisplayID()) != 0 }
    }

    #[cfg(not(any(target_os = "linux", target_os = "macos")))]
    fn is_screen_locked_or_asleep() -> bool {
        false
    }

    #[cfg(target_os = "linux")]
    fn hypr_query(sock: &PathBuf, cmd: &[u8]) -> Option<String> {
        let mut stream = UnixStream::connect(sock).ok()?;
        let _ = stream.set_read_timeout(Some(Duration::from_millis(20)));
        let _ = stream.set_write_timeout(Some(Duration::from_millis(20)));
        stream.write_all(cmd).ok()?;
        let mut out = String::new();
        stream.read_to_string(&mut out).ok()?;
        Some(out)
    }

    #[cfg(target_os = "linux")]
    fn hypr_dpms_off(sock: &PathBuf) -> bool {
        if let Some(json_str) = Self::hypr_query(sock, b"j/monitors") {
            if let Ok(val) = serde_json::from_str::<serde_json::Value>(&json_str) {
                if let Some(arr) = val.as_array() {
                    if !arr.is_empty()
                        && arr.iter().all(|m| {
                            m.get("dpmsStatus")
                                .and_then(|v| v.as_bool())
                                .map(|on| !on)
                                .unwrap_or(false)
                        })
                    {
                        return true;
                    }
                }
            }
        }
        false
    }

    #[cfg(target_os = "linux")]
    fn hypr_has_true_fullscreen_window(sock: &PathBuf) -> bool {
        if let Some(json_str) = Self::hypr_query(sock, b"j/activewindow") {
            if let Ok(val) = serde_json::from_str::<serde_json::Value>(&json_str) {
                let fs_val = val.get("fullscreen").and_then(|v| v.as_i64()).unwrap_or(0);
                if fs_val >= 2 {
                    return true;
                }
            }
        }
        false
    }

    #[cfg(target_os = "linux")]
    fn sway_has_fullscreen_window() -> bool {
        if let Ok(out) = Command::new("swaymsg")
            .args(["-t", "get_tree", "-r"])
            .output()
        {
            let text = String::from_utf8_lossy(&out.stdout);
            if text.contains("\"focused\":true") && text.contains("\"fullscreen_mode\":1") {
                return true;
            }
        }
        false
    }
}
