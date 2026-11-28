mod backdrop;
mod config;
mod contract;
mod daemon;
mod http_host;
mod ipc;
mod mcp;
mod platform;
mod power;
mod system_metrics;

use clap::{Parser, Subcommand};
use config::{
    autostart_unit_path, cache_dir, config_toml_path, custom_hud_css_path,
    ensure_default_ricing_files, install_autostart_service, load_persistent_state,
    remove_autostart_service, save_persistent_state, state_file_path, DEFAULT_HUD_CSS_TEMPLATE,
    VALID_HUD_POSITIONS, VALID_HUD_THEMES,
};
use contract::{AGENT_SCENE_CONTRACT_MD, STARTER_TEMPLATE_JS};
use ipc::{
    is_daemon_running, send_request, socket_path, DaemonRequest, DaemonResponse,
    InteractiveModeReq, SetSceneResponse,
};
use platform::{run_daemon, DaemonRunConfig};
use serde_json::json;
use std::fs;
use std::path::{Path, PathBuf};
use std::process::{Command, Stdio};
use std::thread;
use std::time::{Duration, Instant, SystemTime, UNIX_EPOCH};

const EMBEDDED_SKILL_MD: &str = include_str!("../skills/wallrus/SKILL.md");
const EMBEDDED_SKILL_STARTER_JS: &str = include_str!("../skills/wallrus/templates/starter_scene.js");
const EMBEDDED_SKILL_RECIPES_MD: &str = include_str!("../skills/wallrus/references/scene-recipes.md");
const EMBEDDED_SKILL_VERIFY_SH: &str = include_str!("../skills/wallrus/scripts/verify-scene.sh");
const EMBEDDED_SKILL_MCP_JSON: &str = include_str!("../skills/wallrus/tools/mcp.json");
const EMBEDDED_WALLRUSIFY_MD: &str = include_str!("../skills/wallrusify/SKILL.md");

#[derive(Parser)]
#[command(
    name = "wallrus",
    version,
    about = "Wallrus — Agent-first Three.js live interactive wallpaper engine in Rust for Linux & macOS"
)]
struct Cli {
    #[command(subcommand)]
    command: Commands,
}

#[derive(Subcommand)]
enum Commands {
    /// Load or hot-swap a Three.js scene (.js, .html, or https:// URL) as your live wallpaper
    Set {
        /// Local file path (.js / .html) or https:// URL to a Three.js scene
        scene: String,
        /// Optional monitor name or index (e.g. HDMI-A-1, DP-1, 0)
        #[arg(short, long)]
        monitor: Option<String>,
        /// Resting Wayland layer: 'background' (default) or 'bottom'
        #[arg(long, default_value = "background")]
        layer: String,
        /// Optional FPS cap (default from config: 60)
        #[arg(long)]
        fps: Option<u32>,
        /// Milliseconds to wait for WebGL & shader validation
        #[arg(long, default_value_t = 2500)]
        wait_ms: u64,
        /// Output machine-readable JSON
        #[arg(long)]
        json: bool,
    },
    /// Pick and set a random 3D Three.js wallpaper from the local or wallrus.pages.dev library
    Random {
        /// Fetch random scene from https://wallrus.pages.dev/scenes/catalog.json
        #[arg(long)]
        online: bool,
        #[arg(long)]
        json: bool,
    },
    /// List available Three.js wallpaper scenes on this machine
    List {
        #[arg(long)]
        json: bool,
    },
    /// Restore the last active wallpaper & saved camera pose from ~/.config/wallrus/state.json
    Restore,
    /// Enable autostart on login (systemd user service on Linux / LaunchAgent on macOS)
    Enable,
    /// Disable autostart on login
    Disable,
    /// Configure FPS limit, 3D parallax, WASD speed, HUD ricing, and GPU power-saving rules
    Config {
        /// Maximum background FPS (5..240)
        #[arg(long)]
        fps: Option<u32>,
        /// Pause rendering (0% GPU) when a fullscreen game/video covers the screen
        #[arg(long)]
        pause_fullscreen: Option<bool>,
        /// Pause rendering (0% GPU) when the screen is locked or asleep
        #[arg(long)]
        pause_locked: Option<bool>,
        /// Enable or disable 3D cursor depth parallax while pinned
        #[arg(long)]
        parallax: Option<bool>,
        /// 3D depth parallax strength multiplier (0.0 .. 2.5, default 1.0)
        #[arg(long)]
        parallax_strength: Option<f32>,
        /// WASD fly/walk speed multiplier in Interactive Mode (0.1 .. 5.0, default 1.0)
        #[arg(long)]
        wasd_speed: Option<f32>,
        /// Automatically sync pinned 3D position snapshot to OS wallpaper & lockscreen
        #[arg(long)]
        sync_wallpaper: Option<bool>,
        /// Scaffold ~/.config/wallrus/config.toml and ~/.config/wallrus/hud.css for ricing
        #[arg(long)]
        init: bool,
        /// Print active configuration paths and values
        #[arg(long)]
        show: bool,
    },
    /// Customize the Interactive Mode HUD position, theme, or ~/.config/wallrus/hud.css for ricing
    Hud {
        /// Position: bottom, top, bottom-left, bottom-right, top-left, top-right, bar (tmux-style), or hidden
        #[arg(short, long)]
        position: Option<String>,
        /// Built-in rice theme: default, catppuccin, tokyo-night, gruvbox, nord, rose-pine, kanagawa, transparent
        #[arg(short, long)]
        theme: Option<String>,
        /// Scaffold ~/.config/wallrus/hud.css so you or an agent can style every HUD element
        #[arg(long)]
        init_css: bool,
        /// Reload ~/.config/wallrus/hud.css & config.toml live in the running daemon
        #[arg(long)]
        reload: bool,
    },
    /// Capture a pure PNG frame directly from the WebGL canvas (privacy-safe: ignores open windows)
    Screenshot {
        /// Output PNG path
        #[arg(default_value = "/tmp/wallrus-preview.png")]
        output: PathBuf,
        #[arg(long)]
        json: bool,
    },
    /// Toggle Interactive Spotlight Mode (orbit, zoom, click, hotkeys; Esc pins & exits)
    Interact {
        /// Mode: toggle (default), on, or off
        #[arg(default_value = "toggle")]
        mode: String,
    },
    /// Show live daemon telemetry, FPS, power-saving state, GPU renderer, and errors
    Status {
        #[arg(long)]
        json: bool,
    },
    /// Print recent console logs and WebGL errors from the running scene
    Logs {
        #[arg(short = 'n', long, default_value_t = 40)]
        lines: usize,
        #[arg(long)]
        clear: bool,
    },
    /// Send a live JSON event to `ctx.onEvent` in the running wallpaper without reloading
    Send {
        /// Event name (e.g. 'preset', 'weather', 'surge')
        name: String,
        /// JSON payload (default: {})
        #[arg(default_value = "{}")]
        payload: String,
    },
    /// Force reload the active scene file
    Reload,
    /// Stop the background wallpaper daemon
    Stop,
    /// Validate a Three.js scene (.js, .html, or https:// URL) against Wallrus contract & anti-game guardrails
    Check {
        /// Local file path (.js / .html) or https:// URL
        scene: String,
        #[arg(long)]
        json: bool,
    },
    /// Scaffold a new Three.js wallpaper scene from the starter template
    Init {
        /// Output path for the new scene (.js)
        path: PathBuf,
    },
    /// Print the Agent Scene Contract & Three.js API documentation
    Schema,
    /// Check environment, compositor, autostart, daemon health, skill installation, and MCP config
    Doctor {
        #[arg(long)]
        json: bool,
    },
    /// Install the `wallrus` Agent Skill into ~/.agents/skills and ~/.claude/skills
    InstallSkill,
    /// Auto-detect desktop (Hyprland, Sway, GNOME) and bind the Interactive Mode shortcut
    Bind {
        /// Shortcut chord (Hyprland default: "CTRL ALT, I")
        #[arg(long)]
        key: Option<String>,
    },
    /// Alias for `wallrus bind` on Hyprland
    BindHyprland {
        #[arg(long, default_value = "CTRL ALT, I")]
        bind: String,
    },
    /// Start the Model Context Protocol (MCP) stdio server for AI coding agents
    Mcp,
    /// Run the wallpaper renderer daemon in the foreground (spawned automatically by `set`)
    Daemon {
        #[arg(long)]
        scene: Option<PathBuf>,
        #[arg(long)]
        restore: bool,
        #[arg(long)]
        monitor: Option<String>,
        #[arg(long, default_value = "background")]
        layer: String,
        #[arg(long)]
        fps: Option<u32>,
    },
}

