# Copyright 2026 OriginForge Studio Ltd. Apache License 2.0, see LICENSE and NOTICE.
"""Films a .glb with Blender's Cycles on nothing at all, as numbered pictures with a see-through background, ready for lay.py.
Needs the bpy module (pip install bpy). Every movement in the file plays from its start.
"""
import argparse
import math
import pathlib

import bpy
from mathutils import Vector


def stage(width, height, samples):
    bpy.ops.wm.read_factory_settings(use_empty=True)
    sc = bpy.context.scene
    r, c = sc.render, sc.cycles
    r.engine = "CYCLES"
    r.film_transparent = r.use_persistent_data = True
    r.resolution_x, r.resolution_y, r.resolution_percentage = width, height, 100
    r.image_settings.file_format, r.image_settings.color_mode, r.image_settings.color_depth = "PNG", "RGBA", "16"
    sc.view_settings.view_transform = "Standard"
    c.samples, c.use_adaptive_sampling, c.use_denoising = samples, False, True
    c.max_bounces, c.diffuse_bounces, c.glossy_bounces, c.transparent_max_bounces = 2, 1, 1, 6
    c.caustics_reflective = c.caustics_refractive = False
    return sc


def aim(o, direction):
    o.rotation_mode = "QUATERNION"
    o.rotation_quaternion = Vector(direction).to_track_quat("-Z", "Y")


def camera(sc, eye, at, fov, focus=None, fstop=2.):
    """fov: degrees across the picture. focus: metres to what must be sharp."""
    o = bpy.data.objects.new("camera", bpy.data.cameras.new("camera"))
    sc.collection.objects.link(o)
    sc.camera, o.location, o.data.angle = o, eye, math.radians(fov)
    aim(o, Vector(at) - Vector(eye))
    if focus:
        o.data.dof.use_dof, o.data.dof.focus_distance, o.data.dof.aperture_fstop = True, focus, fstop
    return o


def sky(sc, color, strength):
    w = sc.world = bpy.data.worlds.new("sky")
    w.use_nodes = True
    b = next(n for n in w.node_tree.nodes if n.type == "BACKGROUND")
    b.inputs[0].default_value, b.inputs[1].default_value = (*color, 1), strength


def sun(sc, direction, color, strength, soft=6):
    o = bpy.data.objects.new("sun", bpy.data.lights.new("sun", "SUN"))
    sc.collection.objects.link(o)
    o.data.color, o.data.energy, o.data.angle = color, strength, math.radians(soft)
    aim(o, direction)
    return o


def main():
    a = argparse.ArgumentParser(description=__doc__)
    a.add_argument("model")
    a.add_argument("folder", help="where 00000.png and so on go")
    a.add_argument("--frames", type=int, default=1)
    a.add_argument("--first", type=int, default=0, help="number of the first picture, so that the names fit the old film")
    a.add_argument("--fps", type=int, default=24)
    a.add_argument("--size", type=int, nargs=2, default=(1920, 804))
    a.add_argument("--samples", type=int, default=24)
    a.add_argument("--eye", type=float, nargs=3, default=(0, -4, 1.5), help="camera, in metres, z up. People from a .glb face -y")
    a.add_argument("--at", type=float, nargs=3, default=(0, 0, 1.))
    a.add_argument("--fov", type=float, default=40)
    a.add_argument("--focus", type=float)
    a.add_argument("--sky", type=float, nargs=4, default=(.45, .55, .75, .6), help="red green blue strength")
    a.add_argument("--sun", type=float, nargs=7, action="append", metavar=tuple("XYZRGBS"), help="which way it shines, colour, strength. Can be given again")
    a = a.parse_args()
    sc = stage(*a.size, a.samples)
    sc.render.fps = a.fps                                                     # before the import, which counts in frames
    bpy.ops.import_scene.gltf(filepath=a.model)
    camera(sc, a.eye, a.at, a.fov, a.focus)
    sky(sc, a.sky[:3], a.sky[3])
    for s in a.sun or [(.5, .8, -.6, 1, .93, .82, 3), (-.6, -.9, -.3, .55, .7, 1, 1.2)]:
        sun(sc, s[:3], s[3:6], s[6])
    d = pathlib.Path(a.folder).resolve()
    d.mkdir(parents=True, exist_ok=True)
    for i in range(a.frames):
        sc.frame_set(i)
        sc.render.filepath = str(d / f"{a.first + i:05d}.png")
        bpy.ops.render.render(write_still=True)


if __name__ == "__main__":
    main()
