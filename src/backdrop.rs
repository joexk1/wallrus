//! Cross-platform & cross-distro static "real wallpaper" + lockscreen synchronizer.
//!
//! Whenever a scene loads, resets, or a new camera angle is pinned (`Esc` / `Ctrl+Alt+I`),
//! Wallrus captures the exact pinned WebGL frame and applies it asynchronously in the background
//! as the OS static desktop wallpaper and lockscreen image across Linux DEs/WMs and macOS.

#![cfg_attr(not(target_os = "linux"), allow(dead_code))]
use crate::config::{cache_dir, load_persistent_state};
use std::fs;
use std::path::{Path, PathBuf};
#[cfg(target_os = "linux")]
use std::process::{Command, Stdio};
use std::sync::{Arc, Condvar, Mutex};
use std::thread;

#[derive(Clone)]
pub struct BackdropWorker {
    inner: Arc<(Mutex<WorkerSlot>, Condvar)>,
}

#[derive(Default)]
struct WorkerSlot {
    pending: Option<(u64, Vec<u8>)>,
    last_applied_rev: u64,
    use_slot_b: bool,
}

pub fn stable_wallpaper_path() -> PathBuf {
    if let Ok(xdg) = std::env::var("XDG_DATA_HOME") {
        PathBuf::from(xdg).join("wallrus/current_wallpaper.jpg")
    } else if let Ok(home) = std::env::var("HOME") {
        PathBuf::from(home).join(".local/share/wallrus/current_wallpaper.jpg")
    } else {
        PathBuf::from("/tmp/wallrus-current-wallpaper.jpg")
    }
}

impl BackdropWorker {
    pub fn spawn() -> Self {
        let inner = Arc::new((Mutex::new(WorkerSlot::default()), Condvar::new()));
        let thread_inner = Arc::clone(&inner);

        thread::spawn(move || {
            let (lock, cvar) = &*thread_inner;
            loop {
                let (rev, bytes, slot_b) = {
                    let mut guard = lock.lock().unwrap();
                    while guard.pending.is_none() {
                        guard = cvar.wait(guard).unwrap();
                    }
                    let (r, b) = guard.pending.take().unwrap();
                    if r <= guard.last_applied_rev {
                        continue;
                    }
                    guard.last_applied_rev = r;
                    guard.use_slot_b = !guard.use_slot_b;
                    (r, b, guard.use_slot_b)
                };
                let _ = rev;
                if !load_persistent_state().sync_system_wallpaper {
                    continue;
                }
                if let Err(e) = write_and_apply_linux_or_common(&bytes, slot_b) {
                    eprintln!("[wallrus backdrop] warning: {e}");
                }
            }
        });

        Self { inner }
    }

    pub fn submit(&self, revision: u64, jpeg_bytes: Vec<u8>) {
        let (lock, cvar) = &*self.inner;
        let mut guard = lock.lock().unwrap();
        if revision > guard.last_applied_rev
            && guard.pending.as_ref().is_none_or(|(r, _)| revision >= *r)
        {
            guard.pending = Some((revision, jpeg_bytes));
            cvar.notify_one();
        }
    }
}

fn atomic_write(dest: &Path, bytes: &[u8]) -> Result<(), String> {
    if let Some(parent) = dest.parent() {
        fs::create_dir_all(parent).map_err(|e| format!("mkdir {}: {e}", parent.display()))?;
    }
    let tmp = dest.with_extension("jpg.tmp");
    fs::write(&tmp, bytes).map_err(|e| format!("write {}: {e}", tmp.display()))?;
    fs::rename(&tmp, dest).map_err(|e| format!("rename {}: {e}", dest.display()))?;
    Ok(())
}

