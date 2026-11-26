//! Safe FFI bindings to `libgtk-layer-shell` compatible directly with `gtk = "0.19"`.
use gtk::gdk;
use gtk::glib::translate::ToGlibPtr;
use std::ffi::CString;
use std::os::raw::{c_char, c_int};

#[repr(C)]
#[derive(Debug, Copy, Clone, PartialEq, Eq)]
#[allow(dead_code)]
pub enum Layer {
    Background = 0,
    Bottom = 1,
    Top = 2,
    Overlay = 3,
}

#[repr(C)]
#[derive(Debug, Copy, Clone, PartialEq, Eq)]
pub enum Edge {
    Left = 0,
    Right = 1,
    Top = 2,
    Bottom = 3,
}

#[repr(C)]
#[derive(Debug, Copy, Clone, PartialEq, Eq)]
#[allow(dead_code)]
pub enum KeyboardMode {
    None = 0,
    Exclusive = 1,
    OnDemand = 2,
}

extern "C" {
    fn gtk_layer_is_supported() -> c_int;
    fn gtk_layer_init_for_window(window: *mut gtk::ffi::GtkWindow);
    fn gtk_layer_set_namespace(window: *mut gtk::ffi::GtkWindow, name_space: *const c_char);
    fn gtk_layer_set_layer(window: *mut gtk::ffi::GtkWindow, layer: Layer);
    fn gtk_layer_set_monitor(
        window: *mut gtk::ffi::GtkWindow,
        monitor: *mut gdk::ffi::GdkMonitor,
    );
    fn gtk_layer_set_anchor(window: *mut gtk::ffi::GtkWindow, edge: Edge, anchor_to_edge: c_int);
    fn gtk_layer_set_exclusive_zone(window: *mut gtk::ffi::GtkWindow, exclusive_zone: c_int);
    fn gtk_layer_set_keyboard_mode(window: *mut gtk::ffi::GtkWindow, mode: KeyboardMode);
    fn gtk_layer_try_force_commit(window: *mut gtk::ffi::GtkWindow);
}

pub fn is_supported() -> bool {
    unsafe { gtk_layer_is_supported() != 0 }
}

pub fn init_for_window(window: &gtk::Window) {
    let ptr: *mut gtk::ffi::GtkWindow = window.to_glib_none().0;
    unsafe { gtk_layer_init_for_window(ptr) };
}

pub fn set_namespace(window: &gtk::Window, namespace: &str) {
    let ptr: *mut gtk::ffi::GtkWindow = window.to_glib_none().0;
    if let Ok(cs) = CString::new(namespace) {
        unsafe { gtk_layer_set_namespace(ptr, cs.as_ptr()) };
    }
}

pub fn set_layer(window: &gtk::Window, layer: Layer) {
    let ptr: *mut gtk::ffi::GtkWindow = window.to_glib_none().0;
    unsafe { gtk_layer_set_layer(ptr, layer) };
}

pub fn set_monitor(window: &gtk::Window, monitor: &gdk::Monitor) {
    let win_ptr: *mut gtk::ffi::GtkWindow = window.to_glib_none().0;
    let mon_ptr: *mut gdk::ffi::GdkMonitor = monitor.to_glib_none().0;
    unsafe { gtk_layer_set_monitor(win_ptr, mon_ptr) };
}

pub fn anchor_all_edges(window: &gtk::Window) {
    let ptr: *mut gtk::ffi::GtkWindow = window.to_glib_none().0;
    unsafe {
        gtk_layer_set_anchor(ptr, Edge::Left, 1);
        gtk_layer_set_anchor(ptr, Edge::Right, 1);
        gtk_layer_set_anchor(ptr, Edge::Top, 1);
        gtk_layer_set_anchor(ptr, Edge::Bottom, 1);
    }
}

pub fn set_exclusive_zone(window: &gtk::Window, zone: i32) {
    let ptr: *mut gtk::ffi::GtkWindow = window.to_glib_none().0;
    unsafe { gtk_layer_set_exclusive_zone(ptr, zone as c_int) };
}

pub fn set_keyboard_mode(window: &gtk::Window, mode: KeyboardMode) {
    let ptr: *mut gtk::ffi::GtkWindow = window.to_glib_none().0;
    unsafe { gtk_layer_set_keyboard_mode(ptr, mode) };
}

pub fn force_commit(window: &gtk::Window) {
    let ptr: *mut gtk::ffi::GtkWindow = window.to_glib_none().0;
    unsafe { gtk_layer_try_force_commit(ptr) };
}
