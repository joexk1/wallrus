use crate::daemon::{
    create_action_channel, handle_webview_ipc, spawn_file_hot_reloader, spawn_ipc_server,
    SharedDaemonState, UiAction,
};
use crate::http_host::{start_local_asset_server, SceneSourceState};
use crate::ipc::{socket_path, InteractiveModeReq};
use crate::platform::layer_shell::{self, KeyboardMode, Layer};
use crate::platform::DaemonRunConfig;
use crate::power::PowerMonitor;
use crate::system_metrics::SystemCollector;
use gtk::gdk;
use gtk::glib;
use gtk::prelude::*;
use std::fs;
use std::process::Command;
use std::sync::{Arc, Mutex, RwLock};
use std::time::{Duration, SystemTime, UNIX_EPOCH};
use wry::{WebViewBuilder, WebViewBuilderExtUnix};

pub fn run_linux_daemon(cfg: DaemonRunConfig) -> Result<(), String> {
    // GNOME Wayland famously lacks `zwlr_layer_shell_v1` and ignores desktop window hints on native
    // Wayland windows, whereas XWayland (`GDK_BACKEND=x11`) honors `_NET_WM_WINDOW_TYPE_DESKTOP`!
    if std::env::var("WAYLAND_DISPLAY").is_ok()
        && std::env::var("GDK_BACKEND").is_err()
        && std::env::var("DISPLAY").is_ok()
    {
        let desktop = std::env::var("XDG_CURRENT_DESKTOP")
            .unwrap_or_default()
            .to_ascii_lowercase();
        if desktop.contains("gnome") || desktop.contains("ubuntu") || desktop.contains("budgie") {
            std::env::set_var("GDK_BACKEND", "x11");
        }
    }

    // Retry GTK display connection briefly on early boot (`exec-once` / `systemd` session startup)
    let mut init_err = None;
    for attempt in 0..25 {
        match gtk::init() {
            Ok(()) => {
                init_err = None;
                break;
            }
            Err(e) => {
                init_err = Some(e.to_string());
                if attempt < 24 {
                    std::thread::sleep(Duration::from_millis(200));
                }
            }
        }
    }
    if let Some(e) = init_err {
        return Err(format!("Failed to initialize GTK: {e}"));
    }

    let use_layer_shell = layer_shell::is_supported();
    let platform_label = if use_layer_shell {
        "linux-wayland-layer-shell"
    } else if std::env::var("WAYLAND_DISPLAY").is_ok() {
        "linux-xwayland-desktop"
    } else {
        "linux-x11-desktop"
    };

    let resting_enum = match cfg.resting_layer.to_ascii_lowercase().as_str() {
        "bottom" => Layer::Bottom,
        _ => Layer::Background,
    };
    let resting_label = match resting_enum {
        Layer::Bottom => "bottom",
        _ => "background",
    };

    let display = gdk::Display::default().ok_or("No GDK display available")?;
    let (selected_monitor, mon_name, mon_x, mon_y, mon_w, mon_h) =
        select_monitor(&display, cfg.monitor.as_deref());

    let (ui_tx, ui_rx) = create_action_channel();
    let scene_source = Arc::new(RwLock::new(SceneSourceState {
        active_path: cfg.initial_scene.clone(),
        staging_path: None,
        backdrop_tx: Some(ui_tx.clone()),
        ..Default::default()
    }));
    let http_port = start_local_asset_server(Arc::clone(&scene_source))?;

    let state = Arc::new(Mutex::new(SharedDaemonState::new(
        platform_label,
        &mon_name,
        resting_label,
        cfg.initial_scene.clone(),
        cfg.fps_limit,
        cfg.pause_when_fullscreen,
        cfg.pause_when_locked,
    )));
    {
        let mut st = state.lock().unwrap();
        st.width = mon_w;
        st.height = mon_h;
    }

    spawn_ipc_server(Arc::clone(&state), Arc::clone(&scene_source), ui_tx.clone())?;
    spawn_file_hot_reloader(Arc::clone(&state), Arc::clone(&scene_source), ui_tx.clone());
    let backdrop_worker = crate::backdrop::BackdropWorker::spawn();

    let window = gtk::Window::new(gtk::WindowType::Toplevel);
    window.set_title("wallrus");
    window.set_decorated(false);
    window.set_app_paintable(true);
    window.set_default_size(mon_w, mon_h);

    if use_layer_shell {
        layer_shell::init_for_window(&window);
        layer_shell::set_namespace(&window, "wallrus");
        if let Some(ref mon) = selected_monitor {
            layer_shell::set_monitor(&window, mon);
        }
        layer_shell::set_layer(&window, resting_enum);
        layer_shell::anchor_all_edges(&window);
        layer_shell::set_exclusive_zone(&window, -1);
        layer_shell::set_keyboard_mode(&window, KeyboardMode::None);
    } else {
        window.set_type_hint(gdk::WindowTypeHint::Desktop);
        window.set_skip_taskbar_hint(true);
        window.set_skip_pager_hint(true);
        window.stick();
        window.set_keep_below(true);
        window.set_accept_focus(false);
        window.move_(mon_x, mon_y);
        window.resize(mon_w, mon_h);
    }

    // GTK Window key listener: guarantees Escape, WASD movement, and 1-9 / Space / R / P work immediately upon Ctrl+Alt+I!
    window.add_events(gdk::EventMask::KEY_PRESS_MASK | gdk::EventMask::KEY_RELEASE_MASK);
    {
        let ui_tx_keys = ui_tx.clone();
        let state_keys = Arc::clone(&state);
        window.connect_key_press_event(move |_win, ev| {
            let is_inter = state_keys.lock().unwrap().interactive;
            if !is_inter {
                return glib::Propagation::Proceed;
            }
            let kv = ev.keyval();
            if kv == gdk::keys::constants::Escape {
                let _ = ui_tx_keys.send(UiAction::SetInteractive(InteractiveModeReq::Off));
                return glib::Propagation::Stop;
            }
            if let Some(move_key) = classify_movement_key(kv) {
                let _ = ui_tx_keys.send(UiAction::KeyState {
                    key: move_key.to_string(),
                    down: true,
                });
                return glib::Propagation::Proceed;
            }
            if kv == gdk::keys::constants::space {
                let _ = ui_tx_keys.send(UiAction::ForwardKey(" ".to_string()));
            } else if let Some(ch) = kv.to_unicode() {
                if ch.is_ascii_alphanumeric() {
                    let _ = ui_tx_keys.send(UiAction::ForwardKey(ch.to_string()));
                }
            }
            glib::Propagation::Proceed
        });
    }
    {
        let ui_tx_rel = ui_tx.clone();
        window.connect_key_release_event(move |_win, ev| {
            if let Some(move_key) = classify_movement_key(ev.keyval()) {
                let _ = ui_tx_rel.send(UiAction::KeyState {
                    key: move_key.to_string(),
                    down: false,
                });
            }
            glib::Propagation::Proceed
        });
    }

    let vbox = gtk::Box::new(gtk::Orientation::Vertical, 0);
    window.add(&vbox);

    let url = format!("http://127.0.0.1:{http_port}/");
    let ipc_state = Arc::clone(&state);
    let ipc_src = Arc::clone(&scene_source);
    let ipc_ui_tx = ui_tx.clone();

    let webview = WebViewBuilder::new()
        .with_url(&url)
        .with_background_color((6, 9, 19, 255))
        .with_ipc_handler(move |req| {
            handle_webview_ipc(req.body(), &ipc_state, &ipc_src, &ipc_ui_tx);
        })
        .build_gtk(&vbox)
        .map_err(|e| format!("Failed building WebKit2GTK WebView: {e}"))?;

    window.show_all();
    // Pinned wallpaper must never eat clicks: empty input region = fully click-through.
    set_click_through(&window, true);

    let mut collector = SystemCollector::new();
    let mut power_mon = PowerMonitor::new(
        cfg.fps_limit,
        cfg.pause_when_fullscreen,
        cfg.pause_when_locked,
    );
    let mut tick_counter: u64 = 0;

    let loop_state = Arc::clone(&state);
    let loop_win = window.clone();
    let loop_display = display.clone();

    glib::timeout_add_local(Duration::from_millis(33), move || {
        tick_counter += 1;

        while let Ok(action) = ui_rx.try_recv() {
            match action {
                UiAction::LoadScene {
                    request_id,
                    is_html,
                    saved_pose,
                    filename,
                } => {
                    let version = SystemTime::now()
                        .duration_since(UNIX_EPOCH)
                        .map(|d| d.as_millis())
                        .unwrap_or(1);
                    let pose_json = serde_json::to_string(&saved_pose).unwrap_or("null".into());
                    let filename_json = serde_json::to_string(&filename).unwrap_or("null".into());
                    let html_lit = if is_html { "true" } else { "false" };
                    let js = format!(
                        "window.__wallrusBridge && window.__wallrusBridge.loadScene({version}, {request_id}, {html_lit}, {pose_json}, {filename_json});"
                    );
                    let _ = webview.evaluate_script(&js);
                }
                UiAction::UpdateConfig {
                    fps_limit,
                    pause_when_fullscreen,
                    pause_when_locked,
                } => {
                    power_mon.base_fps = fps_limit;
                    power_mon.pause_when_fullscreen = pause_when_fullscreen;
                    power_mon.pause_when_locked = pause_when_locked;
                    let is_inter = loop_state.lock().unwrap().interactive;
                    let pstate = power_mon.evaluate(is_inter);
                    let js = format!(
                        "window.__wallrusBridge && window.__wallrusBridge.setPowerPolicy({}, {});",
                        if pstate.paused { "true" } else { "false" },
                        pstate.suggested_fps
                    );
                    let _ = webview.evaluate_script(&js);
                }
                UiAction::RefreshHud { position, theme } => {
                    if let (Ok(pos_json), Ok(thm_json)) =
                        (serde_json::to_string(&position), serde_json::to_string(&theme))
                    {
                        let js = format!(
                            "window.__wallrusBridge && window.__wallrusBridge.refreshHud({pos_json}, {thm_json});"
                        );
                        let _ = webview.evaluate_script(&js);
                    }
                }
                UiAction::SetInteractive(mode_req) => {
                    let next_active = {
                        let st = loop_state.lock().unwrap();
                        match mode_req {
                            InteractiveModeReq::Toggle => !st.interactive,
                            InteractiveModeReq::On => true,
                            InteractiveModeReq::Off => false,
                        }
                    };

                    if use_layer_shell {
                        if next_active {
                            layer_shell::set_layer(&loop_win, Layer::Overlay);
                            layer_shell::set_keyboard_mode(&loop_win, KeyboardMode::Exclusive);
                            set_click_through(&loop_win, false);
                            loop_win.queue_draw();
                            layer_shell::force_commit(&loop_win);
                            for child in vbox.children() {
                                child.set_can_focus(true);
                                child.grab_focus();
                            }
                        } else {
                            layer_shell::set_keyboard_mode(&loop_win, KeyboardMode::None);
                            set_click_through(&loop_win, true);
                            layer_shell::set_layer(&loop_win, resting_enum);
                            loop_win.queue_draw();
                            layer_shell::force_commit(&loop_win);
                        }
                    } else if next_active {
                        loop_win.set_keep_below(false);
                        loop_win.set_keep_above(true);
                        loop_win.set_accept_focus(true);
                        set_click_through(&loop_win, false);
                        loop_win.present();
                    } else {
                        set_click_through(&loop_win, true);
                        loop_win.set_keep_above(false);
                        loop_win.set_keep_below(true);
                        loop_win.set_accept_focus(false);
                    }

                    {
                        let mut st = loop_state.lock().unwrap();
                        st.interactive = next_active;
                        st.current_layer = if next_active {
                            "overlay".to_string()
                        } else {
                            resting_label.to_string()
                        };
                    }

                    let js = format!(
                        "window.__wallrusBridge && window.__wallrusBridge.setInteractive({});",
                        if next_active { "true" } else { "false" }
                    );
                    let _ = webview.evaluate_script(&js);
                }
                UiAction::ForwardKey(key_str) => {
                    if let Ok(k_json) = serde_json::to_string(&key_str) {
                        let js = format!(
                            "window.__wallrusBridge && window.__wallrusBridge.triggerKey({k_json});"
                        );
                        let _ = webview.evaluate_script(&js);
                    }
                }
                UiAction::RelayKey { .. } => {}
                UiAction::KeyState { key, down } => {
                    if let Ok(k_json) = serde_json::to_string(&key) {
                        let down_lit = if down { "true" } else { "false" };
                        let js = format!(
                            "window.__wallrusBridge && window.__wallrusBridge.setKeyState({k_json}, {down_lit});"
                        );
                        let _ = webview.evaluate_script(&js);
                    }
                }
                UiAction::DispatchEvent { name, payload } => {
                    if let (Ok(name_json), Ok(payload_json)) =
                        (serde_json::to_string(&name), serde_json::to_string(&payload))
                    {
                        let js = format!(
                            "window.__wallrusBridge && window.__wallrusBridge.dispatchEvent({name_json}, {payload_json});"
                        );
                        let _ = webview.evaluate_script(&js);
                    }
                }
                UiAction::CaptureScreenshot { request_id } => {
                    let js = format!(
                        "window.__wallrusBridge && window.__wallrusBridge.captureScreenshot({request_id});"
                    );
                    let _ = webview.evaluate_script(&js);
                }
                UiAction::SyncDesktopBackdrop { revision, jpeg } => {
                    backdrop_worker.submit(revision, jpeg);
                }
                UiAction::SyncCameraPose(_) => {}
                UiAction::Shutdown => {
                    let _ = fs::remove_file(socket_path());
                    gtk::main_quit();
                    return glib::ControlFlow::Break;
                }
            }
        }

        // GDK Seat Pointer fallback for X11 / XWayland / non-Hyprland desktops
        if !collector.has_native_socket() {
            if let Some(seat) = loop_display.default_seat() {
                if let Some(ptr) = seat.pointer() {
                    let (_, px, py) = ptr.position();
                    if px != 0 || py != 0 {
                        collector.set_fallback_cursor((px - mon_x) as f32, (py - mon_y) as f32);
                    }
                }
            }
        }

        if tick_counter.is_multiple_of(30) {
            let snap = collector.sample_all();
            let is_inter = loop_state.lock().unwrap().interactive;
            let pstate = power_mon.evaluate(is_inter);
            {
                let mut st = loop_state.lock().unwrap();
                st.system = snap.clone();
                st.power_paused = pstate.paused;
                st.power_pause_reason = pstate.reason.clone();
            }
            if let Ok(sys_json) = serde_json::to_string(&snap) {
                let js = format!(
                    "window.__wallrusBridge && (window.__wallrusBridge.setPowerPolicy({}, {}), window.__wallrusBridge.updateSystem({sys_json}, {}, {}));",
                    if pstate.paused { "true" } else { "false" },
                    pstate.suggested_fps,
                    snap.cursor_x - (mon_x as f32),
                    snap.cursor_y - (mon_y as f32)
                );
                let _ = webview.evaluate_script(&js);
            }
        } else {
            let (is_inter, paused) = {
                let st = loop_state.lock().unwrap();
                (st.interactive, st.power_paused)
            };
            if !is_inter && !paused {
                let (cx, cy) = collector.sample_cursor();
                let js = format!(
                    "window.__wallrusBridge && window.__wallrusBridge.updateSystem({{}}, {}, {});",
                    cx - (mon_x as f32),
                    cy - (mon_y as f32)
                );
                let _ = webview.evaluate_script(&js);
            }
        }

        glib::ControlFlow::Continue
    });

    gtk::main();
    let _ = fs::remove_file(socket_path());
    Ok(())
}

