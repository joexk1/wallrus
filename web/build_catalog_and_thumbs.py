#!/usr/bin/env python3
"""
Builds:
1. Points each hosted scene at its real rendered screenshot, web/public/thumbs/<slug>.webp
   (800x500 captures of the live scene; recapture with a headless browser, not generated here)
2. Copies all library/*.js scenes -> web/public/scenes/<slug>.js
3. Verifies 105+ curated official Three.js examples against /tmp/three_files.json
4. Outputs web/public/scenes/catalog.json
"""

import json
import os
import re
import shutil
from pathlib import Path

ROOT = Path("/home/joe/projects/three.js_engine")
LIB_DIR = ROOT / "library"
PUBLIC_DIR = ROOT / "web" / "public"
SCENES_OUT = PUBLIC_DIR / "scenes"
THUMBS_OUT = PUBLIC_DIR / "thumbs"

SCENES_OUT.mkdir(parents=True, exist_ok=True)
THUMBS_OUT.mkdir(parents=True, exist_ok=True)

# Sync canonical scene-checker.js from assets/ into both web/lib/ (Pages Functions) and web/public/vendor/ (browser)
CHECKER_SRC = ROOT / "assets" / "scene-checker.js"
if CHECKER_SRC.exists():
    (ROOT / "web" / "lib").mkdir(parents=True, exist_ok=True)
    (PUBLIC_DIR / "vendor").mkdir(parents=True, exist_ok=True)
    shutil.copy2(CHECKER_SRC, ROOT / "web" / "lib" / "scene-checker.js")
    shutil.copy2(CHECKER_SRC, PUBLIC_DIR / "vendor" / "scene-checker.js")


