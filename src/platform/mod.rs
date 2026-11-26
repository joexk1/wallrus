#[cfg(target_os = "linux")]
pub mod layer_shell;
#[cfg(target_os = "linux")]
pub mod linux;

#[cfg(target_os = "macos")]
pub mod macos;

use std::path::PathBuf;

pub struct DaemonRunConfig {
    pub initial_scene: Option<PathBuf>,
    pub monitor: Option<String>,
    #[allow(dead_code)]
    pub resting_layer: String,
    pub fps_limit: u32,
    pub pause_when_fullscreen: bool,
    pub pause_when_locked: bool,
}

pub fn run_daemon(cfg: DaemonRunConfig) -> Result<(), String> {
    #[cfg(target_os = "linux")]
    {
        linux::run_linux_daemon(cfg)
    }
    #[cfg(target_os = "macos")]
    {
        macos::run_macos_daemon(cfg)
    }
    #[cfg(not(any(target_os = "linux", target_os = "macos")))]
    {
        let _ = cfg;
        Err("Unsupported platform: wallrus targets Linux and macOS".to_string())
    }
}