fn main() {
    let cli = Cli::parse();

    let exit_code = match cli.command {
        Commands::Set {
            scene,
            monitor,
            layer,
            fps,
            wait_ms,
            json,
        } => {
            let resolved_path = match resolve_scene_target(&scene) {
                Ok(p) => p,
                Err(e) => {
                    eprintln!("✗ Error: {e}");
                    std::process::exit(1);
                }
            };
            if let Some(fps_val) = fps {
                let mut disk = load_persistent_state();
                disk.fps_limit = fps_val.clamp(5, 240);
                save_persistent_state(&disk);
                let _ = send_request(
                    &DaemonRequest::SetConfig {
                        fps_limit: Some(disk.fps_limit),
                        pause_when_fullscreen: None,
                        pause_when_locked: None,
                        parallax: None,
                        parallax_strength: None,
                        wasd_speed: None,
                        hud_position: None,
                        hud_theme: None,
                    },
                    Duration::from_secs(1),
                );
            }
            match ensure_daemon_and_set_scene(&resolved_path, monitor.as_deref(), &layer, wait_ms) {
                Ok(res) => {
                    print_scene_result(&res, json);
                    if res.ok { 0 } else { 1 }
                }
                Err(e) => {
                    eprintln!("✗ Error: {e}");
                    1
                }
            }
        }
        Commands::Random { online, json } => match pick_random_scene(online) {
            Ok(target) => match resolve_scene_target(&target) {
                Ok(path) => match ensure_daemon_and_set_scene(&path, None, "background", 2800) {
                    Ok(res) => {
                        print_scene_result(&res, json);
                        if res.ok { 0 } else { 1 }
                    }
                    Err(e) => {
                        eprintln!("✗ Error: {e}");
                        1
                    }
                },
                Err(e) => {
                    eprintln!("✗ Error: {e}");
                    1
                }
            },
            Err(e) => {
                eprintln!("✗ {e}");
                1
            }
        },
        Commands::List { json } => {
            let scenes = discover_local_scenes();
            if json {
                let list: Vec<String> = scenes.iter().map(|p| p.display().to_string()).collect();
                println!("{}", serde_json::to_string_pretty(&list).unwrap_or_default());
            } else if scenes.is_empty() {
                println!("No local scenes found yet. Try `wallrus init ./my_scene.js` or `wallrus random --online`.");
            } else {
                println!("Available local Three.js scenes ({}):", scenes.len());
                for p in scenes {
                    println!("  - {}", p.display());
                }
            }
            0
        }
        Commands::Restore => {
            let disk = load_persistent_state();
            if let Some(last) = disk.last_scene {
                let p = PathBuf::from(&last);
                match ensure_daemon_and_set_scene(
                    &p,
                    disk.monitor.as_deref(),
                    &disk.layer,
                    2500,
                ) {
                    Ok(res) => {
                        print_scene_result(&res, false);
                        if res.ok { 0 } else { 1 }
                    }
                    Err(e) => {
                        eprintln!("✗ Restore failed: {e}");
                        1
                    }
                }
            } else {
                eprintln!("✗ No saved scene in {}", state_file_path().display());
                1
            }
        }
        Commands::Enable => match install_autostart_service() {
            Ok(unit) => {
                println!("✓ Enabled autostart on login -> {unit}");
                0
            }
            Err(e) => {
                eprintln!("✗ Failed enabling autostart: {e}");
                1
            }
        },
        Commands::Disable => match remove_autostart_service() {
            Ok(()) => {
                println!("✓ Disabled wallrus autostart service");
                0
            }
            Err(e) => {
                eprintln!("✗ {e}");
                1
            }
        },
        Commands::Config {
            fps,
            pause_fullscreen,
            pause_locked,
            parallax,
            parallax_strength,
            wasd_speed,
            sync_wallpaper,
            init,
            show,
        } => {
            if init {
                ensure_default_ricing_files();
                println!("✓ Config ready -> {}", config_toml_path().display());
                println!("✓ HUD CSS ready -> {}", custom_hud_css_path().display());
            }
            let any_set = fps.is_some()
                || pause_fullscreen.is_some()
                || pause_locked.is_some()
                || parallax.is_some()
                || parallax_strength.is_some()
                || wasd_speed.is_some()
                || sync_wallpaper.is_some();
            let mut disk = load_persistent_state();
            if let Some(f) = fps {
                disk.fps_limit = f.clamp(5, 240);
            }
            if let Some(pfs) = pause_fullscreen {
                disk.pause_when_fullscreen = pfs;
            }
            if let Some(plk) = pause_locked {
                disk.pause_when_locked = plk;
            }
            if let Some(p) = parallax {
                disk.parallax = p;
            }
            if let Some(ps) = parallax_strength {
                disk.parallax_strength = ps.clamp(0.0, 2.5);
            }
            if let Some(ws) = wasd_speed {
                disk.wasd_speed = ws.clamp(0.1, 5.0);
            }
            if let Some(sw) = sync_wallpaper {
                disk.sync_system_wallpaper = sw;
            }
            if any_set {
                save_persistent_state(&disk);
                if is_daemon_running() {
                    let _ = send_request(
                        &DaemonRequest::SetConfig {
                            fps_limit: fps,
                            pause_when_fullscreen: pause_fullscreen,
                            pause_when_locked: pause_locked,
                            parallax,
                            parallax_strength,
                            wasd_speed,
                            hud_position: None,
                            hud_theme: None,
                        },
                        Duration::from_secs(2),
                    );
                }
                println!(
                    "✓ Saved {} (fps={}, parallax={} @ {:.0}%, wasd={:.1}x, pause_fullscreen={}, pause_locked={})",
                    config_toml_path().display(),
                    disk.fps_limit,
                    disk.parallax,
                    disk.parallax_strength * 100.0,
                    disk.wasd_speed,
                    disk.pause_when_fullscreen,
                    disk.pause_when_locked
                );
            } else if show || !init {
                println!("wallrus configuration ({})", config_toml_path().display());
                println!("  HUD CSS:          {}", custom_hud_css_path().display());
                println!(
                    "  HUD Position:     {} (themes: {})",
                    disk.hud_position,
                    VALID_HUD_THEMES.join(", ")
                );
                println!("  HUD Theme:        {}", disk.hud_theme);
                println!(
                    "  3D Parallax:      {} (strength: {:.0}%)",
                    disk.parallax,
                    disk.parallax_strength * 100.0
                );
                println!("  WASD Speed:       {:.2}x", disk.wasd_speed);
                println!(
                    "  FPS & Power:      cap={} FPS, pause_fullscreen={}, pause_locked={}",
                    disk.fps_limit, disk.pause_when_fullscreen, disk.pause_when_locked
                );
                println!(
                    "  Lock/Wallpaper:   sync={} ({})",
                    disk.sync_system_wallpaper,
                    backdrop::stable_wallpaper_path().display()
                );
            }
            0
        }
        Commands::Hud {
            position,
            theme,
            init_css,
            reload: _,
        } => {
            if init_css {
                let css_file = custom_hud_css_path();
                if let Some(parent) = css_file.parent() {
                    let _ = fs::create_dir_all(parent);
                }
                if let Err(e) = fs::write(&css_file, DEFAULT_HUD_CSS_TEMPLATE) {
                    eprintln!("✗ Failed writing {}: {e}", css_file.display());
                    std::process::exit(1);
                }
                println!("✓ Wrote customizable HUD stylesheet -> {}", css_file.display());
            }
            if let Some(ref pos) = position {
                if !VALID_HUD_POSITIONS.contains(&pos.to_ascii_lowercase().as_str()) {
                    eprintln!(
                        "✗ Invalid HUD position '{pos}'. Choose one of: {}",
                        VALID_HUD_POSITIONS.join(", ")
                    );
                    std::process::exit(1);
                }
            }
            if let Some(ref thm) = theme {
                if !VALID_HUD_THEMES.contains(&thm.to_ascii_lowercase().as_str()) {
                    eprintln!(
                        "✗ Invalid HUD theme '{thm}'. Choose one of: {}",
                        VALID_HUD_THEMES.join(", ")
                    );
                    std::process::exit(1);
                }
            }
            if position.is_some() || theme.is_some() {
                let mut disk = load_persistent_state();
                if let Some(ref pos) = position {
                    disk.hud_position = pos.to_ascii_lowercase();
                }
                if let Some(ref thm) = theme {
                    disk.hud_theme = thm.to_ascii_lowercase();
                }
                save_persistent_state(&disk);
            }
            if is_daemon_running() {
                match send_request(
                    &DaemonRequest::RefreshHud {
                        position: position.as_ref().map(|s| s.to_ascii_lowercase()),
                        theme: theme.as_ref().map(|s| s.to_ascii_lowercase()),
                    },
                    Duration::from_secs(2),
                ) {
                    Ok(DaemonResponse::Ack { message, .. }) => println!("✓ {message}"),
                    Ok(_) => {}
                    Err(e) => eprintln!("✗ {e}"),
                }
            } else if position.is_some() || theme.is_some() {
                println!("✓ Saved HUD config to {} (applies when daemon starts)", config_toml_path().display());
            }
            0
        }
        Commands::Screenshot { output, json } => {
            match send_request(
                &DaemonRequest::Screenshot {
                    path: output.display().to_string(),
                    wait_ms: 3500,
                },
                Duration::from_secs(5),
            ) {
                Ok(DaemonResponse::ScreenshotResult(res)) => {
                    if json {
                        println!("{}", serde_json::to_string_pretty(&res).unwrap_or_default());
                    } else if res.ok {
                        println!(
                            "✓ Captured {} ({}x{}, {} KB)",
                            res.path,
                            res.width,
                            res.height,
                            res.bytes / 1024
                        );
                    } else {
                        eprintln!("✗ Screenshot failed: {}", res.message);
                    }
                    if res.ok { 0 } else { 1 }
                }
                Ok(other) => {
                    eprintln!("✗ Unexpected response: {other:?}");
                    1
                }
                Err(e) => {
                    eprintln!("✗ {e}");
                    1
                }
            }
        }
        Commands::Interact { mode } => {
            let req_mode = match mode.to_ascii_lowercase().as_str() {
                "on" | "true" | "1" => InteractiveModeReq::On,
                "off" | "false" | "0" => InteractiveModeReq::Off,
                _ => InteractiveModeReq::Toggle,
            };
            match send_request(
                &DaemonRequest::SetInteractive { mode: req_mode },
                Duration::from_secs(2),
            ) {
                Ok(DaemonResponse::Interactive { interactive, layer }) => {
                    if interactive {
                        println!(
                            "✦ Interactive Spotlight Mode ON (layer: {layer}) — Drag to orbit, Scroll to zoom, Esc to pin & exit"
                        );
                    } else {
                        println!("✓ Pinned back to desktop wallpaper (layer: {layer})");
                    }
                    0
                }
                Ok(other) => {
                    println!("{other:?}");
                    0
                }
                Err(e) => {
                    eprintln!("✗ {e}");
                    1
                }
            }
        }
        Commands::Status { json } => {
            match send_request(&DaemonRequest::GetStatus, Duration::from_secs(2)) {
                Ok(DaemonResponse::Status(st)) => {
                    if json {
                        println!("{}", serde_json::to_string_pretty(&st).unwrap_or_default());
                    } else {
                        println!("wallrus daemon (pid {}, up {}s)", st.pid, st.uptime_secs);
                        println!(
                            "  Platform:    {} ({}x{} on {})",
                            st.platform, st.width, st.height, st.monitor
                        );
                        println!(
                            "  Layer:       {} (interactive: {})",
                            st.layer, st.interactive
                        );
                        println!(
                            "  Scene:       {}",
                            st.active_scene.as_deref().unwrap_or("<fallback>")
                        );
                        if let Some(t) = &st.scene_title {
                            println!("  Title:       {t}");
                        }
                        println!("  GPU:         {}", st.gpu_renderer);
                        if st.power_paused {
                            println!(
                                "  FPS:         0.0 (paused: {}, cap: {})",
                                st.power_pause_reason.as_deref().unwrap_or("power_save"),
                                st.fps_limit
                            );
                        } else {
                            println!("  FPS:         {:.1} (cap: {})", st.fps, st.fps_limit);
                        }
                        println!(
                            "  Parallax:    {} ({:.0}% depth) · WASD {:.1}x · HUD {} ({})",
                            if st.parallax { "on" } else { "off" },
                            st.parallax_strength * 100.0,
                            st.wasd_speed,
                            st.hud_position,
                            st.hud_theme
                        );
                        println!(
                            "  System:      CPU load {:.2}, RAM {:.1}%, Cursor ({:.0}, {:.0})",
                            st.system.cpu_load,
                            st.system.mem_percent,
                            st.system.cursor_x,
                            st.system.cursor_y
                        );
                        if !st.recent_errors.is_empty() {
                            println!("  Errors ({}):", st.recent_errors.len());
                            for err in &st.recent_errors {
                                println!("    - {err}");
                            }
                        }
                    }
                    0
                }
                Ok(other) => {
                    println!("{other:?}");
                    0
                }
                Err(e) => {
                    eprintln!("✗ {e}");
                    1
                }
            }
        }
        Commands::Logs { lines, clear } => {
            match send_request(
                &DaemonRequest::GetLogs { lines, clear },
                Duration::from_secs(2),
            ) {
                Ok(DaemonResponse::Logs { entries }) => {
                    if entries.is_empty() {
                        println!("(no logs)");
                    } else {
                        for entry in entries {
                            println!("[{}] {}", entry.level.to_uppercase(), entry.message);
                        }
                    }
                    0
                }
                Ok(other) => {
                    println!("{other:?}");
                    0
                }
                Err(e) => {
                    eprintln!("✗ {e}");
                    1
                }
            }
        }
        Commands::Send { name, payload } => {
            let val: serde_json::Value = match serde_json::from_str(&payload) {
                Ok(v) => v,
                Err(e) => {
                    eprintln!("✗ Invalid JSON payload: {e}");
                    std::process::exit(1);
                }
            };
            match send_request(
                &DaemonRequest::SendEvent { name, payload: val },
                Duration::from_secs(2),
            ) {
                Ok(DaemonResponse::Ack { message, .. }) => {
                    println!("✓ {message}");
                    0
                }
                Ok(other) => {
                    println!("{other:?}");
                    0
                }
                Err(e) => {
                    eprintln!("✗ {e}");
                    1
                }
            }
        }
        Commands::Reload => match send_request(
            &DaemonRequest::Reload { wait_ms: 2500 },
            Duration::from_secs(4),
        ) {
            Ok(DaemonResponse::SceneResult(res)) => {
                if res.ok {
                    println!("✓ Reloaded {}", res.active_scene.unwrap_or_default());
                    0
                } else {
                    eprintln!("✗ Reload failed:\n{}", res.errors.join("\n"));
                    1
                }
            }
            Ok(other) => {
                println!("{other:?}");
                0
            }
            Err(e) => {
                eprintln!("✗ {e}");
                1
            }
        },
        Commands::Stop => match send_request(&DaemonRequest::Stop, Duration::from_secs(2)) {
            Ok(_) => {
                #[cfg(target_os = "macos")]
                {
                    let uid = unsafe { libc::getuid() };
                    let _ = Command::new("launchctl")
                        .args(["bootout", &format!("gui/{uid}/dev.wallrus.runtime")])
                        .output();
                }
                println!("✓ wallrus daemon stopped");
                0
            }
            Err(e) => {
                eprintln!("✗ {e}");
                1
            }
        },
        Commands::Check { scene, json } => run_scene_check(&scene, json),
        Commands::Init { path } => {
            if let Some(parent) = path.parent() {
                if !parent.as_os_str().is_empty() {
                    let _ = fs::create_dir_all(parent);
                }
            }
            match fs::write(&path, STARTER_TEMPLATE_JS) {
                Ok(()) => {
                    println!("✓ Created starter Three.js scene at {}", path.display());
                    println!("  Run: wallrus set {}", path.display());
                    0
                }
                Err(e) => {
                    eprintln!("✗ Failed writing {}: {e}", path.display());
                    1
                }
            }
        }
        Commands::Schema => {
            print!("{AGENT_SCENE_CONTRACT_MD}");
            0
        }
        Commands::Doctor { json } => run_doctor(json),
        Commands::InstallSkill => install_agent_skills(),
        Commands::Bind { key } => bind_desktop_shortcut(key.as_deref()),
        Commands::BindHyprland { bind } => bind_hyprland_shortcut(&bind),
        Commands::Mcp => match mcp::run_mcp_stdio_server() {
            Ok(()) => 0,
            Err(e) => {
                eprintln!("✗ MCP server error: {e}");
                1
            }
        },
        Commands::Daemon {
            scene,
            restore,
            monitor,
            layer,
            fps,
        } => {
            if is_daemon_running() {
                // Cooperative autostart guard: exit cleanly if systemd / XDG / compositor already started daemon!
                return;
            }
            let disk = load_persistent_state();
            let initial_scene = if let Some(s) = scene {
                Some(fs::canonicalize(&s).unwrap_or(s))
            } else if restore {
                disk.last_scene.as_ref().map(PathBuf::from).filter(|p| p.exists())
            } else {
                None
            };
            let mon = monitor.or(disk.monitor);
            let fps_limit = fps.unwrap_or(disk.fps_limit);
            match run_daemon(DaemonRunConfig {
                initial_scene,
                monitor: mon,
                resting_layer: layer,
                fps_limit,
                pause_when_fullscreen: disk.pause_when_fullscreen,
                pause_when_locked: disk.pause_when_locked,
            }) {
                Ok(()) => 0,
                Err(e) => {
                    eprintln!("✗ Daemon error: {e}");
                    1
                }
            }
        }
    };

    if exit_code != 0 {
        std::process::exit(exit_code);
    }
}

