//! Native macOS desktop-level WebGL/WebGPU runner:
//!   - Sits directly above macOS static wallpaper and strictly below desktop icons & windows (`kCGDesktopIconWindowLevelKey - 1`)
//!   - Spans all Spaces with a native menu bar icon and no Dock or Cmd+Tab tile
//!   - Tracks global desktop cursor at 30Hz via CoreGraphics `CGEventGetLocation` (zero TCC permissions!)
//!   - Registers global Interactive Mode keyboard shortcut (`⌃⌥I` / `ctrl+opt+i`) via Carbon `RegisterEventHotKey` (zero Accessibility permissions!)
use crate::config::{cache_dir, load_persistent_state};
use crate::daemon::{
    create_action_channel, handle_webview_ipc, is_html_scene, lookup_saved_pose, scene_filename,
    spawn_file_hot_reloader, spawn_ipc_server, PendingLoad, SharedDaemonState, UiAction,
};
use crate::http_host::{start_local_asset_server, SceneSourceState};
use crate::ipc::{socket_path, InteractiveModeReq};
use crate::platform::DaemonRunConfig;
use crate::power::PowerMonitor;
use crate::system_metrics::SystemCollector;
use objc2::rc::{autoreleasepool, Retained};
use objc2::runtime::{AnyClass, AnyObject, Bool};
use objc2::{define_class, msg_send, sel, AnyThread, DefinedClass, MainThreadMarker, MainThreadOnly};
use objc2_app_kit::{
    NSAccessibility, NSImage, NSMenu, NSMenuItem, NSStatusBar, NSStatusItem, NSWorkspace,
    NSVariableStatusItemLength,
};
use objc2_foundation::{NSData, NSDictionary, NSObject, NSPoint, NSRect, NSSize, NSString, NSURL};
use std::ffi::c_void;
use std::fs;
use std::path::{Path, PathBuf};
use std::process::{Command, Stdio};
use std::sync::{Arc, Condvar, Mutex, RwLock};
use std::thread;
use std::time::{Duration, Instant, SystemTime, UNIX_EPOCH};
use tao::event::{Event, StartCause};
use tao::event_loop::{ControlFlow, EventLoopBuilder, EventLoopProxy, EventLoopWindowTarget};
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

#[derive(Clone, Copy, Debug)]
struct MacScreenInfo {
    display_id: u32,
    ns_frame: CGRect,
    cg_bounds: CGRect,
    is_main: bool,
}

fn rects_approx_eq(a: CGRect, b: CGRect) -> bool {
    (a.origin.x - b.origin.x).abs() < 1.0
        && (a.origin.y - b.origin.y).abs() < 1.0
        && (a.size.width - b.size.width).abs() < 1.0
        && (a.size.height - b.size.height).abs() < 1.0
}

fn enumerate_macos_screens() -> Vec<MacScreenInfo> {
    let mut out = Vec::new();
    let main_id = unsafe { CGMainDisplayID() };
    unsafe {
        if let Some(scr_cls) = AnyClass::get(c"NSScreen") {
            let screens: *mut AnyObject = msg_send![scr_cls, screens];
            if !screens.is_null() {
                let count: usize = msg_send![screens, count];
                let key = NSString::from_str("NSScreenNumber");
                for i in 0..count {
                    let scr: *mut AnyObject = msg_send![screens, objectAtIndex: i];
                    if scr.is_null() {
                        continue;
                    }
                    let ns_frame: CGRect = msg_send![scr, frame];
                    if ns_frame.size.width <= 100.0 || ns_frame.size.height <= 100.0 {
                        continue;
                    }
                    let desc: *mut AnyObject = msg_send![scr, deviceDescription];
                    let mut display_id = main_id;
                    if !desc.is_null() {
                        let num: *mut AnyObject = msg_send![desc, objectForKey: &*key];
                        if !num.is_null() {
                            display_id = msg_send![num, unsignedIntValue];
                        }
                    }
                    let cg_bounds = CGDisplayBounds(display_id);
                    out.push(MacScreenInfo {
                        display_id,
                        ns_frame,
                        cg_bounds,
                        is_main: display_id == main_id,
                    });
                }
            }
        }
    }
    if out.is_empty() {
        let cg_bounds = unsafe { CGDisplayBounds(main_id) };
        let w = if cg_bounds.size.width > 100.0 {
            cg_bounds.size.width
        } else {
            1440.0
        };
        let h = if cg_bounds.size.height > 100.0 {
            cg_bounds.size.height
        } else {
            900.0
        };
        let fallback_rect = CGRect {
            origin: CGPoint { x: 0.0, y: 0.0 },
            size: CGSize {
                width: w,
                height: h,
            },
        };
        out.push(MacScreenInfo {
            display_id: main_id,
            ns_frame: fallback_rect,
            cg_bounds: CGRect {
                origin: cg_bounds.origin,
                size: CGSize {
                    width: w,
                    height: h,
                },
            },
            is_main: true,
        });
    }
    // Keep main display first, then stable order by display_id
    out.sort_by_key(|s| (!s.is_main, s.display_id));
    out
}

