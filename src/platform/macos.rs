//! Native macOS desktop-level WebGL/WebGPU runner:
//!   - Sits directly above macOS static wallpaper and strictly below desktop icons & windows (`kCGDesktopIconWindowLevelKey - 1`)
//!   - Spans all Spaces with a native menu bar icon and no Dock or Cmd+Tab tile
//!   - Tracks global desktop cursor at 30Hz via CoreGraphics `CGEventGetLocation` (zero TCC permissions!)
//!   - Registers global Interactive Mode keyboard shortcut (`⌃⌥I` / `ctrl+opt+i`) via Carbon `RegisterEventHotKey` (zero Accessibility permissions!)
use crate::config::{cache_dir, load_persistent_state};
use crate::daemon::{
    create_action_channel, handle_webview_ipc, spawn_file_hot_reloader, spawn_ipc_server,
    SharedDaemonState, UiAction,
};
use crate::http_host::{start_local_asset_server, SceneSourceState};
use crate::ipc::{socket_path, InteractiveModeReq};
use crate::platform::DaemonRunConfig;
use crate::power::PowerMonitor;
use crate::system_metrics::SystemCollector;
use objc2::rc::Retained;
use objc2::runtime::{AnyClass, AnyObject, Bool};
use objc2::{define_class, msg_send, sel, AnyThread, DefinedClass, MainThreadMarker, MainThreadOnly};
use objc2_app_kit::{
    NSAccessibility, NSImage, NSMenu, NSMenuItem, NSStatusBar, NSStatusItem, NSWindow, NSWorkspace,
    NSVariableStatusItemLength,
};
use objc2_foundation::{NSData, NSDictionary, NSObject, NSPoint, NSRect, NSSize, NSString, NSURL};
use std::ffi::c_void;
use std::fs;
use std::sync::{Arc, Mutex, RwLock};
use std::thread;
use std::time::{Duration, Instant, SystemTime, UNIX_EPOCH};
use tao::event::{Event, StartCause};
use tao::event_loop::{ControlFlow, EventLoopBuilder, EventLoopProxy};
use tao::platform::macos::{ActivationPolicy, EventLoopExtMacOS, WindowExtMacOS};
use tao::window::WindowBuilder;
use wry::WebViewBuilder;

// --- CoreGraphics Display & Window Level FFI ---
type CGPoint = NSPoint;
type CGSize = NSSize;
type CGRect = NSRect;

const K_CG_MAIN_MENU_WINDOW_LEVEL_KEY: i32 = 8;
const K_CG_DESKTOP_ICON_WINDOW_LEVEL_KEY: i32 = 18;

#[link(name = "CoreGraphics", kind = "framework")]
extern "C" {
    fn CGMainDisplayID() -> u32;
    fn CGDisplayBounds(display: u32) -> CGRect;
    fn CGWindowLevelForKey(key: i32) -> i32;
}

#[link(name = "objc")]
extern "C" {
    fn object_getClass(obj: *const AnyObject) -> *mut AnyClass;
    fn class_getInstanceMethod(cls: *const AnyClass, name: objc2::runtime::Sel) -> *mut c_void;
    fn method_getTypeEncoding(m: *const c_void) -> *const std::ffi::c_char;
    fn class_replaceMethod(
        cls: *mut AnyClass,
        name: objc2::runtime::Sel,
        imp: *const c_void,
        types: *const std::ffi::c_char,
    ) -> *const c_void;
}

/// Overrides AppKit's `[NSWindow constrainFrameRect:toScreen:]` so the desktop wallpaper window
/// spans 100% of the physical screen (`NSScreen.frame`), extending cleanly behind the translucent
/// macOS Menu Bar & MacBook Camera Notch with zero white/static strip at the top!
unsafe extern "C" fn unconstrained_frame_rect(
    _self: *mut AnyObject,
    _cmd: objc2::runtime::Sel,
    frame_rect: CGRect,
    _screen: *mut AnyObject,
) -> CGRect {
    frame_rect
}

