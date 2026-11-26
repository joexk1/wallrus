//! Model Context Protocol (MCP) stdio JSON-RPC 2.0 server for AI coding agents.
use crate::contract::AGENT_SCENE_CONTRACT_MD;
use crate::ensure_daemon_and_set_scene;
use crate::ipc::{send_request, DaemonRequest, DaemonResponse, InteractiveModeReq};
use serde_json::{json, Value};
use std::fs;
use std::io::{self, BufRead, Write};
use std::path::PathBuf;
use std::time::Duration;

pub fn run_mcp_stdio_server() -> Result<(), String> {
    let stdin = io::stdin();
    let mut stdout = io::stdout();

    for line in stdin.lock().lines() {
        let line = match line {
            Ok(l) if !l.trim().is_empty() => l,
            Ok(_) => continue,
            Err(_) => break,
        };

        let Ok(req) = serde_json::from_str::<Value>(&line) else {
            continue;
        };

        let method = req.get("method").and_then(|m| m.as_str()).unwrap_or("");
        let id = req.get("id").cloned();
        let params = req.get("params").cloned().unwrap_or_else(|| json!({}));

        let Some(req_id) = id else {
            continue;
        };

        let response = match method {
            "initialize" => {
                let client_proto = params
                    .get("protocolVersion")
                    .and_then(|v| v.as_str())
                    .unwrap_or("2024-11-05");
                json!({
                    "jsonrpc": "2.0",
                    "id": req_id,
                    "result": {
                        "protocolVersion": client_proto,
                        "capabilities": {
                            "tools": {}
                        },
                        "serverInfo": {
                            "name": "wallrus",
                            "version": env!("CARGO_PKG_VERSION")
                        },
                        "instructions": "Call get_scene_contract first, then set_wallpaper_scene with a path or inline JS module code, and call capture_scene_screenshot to visually inspect the rendered WebGL wallpaper."
                    }
                })
            }
            "ping" => json!({ "jsonrpc": "2.0", "id": req_id, "result": {} }),
            "tools/list" => json!({
                "jsonrpc": "2.0",
                "id": req_id,
                "result": {
                    "tools": mcp_tool_definitions()
                }
            }),
            "tools/call" => {
                let tool_name = params.get("name").and_then(|n| n.as_str()).unwrap_or("");
                let args = params.get("arguments").cloned().unwrap_or_else(|| json!({}));
                let (is_err, text) = dispatch_mcp_tool(tool_name, args);
                json!({
                    "jsonrpc": "2.0",
                    "id": req_id,
                    "result": {
                        "content": [{ "type": "text", "text": text }],
                        "isError": is_err
                    }
                })
            }
            _ => json!({
                "jsonrpc": "2.0",
                "id": req_id,
                "error": { "code": -32601, "message": format!("Method not found: {method}") }
            }),
        };

        if let Ok(mut out) = serde_json::to_string(&response) {
            out.push('\n');
            let _ = stdout.write_all(out.as_bytes());
            let _ = stdout.flush();
        }
    }

    Ok(())
}