fn sync_macos_full_screen_frame_for_rect(window: &tao::window::Window, full_frame: CGRect) {
    let ns_win = window.ns_window() as *mut AnyObject;
    if ns_win.is_null() || full_frame.size.width <= 100.0 || full_frame.size.height <= 100.0 {
        return;
    }
    unsafe {
        install_unconstrained_window_frame_hook(ns_win);
        // CRITICAL: tao's `with_decorations(false)` keeps `NSWindowStyleMaskResizable` (8), which causes
        // macOS WindowServer to clamp the window 42pt below the Menu Bar / Camera Notch (`Y = 42, Height = 904`)!
        // Setting pure `NSWindowStyleMaskBorderless` (0) allows true edge-to-edge rendering on every display,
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

fn ns_window_frame(window: &tao::window::Window) -> Option<CGRect> {
    let ns_win = window.ns_window() as *mut AnyObject;
    if ns_win.is_null() {
        return None;
    }
    Some(unsafe { msg_send![ns_win, frame] })
}

// --- Background Static Wallpaper & Lock Screen Synchronizer (macOS 14+ Index.plist + Fallback) ---

#[derive(Clone)]
struct MacBackdropWorker {
    inner: Arc<(Mutex<MacBackdropSlot>, Condvar)>,
}

#[derive(Default)]
struct MacBackdropSlot {
    pending: Option<(u64, Vec<u8>)>,
    last_applied_rev: u64,
    use_slot_b: bool,
}

impl MacBackdropWorker {
    fn spawn(state: Arc<Mutex<SharedDaemonState>>) -> Self {
        let inner = Arc::new((Mutex::new(MacBackdropSlot::default()), Condvar::new()));
        let thread_inner = Arc::clone(&inner);

        thread::spawn(move || {
            let (lock, cvar) = &*thread_inner;
            loop {
                let (bytes, use_slot_b) = {
                    let mut guard = lock.lock().unwrap();
                    while guard.pending.is_none() {
                        guard = cvar.wait(guard).unwrap();
                    }
                    let (rev, b) = guard.pending.take().unwrap();
                    if rev <= guard.last_applied_rev {
                        continue;
                    }
                    guard.last_applied_rev = rev;
                    guard.use_slot_b = !guard.use_slot_b;
                    (b, guard.use_slot_b)
                };
                if !load_persistent_state().sync_system_wallpaper {
                    continue;
                }
                if let Err(err) = apply_macos_static_wallpaper_and_lockscreen(&bytes, use_slot_b) {
                    state
                        .lock()
                        .unwrap()
                        .push_log("warn", format!("macOS backdrop sync: {err}"));
                }
            }
        });

        Self { inner }
    }

    fn submit(&self, revision: u64, jpeg: Vec<u8>) {
        let (lock, cvar) = &*self.inner;
        let mut guard = lock.lock().unwrap();
        if revision > guard.last_applied_rev
            && guard.pending.as_ref().is_none_or(|(r, _)| revision >= *r)
        {
            guard.pending = Some((revision, jpeg));
            cvar.notify_one();
        }
    }
}

fn macos_wallpaper_store_plist_path() -> Option<PathBuf> {
    let home = std::env::var_os("HOME")?;
    Some(
        PathBuf::from(home)
            .join("Library/Application Support/com.apple.wallpaper/Store/Index.plist"),
    )
}

fn apply_macos_static_wallpaper_and_lockscreen(
    jpeg: &[u8],
    use_slot_b: bool,
) -> Result<(), String> {
    let dir = cache_dir();
    fs::create_dir_all(&dir).map_err(|error| error.to_string())?;

    // Alternate filenames so WallpaperAgent / AppKit always reload and never serve a stale cached bitmap.
    let active_name = if use_slot_b {
        "macos-backdrop-b.jpg"
    } else {
        "macos-backdrop-a.jpg"
    };
    let active_file = dir.join(active_name);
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

    // macOS 14+ (Sonoma / Sequoia / Tahoe): update Wallpaper Store Index.plist directly so EVERY
    // Desktop Space, EVERY connected/known Display, Mission Control, AND the Lock Screen stay in sync.
    if let Some(plist_path) = macos_wallpaper_store_plist_path() {
        if plist_path.is_file() {
            update_macos_wallpaper_store_plist(&plist_path, &active_file)?;
            // Force-restart WallpaperAgent (SIGKILL avoids its SIGTERM handler flushing stale in-memory
            // state back over Index.plist); launchd respawns it immediately behind our live 3D windows.
            let _ = Command::new("killall")
                .args(["-9", "WallpaperAgent"])
                .stdin(Stdio::null())
                .stdout(Stdio::null())
                .stderr(Stdio::null())
                .status();
            return Ok(());
        }
    }

    // Fallback for macOS 12/13 (Monterey / Ventura) where Index.plist does not exist
    autoreleasepool(|_| unsafe {
        let url = NSURL::fileURLWithPath(&NSString::from_str(&active_file.to_string_lossy()));
        let workspace = NSWorkspace::sharedWorkspace();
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
    });
    Ok(())
}

/// Atomically updates macOS 14+ `~/Library/Application Support/com.apple.wallpaper/Store/Index.plist`
/// so every Desktop Space, every Display, SystemDefault, AllSpacesAndDisplays, AND the Lock Screen
/// (`Idle` / `Linked`) point to `image_path`.
fn update_macos_wallpaper_store_plist(plist_path: &Path, image_path: &Path) -> Result<(), String> {
    autoreleasepool(|_| unsafe {
        let ns_plist_path = NSString::from_str(&plist_path.to_string_lossy());
        let data_cls = AnyClass::get(c"NSData").ok_or("Missing NSData")?;
        let ser_cls = AnyClass::get(c"NSPropertyListSerialization")
            .ok_or("Missing NSPropertyListSerialization")?;
        let dict_cls = AnyClass::get(c"NSMutableDictionary").ok_or("Missing NSMutableDictionary")?;
        let arr_cls = AnyClass::get(c"NSArray").ok_or("Missing NSArray")?;
        let date_cls = AnyClass::get(c"NSDate").ok_or("Missing NSDate")?;

        let raw_data: *mut AnyObject = msg_send![data_cls, dataWithContentsOfFile: &*ns_plist_path];
        if raw_data.is_null() {
            return Err("Failed reading macOS Wallpaper Index.plist".to_string());
        }

        let mut err: *mut AnyObject = std::ptr::null_mut();
        // NSPropertyListMutableContainers = 1
        let root: *mut AnyObject = msg_send![
            ser_cls,
            propertyListWithData: raw_data,
            options: 1usize,
            format: std::ptr::null_mut::<usize>(),
            error: &mut err
        ];
        if root.is_null() {
            return Err("Failed parsing macOS Wallpaper Index.plist".to_string());
        }

        // Build percent-encoded file:// URL string matching macOS WallpaperAgent format
        let file_url = NSURL::fileURLWithPath(&NSString::from_str(&image_path.to_string_lossy()));
        let abs_url_str: *mut AnyObject = msg_send![&*file_url, absoluteString];
        if abs_url_str.is_null() {
            return Err("Failed formatting wallpaper file URL".to_string());
        }

        // Serialize `Configuration` bplist: { "type": "imageFile", "url": { "relative": "file://..." } }
        let url_dict: *mut AnyObject = msg_send![dict_cls, dictionary];
        let _: () = msg_send![url_dict, setObject: abs_url_str, forKey: &*NSString::from_str("relative")];
        let cfg_dict: *mut AnyObject = msg_send![dict_cls, dictionary];
        let _: () = msg_send![cfg_dict, setObject: &*NSString::from_str("imageFile"), forKey: &*NSString::from_str("type")];
        let _: () = msg_send![cfg_dict, setObject: url_dict, forKey: &*NSString::from_str("url")];

        // NSPropertyListBinaryFormat_v1_0 = 200
        let cfg_bplist: *mut AnyObject = msg_send![
            ser_cls,
            dataWithPropertyList: cfg_dict,
            format: 200usize,
            options: 0usize,
            error: &mut err
        ];
        if cfg_bplist.is_null() {
            return Err("Failed serializing wallpaper Configuration bplist".to_string());
        }

        // Serialize `EncodedOptionValues` bplist: { "values": {} }
        let empty_vals: *mut AnyObject = msg_send![dict_cls, dictionary];
        let opt_dict: *mut AnyObject = msg_send![dict_cls, dictionary];
        let _: () = msg_send![opt_dict, setObject: empty_vals, forKey: &*NSString::from_str("values")];
        let opt_bplist: *mut AnyObject = msg_send![
            ser_cls,
            dataWithPropertyList: opt_dict,
            format: 200usize,
            options: 0usize,
            error: &mut err
        ];
        if opt_bplist.is_null() {
            return Err("Failed serializing wallpaper EncodedOptionValues bplist".to_string());
        }

        let empty_files: *mut AnyObject = msg_send![arr_cls, array];
        let now_date: *mut AnyObject = msg_send![date_cls, date];

        let k_config = NSString::from_str("Configuration");
        let k_files = NSString::from_str("Files");
        let k_provider = NSString::from_str("Provider");
        let v_provider = NSString::from_str("com.apple.wallpaper.choice.image");
        let k_choices = NSString::from_str("Choices");
        let k_opts = NSString::from_str("EncodedOptionValues");
        let k_shuffle = NSString::from_str("Shuffle");
        let v_null = NSString::from_str("$null");
        let k_content = NSString::from_str("Content");
        let k_last_set = NSString::from_str("LastSet");
        let k_last_use = NSString::from_str("LastUse");
        let k_type = NSString::from_str("Type");
        let k_desktop = NSString::from_str("Desktop");
        let k_idle = NSString::from_str("Idle");
        let k_linked = NSString::from_str("Linked");
        let v_individual = NSString::from_str("individual");

        let make_entry = || -> *mut AnyObject {
            let choice: *mut AnyObject = msg_send![dict_cls, dictionary];
            let _: () = msg_send![choice, setObject: cfg_bplist, forKey: &*k_config];
            let _: () = msg_send![choice, setObject: empty_files, forKey: &*k_files];
            let _: () = msg_send![choice, setObject: &*v_provider, forKey: &*k_provider];

            let choices: *mut AnyObject = msg_send![arr_cls, arrayWithObject: choice];
            let content: *mut AnyObject = msg_send![dict_cls, dictionary];
            let _: () = msg_send![content, setObject: choices, forKey: &*k_choices];
            let _: () = msg_send![content, setObject: opt_bplist, forKey: &*k_opts];
            let _: () = msg_send![content, setObject: &*v_null, forKey: &*k_shuffle];

            let entry: *mut AnyObject = msg_send![dict_cls, dictionary];
            let _: () = msg_send![entry, setObject: content, forKey: &*k_content];
            let _: () = msg_send![entry, setObject: now_date, forKey: &*k_last_set];
            let _: () = msg_send![entry, setObject: now_date, forKey: &*k_last_use];
            entry
        };

        let update_target_node = |node: *mut AnyObject, include_desktop: bool| {
            if node.is_null() {
                return;
            }
            let is_dict: Bool = msg_send![node, isKindOfClass: dict_cls];
            if !is_dict.as_bool() {
                return;
            }
            let linked_existing: *mut AnyObject = msg_send![node, objectForKey: &*k_linked];
            if !linked_existing.is_null() {
                let _: () = msg_send![node, setObject: make_entry(), forKey: &*k_linked];
            }
            if include_desktop {
                let _: () = msg_send![node, setObject: &*v_individual, forKey: &*k_type];
                let _: () = msg_send![node, removeObjectForKey: &*k_linked];
                let _: () = msg_send![node, setObject: make_entry(), forKey: &*k_desktop];
                let _: () = msg_send![node, setObject: make_entry(), forKey: &*k_idle];
            } else {
                // For AllSpacesAndDisplays: preserve its structure (e.g. Type="idle") while updating Idle + any Desktop
                let _: () = msg_send![node, setObject: make_entry(), forKey: &*k_idle];
                let desktop_existing: *mut AnyObject = msg_send![node, objectForKey: &*k_desktop];
                if !desktop_existing.is_null() {
                    let _: () = msg_send![node, setObject: make_entry(), forKey: &*k_desktop];
                }
            }
        };

        // 1. SystemDefault (inherited by newly created Spaces & displays)
        let sys_default: *mut AnyObject =
            msg_send![root, objectForKey: &*NSString::from_str("SystemDefault")];
        update_target_node(sys_default, true);

        // 2. AllSpacesAndDisplays (controls global Lock Screen / Idle & "Show on all Spaces")
        let all_spaces: *mut AnyObject =
            msg_send![root, objectForKey: &*NSString::from_str("AllSpacesAndDisplays")];
        update_target_node(all_spaces, false);

        // 3. Every Display in `Displays`
        let displays: *mut AnyObject =
            msg_send![root, objectForKey: &*NSString::from_str("Displays")];
        if !displays.is_null() {
            let keys: *mut AnyObject = msg_send![displays, allKeys];
            if !keys.is_null() {
                let count: usize = msg_send![keys, count];
                for i in 0..count {
                    let k: *mut AnyObject = msg_send![keys, objectAtIndex: i];
                    let node: *mut AnyObject = msg_send![displays, objectForKey: k];
                    update_target_node(node, true);
                }
            }
        }

        // 4. Every Space in `Spaces` (both `.Default` and every `.Displays[uuid]`)
        let spaces: *mut AnyObject = msg_send![root, objectForKey: &*NSString::from_str("Spaces")];
        if !spaces.is_null() {
            let space_keys: *mut AnyObject = msg_send![spaces, allKeys];
            if !space_keys.is_null() {
                let k_default = NSString::from_str("Default");
                let k_displays = NSString::from_str("Displays");
                let scount: usize = msg_send![space_keys, count];
                for i in 0..scount {
                    let sk: *mut AnyObject = msg_send![space_keys, objectAtIndex: i];
                    let space_dict: *mut AnyObject = msg_send![spaces, objectForKey: sk];
                    if space_dict.is_null() {
                        continue;
                    }
                    let def_node: *mut AnyObject = msg_send![space_dict, objectForKey: &*k_default];
                    update_target_node(def_node, true);

                    let sp_displays: *mut AnyObject =
                        msg_send![space_dict, objectForKey: &*k_displays];
                    if !sp_displays.is_null() {
                        let dkeys: *mut AnyObject = msg_send![sp_displays, allKeys];
                        if !dkeys.is_null() {
                            let dcount: usize = msg_send![dkeys, count];
                            for j in 0..dcount {
                                let dk: *mut AnyObject = msg_send![dkeys, objectAtIndex: j];
                                let dnode: *mut AnyObject =
                                    msg_send![sp_displays, objectForKey: dk];
                                update_target_node(dnode, true);
                            }
                        }
                    }
                }
            }
        }

        // Serialize updated plist back to binary plist and write atomically
        let out_data: *mut AnyObject = msg_send![
            ser_cls,
            dataWithPropertyList: root,
            format: 200usize,
            options: 0usize,
            error: &mut err
        ];
        if out_data.is_null() {
            return Err("Failed serializing updated macOS Wallpaper Index.plist".to_string());
        }
        let len: usize = msg_send![out_data, length];
        let ptr: *const u8 = msg_send![out_data, bytes];
        if ptr.is_null() || len == 0 {
            return Err("Serialized Index.plist is empty".to_string());
        }
        let bytes = std::slice::from_raw_parts(ptr, len);
        let tmp_path = plist_path.with_extension("plist.wallrus.tmp");
        fs::write(&tmp_path, bytes)
            .and_then(|()| fs::rename(&tmp_path, plist_path))
            .map_err(|e| format!("Failed writing Index.plist: {e}"))?;
        Ok(())
    })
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

        #[unsafe(method(pickWallpaper:))]
        fn pick_wallpaper(&self, _sender: &NSMenuItem) {
            let _ = self.ivars().send_event(UiAction::PickWallpaperFile);
        }

        #[unsafe(method(toggleEnabled:))]
        fn toggle_enabled(&self, _sender: &NSMenuItem) {
            let _ = self.ivars().send_event(UiAction::ToggleEnabled);
        }
    }
);

struct StatusMenu {
    bar: Retained<NSStatusBar>,
    item: Retained<NSStatusItem>,
    inspect: Retained<NSMenuItem>,
    toggle_enabled: Retained<NSMenuItem>,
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
        let (inspect, pick_wallpaper, toggle_enabled) = unsafe {
            // The menu's target is weak. StatusMenu keeps it alive until the status item is removed.
            let inspect = NSMenuItem::initWithTitle_action_keyEquivalent(
                NSMenuItem::alloc(mtm),
                &NSString::from_str("Inspect Wallpaper"),
                Some(sel!(toggleInspect:)),
                &NSString::from_str(""),
            );
            inspect.setTarget(Some(&target));

            let pick_wallpaper = NSMenuItem::initWithTitle_action_keyEquivalent(
                NSMenuItem::alloc(mtm),
                &NSString::from_str("Set New Wallpaper…"),
                Some(sel!(pickWallpaper:)),
                &NSString::from_str(""),
            );
            pick_wallpaper.setTarget(Some(&target));

            let toggle_enabled = NSMenuItem::initWithTitle_action_keyEquivalent(
                NSMenuItem::alloc(mtm),
                &NSString::from_str("Wallrus: On"),
                Some(sel!(toggleEnabled:)),
                &NSString::from_str(""),
            );
            toggle_enabled.setTarget(Some(&target));
            let _: () = msg_send![&*toggle_enabled, setState: 1isize];

            (inspect, pick_wallpaper, toggle_enabled)
        };
        let menu = NSMenu::new(mtm);
        menu.setAutoenablesItems(false);
        menu.addItem(&inspect);
        menu.addItem(&pick_wallpaper);
        menu.addItem(&NSMenuItem::separatorItem(mtm));
        menu.addItem(&toggle_enabled);
        item.setMenu(Some(&menu));
        Some(Self {
            bar,
            item,
            inspect,
            toggle_enabled,
            _target: target,
        })
    }

    fn set_interactive(&self, active: bool) {
        let title = if active { "Pin to Desktop" } else { "Inspect Wallpaper" };
        self.inspect.setTitle(&NSString::from_str(title));
    }

    fn set_enabled(&self, enabled: bool) {
        let title = if enabled { "Wallrus: On" } else { "Wallrus: Off" };
        self.toggle_enabled.setTitle(&NSString::from_str(title));
        unsafe {
            let state_val: isize = if enabled { 1 } else { 0 };
            let _: () = msg_send![&*self.toggle_enabled, setState: state_val];
            let _: () = msg_send![&*self.inspect, setEnabled: Bool::new(enabled)];
        }
    }
}