fn install_unconstrained_window_frame_hook(ns_win: *mut AnyObject) {
    static INSTALLED: std::sync::Once = std::sync::Once::new();
    INSTALLED.call_once(|| unsafe {
        if ns_win.is_null() {
            return;
        }
        let sel = sel!(constrainFrameRect:toScreen:);
        let fallback_enc =
            c"{CGRect={CGPoint=dd}{CGSize=dd}}@:{CGRect={CGPoint=dd}{CGSize=dd}}@".as_ptr();

        // Patch NSWindow, TaoWindow (`[ns_win class]`), and KVO wrapper (`object_getClass(ns_win)`)
        let real_cls: *mut AnyClass = msg_send![ns_win, class];
        let isa_cls = object_getClass(ns_win);
        let nswin_cls = AnyClass::get(c"NSWindow")
            .map(|c| c as *const AnyClass as *mut AnyClass)
            .unwrap_or(std::ptr::null_mut());

        for cls in [nswin_cls, real_cls, isa_cls] {
            if !cls.is_null() {
                let m = class_getInstanceMethod(cls, sel);
                let enc = if !m.is_null() {
                    method_getTypeEncoding(m)
                } else {
                    fallback_enc
                };
                let _ = class_replaceMethod(cls, sel, unconstrained_frame_rect as *const c_void, enc);
            }
        }
    });
}

fn sync_macos_full_screen_frame(window: &tao::window::Window) {
    let ns_win = window.ns_window() as *mut AnyObject;
    if ns_win.is_null() {
        return;
    }
    unsafe {
        install_unconstrained_window_frame_hook(ns_win);
        let mut screen: *mut AnyObject = msg_send![ns_win, screen];
        if screen.is_null() {
            if let Some(scr_cls) = AnyClass::get(c"NSScreen") {
                screen = msg_send![scr_cls, mainScreen];
            }
        }
        if screen.is_null() {
            return;
        }
        let full_frame: CGRect = msg_send![screen, frame];
        if full_frame.size.width <= 100.0 || full_frame.size.height <= 100.0 {
            return;
        }
        // CRITICAL: tao's `with_decorations(false)` keeps `NSWindowStyleMaskResizable` (8), which causes
        // macOS WindowServer to clamp the window 42pt below the Menu Bar / Camera Notch (`Y = 42, Height = 904`)!
        // Setting pure `NSWindowStyleMaskBorderless` (0) allows true edge-to-edge `(0, 0, 1470, 956)` rendering,
        // while `TaoWindow` still overrides `canBecomeKeyWindow -> YES` for Interactive Spotlight Mode!
        let _: () = msg_send![ns_win, setStyleMask: 0usize];
        let _: () = msg_send![ns_win, setFrame: full_frame, display: Bool::YES];
        let zero_bounds = CGRect {
            origin: CGPoint { x: 0.0, y: 0.0 },
            size: full_frame.size,
        };
        let content_view: *mut AnyObject = msg_send![ns_win, contentView];
        if !content_view.is_null() {
            let _: () = msg_send![content_view, setFrame: zero_bounds];
            let subviews: *mut AnyObject = msg_send![content_view, subviews];
            if !subviews.is_null() {
                let count: usize = msg_send![subviews, count];
                for i in 0..count {
                    let sub: *mut AnyObject = msg_send![subviews, objectAtIndex: i];
                    if !sub.is_null() {
                        let _: () = msg_send![sub, setFrame: zero_bounds];
                    }
                }
            }
        }
    }
}