fn write_and_apply_linux_or_common(bytes: &[u8], slot_b: bool) -> Result<PathBuf, String> {
    let cdir = cache_dir();
    let alternating_name = if slot_b {
        "wallrus-pinned-b.jpg"
    } else {
        "wallrus-pinned-a.jpg"
    };
    let prev_name = if slot_b {
        "wallrus-pinned-a.jpg"
    } else {
        "wallrus-pinned-b.jpg"
    };
    let active_path = cdir.join(alternating_name);
    let prev_path = cdir.join(prev_name);
    atomic_write(&active_path, bytes)?;
    // Keep previous slot valid too in case an app re-reads it mid-switch
    if !prev_path.exists() {
        let _ = atomic_write(&prev_path, bytes);
    }

    let stable_path = stable_wallpaper_path();
    let _ = atomic_write(&stable_path, bytes);

    #[cfg(target_os = "linux")]
    apply_linux_wallpaper_and_lockscreen(&active_path, &prev_path, &stable_path, bytes);

    Ok(active_path)
}

#[cfg(target_os = "linux")]
fn apply_linux_wallpaper_and_lockscreen(
    active_path: &Path,
    prev_path: &Path,
    stable_path: &Path,
    bytes: &[u8],
) {
    let active_str = active_path.display().to_string();
    let stable_str = stable_path.display().to_string();
    let file_uri = format!("file://{active_str}");

    let uid = unsafe { libc::getuid() };
    // World-readable greeter copy in /var/tmp for Display Managers (LightDM / AccountsService / GDM)
    // when $HOME has 0700 permissions.
    let greeter_path = PathBuf::from(format!("/var/tmp/wallrus-wallpaper-{uid}.jpg"));
    if atomic_write(&greeter_path, bytes).is_ok() {
        use std::os::unix::fs::PermissionsExt;
        let _ = fs::set_permissions(&greeter_path, fs::Permissions::from_mode(0o644));
    }

    let home = std::env::var("HOME").unwrap_or_default();
    let desktop_env = format!(
        "{} {}",
        std::env::var("XDG_CURRENT_DESKTOP").unwrap_or_default(),
        std::env::var("DESKTOP_SESSION").unwrap_or_default()
    )
    .to_ascii_lowercase();
    let is_wayland = std::env::var("WAYLAND_DISPLAY").is_ok();

    // 1. Hyprland / Quickshell Glass Theme Pointer Files (updates LockGlass.qml & bar refraction)
    if !home.is_empty() {
        let themes_dir = PathBuf::from(&home).join(".config/themes");
        let current_theme = fs::read_to_string(themes_dir.join("current"))
            .unwrap_or_default()
            .trim()
            .to_string();
        if !current_theme.is_empty() {
            let line = format!("{active_str}\n");
            let _ = atomic_write_text(&themes_dir.join("wallpaper"), &line);
            let sub_wall = themes_dir.join(&current_theme).join("wallpaper");
            if themes_dir.join(&current_theme).is_dir() {
                let _ = atomic_write_text(&sub_wall, &line);
            }
            let spotify_helper = PathBuf::from(&home).join("bin/liquid-spotify-wall");
            if spotify_helper.is_file() {
                let _ = Command::new("nice")
                    .args(["-n", "10"])
                    .arg(&spotify_helper)
                    .stdin(Stdio::null())
                    .stdout(Stdio::null())
                    .stderr(Stdio::null())
                    .spawn();
            }
        }
    }

    // 2. Running Wayland Wallpaper Daemons (updates persistent background buffer underneath Wallrus!)
    if is_process_running("awww-daemon") && command_exists("awww") {
        run_quiet("awww", &["img", &active_str, "--transition-type", "none"]);
    } else if is_process_running("swww-daemon") && command_exists("swww") {
        run_quiet("swww", &["img", &active_str, "--transition-type", "none"]);
    }
    if is_process_running("hyprpaper") && command_exists("hyprctl") {
        run_quiet("hyprctl", &["hyprpaper", "preload", &active_str]);
        run_quiet("hyprctl", &["hyprpaper", "wallpaper", &format!(",{active_str}")]);
        let prev_str = prev_path.display().to_string();
        if prev_str != active_str {
            run_quiet("hyprctl", &["hyprpaper", "unload", &prev_str]);
        }
        if !home.is_empty() {
            let hp_conf = PathBuf::from(&home).join(".config/hypr/hyprpaper.conf");
            if hp_conf.is_file() {
                let _ = update_hyprpaper_conf(&hp_conf, &stable_str);
            }
        }
    }

    // 3. Major Linux Desktop Environments (Wallpaper + DE Lockscreen)
    if desktop_env.contains("gnome")
        || desktop_env.contains("ubuntu")
        || desktop_env.contains("pop")
        || desktop_env.contains("budgie")
        || desktop_env.contains("pantheon")
        || desktop_env.contains("zorin")
    {
        if command_exists("gsettings") {
            run_quiet(
                "gsettings",
                &["set", "org.gnome.desktop.background", "picture-uri", &file_uri],
            );
            run_quiet(
                "gsettings",
                &[
                    "set",
                    "org.gnome.desktop.background",
                    "picture-uri-dark",
                    &file_uri,
                ],
            );
            run_quiet(
                "gsettings",
                &[
                    "set",
                    "org.gnome.desktop.screensaver",
                    "picture-uri",
                    &file_uri,
                ],
            );
        }
    }

    if desktop_env.contains("kde") || desktop_env.contains("plasma") {
        if command_exists("plasma-apply-wallpaperimage") {
            run_quiet("plasma-apply-wallpaperimage", &[&active_str]);
        } else {
            let script = format!(
                "var ds = desktops(); for (var i = 0; i < ds.length; i++) {{ var d = ds[i]; d.wallpaperPlugin = 'org.kde.image'; d.currentConfigGroup = Array('Wallpaper', 'org.kde.image', 'General'); d.writeConfig('Image', '{file_uri}'); }}"
            );
            if command_exists("qdbus6") {
                run_quiet(
                    "qdbus6",
                    &["org.kde.plasmashell", "/PlasmaShell", "org.kde.PlasmaShell.evaluateScript", &script],
                );
            } else if command_exists("qdbus") {
                run_quiet(
                    "qdbus",
                    &["org.kde.plasmashell", "/PlasmaShell", "org.kde.PlasmaShell.evaluateScript", &script],
                );
            }
        }
        // KDE Plasma Lock Screen (`kscreenlockerrc`)
        let kw = if command_exists("kwriteconfig6") {
            Some("kwriteconfig6")
        } else if command_exists("kwriteconfig5") {
            Some("kwriteconfig5")
        } else {
            None
        };
        if let Some(kw_bin) = kw {
            for key in ["Image", "PreviewImage"] {
                run_quiet(
                    kw_bin,
                    &[
                        "--file",
                        "kscreenlockerrc",
                        "--group",
                        "Greeter",
                        "--group",
                        "Wallpaper",
                        "--group",
                        "org.kde.image",
                        "--group",
                        "General",
                        "--key",
                        key,
                        &file_uri,
                    ],
                );
            }
        }
    }

    if desktop_env.contains("xfce") && command_exists("xfconf-query") {
        if let Ok(out) = Command::new("xfconf-query")
            .args(["-c", "xfce4-desktop", "-l"])
            .output()
        {
            let props = String::from_utf8_lossy(&out.stdout);
            for prop in props.lines().map(str::trim) {
                if prop.ends_with("/last-image") || prop.ends_with("/image-path") {
                    run_quiet(
                        "xfconf-query",
                        &["-c", "xfce4-desktop", "-p", prop, "-s", &active_str],
                    );
                }
            }
        }
        // XFCE screensaver lock background
        run_quiet(
            "xfconf-query",
            &[
                "-c",
                "xfce4-screensaver",
                "-p",
                "/saver/themes/lock-screen/background",
                "-n",
                "-t",
                "string",
                "-s",
                &active_str,
            ],
        );
    }

    if desktop_env.contains("cinnamon") && command_exists("gsettings") {
        run_quiet(
            "gsettings",
            &[
                "set",
                "org.cinnamon.desktop.background",
                "picture-uri",
                &file_uri,
            ],
        );
    }

    if desktop_env.contains("mate") && command_exists("gsettings") {
        run_quiet(
            "gsettings",
            &["set", "org.mate.background", "picture-filename", &active_str],
        );
        run_quiet(
            "gsettings",
            &["set", "org.mate.screensaver", "picture-filename", &active_str],
        );
    }

    if desktop_env.contains("lxqt") && command_exists("pcmanfm-qt") {
        run_quiet(
            "pcmanfm-qt",
            &[&format!("--set-wallpaper={active_str}"), "--wallpaper-mode=crop"],
        );
    } else if desktop_env.contains("lxde") && command_exists("pcmanfm") {
        run_quiet("pcmanfm", &[&format!("--set-wallpaper={active_str}")]);
    }

    if desktop_env.contains("cosmic") && !home.is_empty() {
        let cosmic_bg = PathBuf::from(&home).join(".config/cosmic/com.system76.CosmicBackground/v1/all");
        if cosmic_bg.parent().is_some_and(|p| p.exists()) {
            let ron = format!(
                "(\n    output: \"all\",\n    source: Path({active_str:?}),\n    filter_by_theme: false,\n    rotation_frequency: 300,\n    filter_method: Lanczos,\n    scaling_mode: Zoom,\n    sampling_method: Alphanumeric,\n)\n"
            );
            let _ = atomic_write_text(&cosmic_bg, &ron);
        }
    }

    // 4. Pure X11 Window Managers (i3, bspwm, dwm, AwesomeWM, Openbox, Qtile)
    if !is_wayland
        && std::env::var("DISPLAY").is_ok()
        && !desktop_env.contains("gnome")
        && !desktop_env.contains("kde")
        && !desktop_env.contains("plasma")
        && !desktop_env.contains("xfce")
        && !desktop_env.contains("cinnamon")
        && !desktop_env.contains("mate")
    {
        if command_exists("feh") {
            run_quiet("feh", &["--bg-fill", &active_str]);
        } else if command_exists("nitrogen") {
            run_quiet("nitrogen", &["--set-zoom-fill", "--save", &active_str]);
        } else if command_exists("xwallpaper") {
            run_quiet("xwallpaper", &["--zoom", &active_str]);
        }
    }

    // 5. Standalone Linux Lockscreens (hyprlock, swaylock, betterlockscreen, AccountsService/LightDM)
    if !home.is_empty() {
        let hyprlock_conf = PathBuf::from(&home).join(".config/hypr/hyprlock.conf");
        if hyprlock_conf.is_file() {
            let _ = update_hyprlock_background_path(&hyprlock_conf, &active_str);
        }

        let swaylock_conf = PathBuf::from(&home).join(".config/swaylock/config");
        if swaylock_conf.is_file() {
            let _ = update_swaylock_config(&swaylock_conf, &stable_str);
        }

        let bls_cache = PathBuf::from(&home).join(".cache/betterlockscreen");
        if bls_cache.is_dir() && command_exists("betterlockscreen") {
            let _ = Command::new("nice")
                .args(["-n", "12", "betterlockscreen", "-u", &stable_str])
                .stdin(Stdio::null())
                .stdout(Stdio::null())
                .stderr(Stdio::null())
                .spawn();
        }
    }

    // AccountsService user background (used by LightDM Slick Greeter, Elementary, Ubuntu/Fedora greeters)
    if greeter_path.is_file() && command_exists("gdbus") {
        let obj_path = format!("/org/freedesktop/Accounts/User{uid}");
        let greeter_str = greeter_path.display().to_string();
        run_quiet(
            "gdbus",
            &[
                "call",
                "--system",
                "--dest",
                "org.freedesktop.Accounts",
                "--object-path",
                &obj_path,
                "--method",
                "org.freedesktop.Accounts.User.SetBackgroundFile",
                &greeter_str,
            ],
        );
    }
}