fn mcp_tool_definitions() -> Value {
    json!([
        {
            "name": "get_scene_contract",
            "description": "Returns the Wallrus Three.js ES module scene contract, pre-bundled imports (Three.js r170, OrbitControls, UnrealBloomPass, Sky, Water), built-in procedural noise helpers, cursor/system state, and interactive hooks.",
            "inputSchema": {
                "type": "object",
                "properties": {},
                "additionalProperties": false
            }
        },
        {
            "name": "set_wallpaper_scene",
            "description": "Sets or hot-swaps the active 3D Three.js desktop wallpaper from either a file `path` or inline ES module `code`. Validates WebGL2 & GLSL shader compilation; on error, keeps the previous working wallpaper alive and returns the exact stack trace / shader error.",
            "inputSchema": {
                "type": "object",
                "properties": {
                    "path": { "type": "string", "description": "Path to a .js Three.js scene file." },
                    "code": { "type": "string", "description": "Inline ES module Three.js code (saved automatically if path is omitted)." },
                    "name": { "type": "string", "description": "Optional filename stem when passing inline `code` (e.g. 'tokyo_rain')." }
                }
            }
        },
        {
            "name": "capture_scene_screenshot",
            "description": "Captures a pure PNG frame directly from the running Three.js WebGL canvas (privacy-safe: never captures desktop windows) so you can visually inspect framing, colors, and lighting.",
            "inputSchema": {
                "type": "object",
                "properties": {
                    "path": { "type": "string", "description": "Output PNG path (defaults to /tmp/wallrus-preview.png)." }
                }
            }
        },
        {
            "name": "send_scene_event",
            "description": "Dispatches a live named event with JSON payload to `ctx.onEvent((name, payload) => ...)` in the currently running wallpaper without reloading.",
            "inputSchema": {
                "type": "object",
                "properties": {
                    "name": { "type": "string", "description": "Event name (e.g. 'preset', 'weather', 'params')." },
                    "payload": { "type": "object", "description": "Arbitrary JSON object passed to the scene." }
                },
                "required": ["name"]
            }
        },
        {
            "name": "toggle_interactive_mode",
            "description": "Switches the live wallpaper between background desktop mode and full-screen Interactive Spotlight Mode (orbit camera, click interactions, HUD controls).",
            "inputSchema": {
                "type": "object",
                "properties": {
                    "mode": { "type": "string", "enum": ["toggle", "on", "off"] }
                }
            }
        },
        {
            "name": "check_scene",
            "description": "Validates a Three.js .js or .html wallpaper scene against Wallrus size, ES module contract, and anti-game guardrails (no PointerLockControls, gamepads, or eval) before deploying.",
            "inputSchema": {
                "type": "object",
                "properties": {
                    "code": { "type": "string", "description": "Inline scene source code to check." },
                    "path": { "type": "string", "description": "Path to a .js or .html scene file to check." }
                }
            }
        },
        {
            "name": "get_wallpaper_status",
            "description": "Returns live telemetry from the running Wallrus daemon: FPS, GPU renderer, active scene path, interactive mode, controls, recent logs, and errors.",
            "inputSchema": {
                "type": "object",
                "properties": {},
                "additionalProperties": false
            }
        }
    ])
}

