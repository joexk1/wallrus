use crate::ipc::SystemSnapshot;
#[cfg(target_os = "linux")]
use std::fs;
#[cfg(target_os = "linux")]
use std::io::{Read, Write};
#[cfg(target_os = "linux")]
use std::os::unix::net::UnixStream;
use std::path::PathBuf;
#[cfg(target_os = "linux")]
use std::time::Duration;

#[cfg(target_os = "macos")]
#[repr(C)]
#[derive(Copy, Clone, Default)]
struct CGPoint {
    x: f64,
    y: f64,
}

#[cfg(target_os = "macos")]
#[link(name = "CoreGraphics", kind = "framework")]
extern "C" {
    fn CGEventCreate(source: *const std::ffi::c_void) -> *mut std::ffi::c_void;
    fn CGEventGetLocation(event: *mut std::ffi::c_void) -> CGPoint;
}

#[cfg(target_os = "macos")]
#[link(name = "CoreFoundation", kind = "framework")]
extern "C" {
    fn CFRelease(cf: *const std::ffi::c_void);
}

pub struct SystemCollector {
    #[allow(dead_code)]
    hypr_socket: Option<PathBuf>,
    last_cursor: (f32, f32),
}

impl SystemCollector {
    pub fn new() -> Self {
        let hypr_socket = Self::detect_hyprland_socket();
        Self {
            hypr_socket,
            last_cursor: (960.0, 540.0),
        }
    }

    #[cfg(target_os = "linux")]
    fn detect_hyprland_socket() -> Option<PathBuf> {
        let sig = std::env::var("HYPRLAND_INSTANCE_SIGNATURE").ok()?;
        if let Ok(runtime) = std::env::var("XDG_RUNTIME_DIR") {
            let p = PathBuf::from(&runtime)
                .join("hypr")
                .join(&sig)
                .join(".socket.sock");
            if p.exists() {
                return Some(p);
            }
        }
        let fallback = PathBuf::from("/tmp/hypr").join(&sig).join(".socket.sock");
        if fallback.exists() {
            return Some(fallback);
        }
        None
    }

    #[cfg(not(target_os = "linux"))]
    fn detect_hyprland_socket() -> Option<PathBuf> {
        None
    }

    #[allow(dead_code)]
    pub fn set_fallback_cursor(&mut self, x: f32, y: f32) {
        if self.hypr_socket.is_none() {
            self.last_cursor = (x, y);
        }
    }

    #[allow(dead_code)]
    pub fn has_native_socket(&self) -> bool {
        self.hypr_socket.is_some()
    }

    pub fn sample_cursor(&mut self) -> (f32, f32) {
        #[cfg(target_os = "linux")]
        {
            if let Some(ref sock) = self.hypr_socket {
                if let Ok(mut stream) = UnixStream::connect(sock) {
                    let _ = stream.set_read_timeout(Some(Duration::from_millis(15)));
                    let _ = stream.set_write_timeout(Some(Duration::from_millis(15)));
                    if stream.write_all(b"cursorpos").is_ok() {
                        let mut buf = [0u8; 64];
                        if let Ok(n) = stream.read(&mut buf) {
                            if let Ok(s) = std::str::from_utf8(&buf[..n]) {
                                let mut parts = s.trim().split(',');
                                if let (Some(xs), Some(ys)) = (parts.next(), parts.next()) {
                                    if let (Ok(x), Ok(y)) =
                                        (xs.trim().parse::<f32>(), ys.trim().parse::<f32>())
                                    {
                                        self.last_cursor = (x, y);
                                    }
                                }
                            }
                        }
                    }
                }
            }
        }

        #[cfg(target_os = "macos")]
        unsafe {
            let ev = CGEventCreate(std::ptr::null());
            if !ev.is_null() {
                let pt = CGEventGetLocation(ev);
                CFRelease(ev as *const std::ffi::c_void);
                self.last_cursor = (pt.x as f32, pt.y as f32);
            }
        }

        self.last_cursor
    }