/// Resolves monitor by Wayland connector name (`HDMI-A-1`, `DP-1`), model name, or numeric index (`0`, `1`).
fn select_monitor(
    display: &gdk::Display,
    requested: Option<&str>,
) -> (Option<gdk::Monitor>, String, i32, i32, i32, i32) {
    let count = display.n_monitors();

    if let Some(req_name) = requested {
        // 1. Numeric monitor index (e.g., "0", "1")
        if let Ok(idx) = req_name.parse::<i32>() {
            if let Some(m) = display.monitor(idx) {
                let g = m.geometry();
                return (
                    Some(m),
                    format!("monitor-{idx}"),
                    g.x(),
                    g.y(),
                    g.width(),
                    g.height(),
                );
            }
        }

        // 2. Match Wayland output connector name (e.g. "HDMI-A-1") via compositor geometry lookup
        if let Some((ox, oy)) = resolve_connector_origin(req_name) {
            for i in 0..count {
                if let Some(m) = display.monitor(i) {
                    let g = m.geometry();
                    if g.x() == ox && g.y() == oy {
                        return (
                            Some(m),
                            req_name.to_string(),
                            g.x(),
                            g.y(),
                            g.width(),
                            g.height(),
                        );
                    }
                }
            }
        }

        // 3. Match by GDK model string
        for i in 0..count {
            if let Some(m) = display.monitor(i) {
                let model = m.model().map(|s| s.to_string()).unwrap_or_default();
                let g = m.geometry();
                if model.eq_ignore_ascii_case(req_name) || model.contains(req_name) {
                    return (
                        Some(m),
                        req_name.to_string(),
                        g.x(),
                        g.y(),
                        g.width(),
                        g.height(),
                    );
                }
            }
        }
    }

    if let Some(primary) = display.primary_monitor().or_else(|| display.monitor(0)) {
        let g = primary.geometry();
        let label = requested
            .map(|s| s.to_string())
            .or_else(|| primary.model().map(|s| s.to_string()))
            .unwrap_or_else(|| "primary".to_string());
        return (Some(primary), label, g.x(), g.y(), g.width(), g.height());
    }
    (None, "default".to_string(), 0, 0, 1920, 1080)
}