fn print_scene_result(res: &SetSceneResponse, as_json: bool) {
    if as_json {
        println!("{}", serde_json::to_string_pretty(res).unwrap_or_default());
    } else if res.ok {
        println!(
            "✓ Wallpaper live: {}",
            res.active_scene.as_deref().unwrap_or("")
        );
        if let Some(title) = &res.scene_title {
            println!("  Title:    {title}");
        }
        println!("  GPU:      {}", res.gpu_renderer);
        if res.fps > 0.0 {
            println!("  FPS:      {:.1}", res.fps);
        }
        if !res.controls.is_empty() {
            let hints: Vec<String> = res
                .controls
                .iter()
                .map(|c| format!("[{}] {}", c.key, c.label))
                .collect();
            println!("  Controls: {}", hints.join("  "));
        }
        println!("  Verify:   run `wallrus screenshot /tmp/preview.png`");
        println!("  Interact: run `wallrus interact` (or press Ctrl+Alt+I)");
    } else {
        eprintln!("✗ Scene failed validation (desktop safely rolled back):");
        for err in &res.errors {
            eprintln!("  {err}");
        }
    }
}

/// Resolves either a local file path OR downloads an `http(s)://` URL to `~/.cache/wallrus/scenes/`.
pub fn resolve_scene_target(target: &str) -> Result<PathBuf, String> {
    if target.starts_with("http://") || target.starts_with("https://") {
        let dir = cache_dir().join("scenes");
        fs::create_dir_all(&dir)
            .map_err(|e| format!("failed creating cache dir {}: {e}", dir.display()))?;

        let raw_name = target
            .split('?')
            .next()
            .unwrap_or("remote_scene.js")
            .rsplit('/')
            .next()
            .unwrap_or("remote_scene.js");
        let safe_name: String = raw_name
            .chars()
            .filter(|c| c.is_ascii_alphanumeric() || *c == '_' || *c == '-' || *c == '.')
            .collect();
        let filename = if safe_name.ends_with(".js") || safe_name.ends_with(".html") {
            safe_name
        } else {
            format!("{safe_name}.js")
        };
        let dest = dir.join(filename);
        let out = Command::new("curl")
            .args([
                "-fsSL",
                "--max-time",
                "15",
                "--max-filesize",
                "1048576",
                "-o",
            ])
            .arg(&dest)
            .arg(target)
            .output()
            .map_err(|e| format!("failed running curl to fetch {target}: {e}"))?;
        if !out.status.success() {
            return Err(format!(
                "failed downloading {target}: {}",
                String::from_utf8_lossy(&out.stderr).trim()
            ));
        }
        // Remote HTML pages (e.g. threejs.org/examples/*.html) use relative import maps,
        // textures and scripts. Pin them to their origin with a <base href> so they resolve.
        if dest.extension().is_some_and(|e| e == "html") {
            if let Ok(html) = fs::read_to_string(&dest) {
                if !html.to_ascii_lowercase().contains("<base ") {
                    let base_url = target.split(['?', '#']).next().unwrap_or(target);
                    let base_url = &base_url[..base_url.rfind('/').map(|i| i + 1).unwrap_or(base_url.len())];
                    let tag = format!("<base href=\"{base_url}\">");
                    let patched = match html.to_ascii_lowercase().find("<head") {
                        Some(i) => {
                            let end = html[i..].find('>').map(|j| i + j + 1).unwrap_or(i);
                            format!("{}{tag}{}", &html[..end], &html[end..])
                        }
                        None => format!("{tag}{html}"),
                    };
                    let _ = fs::write(&dest, patched);
                }
            }
        }
        return Ok(dest);
    }
    Ok(PathBuf::from(target))
}