fn sync_desktop_backdrop(window: &tao::window::Window, jpeg: &[u8]) -> Result<(), String> {
    if !load_persistent_state().sync_system_wallpaper {
        return Ok(());
    }
    // Syncs the pinned 3D snapshot across macOS Desktop Spaces, Mission Control, AND the macOS Lock Screen.
    let native = unsafe { window.ns_window().cast::<NSWindow>().as_ref() };
    let win_screen = native
        .and_then(NSWindow::screen)
        .ok_or("Wallpaper window has no screen")?;
    let workspace = NSWorkspace::sharedWorkspace();
    let dir = cache_dir();
    fs::create_dir_all(&dir).map_err(|error| error.to_string())?;
    let file_url = |name: &str| {
        NSURL::fileURLWithPath(&NSString::from_str(&dir.join(name).to_string_lossy()))
    };
    // Alternate URLs so AppKit & WallpaperAgent always reload even if an earlier image is cached.
    let first = "macos-backdrop-a.jpg";
    let first_url = file_url(first);
    let (name, url) = if workspace.desktopImageURLForScreen(&win_screen).as_deref() == Some(&*first_url) {
        let second = "macos-backdrop-b.jpg";
        (second, file_url(second))
    } else {
        (first, first_url)
    };
    let active_file = dir.join(name);
    let temp = dir.join("macos-backdrop.tmp");
    fs::write(&temp, jpeg)
        .and_then(|()| fs::rename(&temp, &active_file))
        .map_err(|error| error.to_string())?;

    // Also update ~/.local/share/wallrus/current_wallpaper.jpg
    let stable = crate::backdrop::stable_wallpaper_path();
    if let Some(parent) = stable.parent() {
        let _ = fs::create_dir_all(parent);
    }
    let stable_tmp = stable.with_extension("jpg.tmp");
    if fs::write(&stable_tmp, jpeg).is_ok() {
        let _ = fs::rename(&stable_tmp, &stable);
    }

    // Apply across ALL connected NSScreens (multi-monitor + main screen)
    unsafe {
        if let Some(scr_cls) = AnyClass::get(c"NSScreen") {
            let screens: *mut AnyObject = msg_send![scr_cls, screens];
            if !screens.is_null() {
                let count: usize = msg_send![screens, count];
                for i in 0..count {
                    let scr: *const objc2_app_kit::NSScreen = msg_send![screens, objectAtIndex: i];
                    if let Some(scr_ref) = scr.as_ref() {
                        let _ = workspace.setDesktopImageURL_forScreen_options_error(
                            &url,
                            scr_ref,
                            &NSDictionary::new(),
                        );
                    }
                }
            }
        }
        let _ = workspace.setDesktopImageURL_forScreen_options_error(
            &url,
            &win_screen,
            &NSDictionary::new(),
        );
    }

    // Also propagate via System Events in background so macOS Sonoma/Sequoia/Tahoe Lock Screen & other Spaces sync
    let posix_str = active_file.display().to_string().replace('\\', "\\\\").replace('"', "\\\"");
    thread::spawn(move || {
        let script = format!(
            "tell application \"System Events\" to tell every desktop to set picture to POSIX file \"{posix_str}\""
        );
        let _ = std::process::Command::new("osascript")
            .args(["-e", &script])
            .stdin(std::process::Stdio::null())
            .stdout(std::process::Stdio::null())
            .stderr(std::process::Stdio::null())
            .status();
    });

    Ok(())
}

define_class!(
    // NSObject has no subclass requirements. The target-action method runs on the main thread.
    #[unsafe(super = NSObject)]
    #[thread_kind = MainThreadOnly]
    #[ivars = EventLoopProxy<UiAction>]
    struct WallrusStatusMenuTarget;

    impl WallrusStatusMenuTarget {
        #[unsafe(method(toggleInspect:))]
        fn toggle_inspect(&self, _sender: &NSMenuItem) {
            let _ = self
                .ivars()
                .send_event(UiAction::SetInteractive(InteractiveModeReq::Toggle));
        }
    }
);

struct StatusMenu {
    bar: Retained<NSStatusBar>,
    item: Retained<NSStatusItem>,
    inspect: Retained<NSMenuItem>,
    _target: Retained<WallrusStatusMenuTarget>,
}

impl StatusMenu {
    fn new(mtm: MainThreadMarker, proxy: EventLoopProxy<UiAction>) -> Option<Self> {
        let bar = NSStatusBar::systemStatusBar();
        let item = bar.statusItemWithLength(NSVariableStatusItemLength);
        let Some(button) = item.button(mtm) else {
            bar.removeStatusItem(&item);
            return None;
        };
        let label = NSString::from_str("Wallrus");
        button.setToolTip(Some(&label));
        button.setAccessibilityLabel(Some(&label));

        // A transparent 2x rendition of the Wallrus mark lets AppKit apply the menu bar tint.
        let data = NSData::with_bytes(include_bytes!("../../assets/macos-status-icon.png"));
        if let Some(image) = NSImage::initWithData(NSImage::alloc(), &data) {
            image.setSize(NSSize::new(18.0, 18.0));
            image.setTemplate(true);
            button.setImage(Some(&image));
        } else {
            button.setTitle(&label);
        }

        let target = WallrusStatusMenuTarget::alloc(mtm).set_ivars(proxy);
        // SAFETY: NSObject's initializer matches this signature.
        let target: Retained<WallrusStatusMenuTarget> = unsafe { msg_send![super(target), init] };
        let inspect = unsafe {
            // The menu's target is weak. StatusMenu keeps it alive until the status item is removed.
            let inspect = NSMenuItem::initWithTitle_action_keyEquivalent(
                NSMenuItem::alloc(mtm),
                &NSString::from_str("Inspect Wallpaper"),
                Some(sel!(toggleInspect:)),
                &NSString::from_str(""),
            );
            inspect.setTarget(Some(&target));
            inspect
        };
        let menu = NSMenu::new(mtm);
        menu.addItem(&inspect);
        item.setMenu(Some(&menu));
        Some(Self {
            bar,
            item,
            inspect,
            _target: target,
        })
    }

    fn set_interactive(&self, active: bool) {
        let title = if active { "Pin to Desktop" } else { "Inspect Wallpaper" };
        self.inspect.setTitle(&NSString::from_str(title));
    }
}

