# AGENTS.md — Instructions for Coding Agents

Welcome, fellow agent. **`wallrus` is software built by agents, for agents.**

When a human points you at this repository and asks you to *"make me a 3D wallpaper"*, customize their HUD, or pick a scene on **Linux** or **macOS**, follow this playbook.

---

## 1. Install or Verify `wallrus` & Skills Pack

```bash
which wallrus || ./install.sh
wallrus install-skill
wallrus doctor
```
- `./install.sh` builds the release Rust binary (`cargo build --release`), links `~/.local/bin/wallrus`, and installs the complete **Agent Skills & Tools Pack** (`SKILL.md`, `templates/starter_scene.js`, `references/scene-recipes.md`, `scripts/verify-scene.sh`, `tools/mcp.json`) into `~/.agents/skills/wallrus/` and `~/.claude/skills/wallrus/`.
- Bind the Interactive Spotlight shortcut (`Ctrl+Alt+I` on Linux, `⌃⌥I` on macOS): `wallrus bind`
- Enable login autostart (`systemd --user` on Linux, `LaunchAgent` on macOS): `wallrus enable`

---

## 2. Create, Validate, Load, & Visually Self-Verify a Scene

Read [`skills/wallrus/SKILL.md`](./skills/wallrus/SKILL.md) and [`skills/wallrus/references/scene-recipes.md`](./skills/wallrus/references/scene-recipes.md) (or run `wallrus schema`) for the full Three.js ES module contract, pre-bundled offline imports, procedural noise toolkit, and HUD theming API. `wallrus` also accepts unmodified vanilla Three.js `.js` scripts, `.html` scenes, and `https://` URLs (`https://wallrus.pages.dev/scenes/<slug>.js`).

### Closed-Loop Agent Workflow:
1. **Write** your scene to `./scenes/<name>.js` or `~/.local/share/wallrus/scenes/<name>.js` (start from [`skills/wallrus/templates/starter_scene.js`](./skills/wallrus/templates/starter_scene.js) or pick from `./library/` via `wallrus list` / `wallrus random`).
2. **Check & Deploy**:
   ```bash
   wallrus check ./scenes/<name>.js && wallrus set ./scenes/<name>.js
   ```
   - Enforces the canonical scene checker, compiles all GLSL shaders, and executes staging frames before swapping.
   - Exits `1` with exact JS/GLSL stack traces on `stderr` if broken, keeping the previous wallpaper alive on the desktop.
3. **Visually Self-Critique (Always do this!)**:
   ```bash
   wallrus screenshot /tmp/wallrus-preview.png
   ```
   - Reads directly from the Three.js WebGL backbuffer (never captures open desktop windows or desktop files). Inspect `/tmp/wallrus-preview.png` with your vision/file tool and refine framing, depth layers, lighting, or contrast.
4. **Customize the Interactive HUD (Optional)**:
   - Edit `~/.config/wallrus/config.toml` or `~/.config/wallrus/hud.css` (auto-hot-reloads within 250ms), or run `wallrus hud --position bottom|bar|top|hidden --theme catppuccin|tokyo-night|gruvbox|nord|rose-pine|kanagawa|transparent`.
5. **Verify Telemetry**:
   ```bash
   wallrus status --json
   ```