fn discover_local_scenes() -> Vec<PathBuf> {
    let mut found = Vec::new();
    let mut dirs = Vec::new();

    if let Ok(cwd) = std::env::current_dir() {
        dirs.push(cwd.join("library"));
        dirs.push(cwd.join("scenes"));
    }
    if let Ok(exe) = std::env::current_exe() {
        if let Some(repo_root) = exe.parent().and_then(|p| p.parent()).and_then(|p| p.parent()) {
            dirs.push(repo_root.join("library"));
            dirs.push(repo_root.join("scenes"));
        }
    }
    if let Ok(home) = std::env::var("HOME") {
        dirs.push(PathBuf::from(&home).join(".local/share/wallrus/scenes"));
    }

    for d in dirs {
        if let Ok(entries) = fs::read_dir(d) {
            for entry in entries.flatten() {
                let p = entry.path();
                if p.is_file() {
                    if let Some(ext) = p.extension().and_then(|e| e.to_str()) {
                        if ext.eq_ignore_ascii_case("js") || ext.eq_ignore_ascii_case("html") {
                            let canon = fs::canonicalize(&p).unwrap_or(p);
                            if !found.contains(&canon) {
                                found.push(canon);
                            }
                        }
                    }
                }
            }
        }
    }
    found.sort();
    found
}