fn resolve_connector_origin(connector: &str) -> Option<(i32, i32)> {
    // Check Hyprland monitors JSON
    if let Ok(out) = Command::new("hyprctl").args(["monitors", "-j"]).output() {
        if out.status.success() {
            if let Ok(arr) = serde_json::from_slice::<serde_json::Value>(&out.stdout) {
                if let Some(list) = arr.as_array() {
                    for item in list {
                        if item
                            .get("name")
                            .and_then(|v| v.as_str())
                            .map(|n| n.eq_ignore_ascii_case(connector))
                            .unwrap_or(false)
                        {
                            let x = item.get("x").and_then(|v| v.as_i64()).unwrap_or(0) as i32;
                            let y = item.get("y").and_then(|v| v.as_i64()).unwrap_or(0) as i32;
                            return Some((x, y));
                        }
                    }
                }
            }
        }
    }
    // Check Sway outputs JSON
    if let Ok(out) = Command::new("swaymsg")
        .args(["-t", "get_outputs", "-r"])
        .output()
    {
        if out.status.success() {
            if let Ok(arr) = serde_json::from_slice::<serde_json::Value>(&out.stdout) {
                if let Some(list) = arr.as_array() {
                    for item in list {
                        if item
                            .get("name")
                            .and_then(|v| v.as_str())
                            .map(|n| n.eq_ignore_ascii_case(connector))
                            .unwrap_or(false)
                        {
                            if let Some(rect) = item.get("rect") {
                                let x = rect.get("x").and_then(|v| v.as_i64()).unwrap_or(0) as i32;
                                let y = rect.get("y").and_then(|v| v.as_i64()).unwrap_or(0) as i32;
                                return Some((x, y));
                            }
                        }
                    }
                }
            }
        }
    }
    None
}

/// Empty input shape => pointer events pass through to whatever is below (desktop / other windows).
fn set_click_through(win: &gtk::Window, through: bool) {
    use gtk::prelude::*;
    if through {
        let empty = gtk::cairo::Region::create();
        win.input_shape_combine_region(Some(&empty));
    } else {
        win.input_shape_combine_region(None);
    }
}

fn classify_movement_key(kv: gdk::keys::Key) -> Option<&'static str> {
    use gdk::keys::constants as k;
    if kv == k::w || kv == k::W {
        Some("w")
    } else if kv == k::a || kv == k::A {
        Some("a")
    } else if kv == k::s || kv == k::S {
        Some("s")
    } else if kv == k::d || kv == k::D {
        Some("d")
    } else if kv == k::q || kv == k::Q {
        Some("q")
    } else if kv == k::e || kv == k::E {
        Some("e")
    } else if kv == k::Shift_L || kv == k::Shift_R {
        Some("shift")
    } else if kv == k::Up {
        Some("arrowup")
    } else if kv == k::Down {
        Some("arrowdown")
    } else if kv == k::Left {
        Some("arrowleft")
    } else if kv == k::Right {
        Some("arrowright")
    } else {
        None
    }
}