#[cfg(target_os = "linux")]
fn atomic_write_text(dest: &Path, content: &str) -> Result<(), String> {
    atomic_write(dest, content.as_bytes())
}

/// Safely updates `path = ...` inside `background { ... }` blocks of `~/.config/hypr/hyprlock.conf`.
#[cfg(target_os = "linux")]
fn update_hyprlock_background_path(conf_path: &Path, new_img: &str) -> Result<(), String> {
    let raw = fs::read_to_string(conf_path).map_err(|e| e.to_string())?;
    let mut out = String::with_capacity(raw.len() + 128);
    let mut in_background = false;
    let mut brace_depth: i32 = 0;
    let mut changed = false;

    for line in raw.lines() {
        let trimmed = line.trim();
        if !in_background && trimmed.starts_with("background") && trimmed.contains('{') {
            in_background = true;
            brace_depth = 1;
            out.push_str(line);
            out.push('\n');
            continue;
        }
        if in_background {
            for ch in trimmed.chars() {
                if ch == '{' {
                    brace_depth += 1;
                } else if ch == '}' {
                    brace_depth -= 1;
                }
            }
            if let Some((lhs, rhs)) = line.split_once('=') {
                if lhs.trim() == "path" {
                    let existing_val = rhs.split('#').next().unwrap_or("").trim();
                    // Preserve `path = screenshot` if user explicitly configured dynamic window blur
                    if existing_val != "screenshot" {
                        let indent: String = line.chars().take_while(|c| c.is_whitespace()).collect();
                        out.push_str(&format!("{indent}path = {new_img}\n"));
                        changed = true;
                        if brace_depth <= 0 {
                            in_background = false;
                        }
                        continue;
                    }
                }
            }
            if brace_depth <= 0 {
                in_background = false;
            }
        }
        out.push_str(line);
        out.push('\n');
    }

    if changed {
        atomic_write_text(conf_path, &out)?;
    }
    Ok(())
}