fn pick_random_scene(online: bool) -> Result<String, String> {
    let current_active = load_persistent_state().last_scene;

    if online {
        let out = Command::new("curl")
            .args([
                "-fsSL",
                "--max-time",
                "10",
                "https://wallrus.pages.dev/scenes/catalog.json",
            ])
            .output()
            .map_err(|e| format!("failed fetching online catalog: {e}"))?;
        if out.status.success() {
            if let Ok(val) = serde_json::from_slice::<serde_json::Value>(&out.stdout) {
                let arr = val
                    .get("hosted")
                    .or_else(|| val.get("scenes"))
                    .and_then(|v| v.as_array())
                    .or_else(|| val.as_array());
                if let Some(items) = arr {
                    let urls: Vec<String> = items
                        .iter()
                        .filter_map(|item| {
                            item.get("url")
                                .and_then(|u| u.as_str())
                                .map(|u| {
                                    if u.starts_with("http") {
                                        u.to_string()
                                    } else {
                                        format!("https://wallrus.pages.dev{}", if u.starts_with('/') { u.to_string() } else { format!("/{u}") })
                                    }
                                })
                                .or_else(|| {
                                    item.get("slug")
                                        .and_then(|s| s.as_str())
                                        .map(|s| format!("https://wallrus.pages.dev/scenes/{s}.js"))
                                })
                        })
                        .collect();
                    if !urls.is_empty() {
                        let idx = pseudo_random_index(urls.len());
                        return Ok(urls[idx].clone());
                    }
                }
            }
        }
    }

    let mut local = discover_local_scenes();
    if local.len() > 1 {
        if let Some(ref cur) = current_active {
            local.retain(|p| p.display().to_string() != *cur);
        }
    }
    if local.is_empty() {
        return Err(
            "No local scenes found. Try `wallrus random --online` or `wallrus set <path.js>`."
                .to_string(),
        );
    }
    let idx = pseudo_random_index(local.len());
    Ok(local[idx].display().to_string())
}