fn dispatch_mcp_tool(name: &str, args: Value) -> (bool, String) {
    match name {
        "get_scene_contract" => (false, AGENT_SCENE_CONTRACT_MD.to_string()),
        "set_wallpaper_scene" => {
            let scene_path = if let Some(p) = args.get("path").and_then(|v| v.as_str()) {
                PathBuf::from(p)
            } else if let Some(code) = args.get("code").and_then(|v| v.as_str()) {
                let stem = args
                    .get("name")
                    .and_then(|v| v.as_str())
                    .unwrap_or("agent_scene")
                    .chars()
                    .filter(|c| c.is_ascii_alphanumeric() || *c == '_' || *c == '-')
                    .collect::<String>();
                let home = std::env::var("HOME").unwrap_or_else(|_| "/tmp".to_string());
                let dir = PathBuf::from(home).join(".local/share/wallrus/scenes");
                if let Err(e) = fs::create_dir_all(&dir) {
                    return (true, format!("Failed creating scenes directory: {e}"));
                }
                let file =
                    dir.join(format!("{}.js", if stem.is_empty() { "scene" } else { &stem }));
                if let Err(e) = fs::write(&file, code) {
                    return (true, format!("Failed writing scene file: {e}"));
                }
                file
            } else {
                return (true, "Provide either `path` or `code`.".to_string());
            };

            match ensure_daemon_and_set_scene(&scene_path, None, "background", 2500) {
                Ok(res) => {
                    let json_str = serde_json::to_string_pretty(&res).unwrap_or_default();
                    (!res.ok, json_str)
                }
                Err(e) => (true, e),
            }
        }
        "capture_scene_screenshot" => {
            let out = args
                .get("path")
                .and_then(|v| v.as_str())
                .unwrap_or("/tmp/wallrus-preview.png");
            match send_request(
                &DaemonRequest::Screenshot {
                    path: out.to_string(),
                    wait_ms: 3000,
                },
                Duration::from_secs(4),
            ) {
                Ok(DaemonResponse::ScreenshotResult(res)) => (
                    !res.ok,
                    serde_json::to_string_pretty(&res).unwrap_or_default(),
                ),
                Ok(other) => (false, serde_json::to_string_pretty(&other).unwrap_or_default()),
                Err(e) => (true, e),
            }
        }
        "send_scene_event" => {
            let Some(ev_name) = args.get("name").and_then(|v| v.as_str()) else {
                return (true, "Missing required `name` field.".to_string());
            };
            let payload = args.get("payload").cloned().unwrap_or_else(|| json!({}));
            match send_request(
                &DaemonRequest::SendEvent {
                    name: ev_name.to_string(),
                    payload,
                },
                Duration::from_secs(2),
            ) {
                Ok(resp) => (false, serde_json::to_string_pretty(&resp).unwrap_or_default()),
                Err(e) => (true, e),
            }
        }
        "toggle_interactive_mode" => {
            let mode = match args.get("mode").and_then(|v| v.as_str()).unwrap_or("toggle") {
                "on" => InteractiveModeReq::On,
                "off" => InteractiveModeReq::Off,
                _ => InteractiveModeReq::Toggle,
            };
            match send_request(&DaemonRequest::SetInteractive { mode }, Duration::from_secs(2)) {
                Ok(resp) => (false, serde_json::to_string_pretty(&resp).unwrap_or_default()),
                Err(e) => (true, e),
            }
        }
        "check_scene" => {
            let (text, is_html) = if let Some(c) = args.get("code").and_then(|v| v.as_str()) {
                (c.to_string(), c.to_ascii_lowercase().contains("<script"))
            } else if let Some(p) = args.get("path").and_then(|v| v.as_str()) {
                let pb = PathBuf::from(p);
                match fs::read_to_string(&pb) {
                    Ok(s) => (s, crate::daemon::is_html_scene(&pb)),
                    Err(e) => return (true, format!("Cannot read {p}: {e}")),
                }
            } else {
                return (true, "Provide either `code` or `path`.".to_string());
            };
            if text.len() as u64 > crate::daemon::MAX_SCENE_SOURCE_BYTES {
                return (true, "Scene exceeds 1 MB wallpaper size budget.".to_string());
            }
            if text.contains("PointerLockControls") || text.contains("requestPointerLock") {
                return (true, "PointerLockControls / FPS mouse-trapping is blocked on wallpapers.".to_string());
            }
            if text.contains("navigator.getGamepads") {
                return (true, "Gamepad-driven games are blocked on wallpapers.".to_string());
            }
            if text.contains("eval(") || text.contains("new Function(") {
                return (true, "Dynamic code evaluation (eval / new Function) is blocked.".to_string());
            }
            if !is_html && !text.contains("export") && !(text.contains("import") && text.contains("three")) {
                return (true, "JS scene must export setup(ctx) or import 'three'.".to_string());
            }
            (false, serde_json::to_string_pretty(&json!({ "ok": true, "bytes": text.len(), "kind": if is_html { "html" } else { "js" } })).unwrap_or_default())
        }
        "get_wallpaper_status" => {
            match send_request(&DaemonRequest::GetStatus, Duration::from_secs(2)) {
                Ok(DaemonResponse::Status(st)) => {
                    (false, serde_json::to_string_pretty(&st).unwrap_or_default())
                }
                Ok(other) => (false, serde_json::to_string_pretty(&other).unwrap_or_default()),
                Err(e) => (true, e),
            }
        }
        other => (true, format!("Unknown tool: {other}")),
    }
}