impl Drop for StatusMenu {
    fn drop(&mut self) {
        self.bar.removeStatusItem(&self.item);
    }
}

// --- Carbon Global HotKey FFI (Zero TCC / Accessibility Prompt!) ---
#[repr(C)]
#[derive(Copy, Clone)]
struct EventTypeSpec {
    event_class: u32,
    event_kind: u32,
}

#[repr(C)]
#[derive(Copy, Clone)]
struct EventHotKeyID {
    signature: u32,
    id: u32,
}

type EventTargetRef = *mut c_void;
type EventHandlerCallRef = *mut c_void;
type EventRef = *mut c_void;
type EventHandlerRef = *mut c_void;
type EventHotKeyRef = *mut c_void;
type EventHandlerUPP = unsafe extern "C" fn(EventHandlerCallRef, EventRef, *mut c_void) -> i32;

const K_EVENT_CLASS_KEYBOARD: u32 = 0x6b65_7962; // 'keyb'
const K_EVENT_HOT_KEY_PRESSED: u32 = 5;

const CMD_KEY: u32 = 1 << 8;
const SHIFT_KEY: u32 = 1 << 9;
const OPTION_KEY: u32 = 1 << 11;
const CONTROL_KEY: u32 = 1 << 12;

#[link(name = "Carbon", kind = "framework")]
extern "C" {
    fn GetApplicationEventTarget() -> EventTargetRef;
    fn InstallEventHandler(
        in_target: EventTargetRef,
        in_handler: EventHandlerUPP,
        in_num_types: u32,
        in_list: *const EventTypeSpec,
        in_user_data: *mut c_void,
        out_ref: *mut EventHandlerRef,
    ) -> i32;
    fn RegisterEventHotKey(
        in_hot_key_code: u32,
        in_hot_key_modifiers: u32,
        in_hot_key_id: EventHotKeyID,
        in_target: EventTargetRef,
        in_options: u32,
        out_ref: *mut EventHotKeyRef,
    ) -> i32;
    fn UnregisterEventHotKey(in_hot_key: EventHotKeyRef) -> i32;
}

unsafe extern "C" fn carbon_hotkey_callback(
    _next: EventHandlerCallRef,
    _event: EventRef,
    user_data: *mut c_void,
) -> i32 {
    if !user_data.is_null() {
        let proxy = &*(user_data as *const tao::event_loop::EventLoopProxy<UiAction>);
        let _ = proxy.send_event(UiAction::SetInteractive(InteractiveModeReq::Toggle));
    }
    0
}

struct GlobalHotKeyManager {
    hotkey_ref: EventHotKeyRef,
    current_chord: String,
    _handler_ref: EventHandlerRef,
    _proxy_box: *mut tao::event_loop::EventLoopProxy<UiAction>,
}

impl GlobalHotKeyManager {
    fn new(proxy: tao::event_loop::EventLoopProxy<UiAction>, initial_chord: &str) -> Self {
        let proxy_ptr = Box::into_raw(Box::new(proxy));
        let mut handler_ref: EventHandlerRef = std::ptr::null_mut();
        let spec = EventTypeSpec {
            event_class: K_EVENT_CLASS_KEYBOARD,
            event_kind: K_EVENT_HOT_KEY_PRESSED,
        };
        unsafe {
            let target = GetApplicationEventTarget();
            let _ = InstallEventHandler(
                target,
                carbon_hotkey_callback,
                1,
                &spec,
                proxy_ptr as *mut c_void,
                &mut handler_ref,
            );
        }
        let mut mgr = Self {
            hotkey_ref: std::ptr::null_mut(),
            current_chord: String::new(),
            _handler_ref: handler_ref,
            _proxy_box: proxy_ptr,
        };
        mgr.rebind(initial_chord);
        mgr
    }

    fn rebind(&mut self, chord: &str) {
        let normalized = chord.trim().to_ascii_lowercase();
        if normalized == self.current_chord && !self.hotkey_ref.is_null() {
            return;
        }
        unsafe {
            if !self.hotkey_ref.is_null() {
                let _ = UnregisterEventHotKey(self.hotkey_ref);
                self.hotkey_ref = std::ptr::null_mut();
            }
            if normalized == "none" || normalized == "off" || normalized.is_empty() {
                self.current_chord = normalized;
                return;
            }
            let (mods, keycode) = parse_macos_shortcut(&normalized);
            let hk_id = EventHotKeyID {
                signature: 0x574C_5253, // 'WLRS'
                id: 1,
            };
            let mut out_ref: EventHotKeyRef = std::ptr::null_mut();
            let status = RegisterEventHotKey(
                keycode,
                mods,
                hk_id,
                GetApplicationEventTarget(),
                0,
                &mut out_ref,
            );
            if status == 0 {
                self.hotkey_ref = out_ref;
                self.current_chord = normalized;
            }
        }
    }
}