fn pseudo_random_index(len: usize) -> usize {
    let nanos = SystemTime::now()
        .duration_since(UNIX_EPOCH)
        .map(|d| d.as_nanos() as usize)
        .unwrap_or(42);
    (nanos ^ (std::process::id() as usize * 2654435761)) % len.max(1)
}

fn bind_desktop_shortcut(custom_key: Option<&str>) -> i32 {
    #[cfg(target_os = "macos")]
    {
        let key = custom_key.unwrap_or("ctrl+opt+i");
        let mut disk = load_persistent_state();
        disk.shortcut = key.to_string();
        save_persistent_state(&disk);
        if is_daemon_running() {
            let _ = send_request(
                &DaemonRequest::RefreshHud {
                    position: None,
                    theme: None,
                },
                Duration::from_secs(2),
            );
        }
        println!(
            "✓ Bound global macOS shortcut [{key}] (⌃⌥I by default) -> Interactive Spotlight Mode"
        );
        println!(
            "  Saved to {} (no Accessibility prompt required; active immediately!)",
            config_toml_path().display()
        );
        return 0;
    }

    #[cfg(not(target_os = "macos"))]
    {
    if std::env::var("HYPRLAND_INSTANCE_SIGNATURE").is_ok() {
        return bind_hyprland_shortcut(custom_key.unwrap_or("CTRL ALT, I"));
    }
    if std::env::var("SWAYSOCK").is_ok() {
        let exe = std::env::current_exe().unwrap_or_else(|_| PathBuf::from("wallrus"));
        let key = custom_key.unwrap_or("Ctrl+Mod1+i");
        let cmd = format!("bindsym {key} exec {} interact", exe.display());
        match Command::new("swaymsg").arg(&cmd).output() {
            Ok(out) if out.status.success() => {
                println!("✓ Bound Sway shortcut [{key}] -> `{} interact`", exe.display());
                return 0;
            }
            Ok(out) => {
                eprintln!("✗ swaymsg error: {}", String::from_utf8_lossy(&out.stderr));
                return 1;
            }
            Err(e) => {
                eprintln!("✗ Failed invoking swaymsg: {e}");
                return 1;
            }
        }
    }
    let desktop = std::env::var("XDG_CURRENT_DESKTOP")
        .unwrap_or_default()
        .to_ascii_lowercase();
    if desktop.contains("gnome") {
        let exe = std::env::current_exe().unwrap_or_else(|_| PathBuf::from("wallrus"));
        let key = custom_key.unwrap_or("<Control><Alt>i");
        let path = "/org/gnome/settings-daemon/plugins/media-keys/custom-keybindings/wallrus/";
        let schema = "org.gnome.settings-daemon.plugins.media-keys.custom-keybinding";
        let target = format!("{schema}:{path}");
        let _ = Command::new("gsettings")
            .args(["set", &target, "name", "Wallrus Interactive Wallpaper"])
            .status();
        let _ = Command::new("gsettings")
            .args([
                "set",
                &target,
                "command",
                &format!("{} interact", exe.display()),
            ])
            .status();
        if Command::new("gsettings")
            .args(["set", &target, "binding", key])
            .status()
            .map(|s| s.success())
            .unwrap_or(false)
        {
            println!("✓ Configured GNOME shortcut [{key}] -> `{} interact`", exe.display());
            return 0;
        }
    }

    let exe = std::env::current_exe().unwrap_or_else(|_| PathBuf::from("wallrus"));
    println!(
        "Map your preferred global desktop shortcut to run:\n  {} interact",
        exe.display()
    );
    0
    }
}

fn run_scene_check(target: &str, as_json: bool) -> i32 {
    let path = match resolve_scene_target(target) {
        Ok(p) => p,
        Err(e) => {
            if as_json {
                println!("{}", json!({ "ok": false, "error": e }));
            } else {
                eprintln!("✗ Check failed: {e}");
            }
            return 1;
        }
    };
    let bytes = match fs::read(&path) {
        Ok(b) => b,
        Err(e) => {
            let msg = format!("cannot read {}: {e}", path.display());
            if as_json {
                println!("{}", json!({ "ok": false, "error": msg }));
            } else {
                eprintln!("✗ Check failed: {msg}");
            }
            return 1;
        }
    };
    if bytes.len() as u64 > daemon::MAX_SCENE_SOURCE_BYTES {
        let msg = format!(
            "scene exceeds {} KB wallpaper limit ({} KB)",
            daemon::MAX_SCENE_SOURCE_BYTES / 1024,
            bytes.len() / 1024
        );
        if as_json {
            println!("{}", json!({ "ok": false, "error": msg }));
        } else {
            eprintln!("✗ Check failed: {msg}");
        }
        return 1;
    }
    let Ok(text) = String::from_utf8(bytes) else {
        let msg = "scene file must be valid UTF-8 text";
        if as_json {
            println!("{}", json!({ "ok": false, "error": msg }));
        } else {
            eprintln!("✗ Check failed: {msg}");
        }
        return 1;
    };
    let is_html = daemon::is_html_scene(&path);
    let err_opt: Option<&str> = if text.contains("PointerLockControls") || text.contains("requestPointerLock") {
        Some("PointerLock / FPS game mouse-trapping is not allowed on desktop wallpapers.")
    } else if text.contains("navigator.getGamepads") {
        Some("Gamepad-driven games are not allowed on desktop wallpapers.")
    } else if text.contains("eval(") || text.contains("new Function(") {
        Some("Dynamic code evaluation (eval / new Function) is not allowed.")
    } else if !is_html && !text.contains("export") && !(text.contains("import") && text.contains("three")) {
        Some("The .js file must be a Three.js ES module exporting setup(ctx) or importing 'three'.")
    } else if is_html && !text.to_ascii_lowercase().contains("<script") {
        Some("The .html file must contain a <script>.")
    } else {
        None
    };

    if let Some(err) = err_opt {
        if as_json {
            println!("{}", json!({ "ok": false, "path": path.display().to_string(), "error": err }));
        } else {
            eprintln!("✗ Check failed ({}): {err}", path.display());
        }
        return 1;
    }

    if as_json {
        println!(
            "{}",
            json!({
                "ok": true,
                "path": path.display().to_string(),
                "kind": if is_html { "html" } else { "js" },
                "bytes": text.len(),
            })
        );
    } else {
        println!(
            "✓ Scene passed Wallrus contract & guardrail checks: {} ({:.1} KB)",
            path.display(),
            (text.len() as f64) / 1024.0
        );
    }
    0
}