#[cfg(target_os = "linux")]
fn update_hyprpaper_conf(conf_path: &Path, stable_img: &str) -> Result<(), String> {
    let raw = fs::read_to_string(conf_path).map_err(|e| e.to_string())?;
    let mut out = String::new();
    let mut changed = false;
    for line in raw.lines() {
        let t = line.trim();
        if t.starts_with("preload") && t.contains('=') {
            out.push_str(&format!("preload = {stable_img}\n"));
            changed = true;
        } else if t.starts_with("wallpaper") && t.contains('=') {
            let mon = t
                .split_once('=')
                .and_then(|(_, r)| r.split_once(','))
                .map(|(m, _)| m.trim())
                .unwrap_or("");
            out.push_str(&format!("wallpaper = {mon},{stable_img}\n"));
            changed = true;
        } else {
            out.push_str(line);
            out.push('\n');
        }
    }
    if changed {
        atomic_write_text(conf_path, &out)?;
    }
    Ok(())
}

#[cfg(target_os = "linux")]
fn update_swaylock_config(conf_path: &Path, stable_img: &str) -> Result<(), String> {
    let raw = fs::read_to_string(conf_path).map_err(|e| e.to_string())?;
    let mut out = String::new();
    let mut replaced = false;
    for line in raw.lines() {
        let t = line.trim();
        if t.starts_with("image=") || t.starts_with("image =") {
            out.push_str(&format!("image={stable_img}\n"));
            replaced = true;
        } else {
            out.push_str(line);
            out.push('\n');
        }
    }
    if !replaced && !raw.lines().any(|l| l.trim().starts_with("screenshots")) {
        out.push_str(&format!("image={stable_img}\n"));
        replaced = true;
    }
    if replaced {
        atomic_write_text(conf_path, &out)?;
    }
    Ok(())
}

#[cfg(target_os = "linux")]
fn command_exists(bin: &str) -> bool {
    let Some(paths) = std::env::var_os("PATH") else {
        return false;
    };
    for dir in std::env::split_paths(&paths) {
        let full = dir.join(bin);
        if full.is_file() {
            return true;
        }
    }
    false
}

#[cfg(target_os = "linux")]
fn is_process_running(comm_name: &str) -> bool {
    let Ok(entries) = fs::read_dir("/proc") else {
        return false;
    };
    for entry in entries.flatten() {
        let fname = entry.file_name();
        let Some(s) = fname.to_str() else { continue };
        if !s.bytes().all(|b| b.is_ascii_digit()) {
            continue;
        }
        if let Ok(comm) = fs::read_to_string(entry.path().join("comm")) {
            if comm.trim() == comm_name {
                return true;
            }
        }
    }
    false
}

#[cfg(target_os = "linux")]
fn run_quiet(bin: &str, args: &[&str]) {
    let _ = Command::new(bin)
        .args(args)
        .stdin(Stdio::null())
        .stdout(Stdio::null())
        .stderr(Stdio::null())
        .status();
}