CURATED_OFFICIAL = [
    # Nature & Water
    ("webgl_shaders_ocean", "Ocean & Sky Shader", "Nature & Water", "Dynamic reflective ocean surface paired with Preetham atmospheric sky scattering."),
    ("webgl_shaders_sky", "Atmospheric Sky Dome", "Nature & Water", "Physically based Rayleigh and Mie atmospheric sun-sky shader."),
    ("webgl_gpgpu_water", "GPGPU Interactive Water", "Nature & Water", "Heightfield GPU water simulation with floating spheres and mouse ripples."),
    ("webgl_refraction", "Water DUDV Refraction", "Nature & Water", "Real-time planar refraction distortion across rippling water."),
    ("webgl_mirror", "Planar Mirror Reflections", "Nature & Water", "Crisp real-time ground and wall mirror reflections."),
    ("webgl_volume_cloud", "Volumetric Raymarched Cloud", "Nature & Water", "3D Perlin/Worley volumetric billow cloud raymarched in WebGL2."),
    ("webgl_geometry_terrain", "Procedural Valley Terrain", "Nature & Water", "Sunlit procedural heightmap mountain range and canyon."),
    ("webgl_geometry_terrain_raycast", "Interactive Terrain Raycast", "Nature & Water", "Procedural terrain mesh with live cursor surface tracking."),
    ("webgl_geometry_minecraft", "Voxel Alpine Landscape", "Nature & Water", "Chunked procedural voxel hills and valleys."),
    ("webgl_lights_hemisphere", "Golden Meadow & Flamingo", "Nature & Water", "Warm hemisphere sky-ground lighting with animated soaring bird."),
    ("webgl_lights_sunlight", "Directional Sunlight & Shadows", "Nature & Water", "Crisp outdoor directional sunlight across sculpted forms."),
    ("webgpu_ocean", "WebGPU Gerstner Ocean", "Nature & Water", "Next-gen node-material ocean waves under dynamic sky."),
    ("webgpu_water", "WebGPU Water & Refraction", "Nature & Water", "Refractive rippling water basin rendered via Three.js TSL."),
    ("webgpu_tsl_raging_sea", "TSL Raging Sea", "Nature & Water", "Stormy procedural ocean swells shaded with Three.js Shading Language."),
    ("webgpu_tsl_procedural_terrain", "TSL Procedural Alpine Terrain", "Nature & Water", "Snowline, rock strata, and forest bands generated on GPU."),
    ("webgpu_sky", "WebGPU Atmospheric Sky", "Nature & Water", "Dynamic solar elevation and atmospheric scattering sky."),
    ("webgpu_caustics", "Underwater Light Caustics", "Nature & Water", "Real-time refracted underwater caustics projected onto pool floor."),
    ("webgpu_volume_caustics", "Volumetric Caustic Shafts", "Nature & Water", "Volumetric light shafts and underwater caustic patterns."),
    ("webgpu_custom_fog_scattering", "Atmospheric Fog Scattering", "Nature & Water", "Physically inspired aerial perspective and light-scattering mist."),
    ("webgpu_backdrop_water", "Backdrop Refractive Water", "Nature & Water", "Viewport-sampled underwater distortion and surface shimmer."),

    # Space & Shaders
    ("webgl_shader", "Monjori Procedural Plasma", "Space & Shaders", "Classic full-bleed hypnotic GLSL mathematical plasma shader."),
    ("webgl_shader_lava", "Incandescent Lava Torus", "Space & Shaders", "Flowing volcanic magma shader with bloom and atmospheric haze."),
    ("webgl_gpgpu_protoplanet", "GPGPU Protoplanetary Disk", "Space & Shaders", " thousands of gravitating orbital bodies coalescing in space."),
    ("webgl_lensflares", "Deep Space Star Lensflares", "Space & Shaders", "Blazing stellar anamorphic lensflares drifting through cubic starfield."),
    ("webgl_volume_perlin", "3D Perlin Volume Nebula", "Space & Shaders", "Raymarched 3D Perlin density volume glowing from within."),
    ("webgl_volume_instancing", "Instanced Volume Clouds", "Space & Shaders", "Field of volumetric 3D noise clouds rendered via instancing."),
    ("webgl_buffergeometry_rawshader", "RawShader Ribbons", "Space & Shaders", "Minimal zero-overhead GLSL RawShaderMaterial color triangles in space."),
    ("webgl_materials_blending_custom", "Additive Color Blending", "Space & Shaders", "Luminous overlapping additive and custom WebGL blend modes."),
    ("webgl_materials_envmaps_hdr", "HDR Radiance Environment", "Space & Shaders", "High-dynamic-range equirectangular lighting and tone-mapped sheen."),
    ("webgl_panorama_equirectangular", "360° Equirectangular Panorama", "Space & Shaders", "Seamless full-sphere panoramic horizon."),
    ("webgl_panorama_cube", "Cubemap Skybox Horizon", "Space & Shaders", "Six-face seamless environment skybox."),
    ("webgpu_tsl_galaxy", "TSL Spiral Galaxy", "Space & Shaders", "Hundreds of thousands of spiral-arm stars rotating around a galactic core."),
    ("webgpu_tsl_earth", "TSL Planet Earth & Atmosphere", "Space & Shaders", "Day-to-night city lights, clouds, and Fresnel atmospheric limb glow."),
    ("webgpu_shadertoy", "Shadertoy GLSL Node Bridge", "Space & Shaders", "Full-viewport procedural shader artwork running in Three.js."),
    ("webgpu_volume_fire", "Volumetric Fire Plume", "Space & Shaders", "Turbulent raymarched volumetric fire and thermal glow."),
    ("webgpu_tsl_vfx_flames", "TSL Procedural Flames", "Space & Shaders", "Animated shader flame wisps and rising heat."),
    ("webgpu_tsl_vfx_tornado", "TSL Vortex Tornado", "Space & Shaders", "Swirling glowing spiral vortex funnel."),
    ("webgpu_postprocessing_anamorphic", "Anamorphic Sci-Fi Flare", "Space & Shaders", "Cinema-grade horizontal anamorphic lens streaks."),
    ("webgpu_postprocessing_godrays", "Volumetric Godrays", "Space & Shaders", "Radial crepuscular light shafts streaming past silhouettes."),

    # Particles & Simulation
    ("webgl_gpgpu_birds", "GPGPU Flocking Birds", "Particles & Simulation", "GPU-accelerated Boids bird flock soaring across open sky."),
    ("webgl_gpgpu_birds_gltf", "GPGPU Animated Bird Flock", "Particles & Simulation", "Skinned glTF birds driven by GPU flocking velocity textures."),
    ("webgl_points_waves", "Sine-Wave Particle Grid", "Particles & Simulation", "Iconic Three.js undulating sea of glowing circular points."),
    ("webgl_points_dynamic", "Dynamic Dissolving Point Meshes", "Particles & Simulation", "Architectural & figurative point clouds exploding and reforming."),
    ("webgl_points_billboards", "Depth-Attenuated Billboards", "Particles & Simulation", " Crisp vibrant particle field with smooth perspective sizing."),
    ("webgl_points_sprites", "Snowflake & Sprite Drift", "Particles & Simulation", "Multi-layered drifting atmospheric sprite particles."),
    ("webgl_buffergeometry_instancing_billboards", "Instanced Rainbow Billboards", "Particles & Simulation", "Tens of thousands of GPU-instanced swirling particle billboards."),
    ("webgl_buffergeometry_custom_attributes_particles", "Custom Attribute Star Cloud", "Particles & Simulation", "Per-particle size and hue animated in vertex shader."),
    ("webgl_buffergeometry_points", "500,000 Point Cube Cloud", "Particles & Simulation", "Dense half-million point cloud rendered in a single draw call."),
    ("webgl_custom_attributes_points", "Glowing Sphere Point Halo", "Particles & Simulation", "Fuzzy additive star points orbiting a luminous sphere."),
    ("webgl_custom_attributes_points2", "Vertex Point Morph", "Particles & Simulation", "Surface-sampled glowing point clusters."),
    ("webgl_custom_attributes_points3", "Multi-Shell Particle Core", "Particles & Simulation", "Layered rotating point shells with custom shaders."),
    ("webgl_interactive_points", "Cursor-Reactive Point Cloud", "Particles & Simulation", "Point geometry that expands and illuminates under cursor hover."),
    ("webgl_interactive_raycasting_points", "Raycast Point Ribbon", "Particles & Simulation", "Sweeping 3D point waves with precise cursor raycasting."),
    ("webgl_marchingcubes", "Metaball Marching Cubes", "Particles & Simulation", "Liquid chrome and iridescent organic metaballs merging live."),
    ("webgpu_tsl_compute_attractors_particles", "GPU Strange Attractor Particles", "Particles & Simulation", "Millions of GPU-computed particles flowing through 3D attractors."),
    ("webgpu_tsl_vfx_linkedparticles", "Linked Plexus Particles", "Particles & Simulation", "Glowing constellation particles connected by dynamic energy threads."),
    ("webgpu_compute_particles", "WebGPU Compute Particle Fountain", "Particles & Simulation", "Massive parallel compute-shader particle simulation."),
    ("webgpu_compute_particles_fluid", "MLS-MPM Fluid Particles", "Particles & Simulation", "Real-time GPU continuum fluid splash simulation."),
    ("webgpu_compute_particles_rain", "Compute Rain Splash", "Particles & Simulation", "GPU rain streaks colliding with scene surfaces."),
    ("webgpu_compute_particles_snow", "Compute Snow Accumulation", "Particles & Simulation", "Drifting GPU snow settling softly across geometry."),
    ("webgpu_compute_birds", "WebGPU Compute Murmuration", "Particles & Simulation", "Massive bird flock simulated in WebGPU compute shaders."),
    ("physics_ammo_instancing", "Instanced Rigid-Body Cascade", "Particles & Simulation", "Continuous waterfall of colliding instanced spheres and boxes."),

    # Cyber & Sci-Fi
    ("webgl_postprocessing_unreal_bloom", "Neon Unreal Bloom", "Cyber & Sci-Fi", "Glowing neon kinetic sculpture with Unreal Engine-style bloom."),
    ("webgl_postprocessing_unreal_bloom_selective", "Selective Neon Orbs", "Cyber & Sci-Fi", "Luminous glowing spheres selectively bloomed against dark space."),
    ("webgl_postprocessing_glitch", "Digital Signal Glitch", "Cyber & Sci-Fi", "Cyberpunk scanline displacement and RGB split glitch pass."),
    ("webgl_postprocessing_afterimage", "Neon Motion Afterimage", "Cyber & Sci-Fi", "Hypnotic trailing light persistence on tumbling wireframe geometry."),
    ("webgl_postprocessing_godrays", "Crepuscular Light Shafts", "Cyber & Sci-Fi", "Screen-space volumetric light rays piercing rotating silhouettes."),
    ("webgl_postprocessing_pixel", "Isometric Pixel-Art Shader", "Cyber & Sci-Fi", "Crisp quantized retro pixel-art postprocessing with edge highlights."),
    ("webgl_postprocessing_sobel", " glowing Sobel CAD Wireframe", "Cyber & Sci-Fi", "Luminescent edge-detection blueprint shader."),
    ("webgl_postprocessing_rgb_halftone", "CMYK/RGB Halftone Screen", "Cyber & Sci-Fi", "Stylized graphic-novel halftone dot matrix pass."),
    ("webgl_postprocessing_ssr", "Screen-Space Glossy Reflections", "Cyber & Sci-Fi", "Cyber-clean glossy floor with real-time screen-space reflections."),
    ("webgl_effects_ascii", "Live ASCII Terminal Renderer", "Cyber & Sci-Fi", "Real-time 3D scene rendered purely in crisp terminal characters."),
    ("webgl_lights_rectarealight", "Neon Studio RectAreaLights", "Cyber & Sci-Fi", "Red, green, and blue architectural light panels over glossy floor."),
    ("webgl_lights_spotlights", "Choreographed Stage Spotlights", "Cyber & Sci-Fi", "Sweeping colored volumetric-cone spotlights with soft shadows."),
    ("webgl_lines_fat_wireframe", "Thick Neon Wireframe Geodesic", "Cyber & Sci-Fi", "Crisp anti-aliased wide wireframe lines."),
    ("webgl_portal", "Recursive Dimensional Portals", "Cyber & Sci-Fi", "Seamless stencil/render-target portals looking into alternate rooms."),
    ("webgpu_lights_clustered_city", "Clustered Neon Night City", "Cyber & Sci-Fi", "Hundreds of dynamic clustered point lights illuminating city blocks."),
    ("webgpu_generator_city", "Procedural Megacity Blocks", "Cyber & Sci-Fi", "Procedurally generated urban skyline and avenues."),
    ("webgpu_lights_pointlights", "Orbiting Fireflies Lights", "Cyber & Sci-Fi", "Swarming colored point lights weaving around dark sculpture."),
    ("webgpu_postprocessing_ssr_mirror", "SSR Mirror Reflections", "Cyber & Sci-Fi", "High-precision glossy floor screen-space reflections."),
    ("webgpu_postprocessing_retro", "CRT Retro Scanline Pass", "Cyber & Sci-Fi", "Vintage CRT curvature, phosphor glow, and dithering."),

    # Three.js Classics
    ("webgl_animation_keyframes", "Littlest Tokyo Miniature", "Three.js Classics", "Iconic animated cyberpunk-cozy Tokyo street corner diorama."),
    ("webgl_materials_car", "Ferrari Physical Clearcoat", "Three.js Classics", "Automotive multi-layer clearcoat paint in a sleek dark studio."),
    ("webgl_materials_cubemap_dynamic", "Dynamic Reflective Orbs", "Three.js Classics", "Orbiting chrome, torus, and polyhedra reflecting each other live."),
    ("webgl_materials_cubemap_refraction", "Crystal Glass Refraction", "Three.js Classics", "Refractive crystal sculpture bending environment light."),
    ("webgl_materials_physical_transmission", "Physical Glass Transmission", "Three.js Classics", "Physically based frosted and clear glass IOR transmission."),
    ("webgl_materials_physical_clearcoat", "Iridescent Clearcoat Spheres", "Three.js Classics", "Carbon-fiber, golf-ball, and metallic clearcoat shader spheres."),
    ("webgl_materials_subsurface_scattering", "Translucent Jade Subsurface", "Three.js Classics", "Warm light glowing through translucent subsurface material."),
    ("webgl_materials_matcap", "Sculpted Matcap Sheen", "Three.js Classics", "Zero-light studio matcap shading on high-detail sculpture."),
    ("webgl_materials_toon", "Cel-Shaded Toon Orbs", "Three.js Classics", "Crisp stepped cel-shading with rim highlights."),
    ("webgl_loader_gltf_iridescence", "Thin-Film Soap Iridescence", "Three.js Classics", "Rainbow thin-film interference sheen on glass & metal."),
    ("webgl_loader_gltf_dispersion", "Chromatic Diamond Dispersion", "Three.js Classics", "Prismatic rainbow light dispersion through cut crystal."),
    ("webgl_loader_gltf_transmission", "Refractive Amber & Glass", "Three.js Classics", "Attenuated colored glass transmission."),
    ("webgl_loader_gltf_anisotropy", "Brushed Metal Anisotropy", "Three.js Classics", "Radial brushed-metal specular highlights."),
    ("webgl_instancing_dynamic", "Spinning Instanced Matrix", "Three.js Classics", "Thousands of smoothly oscillating 3D instances at 60fps."),
    ("webgl_instancing_scatter", "Surface-Scattered Blossoms", "Three.js Classics", "MeshSurfaceSampler scattering hundreds of blossoms organically."),
    ("webgl_instancing_performance", "Massive Instanced Swarm", "Three.js Classics", "High-throughput instanced meshes tumbling in formation."),
    ("webgl_interactive_cubes", "Interactive Pastel Cubes", "Three.js Classics", "Classic Three.js floating cube field with hover highlights."),
    ("webgl_interactive_buffergeometry", "Shimmering Triangle Mesh", "Three.js Classics", "Dense metallic triangle field reacting to cursor raycasts."),
    ("webgl_lod", "Deep-Space Wireframe LOD", "Three.js Classics", "Infinite field of geodesic wireframe spheres across depth."),
    ("webgl_morphtargets_sphere", "Organic Morphing Sphere", "Three.js Classics", "Smoothly pulsating vertex morph-target sculpture."),
    ("webgl_morphtargets_horse", "Galloping Low-Poly Horse", "Three.js Classics", "Iconic Rome-project low-poly animated steed."),
    ("webgl_geometry_extrude_splines", "Rollercoaster Tube Splines", "Three.js Classics", "Continuous knotted 3D mathematical spline tubes."),
    ("webgl_geometry_colors_lookuptable", "Scientific Rainbow Contours", "Three.js Classics", "Smooth color-lookup gradient contours."),
    ("webgl_geometry_nurbs", "Smooth NURBS Ribbons", "Three.js Classics", "Curved mathematical NURBS surfaces and curves."),
    ("webgl_shadow_contact", "Soft Contact Shadows", "Three.js Classics", "Minimalist floating forms over soft blurred contact shadows."),
    ("webgl_postprocessing_dof2", "Bokeh Depth-of-Field", "Three.js Classics", "Cinematic shallow depth-of-field optical bokeh."),
    ("webgpu_compute_water", "GPU Compute Ripple Pool", "Three.js Classics", "Interactive heightfield water basin with caustics and floating spheres computed on GPU."),
]