/// Writes `<hypr>/wallrus.conf` with the bind and sources it from hyprland.conf once.
#[allow(dead_code)]
fn persist_hyprland_bind(rule: &str) -> std::io::Result<PathBuf> {
    let base = std::env::var_os("XDG_CONFIG_HOME")
        .map(PathBuf::from)
        .or_else(|| std::env::var_os("HOME").map(|h| PathBuf::from(h).join(".config")))
        .ok_or_else(|| std::io::Error::other("no HOME"))?;
    let hypr = base.join("hypr");
    let main_conf = hypr.join("hyprland.conf");
    if !main_conf.exists() {
        return Err(std::io::Error::other(format!("{} not found", main_conf.display())));
    }
    let ours = hypr.join("wallrus.conf");
    std::fs::write(
        &ours,
        format!("# Managed by `wallrus bind` — Interactive Mode shortcut\nbind = {rule}\n"),
    )?;
    let src_line = format!("source = {}", ours.display());
    let text = std::fs::read_to_string(&main_conf)?;
    if !text.lines().any(|l| l.trim() == src_line) {
        let mut f = std::fs::OpenOptions::new().append(true).open(&main_conf)?;
        use std::io::Write;
        let sep = if text.ends_with('\n') { "" } else { "\n" };
        writeln!(f, "{sep}\n# wallrus wallpaper engine\n{src_line}")?;
    }
    Ok(ours)
}

#[allow(dead_code)]
fn bind_hyprland_shortcut(bind: &str) -> i32 {
    for _ in 0..8 {
        let _ = Command::new("hyprctl")
            .args(["keyword", "unbind", bind])
            .output();
    }
    let exe = config::preferred_wallrus_exe().unwrap_or_else(|_| PathBuf::from("wallrus"));
    let rule = format!("{bind}, exec, {} interact", exe.display());
    match Command::new("hyprctl")
        .args(["keyword", "bind", &rule])
        .output()
    {
        Ok(out) if out.status.success() => {
            println!(
                "✓ Bound Hyprland shortcut [{bind}] -> `{} interact`",
                exe.display()
            );
            #[cfg(target_os = "linux")]
            match config::update_hyprland_wallrus_conf(Some(&rule), None) {
                Ok(Some(p)) => println!("✓ Persisted in {} (survives reloads & logins)", p.display()),
                Ok(None) => {}
                Err(e) => eprintln!("! Live bind only, could not persist to hyprland.conf: {e}"),
            }
            0
        }
        Ok(out) => {
            eprintln!(
                "✗ hyprctl returned error: {}",
                String::from_utf8_lossy(&out.stderr)
            );
            1
        }
        Err(e) => {
            eprintln!("✗ Failed invoking hyprctl: {e}");
            1
        }
    }
}

fn run_doctor(as_json: bool) -> i32 {
    let exe = std::env::current_exe()
        .map(|p| p.display().to_string())
        .unwrap_or_else(|_| "wallrus".to_string());
    let os = std::env::consts::OS;
    let session_type = std::env::var("XDG_SESSION_TYPE").unwrap_or_default();
    let desktop = std::env::var("XDG_CURRENT_DESKTOP").unwrap_or_default();
    let wayland_display = std::env::var("WAYLAND_DISPLAY").ok();
    let hyprland = std::env::var("HYPRLAND_INSTANCE_SIGNATURE").is_ok();
    let sway = std::env::var("SWAYSOCK").is_ok();
    let running = is_daemon_running();
    let autostart = autostart_unit_path().exists();
    let disk = load_persistent_state();
    let home = std::env::var("HOME").unwrap_or_else(|_| "/tmp".to_string());
    let agents_skill = PathBuf::from(&home).join(".agents/skills/wallrus/SKILL.md");
    let claude_skill = PathBuf::from(&home).join(".claude/skills/wallrus/SKILL.md");

    let report = json!({
        "version": env!("CARGO_PKG_VERSION"),
        "binary": exe,
        "os": os,
        "session_type": session_type,
        "desktop": desktop,
        "wayland_display": wayland_display,
        "hyprland_detected": hyprland,
        "sway_detected": sway,
        "daemon_running": running,
        "autostart_enabled": autostart,
        "state_file": state_file_path().display().to_string(),
        "saved_cameras_count": disk.saved_cameras.len(),
        "fps_limit": disk.fps_limit,
        "pause_when_fullscreen": disk.pause_when_fullscreen,
        "pause_when_locked": disk.pause_when_locked,
        "socket_path": socket_path().display().to_string(),
        "skills_installed": {
            "agents": agents_skill.exists(),
            "claude": claude_skill.exists(),
        },
        "mcp_config": {
            "mcpServers": {
                "wallrus": {
                    "command": exe,
                    "args": ["mcp"]
                }
            }
        }
    });

    if as_json {
        println!("{}", serde_json::to_string_pretty(&report).unwrap_or_default());
    } else {
        println!(
            "wallrus v{} — Production Environment Check",
            env!("CARGO_PKG_VERSION")
        );
        println!("  Binary:     {exe}");
        if cfg!(target_os = "macos") {
            println!("  OS/Session: macos / Aqua Quartz Compositor (CoreGraphics Desktop Window + Metal)");
            println!("  Shortcut:   [{}] (Carbon global hotkey, zero TCC prompt)", disk.shortcut);
        } else {
            println!("  OS/Session: {os} / {session_type} ({desktop})");
            println!(
                "  Wayland:    {} (Hyprland: {}, Sway: {})",
                wayland_display.as_deref().unwrap_or("none"),
                if hyprland { "yes" } else { "no" },
                if sway { "yes" } else { "no" }
            );
        }
        println!(
            "  Daemon:     {}",
            if running {
                "running"
            } else {
                "stopped (auto-starts on `wallrus set`)"
            }
        );
        println!(
            "  Autostart:  {} (`wallrus enable` / `wallrus disable`)",
            if autostart { "enabled" } else { "disabled" }
        );
        println!(
            "  Power/FPS:  cap={} FPS, pause_fullscreen={}, pause_locked={}",
            disk.fps_limit, disk.pause_when_fullscreen, disk.pause_when_locked
        );
        println!(
            "  Skill:      ~/.agents={}  ~/.claude={}",
            agents_skill.exists(),
            claude_skill.exists()
        );
        println!("  MCP Server: `{exe} mcp`");
    }
    0
}