impl Drop for StatusMenu {
    fn drop(&mut self) {
        self.bar.removeStatusItem(&self.item);
    }
}

/// Opens a native macOS Finder file picker (`NSOpenPanel`) to choose a Three.js `.js`/`.mjs`/`.html` scene.
fn open_macos_wallpaper_picker(initial_dir: Option<&Path>) -> Option<PathBuf> {
    autoreleasepool(|_| unsafe {
        let panel_cls = AnyClass::get(c"NSOpenPanel")?;
        let panel: *mut AnyObject = msg_send![panel_cls, openPanel];
        if panel.is_null() {
            return None;
        }
        let _: () = msg_send![panel, setCanChooseFiles: Bool::YES];
        let _: () = msg_send![panel, setCanChooseDirectories: Bool::NO];
        let _: () = msg_send![panel, setAllowsMultipleSelection: Bool::NO];
        let _: () = msg_send![panel, setTitle: &*NSString::from_str("Choose a Wallrus Three.js Wallpaper")];
        let _: () = msg_send![panel, setPrompt: &*NSString::from_str("Set Wallpaper")];

        // Allow .js, .mjs, .html, .htm files
        if let Some(arr_cls) = AnyClass::get(c"NSMutableArray") {
            let exts: *mut AnyObject = msg_send![arr_cls, array];
            for ext in ["js", "mjs", "html", "htm"] {
                let _: () = msg_send![exts, addObject: &*NSString::from_str(ext)];
            }
            let has_allowed: Bool = msg_send![panel, respondsToSelector: sel!(setAllowedFileTypes:)];
            if has_allowed.as_bool() {
                let _: () = msg_send![panel, setAllowedFileTypes: exts];
            }
        }

        // Open Finder in the current wallpaper's directory (or ~/wallpapers if present)
        let start_dir = initial_dir
            .filter(|d| d.is_dir())
            .map(PathBuf::from)
            .or_else(|| {
                std::env::var_os("HOME")
                    .map(|h| PathBuf::from(h).join("wallpapers"))
                    .filter(|d| d.is_dir())
            });
        if let Some(dir) = start_dir {
            let dir_url = NSURL::fileURLWithPath(&NSString::from_str(&dir.to_string_lossy()));
            let _: () = msg_send![panel, setDirectoryURL: &*dir_url];
        }

        // Bring the modal panel cleanly to the front above other apps
        if let Some(app_cls) = AnyClass::get(c"NSApplication") {
            let app: *mut AnyObject = msg_send![app_cls, sharedApplication];
            if !app.is_null() {
                let has_activate: Bool = msg_send![app, respondsToSelector: sel!(activate)];
                if has_activate.as_bool() {
                    let _: () = msg_send![app, activate];
                }
                let _: () = msg_send![app, activateIgnoringOtherApps: Bool::YES];
            }
        }
        let _: () = msg_send![panel, makeKeyAndOrderFront: std::ptr::null::<AnyObject>()];

        // NSModalResponseOK == 1
        let response: isize = msg_send![panel, runModal];
        if response != 1 {
            return None;
        }
        let url: *mut AnyObject = msg_send![panel, URL];
        if url.is_null() {
            return None;
        }
        let path_ns: *mut AnyObject = msg_send![url, path];
        if path_ns.is_null() {
            return None;
        }
        let cstr: *const std::ffi::c_char = msg_send![path_ns, UTF8String];
        if cstr.is_null() {
            return None;
        }
        let path_str = std::ffi::CStr::from_ptr(cstr).to_string_lossy().into_owned();
        Some(PathBuf::from(path_str))
    })
}