def parse_meta_from_js(js_path: Path) -> dict:
    src = js_path.read_text(encoding="utf-8")
    slug = js_path.stem

    def grab(field: str, default: str = "") -> str:
        m = re.search(rf"{field}\s*:\s*(['\"`])(.*?)\1", src, re.DOTALL)
        return m.group(2).strip() if m else default

    controls = []
    ctrl_block = re.search(r"controls\s*:\s*\[(.*?)\]", src, re.DOTALL)
    if ctrl_block:
        for item in re.finditer(
            r"\{\s*key\s*:\s*(['\"])(.*?)\1\s*,\s*label\s*:\s*(['\"])(.*?)\3\s*\}",
            ctrl_block.group(1),
        ):
            controls.append({"key": item.group(2), "label": item.group(4)})

    return {
        "slug": slug,
        "title": grab("title", slug.replace("_", " ").title()),
        "category": grab("category", "Space & Shaders"),
        "author": grab("author", "Wallrus Core"),
        "description": grab("description", "Interactive 3D Three.js desktop wallpaper scene."),
        "controls": controls,
    }


# Standalone HTML wallpapers hosted as-is (run with `wallrus set <url>.html`, previewed in a sandboxed iframe)
HOSTED_HTML = {
    "painterly_winter_valley_wallpaper": ("Nature & Water", "Hand-painted snowy valley with drifting snow and soft winter light."),
    "painterly_dark_fantasy_winter_citadel": ("Nature & Water", "Painterly dark-fantasy citadel on a frozen ridge under a cold night sky."),
}