fn install_agent_skills() -> i32 {
    let Ok(home) = std::env::var("HOME") else {
        eprintln!("✗ HOME environment variable not set");
        return 1;
    };
    let roots = [
        PathBuf::from(&home).join(".agents/skills/wallrus"),
        PathBuf::from(&home).join(".claude/skills/wallrus"),
    ];
    let pack_files: &[(&str, &str, bool)] = &[
        ("SKILL.md", EMBEDDED_SKILL_MD, false),
        ("templates/starter_scene.js", EMBEDDED_SKILL_STARTER_JS, false),
        ("references/scene-recipes.md", EMBEDDED_SKILL_RECIPES_MD, false),
        ("scripts/verify-scene.sh", EMBEDDED_SKILL_VERIFY_SH, true),
        ("tools/mcp.json", EMBEDDED_SKILL_MCP_JSON, false),
    ];

    for root in &roots {
        for (rel, content, executable) in pack_files {
            let target = root.join(rel);
            if let Some(parent) = target.parent() {
                if let Err(e) = fs::create_dir_all(parent) {
                    eprintln!("✗ Failed creating {}: {e}", parent.display());
                    return 1;
                }
            }
            if let Err(e) = fs::write(&target, content) {
                eprintln!("✗ Failed writing {}: {e}", target.display());
                return 1;
            }
            #[cfg(unix)]
            if *executable {
                use std::os::unix::fs::PermissionsExt;
                let _ = fs::set_permissions(&target, fs::Permissions::from_mode(0o755));
            }
        }
        println!(
            "✓ Installed Wallrus Agent Skills & Tools Pack -> {}/ (SKILL.md, templates/, references/, scripts/, tools/)",
            root.display()
        );
        if let Some(skills_dir) = root.parent() {
            let target = skills_dir.join("wallrusify/SKILL.md");
            if let Err(e) = fs::create_dir_all(skills_dir.join("wallrusify"))
                .and_then(|_| fs::write(&target, EMBEDDED_WALLRUSIFY_MD))
            {
                eprintln!("✗ Failed writing {}: {e}", target.display());
                return 1;
            }
            println!("✓ Installed wallrusify skill -> {}", target.display());
        }
    }
    0
}

pub fn ensure_daemon_and_set_scene(
    scene: &Path,
    monitor: Option<&str>,
    layer: &str,
    wait_ms: u64,
) -> Result<SetSceneResponse, String> {
    if !scene.exists() {
        return Err(format!("Scene file not found: {}", scene.display()));
    }
    let canonical = fs::canonicalize(scene)
        .map_err(|e| format!("Failed resolving {}: {e}", scene.display()))?;

    {
        let mut disk = load_persistent_state();
        disk.layer = layer.to_string();
        if let Some(m) = monitor {
            disk.monitor = Some(m.to_string());
        }
        save_persistent_state(&disk);
    }

    if !is_daemon_running() {
        spawn_detached_daemon(monitor, layer)?;
        let deadline = Instant::now() + Duration::from_secs(5);
        while !is_daemon_running() {
            if Instant::now() >= deadline {
                return Err(
                    "Timed out waiting for wallrus daemon to initialize Wayland/WebGL window"
                        .to_string(),
                );
            }
            thread::sleep(Duration::from_millis(40));
        }
    }

    let timeout = Duration::from_millis(wait_ms.clamp(500, 10_000) + 3500);
    match send_request(
        &DaemonRequest::SetScene {
            path: canonical.display().to_string(),
            wait_ms,
        },
        timeout,
    )? {
        DaemonResponse::SceneResult(res) => Ok(res),
        DaemonResponse::Error { message } => Err(message),
        other => Err(format!("Unexpected daemon response: {other:?}")),
    }
}

fn spawn_detached_daemon(monitor: Option<&str>, layer: &str) -> Result<(), String> {
    let exe =
        std::env::current_exe().map_err(|e| format!("cannot locate wallrus binary: {e}"))?;
    let log_path = std::env::var("XDG_RUNTIME_DIR")
        .map(PathBuf::from)
        .unwrap_or_else(|_| PathBuf::from("/tmp"))
        .join("wallrus-daemon.log");

    // On macOS, launch via `launchctl` inside `gui/<uid>` so `wallrus set` works identically
    // whether run from Terminal.app, Spotlight, an AI agent, or remotely over SSH!
    #[cfg(target_os = "macos")]
    {
        if let Ok(home) = std::env::var("HOME") {
            let uid = unsafe { libc::getuid() };
            let agents_dir = PathBuf::from(&home).join("Library/LaunchAgents");
            let _ = fs::create_dir_all(&agents_dir);
            let plist_path = agents_dir.join("dev.wallrus.runtime.plist");
            let mut args_xml = format!(
                "    <string>{}</string>\n    <string>daemon</string>\n    <string>--layer</string>\n    <string>{}</string>\n",
                exe.display(),
                layer
            );
            if let Some(m) = monitor {
                args_xml.push_str(&format!(
                    "    <string>--monitor</string>\n    <string>{m}</string>\n"
                ));
            }
            let plist = format!(
                r#"<?xml version="1.0" encoding="UTF-8"?>
<!DOCTYPE plist PUBLIC "-//Apple//DTD PLIST 1.0//EN" "http://www.apple.com/DTDs/PropertyList-1.0.dtd">
<plist version="1.0">
<dict>
  <key>Label</key>
  <string>dev.wallrus.runtime</string>
  <key>ProgramArguments</key>
  <array>
{args_xml}  </array>
  <key>RunAtLoad</key>
  <true/>
  <key>KeepAlive</key>
  <false/>
  <key>StandardOutPath</key>
  <string>{}</string>
  <key>StandardErrorPath</key>
  <string>{}</string>
</dict>
</plist>
"#,
                log_path.display(),
                log_path.display()
            );
            if fs::write(&plist_path, plist).is_ok() {
                let domain = format!("gui/{uid}");
                let service = format!("gui/{uid}/dev.wallrus.runtime");
                let _ = Command::new("launchctl").args(["bootout", &service]).output();
                if let Ok(out) = Command::new("launchctl")
                    .args(["bootstrap", &domain, &plist_path.display().to_string()])
                    .output()
                {
                    if out.status.success() {
                        let _ = Command::new("launchctl")
                            .args(["kickstart", "-p", &service])
                            .output();
                        return Ok(());
                    }
                }
            }
        }
    }

    let log_file = fs::File::create(&log_path)
        .map_err(|e| format!("failed opening daemon log {}: {e}", log_path.display()))?;
    let err_file = log_file
        .try_clone()
        .map_err(|e| format!("failed cloning daemon log fd: {e}"))?;

    let mut cmd = Command::new(exe);
    cmd.arg("daemon").arg("--layer").arg(layer);
    if let Some(m) = monitor {
        cmd.arg("--monitor").arg(m);
    }
    cmd.stdin(Stdio::null())
        .stdout(Stdio::from(log_file))
        .stderr(Stdio::from(err_file));

    unsafe {
        use std::os::unix::process::CommandExt;
        cmd.pre_exec(|| {
            libc::setsid();
            Ok(())
        });
    }

    cmd.spawn()
        .map_err(|e| format!("failed spawning background daemon: {e}"))?;
    Ok(())
}