fn hide_macos_desktop_window(window: &tao::window::Window) {
    let ns_win = window.ns_window() as *mut AnyObject;
    if !ns_win.is_null() {
        unsafe {
            let _: () = msg_send![ns_win, orderOut: std::ptr::null::<AnyObject>()];
        }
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

struct DisplaySlot {
    display_id: u32,
    ns_frame: CGRect,
    cg_bounds: CGRect,
    is_primary: bool,
    window: tao::window::Window,
    webview: wry::WebView,
}

fn create_display_slot(
    target: &EventLoopWindowTarget<UiAction>,
    info: MacScreenInfo,
    is_primary: bool,
    url: &str,
    state: &Arc<Mutex<SharedDaemonState>>,
    scene_source: &Arc<RwLock<SceneSourceState>>,
    ui_tx: &std::sync::mpsc::Sender<UiAction>,
) -> Result<DisplaySlot, String> {
    let window = WindowBuilder::new()
        .with_title("wallrus")
        .with_decorations(false)
        .with_inner_size(tao::dpi::LogicalSize::new(
            info.ns_frame.size.width,
            info.ns_frame.size.height,
        ))
        .build(target)
        .map_err(|e| format!("Failed creating macOS desktop window for display {}: {e}", info.display_id))?;
    sync_macos_full_screen_frame_for_rect(&window, info.ns_frame);

    let ipc_state = Arc::clone(state);
    let ipc_src = Arc::clone(scene_source);
    let ipc_ui_tx = ui_tx.clone();
    let display_id = info.display_id;
    let init_script = format!(
        "window.__wallrusMacBackdrop = true; window.__wallrusDisplayId = {}; window.__wallrusPrimaryScreen = {};",
        display_id,
        if is_primary { "true" } else { "false" }
    );

    let webview = WebViewBuilder::new()
        .with_url(url)
        .with_initialization_script(&init_script)
        .with_background_color((6, 9, 19, 255))
        .with_ipc_handler(move |req| {
            let body = req.body();
            let was_queued = ipc_state.lock().unwrap().initial_scene_queued;
            handle_webview_ipc(body, &ipc_state, &ipc_src, &ipc_ui_tx);
            if was_queued && body.contains("\"host_ready\"") {
                let _ = ipc_ui_tx.send(UiAction::SyncDisplayScene { display_id });
            }
        })
        .build(&window)
        .map_err(|e| format!("Failed building WKWebView for display {display_id}: {e}"))?;

    let mut dummy_prev: usize = 0;
    configure_macos_desktop_window(&window, info.ns_frame, false, &mut dummy_prev);

    Ok(DisplaySlot {
        display_id: info.display_id,
        ns_frame: info.ns_frame,
        cg_bounds: info.cg_bounds,
        is_primary,
        window,
        webview,
    })
}

fn update_display_status(state: &Arc<Mutex<SharedDaemonState>>, slots: &[DisplaySlot]) {
    let mut st = state.lock().unwrap();
    if let Some(primary) = slots.first() {
        st.width = primary.ns_frame.size.width as i32;
        st.height = primary.ns_frame.size.height as i32;
    }
    if slots.len() > 1 {
        let dims: Vec<String> = slots
            .iter()
            .map(|s| format!("{}x{}", s.ns_frame.size.width as i32, s.ns_frame.size.height as i32))
            .collect();
        st.monitor = format!("{} displays ({})", slots.len(), dims.join(" + "));
    }
}

fn pick_display_for_cursor(slots: &[DisplaySlot], cx: f32, cy: f32) -> Option<u32> {
    let x = cx as f64;
    let y = cy as f64;
    for slot in slots {
        let b = slot.cg_bounds;
        if x >= b.origin.x
            && x < b.origin.x + b.size.width
            && y >= b.origin.y
            && y < b.origin.y + b.size.height
        {
            return Some(slot.display_id);
        }
    }
    slots.first().map(|s| s.display_id)
}

#[allow(clippy::too_many_arguments)]
fn reconcile_displays(
    target: &EventLoopWindowTarget<UiAction>,
    slots: &mut Vec<DisplaySlot>,
    interactive_display_id: &mut Option<u32>,
    prev_front_app: &mut usize,
    wallrus_enabled: bool,
    url: &str,
    state: &Arc<Mutex<SharedDaemonState>>,
    scene_source: &Arc<RwLock<SceneSourceState>>,
    ui_tx: &std::sync::mpsc::Sender<UiAction>,
) {
    let current = enumerate_macos_screens();
    let current_ids: Vec<u32> = current.iter().map(|s| s.display_id).collect();

    // Remove slots for disconnected displays
    let had_count = slots.len();
    slots.retain(|slot| current_ids.contains(&slot.display_id));
    if let Some(inter_id) = *interactive_display_id {
        if !current_ids.contains(&inter_id) {
            *interactive_display_id = None;
            let mut st = state.lock().unwrap();
            st.interactive = false;
            st.current_layer = "desktop".to_string();
        }
    }

    // Update existing slots if screen geometry changed or WindowServer clamped the frame
    for info in &current {
        if let Some(slot) = slots.iter_mut().find(|s| s.display_id == info.display_id) {
            let geom_changed =
                !rects_approx_eq(slot.ns_frame, info.ns_frame) || !rects_approx_eq(slot.cg_bounds, info.cg_bounds);
            let frame_drifted = ns_window_frame(&slot.window)
                .is_some_and(|actual| !rects_approx_eq(actual, info.ns_frame));
            slot.ns_frame = info.ns_frame;
            slot.cg_bounds = info.cg_bounds;
            if wallrus_enabled && (geom_changed || frame_drifted) {
                let is_inter = *interactive_display_id == Some(slot.display_id);
                sync_macos_full_screen_frame_for_rect(&slot.window, slot.ns_frame);
                if !is_inter {
                    configure_macos_desktop_window(&slot.window, slot.ns_frame, false, prev_front_app);
                }
            }
        } else {
            // Newly connected display: spawn a live desktop window & WebView for it
            let is_primary = slots.is_empty();
            if let Ok(slot) =
                create_display_slot(target, *info, is_primary, url, state, scene_source, ui_tx)
            {
                if !wallrus_enabled {
                    hide_macos_desktop_window(&slot.window);
                }
                slots.push(slot);
            }
        }
    }

    // Keep primary display first and keep __wallrusPrimaryScreen accurate
    let main_id = current.first().map(|s| s.display_id);
    slots.sort_by_key(|s| (Some(s.display_id) != main_id, s.display_id));
    for (idx, slot) in slots.iter_mut().enumerate() {
        let should_be_primary = idx == 0;
        if slot.is_primary != should_be_primary {
            slot.is_primary = should_be_primary;
            let js = format!(
                "window.__wallrusPrimaryScreen = {};",
                if should_be_primary { "true" } else { "false" }
            );
            let _ = slot.webview.evaluate_script(&js);
        }
    }

    if slots.len() != had_count {
        update_display_status(state, slots);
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

    let initial_screens = enumerate_macos_screens();
    let primary_info = initial_screens[0];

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
        st.width = primary_info.ns_frame.size.width as i32;
        st.height = primary_info.ns_frame.size.height as i32;
        st.system = initial_snap;
    }

    let backdrop_worker = MacBackdropWorker::spawn(Arc::clone(&state));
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

    let url = format!("http://127.0.0.1:{http_port}/");
    let mut slots: Vec<DisplaySlot> = Vec::new();
    for (idx, info) in initial_screens.iter().enumerate() {
        let slot = create_display_slot(
            &event_loop,
            *info,
            idx == 0,
            &url,
            &state,
            &scene_source,
            &ui_tx,
        )?;
        slots.push(slot);
    }
    update_display_status(&state, &slots);

    let mut prev_front_app: usize = 0;
    let mut interactive_display_id: Option<u32> = None;
    let mut wallrus_enabled: bool = true;

    let mut power_mon = PowerMonitor::new(
        cfg.fps_limit,
        cfg.pause_when_fullscreen,
        cfg.pause_when_locked,
    );
    let mut tick_counter: u64 = 0;
    let mut next_tick = Instant::now() + Duration::from_millis(33);
    let mut status_menu = None;

    event_loop.run(move |event, target, control_flow| {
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
                    for (idx, slot) in slots.iter().enumerate() {
                        // Primary slot reports SceneLoaded for the pending request; secondary slots load silently (request_id = 0).
                        let rid = if idx == 0 { request_id } else { 0 };
                        let js = format!(
                            "window.__wallrusBridge && window.__wallrusBridge.loadScene({version}, {rid}, {html_lit}, {pose_json}, {filename_json});"
                        );
                        let _ = slot.webview.evaluate_script(&js);
                    }
                }
                UiAction::SyncDisplayScene { display_id } => {
                    if let Some(slot) = slots.iter().find(|s| s.display_id == display_id) {
                        let active_scene = state.lock().unwrap().active_scene.clone();
                        let (is_html, saved_pose, filename) = if let Some(path) = active_scene {
                            (
                                is_html_scene(&path),
                                lookup_saved_pose(&path),
                                scene_filename(&path),
                            )
                        } else {
                            (false, None, "scene.js".to_string())
                        };
                        let version = SystemTime::now()
                            .duration_since(UNIX_EPOCH)
                            .map(|d| d.as_millis())
                            .unwrap_or(1);
                        let pose_json = serde_json::to_string(&saved_pose).unwrap_or("null".into());
                        let filename_json =
                            serde_json::to_string(&filename).unwrap_or("null".into());
                        let html_lit = if is_html { "true" } else { "false" };
                        let js = format!(
                            "window.__wallrusBridge && window.__wallrusBridge.loadScene({version}, 0, {html_lit}, {pose_json}, {filename_json});"
                        );
                        let _ = slot.webview.evaluate_script(&js);
                    }
                }
                UiAction::SyncCameraPose(pose) => {
                    let pose_json = serde_json::to_string(&pose).unwrap_or("null".into());
                    let js = format!(
                        "window.__wallrusBridge && window.__wallrusBridge.applyCameraPose({pose_json});"
                    );
                    for slot in &slots {
                        if interactive_display_id == Some(slot.display_id) {
                            continue;
                        }
                        let _ = slot.webview.evaluate_script(&js);
                    }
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
                    for slot in &slots {
                        let _ = slot.webview.evaluate_script(&js);
                    }
                }
                UiAction::RefreshHud { position, theme } => {
                    hotkey_mgr.rebind(&load_persistent_state().shortcut);
                    if let (Ok(pos_json), Ok(thm_json)) =
                        (serde_json::to_string(&position), serde_json::to_string(&theme))
                    {
                        let js = format!(
                            "window.__wallrusBridge && window.__wallrusBridge.refreshHud({pos_json}, {thm_json});"
                        );
                        for slot in &slots {
                            let _ = slot.webview.evaluate_script(&js);
                        }
                    }
                }
                UiAction::SetInteractive(mode_req) => {
                    if !wallrus_enabled {
                        return;
                    }
                    let next_active = {
                        let st = state.lock().unwrap();
                        match mode_req {
                            InteractiveModeReq::Toggle => !st.interactive,
                            InteractiveModeReq::On => true,
                            InteractiveModeReq::Off => false,
                        }
                    };
                    if next_active {
                        let (cx, cy) = collector.sample_cursor();
                        let target_id = interactive_display_id
                            .or_else(|| pick_display_for_cursor(&slots, cx, cy));
                        interactive_display_id = target_id;
                        if let Some(slot) =
                            target_id.and_then(|id| slots.iter().find(|s| s.display_id == id))
                        {
                            configure_macos_desktop_window(
                                &slot.window,
                                slot.ns_frame,
                                true,
                                &mut prev_front_app,
                            );
                            let _ = slot.webview.evaluate_script(
                                "window.__wallrusBridge && window.__wallrusBridge.setInteractive(true);",
                            );
                        }
                    } else {
                        let target_id = interactive_display_id.take();
                        if let Some(slot) = target_id
                            .and_then(|id| slots.iter().find(|s| s.display_id == id))
                            .or_else(|| slots.first())
                        {
                            configure_macos_desktop_window(
                                &slot.window,
                                slot.ns_frame,
                                false,
                                &mut prev_front_app,
                            );
                            let _ = slot.webview.evaluate_script(
                                "window.__wallrusBridge && window.__wallrusBridge.setInteractive(false);",
                            );
                        }
                    }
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
                }
                UiAction::ForwardKey(k) => {
                    if let Ok(kj) = serde_json::to_string(&k) {
                        let js = format!(
                            "window.__wallrusBridge && window.__wallrusBridge.triggerKey({kj});"
                        );
                        for slot in &slots {
                            let _ = slot.webview.evaluate_script(&js);
                        }
                    }
                }
                UiAction::RelayKey { key, origin } => {
                    if let (Ok(kj), Ok(oj)) = (serde_json::to_string(&key), serde_json::to_string(&origin)) {
                        let js = format!(
                            "window.__wallrusBridge && window.__wallrusBridge.relayKey && window.__wallrusBridge.relayKey({kj}, {oj});"
                        );
                        for slot in &slots {
                            let _ = slot.webview.evaluate_script(&js);
                        }
                    }
                }
                UiAction::KeyState { key, down } => {
                    if let Ok(kj) = serde_json::to_string(&key) {
                        let down_lit = if down { "true" } else { "false" };
                        let js = format!(
                            "window.__wallrusBridge && window.__wallrusBridge.setKeyState({kj}, {down_lit});"
                        );
                        for slot in &slots {
                            let _ = slot.webview.evaluate_script(&js);
                        }
                    }
                }
                UiAction::DispatchEvent { name, payload } => {
                    if let (Ok(n), Ok(p)) =
                        (serde_json::to_string(&name), serde_json::to_string(&payload))
                    {
                        let js = format!(
                            "window.__wallrusBridge && window.__wallrusBridge.dispatchEvent({n}, {p});"
                        );
                        for slot in &slots {
                            let _ = slot.webview.evaluate_script(&js);
                        }
                    }
                }
                UiAction::CaptureScreenshot { request_id } => {
                    let js = format!(
                        "window.__wallrusBridge && window.__wallrusBridge.captureScreenshot({request_id});"
                    );
                    if let Some(slot) = interactive_display_id
                        .and_then(|id| slots.iter().find(|s| s.display_id == id))
                        .or_else(|| slots.first())
                    {
                        let _ = slot.webview.evaluate_script(&js);
                    }
                }
                UiAction::SyncDesktopBackdrop { revision, jpeg } => {
                    backdrop_worker.submit(revision, jpeg);
                }
                UiAction::ToggleEnabled => {
                    wallrus_enabled = !wallrus_enabled;
                    if !wallrus_enabled {
                        // Exit interactive mode first if active
                        if let Some(inter_id) = interactive_display_id.take() {
                            if let Some(slot) = slots.iter().find(|s| s.display_id == inter_id) {
                                configure_macos_desktop_window(
                                    &slot.window,
                                    slot.ns_frame,
                                    false,
                                    &mut prev_front_app,
                                );
                                let _ = slot.webview.evaluate_script(
                                    "window.__wallrusBridge && window.__wallrusBridge.setInteractive(false);",
                                );
                            }
                            if let Some(menu) = &status_menu {
                                menu.set_interactive(false);
                            }
                        }
                        for slot in &slots {
                            hide_macos_desktop_window(&slot.window);
                            let _ = slot.webview.evaluate_script(
                                "window.__wallrusBridge && window.__wallrusBridge.setPowerPolicy(true, 0);",
                            );
                        }
                        {
                            let mut st = state.lock().unwrap();
                            st.interactive = false;
                            st.current_layer = "paused-off".to_string();
                            st.power_paused = true;
                            st.power_pause_reason = Some("wallrus toggled off".to_string());
                        }
                    } else {
                        let pstate = power_mon.evaluate(false);
                        let js = format!(
                            "window.__wallrusBridge && window.__wallrusBridge.setPowerPolicy({}, {});",
                            if pstate.paused { "true" } else { "false" },
                            pstate.suggested_fps
                        );
                        for slot in &slots {
                            configure_macos_desktop_window(
                                &slot.window,
                                slot.ns_frame,
                                false,
                                &mut prev_front_app,
                            );
                            let _ = slot.webview.evaluate_script(&js);
                        }
                        {
                            let mut st = state.lock().unwrap();
                            st.current_layer = "desktop".to_string();
                            st.power_paused = pstate.paused;
                            st.power_pause_reason = pstate.reason;
                        }
                    }
                    if let Some(menu) = &status_menu {
                        menu.set_enabled(wallrus_enabled);
                    }
                }
                UiAction::PickWallpaperFile => {
                    let initial_dir = state
                        .lock()
                        .unwrap()
                        .active_scene
                        .as_ref()
                        .and_then(|p| p.parent().map(PathBuf::from));
                    if let Some(chosen) = open_macos_wallpaper_picker(initial_dir.as_deref()) {
                        let canonical = fs::canonicalize(&chosen).unwrap_or(chosen);
                        if !wallrus_enabled {
                            wallrus_enabled = true;
                            let pstate = power_mon.evaluate(false);
                            let js = format!(
                                "window.__wallrusBridge && window.__wallrusBridge.setPowerPolicy({}, {});",
                                if pstate.paused { "true" } else { "false" },
                                pstate.suggested_fps
                            );
                            for slot in &slots {
                                configure_macos_desktop_window(
                                    &slot.window,
                                    slot.ns_frame,
                                    false,
                                    &mut prev_front_app,
                                );
                                let _ = slot.webview.evaluate_script(&js);
                            }
                            if let Some(menu) = &status_menu {
                                menu.set_enabled(true);
                            }
                        }
                        {
                            let mut src = scene_source.write().unwrap();
                            src.staging_path = Some(canonical.clone());
                        }
                        let req_id = {
                            let mut st = state.lock().unwrap();
                            let id = st.next_request_id;
                            st.next_request_id += 1;
                            st.pending_loads.insert(
                                id,
                                PendingLoad {
                                    candidate_path: canonical.clone(),
                                    reply: None,
                                },
                            );
                            id
                        };
                        let is_html = is_html_scene(&canonical);
                        let saved_pose = lookup_saved_pose(&canonical);
                        let filename = scene_filename(&canonical);
                        let version = SystemTime::now()
                            .duration_since(UNIX_EPOCH)
                            .map(|d| d.as_millis())
                            .unwrap_or(1);
                        let pose_json = serde_json::to_string(&saved_pose).unwrap_or("null".into());
                        let filename_json =
                            serde_json::to_string(&filename).unwrap_or("null".into());
                        let html_lit = if is_html { "true" } else { "false" };
                        for (idx, slot) in slots.iter().enumerate() {
                            let rid = if idx == 0 { req_id } else { 0 };
                            let js = format!(
                                "window.__wallrusBridge && window.__wallrusBridge.loadScene({version}, {rid}, {html_lit}, {pose_json}, {filename_json});"
                            );
                            let _ = slot.webview.evaluate_script(&js);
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
            if wallrus_enabled && (tick_counter == 1 || tick_counter == 8 || tick_counter == 30) {
                for slot in &slots {
                    sync_macos_full_screen_frame_for_rect(&slot.window, slot.ns_frame);
                }
            }

            if tick_counter.is_multiple_of(30) {
                reconcile_displays(
                    target,
                    &mut slots,
                    &mut interactive_display_id,
                    &mut prev_front_app,
                    wallrus_enabled,
                    &url,
                    &state,
                    &scene_source,
                    &ui_tx,
                );
                if !wallrus_enabled {
                    if *control_flow != ControlFlow::Exit {
                        *control_flow = ControlFlow::WaitUntil(next_tick);
                    }
                    return;
                }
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
                    for slot in &slots {
                        let local_x = snap.cursor_x - (slot.cg_bounds.origin.x as f32);
                        let local_y = snap.cursor_y - (slot.cg_bounds.origin.y as f32);
                        let js = format!(
                            "window.__wallrusBridge && (window.__wallrusBridge.setPowerPolicy({}, {}), window.__wallrusBridge.updateSystem({sys_json}, {local_x}, {local_y}));",
                            if pstate.paused { "true" } else { "false" },
                            pstate.suggested_fps,
                        );
                        let _ = slot.webview.evaluate_script(&js);
                    }
                }
            } else {
                let (is_inter, paused) = {
                    let st = state.lock().unwrap();
                    (st.interactive, st.power_paused)
                };
                if wallrus_enabled && !is_inter && !paused {
                    let (cx, cy) = collector.sample_cursor();
                    for slot in &slots {
                        let local_x = cx - (slot.cg_bounds.origin.x as f32);
                        let local_y = cy - (slot.cg_bounds.origin.y as f32);
                        let js = format!(
                            "window.__wallrusBridge && window.__wallrusBridge.updateSystem({{}}, {local_x}, {local_y});"
                        );
                        let _ = slot.webview.evaluate_script(&js);
                    }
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
    target_frame: CGRect,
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
        let _: () = msg_send![ns_win, setCanHide: Bool::NO];
        let _: () = msg_send![ns_win, setHidesOnDeactivate: Bool::NO];
        let _: () = msg_send![ns_win, setExcludedFromWindowsMenu: Bool::YES];

        // Force edge-to-edge full screen frame on this display (including behind macOS Menu Bar & Notch!)
        let mut full_size: Option<CGSize> = None;
        if target_frame.size.width > 100.0 && target_frame.size.height > 100.0 {
            // CRITICAL: tao's `with_decorations(false)` keeps `NSWindowStyleMaskResizable` (8), which causes
            // macOS WindowServer to clamp the window 42pt below the Menu Bar / Camera Notch (`Y = 42, Height = 904`)!
            // Setting pure `NSWindowStyleMaskBorderless` (0) allows true edge-to-edge rendering,
            // while `TaoWindow` still overrides `canBecomeKeyWindow -> YES` for Interactive Spotlight Mode!
            let _: () = msg_send![ns_win, setStyleMask: 0usize];
            let _: () = msg_send![ns_win, setFrame: target_frame, display: Bool::YES];
            full_size = Some(target_frame.size);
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