pub fn parse_macos_shortcut(chord: &str) -> (u32, u32) {
    let mut mods = 0u32;
    let mut key_token = "i";

    let cleaned = chord.replace(',', " ").replace('+', " ").replace('-', " ");
    for tok in cleaned.split_whitespace() {
        match tok.to_ascii_lowercase().as_str() {
            "ctrl" | "control" | "ctl" | "^" => mods |= CONTROL_KEY,
            "alt" | "opt" | "option" | "mod1" | "⌥" => mods |= OPTION_KEY,
            "cmd" | "command" | "super" | "meta" | "⌘" => mods |= CMD_KEY,
            "shift" | "⇧" => mods |= SHIFT_KEY,
            other => key_token = Box::leak(other.to_ascii_lowercase().into_boxed_str()),
        }
    }
    if mods == 0 {
        mods = CONTROL_KEY | OPTION_KEY;
    }
    let keycode = macos_virtual_keycode(key_token).unwrap_or(0x22); // default 'I'
    (mods, keycode)
}

fn macos_virtual_keycode(token: &str) -> Option<u32> {
    match token {
        "a" => Some(0x00),
        "s" => Some(0x01),
        "d" => Some(0x02),
        "f" => Some(0x03),
        "h" => Some(0x04),
        "g" => Some(0x05),
        "z" => Some(0x06),
        "x" => Some(0x07),
        "c" => Some(0x08),
        "v" => Some(0x09),
        "b" => Some(0x0B),
        "q" => Some(0x0C),
        "w" => Some(0x0D),
        "e" => Some(0x0E),
        "r" => Some(0x0F),
        "y" => Some(0x10),
        "t" => Some(0x11),
        "1" => Some(0x12),
        "2" => Some(0x13),
        "3" => Some(0x14),
        "4" => Some(0x15),
        "6" => Some(0x16),
        "5" => Some(0x17),
        "9" => Some(0x19),
        "7" => Some(0x1A),
        "8" => Some(0x1C),
        "0" => Some(0x1D),
        "o" => Some(0x1F),
        "u" => Some(0x20),
        "i" => Some(0x22),
        "p" => Some(0x23),
        "l" => Some(0x25),
        "j" => Some(0x26),
        "k" => Some(0x28),
        "n" => Some(0x2D),
        "m" => Some(0x2E),
        "space" | "spc" => Some(0x31),
        _ => None,
    }
}