def parse_meta_from_html(html_path: Path) -> dict:
    src = html_path.read_text(encoding="utf-8")
    m = re.search(r"<title>(.*?)</title>", src, re.DOTALL)
    title = m.group(1).strip() if m else html_path.stem.replace("_", " ").title()
    title = re.split(r"\s+[—-]\s+", title)[0]
    category, desc = HOSTED_HTML[html_path.stem]
    return {"slug": html_path.stem, "title": title, "category": category, "author": "Joe", "description": desc, "controls": []}


def main():
    # Verify official Three.js slugs against /tmp/three_files.json
    files_json = json.loads(Path("/tmp/three_files.json").read_text(encoding="utf-8"))
    all_valid_slugs = set()
    for group_slugs in files_json.values():
        all_valid_slugs.update(group_slugs)

    seen_official = set()
    official_entries = []
    for slug, title, category, desc in CURATED_OFFICIAL:
        if slug not in all_valid_slugs:
            raise ValueError(f"Official slug '{slug}' not found in mrdoob/three.js files.json!")
        if slug in seen_official:
            continue
        seen_official.add(slug)
        official_entries.append({
            "slug": slug,
            "title": title,
            "category": category,
            "type": "official",
            "description": desc,
            "previewUrl": f"https://threejs.org/examples/#{slug}",
            "sourceUrl": f"https://raw.githubusercontent.com/mrdoob/three.js/dev/examples/{slug}.html",
            "thumbnail": f"https://threejs.org/examples/screenshots/{slug}.jpg",
            "note": "Hosted Wallrus ES modules run directly via: wallrus set https://wallrus.pages.dev/scenes/<slug>.js",
        })

    # Preferred flagship showcase order at top of grid
    preferred_order = [
        "singularity",
        "mistveil_forest",
        "umbra_tide",
        "frostmere_citadel",
        "gargantua_black_hole",
        "alpine_peaks",
        "cyber_tokyo_rain",
        "koi_zen_pond",
        "sakura_torii_shrine",
        "synthwave_outrun",
        "bioluminescent_abyss",
        "lorenz_attractor",
        "solar_orrery",
        "ocean_lighthouse",
        "boids_murmuration",
        "ferrofluid_sphere",
        "nebula_starforge",
        "dyson_megastructure",
        "crystal_geode_cave",
        "floating_sky_island",
        "molten_obsidian",
        "arctic_icebergs",
        "matrix_monoliths",
        "desert_dunes_moons",
        "rainy_bokeh_glass",
        "frosted_glass_garden",
        "painterly_winter_valley_wallpaper",
        "painterly_dark_fantasy_winter_citadel",
        "neural_synapse_core",
    ]

    js_files = {p.stem: p for p in sorted(LIB_DIR.glob("*.js"))}
    for p in sorted(LIB_DIR.glob("*.html")):
        if p.stem in HOSTED_HTML:
            js_files[p.stem] = p
    ordered_slugs = [s for s in preferred_order if s in js_files] + [
        s for s in sorted(js_files.keys()) if s not in preferred_order
    ]

    hosted_entries = []
    for slug in ordered_slugs:
        src_path = js_files[slug]
        ext = src_path.suffix.lstrip(".")
        dst_path = SCENES_OUT / f"{slug}.{ext}"
        shutil.copy2(src_path, dst_path)

        thumb_path = THUMBS_OUT / f"{slug}.webp"
        if not thumb_path.exists():
            raise FileNotFoundError(f"Missing screenshot cover {thumb_path}; capture the scene first.")

        meta = parse_meta_from_html(src_path) if ext == "html" else parse_meta_from_js(src_path)
        hosted_entries.append({
            "slug": slug,
            "title": meta["title"],
            "category": meta["category"],
            "author": meta["author"],
            "type": "hosted",
            "description": meta["description"],
            "controls": meta["controls"],
            "kind": ext,
            "url": f"https://wallrus.pages.dev/scenes/{slug}.{ext}",
            "path": f"/scenes/{slug}.{ext}",
            "cli": f"wallrus set https://wallrus.pages.dev/scenes/{slug}.{ext}",
            "thumbnail": f"/thumbs/{slug}.webp",
        })

    catalog = {
        "name": "wallrus",
        "tagline": "Three.js scenes as live, interactive desktop wallpapers. Built in Rust for agents & humans.",
        "site": "https://wallrus.pages.dev",
        "cliQuickstart": "wallrus set https://wallrus.pages.dev/scenes/<slug>.js",
        "counts": {
            "hosted": len(hosted_entries),
            "official": len(official_entries),
            "total": len(hosted_entries) + len(official_entries),
        },
        "hosted": hosted_entries,
        "official": official_entries,
    }

    catalog_path = SCENES_OUT / "catalog.json"
    catalog_path.write_text(json.dumps(catalog, indent=2) + "\n", encoding="utf-8")
    print(f"Built catalog.json: {len(hosted_entries)} hosted + {len(official_entries)} official = {catalog['counts']['total']} total scenes.")


if __name__ == "__main__":
    main()