    pub fn sample_all(&mut self) -> SystemSnapshot {
        let (cursor_x, cursor_y) = self.sample_cursor();
        let cpu_load = Self::read_cpu_load();
        let mem_percent = Self::read_mem_percent();
        let (hour, minute, second) = Self::local_hms();
        let day_progress =
            ((hour as f32) * 3600.0 + (minute as f32) * 60.0 + (second as f32)) / 86400.0;
        let is_night = !(6..20).contains(&hour);

        SystemSnapshot {
            cpu_load,
            mem_percent,
            hour,
            minute,
            second,
            day_progress,
            is_night,
            cursor_x,
            cursor_y,
        }
    }

    fn read_cpu_load() -> f32 {
        unsafe {
            let mut avg: f64 = 0.0;
            if libc::getloadavg(&mut avg as *mut f64, 1) == 1 {
                return avg as f32;
            }
        }
        0.0
    }

    #[cfg(target_os = "linux")]
    fn read_mem_percent() -> f32 {
        if let Ok(s) = fs::read_to_string("/proc/meminfo") {
            let mut total_kb = 0.0f32;
            let mut avail_kb = 0.0f32;
            for line in s.lines() {
                if let Some(rest) = line.strip_prefix("MemTotal:") {
                    total_kb = rest
                        .split_whitespace()
                        .next()
                        .and_then(|v| v.parse().ok())
                        .unwrap_or(0.0);
                } else if let Some(rest) = line.strip_prefix("MemAvailable:") {
                    avail_kb = rest
                        .split_whitespace()
                        .next()
                        .and_then(|v| v.parse().ok())
                        .unwrap_or(0.0);
                }
                if total_kb > 0.0 && avail_kb > 0.0 {
                    break;
                }
            }
            if total_kb > 0.0 {
                return ((total_kb - avail_kb) / total_kb * 100.0).clamp(0.0, 100.0);
            }
        }
        0.0
    }

    #[cfg(target_os = "macos")]
    fn read_mem_percent() -> f32 {
        // Lightweight macOS memory pressure approximation via vm_page_free_target / total RAM
        unsafe {
            let mut memsize: u64 = 0;
            let mut len = std::mem::size_of::<u64>();
            if libc::sysctlbyname(
                c"hw.memsize".as_ptr(),
                &mut memsize as *mut u64 as *mut libc::c_void,
                &mut len,
                std::ptr::null_mut(),
                0,
            ) == 0
                && memsize > 0
            {
                let mut free_pages: u32 = 0;
                let mut flen = std::mem::size_of::<u32>();
                let mut page_size: u64 = 16384;
                let mut plen = std::mem::size_of::<u64>();
                let _ = libc::sysctlbyname(
                    c"hw.pagesize".as_ptr(),
                    &mut page_size as *mut u64 as *mut libc::c_void,
                    &mut plen,
                    std::ptr::null_mut(),
                    0,
                );
                if libc::sysctlbyname(
                    c"vm.page_free_count".as_ptr(),
                    &mut free_pages as *mut u32 as *mut libc::c_void,
                    &mut flen,
                    std::ptr::null_mut(),
                    0,
                ) == 0
                {
                    let free_bytes = (free_pages as u64).saturating_mul(page_size);
                    let used = memsize.saturating_sub(free_bytes) as f32;
                    return (used / (memsize as f32) * 100.0).clamp(0.0, 100.0);
                }
            }
        }
        35.0
    }

    #[cfg(not(any(target_os = "linux", target_os = "macos")))]
    fn read_mem_percent() -> f32 {
        0.0
    }

    fn local_hms() -> (u32, u32, u32) {
        unsafe {
            let mut now: libc::time_t = 0;
            libc::time(&mut now);
            let mut tm: libc::tm = std::mem::zeroed();
            libc::localtime_r(&now, &mut tm);
            (
                tm.tm_hour.max(0) as u32,
                tm.tm_min.max(0) as u32,
                tm.tm_sec.max(0) as u32,
            )
        }
    }
}
