# Copyright 2026 OriginForge Studio Ltd. Apache License 2.0, see LICENSE and NOTICE.
# Opens an exported scene in Blender, adds the sky, cuts the cameras on the timeline and saves a .blend
#   blender -b -P to_blend.py -- "Scene.glb"      (or: python with the bpy module)
import bpy,sys,json
f=sys.argv[sys.argv.index('--')+1]; J=json.load(open(f[:-4]+' - shots.json'))
bpy.ops.wm.read_factory_settings(use_empty=True); s=bpy.context.scene; s.render.fps=J['frames_per_second']; bpy.ops.import_scene.gltf(filepath=f)
s.frame_start=0; s.frame_end=round(J['seconds']*s.render.fps)-1; s.render.resolution_x,s.render.resolution_y=1920,804
w=bpy.data.worlds.new('Sky'); s.world=w; w.use_nodes=True; b=w.node_tree.nodes['Background']; day=J['time_of_day']=='day'; b.inputs[0].default_value=(.42,.6,.9,1) if day else (.2,.2,.42,1); b.inputs[1].default_value=1.0 if day else .16
for x in J['shots']: m=s.timeline_markers.new(x['camera'],frame=round(x['from_seconds']*s.render.fps)); m.camera=bpy.data.objects[x['camera']]
s.camera=bpy.data.objects[J['shots'][0]['camera']]
for c in bpy.data.cameras: c.clip_end=2000; c.clip_start=.05
s.render.engine='BLENDER_EEVEE'; s.cycles.samples=64; s.cycles.use_denoising=True; s.cycles.transparent_max_bounces=48; s.view_settings.view_transform='AgX'; s.view_settings.exposure=.45
s.frame_set(0); bpy.ops.file.pack_all(); bpy.ops.wm.save_as_mainfile(filepath=f[:-4]+'.blend',compress=True); print('SAVED',len(s.timeline_markers),'camera cuts')
