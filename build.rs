fn main() {
    #[cfg(target_os = "linux")]
    {
        pkg_config::Config::new()
            .atleast_version("0.5")
            .probe("gtk-layer-shell-0")
            .expect("gtk-layer-shell-0 development headers are required on Linux");
    }
}