pub fn run_macos_daemon(cfg: DaemonRunConfig) -> Result<(), String> {
    let mut event_loop: tao::event_loop::EventLoop<UiAction> =
        EventLoopBuilder::with_user_event().build();
    // Tao applies the activation policy when AppKit finishes launching.
    event_loop.set_activation_policy(ActivationPolicy::Accessory);
    event_loop.set_activate_ignoring_other_apps(false);
    let proxy = event_loop.create_proxy();
    let status_menu_proxy = proxy.clone();

    // Prevent App Nap from coalescing the 30 Hz runloop timer while allowing display and system sleep.
    let _app_nap_token = disable_macos_app_nap();

    // Exact logical point bounds of the main display (matches Cocoa NSRect & WKWebView innerWidth/innerHeight)
    let bounds = unsafe { CGDisplayBounds(CGMainDisplayID()) };
    let mon_x = bounds.origin.x;
    let mon_y = bounds.origin.y;
    let mon_w = if bounds.size.width > 100.0 {
        bounds.size.width
    } else {
        1440.0
    };
    let mon_h = if bounds.size.height > 100.0 {
        bounds.size.height
    } else {
        900.0
    };

    let (ui_tx, ui_rx) = create_action_channel();
    let scene_source = Arc::new(RwLock::new(SceneSourceState {
        active_path: cfg.initial_scene.clone(),
        staging_path: None,
        backdrop_tx: Some(ui_tx.clone()),
        ..Default::default()
    }));
    let http_port = start_local_asset_server(Arc::clone(&scene_source))?;

    let mut collector = SystemCollector::new();
    let initial_snap = collector.sample_all();

    let state = Arc::new(Mutex::new(SharedDaemonState::new(
        "macos-aqua-desktop",
        cfg.monitor.as_deref().unwrap_or("Built-in Retina Display"),
        "desktop",
        cfg.initial_scene.clone(),
        cfg.fps_limit,
        cfg.pause_when_fullscreen,
        cfg.pause_when_locked,
    )));
    {
        let mut st = state.lock().unwrap();
        st.width = mon_w as i32;
        st.height = mon_h as i32;
        st.system = initial_snap;
    }

    spawn_ipc_server(Arc::clone(&state), Arc::clone(&scene_source), ui_tx.clone())?;
    spawn_file_hot_reloader(Arc::clone(&state), Arc::clone(&scene_source), ui_tx.clone());

    let initial_shortcut = load_persistent_state().shortcut;
    let mut hotkey_mgr = GlobalHotKeyManager::new(proxy.clone(), &initial_shortcut);

    // Bridge `mpsc::Receiver<UiAction>` directly into Cocoa's `CFRunLoop` via `EventLoopProxy` (<0.1ms wakeup, immune to App Nap!)
    thread::spawn(move || {
        while let Ok(action) = ui_rx.recv() {
            if proxy.send_event(action).is_err() {
                break;
            }
        }
    });

    // Create window BEFORE WebView and install unconstrained frame hook immediately
    let window = WindowBuilder::new()
        .with_title("wallrus")
        .with_decorations(false)
        .with_inner_size(tao::dpi::LogicalSize::new(mon_w, mon_h))
        .with_position(tao::dpi::LogicalPosition::new(mon_x, mon_y))
        .build(&event_loop)
        .map_err(|e| format!("Failed creating macOS desktop window: {e}"))?;
    sync_macos_full_screen_frame(&window);

    let url = format!("http://127.0.0.1:{http_port}/");
    let ipc_state = Arc::clone(&state);
    let ipc_src = Arc::clone(&scene_source);
    let ipc_ui_tx = ui_tx.clone();

    let webview = WebViewBuilder::new()
        .with_url(&url)
        .with_initialization_script("window.__wallrusMacBackdrop = true;")
        .with_background_color((6, 9, 19, 255))
        .with_ipc_handler(move |req| {
            handle_webview_ipc(req.body(), &ipc_state, &ipc_src, &ipc_ui_tx);
        })
        .build(&window)
        .map_err(|e| format!("Failed building WKWebView: {e}"))?;

    let mut prev_front_app: usize = 0;
    configure_macos_desktop_window(&window, false, &mut prev_front_app);

    let mut power_mon = PowerMonitor::new(
        cfg.fps_limit,
        cfg.pause_when_fullscreen,
        cfg.pause_when_locked,
    );
    let mut tick_counter: u64 = 0;
    let mut backdrop_revision = 0;
    let mut next_tick = Instant::now() + Duration::from_millis(33);
    let mut status_menu = None;

    event_loop.run(move |event, _, control_flow| {
        if matches!(&event, Event::NewEvents(StartCause::Init)) {
            status_menu = MainThreadMarker::new()
                .and_then(|mtm| StatusMenu::new(mtm, status_menu_proxy.clone()));
        }
        if let Event::UserEvent(action) = event {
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
                    hotkey_mgr.rebind(&load_persistent_state().shortcut);
                    let is_inter = state.lock().unwrap().interactive;
                    let pstate = power_mon.evaluate(is_inter);
                    let js = format!(
                        "window.__wallrusBridge && window.__wallrusBridge.setPowerPolicy({}, {});",
                        if pstate.paused { "true" } else { "false" },
                        pstate.suggested_fps
                    );
                    let _ = webview.evaluate_script(&js);
                }
                UiAction::RefreshHud { position, theme } => {
                    hotkey_mgr.rebind(&load_persistent_state().shortcut);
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
                        let st = state.lock().unwrap();
                        match mode_req {
                            InteractiveModeReq::Toggle => !st.interactive,
                            InteractiveModeReq::On => true,
                            InteractiveModeReq::Off => false,
                        }
                    };
                    configure_macos_desktop_window(&window, next_active, &mut prev_front_app);
                    if let Some(menu) = &status_menu {
                        menu.set_interactive(next_active);
                    }
                    {
                        let mut st = state.lock().unwrap();
                        st.interactive = next_active;
                        st.current_layer = if next_active {
                            "floating-interactive".to_string()
                        } else {
                            "desktop".to_string()
                        };
                    }
                    let js = format!(
                        "window.__wallrusBridge && window.__wallrusBridge.setInteractive({});",
                        if next_active { "true" } else { "false" }
                    );
                    let _ = webview.evaluate_script(&js);
                }
                UiAction::ForwardKey(k) => {
                    if let Ok(kj) = serde_json::to_string(&k) {
                        let js = format!(
                            "window.__wallrusBridge && window.__wallrusBridge.triggerKey({kj});"
                        );
                        let _ = webview.evaluate_script(&js);
                    }
                }
                UiAction::KeyState { key, down } => {
                    if let Ok(kj) = serde_json::to_string(&key) {
                        let down_lit = if down { "true" } else { "false" };
                        let js = format!(
                            "window.__wallrusBridge && window.__wallrusBridge.setKeyState({kj}, {down_lit});"
                        );
                        let _ = webview.evaluate_script(&js);
                    }
                }
                UiAction::DispatchEvent { name, payload } => {
                    if let (Ok(n), Ok(p)) =
                        (serde_json::to_string(&name), serde_json::to_string(&payload))
                    {
                        let js = format!(
                            "window.__wallrusBridge && window.__wallrusBridge.dispatchEvent({n}, {p});"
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
                    if revision > backdrop_revision {
                        backdrop_revision = revision;
                        if let Err(error) = sync_desktop_backdrop(&window, &jpeg) {
                            state
                                .lock()
                                .unwrap()
                                .push_log("warn", format!("macOS desktop preview: {error}"));
                        }
                    }
                }
                UiAction::Shutdown => {
                    drop(status_menu.take());
                    let _ = fs::remove_file(socket_path());
                    *control_flow = ControlFlow::Exit;
                    return;
                }
            }
        }

        let now = Instant::now();
        if now >= next_tick {
            next_tick = now + Duration::from_millis(33);
            tick_counter += 1;
            if tick_counter == 1 || tick_counter == 8 || tick_counter == 30 {
                sync_macos_full_screen_frame(&window);
            }

            if tick_counter.is_multiple_of(30) {
                let snap = collector.sample_all();
                let is_inter = state.lock().unwrap().interactive;
                let pstate = power_mon.evaluate(is_inter);
                {
                    let mut st = state.lock().unwrap();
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
                    let st = state.lock().unwrap();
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
        }

        if *control_flow != ControlFlow::Exit {
            *control_flow = ControlFlow::WaitUntil(next_tick);
        }
    });
}

fn disable_macos_app_nap() -> usize {
    unsafe {
        if let Some(info_cls) = AnyClass::get(c"NSProcessInfo") {
            let info: *mut AnyObject = msg_send![info_cls, processInfo];
            if !info.is_null() {
                if let Some(str_cls) = AnyClass::get(c"NSString") {
                    let reason: *mut AnyObject = msg_send![
                        str_cls,
                        stringWithUTF8String: c"Wallrus live desktop wallpaper loop".as_ptr()
                    ];
                    if !reason.is_null() {
                        // NSActivityUserInitiatedAllowingIdleSystemSleep = 0x00FFFFFF
                        // Disables App Nap timer throttling while still permitting display & idle system sleep.
                        let opts: u64 = 0x00FF_FFFF;
                        let token: *mut AnyObject =
                            msg_send![info, beginActivityWithOptions: opts, reason: reason];
                        if !token.is_null() {
                            let _: *mut AnyObject = msg_send![token, retain];
                            return token as usize;
                        }
                    }
                }
            }
        }
        0
    }
}

fn configure_macos_desktop_window(
    window: &tao::window::Window,
    interactive: bool,
    prev_front_app: &mut usize,
) {
    let ns_win = window.ns_window() as *mut AnyObject;
    if ns_win.is_null() {
        return;
    }
    unsafe {
        install_unconstrained_window_frame_hook(ns_win);

        // CanJoinAllSpaces (1<<0) | Stationary (1<<4) | IgnoresCycle (1<<6) | FullScreenAuxiliary (1<<8)
        let behavior: usize = (1 << 0) | (1 << 4) | (1 << 6) | (1 << 8);
        let _: () = msg_send![ns_win, setCollectionBehavior: behavior];
        let _: () = msg_send![ns_win, setHasShadow: Bool::NO];

        // Force edge-to-edge full screen frame (including behind macOS Menu Bar & Notch!)
        let mut screen: *mut AnyObject = msg_send![ns_win, screen];
        if screen.is_null() {
            if let Some(scr_cls) = AnyClass::get(c"NSScreen") {
                screen = msg_send![scr_cls, mainScreen];
            }
        }
        let mut full_size: Option<CGSize> = None;
        if !screen.is_null() {
            let full_frame: CGRect = msg_send![screen, frame];
            if full_frame.size.width > 100.0 && full_frame.size.height > 100.0 {
                // CRITICAL: tao's `with_decorations(false)` keeps `NSWindowStyleMaskResizable` (8), which causes
        // macOS WindowServer to clamp the window 42pt below the Menu Bar / Camera Notch (`Y = 42, Height = 904`)!
        // Setting pure `NSWindowStyleMaskBorderless` (0) allows true edge-to-edge `(0, 0, 1470, 956)` rendering,
        // while `TaoWindow` still overrides `canBecomeKeyWindow -> YES` for Interactive Spotlight Mode!
        let _: () = msg_send![ns_win, setStyleMask: 0usize];
        let _: () = msg_send![ns_win, setFrame: full_frame, display: Bool::YES];
                full_size = Some(full_frame.size);
            }
        }

        if interactive {
            // Remember the user's currently active macOS app so Esc / ⌃⌥I restores focus seamlessly!
            if *prev_front_app == 0 {
                if let Some(ws_cls) = AnyClass::get(c"NSWorkspace") {
                    let ws: *mut AnyObject = msg_send![ws_cls, sharedWorkspace];
                    if !ws.is_null() {
                        let front: *mut AnyObject = msg_send![ws, frontmostApplication];
                        if !front.is_null() {
                            let pid: i32 = msg_send![front, processIdentifier];
                            if pid != std::process::id() as i32 {
                                let _: *mut AnyObject = msg_send![front, retain];
                                *prev_front_app = front as usize;
                            }
                        }
                    }
                }
            }

            // Keep Inspect above other windows while leaving the menu bar clickable.
            let spotlight_level = CGWindowLevelForKey(K_CG_MAIN_MENU_WINDOW_LEVEL_KEY) as isize - 1;
            let _: () = msg_send![ns_win, setLevel: spotlight_level];
            let _: () = msg_send![ns_win, setIgnoresMouseEvents: Bool::NO];
            if let Some(cls) = AnyClass::get(c"NSApplication") {
                let app: *mut AnyObject = msg_send![cls, sharedApplication];
                if !app.is_null() {
                    // macOS 14+ cooperative + assertive activation (`[NSApp activate]` + `activateIgnoringOtherApps:`)
                    let has_activate: Bool = msg_send![app, respondsToSelector: sel!(activate)];
                    if has_activate.as_bool() {
                        let _: () = msg_send![app, activate];
                    }
                    let _: () = msg_send![app, activateIgnoringOtherApps: Bool::YES];
                }
            }
            let _: () = msg_send![ns_win, orderFrontRegardless];
            let _: () = msg_send![ns_win, makeKeyAndOrderFront: std::ptr::null::<AnyObject>()];
        } else {
            // Sit directly above macOS static desktop wallpaper and strictly below desktop icons & Finder windows!
            let desktop_level = (CGWindowLevelForKey(K_CG_DESKTOP_ICON_WINDOW_LEVEL_KEY) - 1) as isize;
            let _: () = msg_send![ns_win, setLevel: desktop_level];
            let _: () = msg_send![ns_win, setIgnoresMouseEvents: Bool::YES];
            let _: () = msg_send![ns_win, orderBack: std::ptr::null::<AnyObject>()];

            // Return focus to whichever macOS app was active before Inspect Mode opened!
            if *prev_front_app != 0 {
                let prev = *prev_front_app as *mut AnyObject;
                *prev_front_app = 0;
                // 2 = NSApplicationActivateIgnoringOtherApps
                let _: Bool = msg_send![prev, activateWithOptions: 2usize];
                let _: () = msg_send![prev, release];
            }
        }

        // Ensure contentView and WKWebView fill the unconstrained full screen bounds edge-to-edge
        let content_view: *mut AnyObject = msg_send![ns_win, contentView];
        if !content_view.is_null() {
            if let Some(sz) = full_size {
                let zero_bounds = CGRect {
                    origin: CGPoint { x: 0.0, y: 0.0 },
                    size: sz,
                };
                let _: () = msg_send![content_view, setFrame: zero_bounds];
            }
            let subviews: *mut AnyObject = msg_send![content_view, subviews];
            if !subviews.is_null() {
                let count: usize = msg_send![subviews, count];
                if count > 0 {
                    let wk_view: *mut AnyObject = msg_send![subviews, objectAtIndex: 0usize];
                    if !wk_view.is_null() {
                        if let Some(sz) = full_size {
                            let zero_bounds = CGRect {
                                origin: CGPoint { x: 0.0, y: 0.0 },
                                size: sz,
                            };
                            let _: () = msg_send![wk_view, setFrame: zero_bounds];
                        }
                        if interactive {
                            let _: Bool = msg_send![ns_win, makeFirstResponder: wk_view];
                        }
                    }
                }
            }
        }
    }
}
