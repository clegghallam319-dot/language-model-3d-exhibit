"""Run with Blender 5 in background mode to prepare the editable exhibition scene."""

from pathlib import Path

import bpy
from bpy_extras.object_utils import world_to_camera_view
from mathutils import Vector


ROOT = Path(__file__).resolve().parents[1]
MODELS = ROOT / 'public' / 'models'
PROJECT = ROOT / 'engineering' / '探秘语言模型.blend'
LAYERS = ('input', 'embedding', 'attention', 'ffn', 'output')
TITLES = ('词元输入', '词元嵌入', '注意力机制', '前馈网络', '输出预测')
CARD_COLLECTION = '06  可替换卡片（默认隐藏）'
MARKERS = {1: '完整展开', 52: '合拢', 66: '开始拆解', 124: '展开到位', 144: '总览'}
PITCH = 2.38  # Distance between expanded layers, in metres.


def collection(parent, name):
    item = bpy.data.collections.new(name)
    parent.children.link(item)
    return item


def move_to(obj, target):
    if target not in obj.users_collection:
        target.objects.link(obj)
    for old in obj.users_collection:
        if old != target:
            old.objects.unlink(obj)


def import_asset(filename, root_name):
    status = bpy.ops.import_scene.gltf(filepath=str(MODELS / filename))
    if 'FINISHED' not in status:
        raise RuntimeError(f'GLB 导入失败 {filename}')
    return bpy.data.objects[root_name]


def corners(layer):
    for obj in layer.children_recursive:
        if obj.type == 'MESH':
            for p in obj.bound_box:
                yield obj.matrix_world @ Vector(p)


def assemble(scene):
    model = import_asset('language-model.glb', 'language_model')
    main = collection(scene.collection, '五步模型')
    move_to(model, main)
    layers = [bpy.data.objects[name] for name in LAYERS]
    for i, (layer, title) in enumerate(zip(layers, TITLES), 1):
        group = collection(main, f'{i:02}  {title}  {layer.name}')
        group.color_tag = f'COLOR_0{[5, 4, 2, 6, 3][i - 1]}'
        for obj in (layer, *layer.children_recursive):
            move_to(obj, group)
        layer['教学分区'] = title
        layer['导入时的高度'] = layer.location.z
    card = import_asset('token-card.glb', 'token_card')
    swatch = collection(scene.collection, CARD_COLLECTION)
    for obj in (card, *card.children_recursive):
        move_to(obj, swatch)
    bpy.ops.object.select_all(action='DESELECT')
    bpy.context.view_layer.objects.active = None
    swatch.hide_render = True
    bpy.context.view_layer.layer_collection.children[CARD_COLLECTION].hide_viewport = True
    for obj in bpy.data.objects:
        if obj.type == 'EMPTY':
            obj.empty_display_size = .11
    bpy.context.view_layer.update()
    return layers


def animate(scene, layers):
    # Build the most compact safe pose from the actual upper and lower bounds.
    extents = []
    for layer in layers:
        z = [p.z - layer.location.z for p in corners(layer)]
        extents.append((min(z), max(z)))
    compact = [0.0]
    for lower, upper in zip(extents, extents[1:]):
        compact.append(compact[-1] + lower[1] - upper[0] + .085)
    center = (compact[0] + compact[-1]) / 2
    scene.frame_start, scene.frame_end = 1, 144
    scene.render.fps = 24
    for frame, title in MARKERS.items():
        scene.timeline_markers.new(title, frame=frame)
    for i, layer in enumerate(layers):
        for frame in MARKERS:
            layer.location.z = compact[i] - center if frame in (52, 66) else (i - 2) * PITCH
            layer.keyframe_insert(data_path='location', index=2, frame=frame)
        layer.animation_data.action.name = '分层拆解 · ' + layer.name
    scene.frame_set(1)


def aim(obj, pos, target):
    obj.location = pos
    obj.rotation_euler = (target - obj.location).to_track_quat('-Z', 'Y').to_euler()


def studio(scene, layers):
    rig = collection(scene.collection, '摄影棚')
    scene.render.engine = 'BLENDER_EEVEE'
    scene.render.resolution_x = 1280
    scene.render.resolution_y = 1600
    scene.render.resolution_percentage = 100
    scene.render.image_settings.file_format = 'PNG'
    scene.render.filepath = '//render/model-'
    scene.view_settings.view_transform = 'Khronos PBR Neutral'
    scene.world = bpy.data.worlds.new('冰蓝展台')
    bg = next(n for n in scene.world.node_tree.nodes if n.type == 'BACKGROUND')
    bg.inputs['Color'].default_value = (.75, .88, 1, 1)
    bg.inputs['Strength'].default_value = .78
    data = bpy.data.cameras.new('总览正交相机')
    data.type, data.sensor_fit = 'ORTHO', 'HORIZONTAL'
    cam = bpy.data.objects.new(data.name, data)
    rig.objects.link(cam)
    scene.camera = cam
    target = Vector((0, 0, .55))
    aim(cam, target + Vector((10, -20, 8.4)), target)
    bpy.context.view_layer.update()
    inverse = cam.matrix_world.inverted()
    boxes = [inverse @ p for layer in layers for p in corners(layer)]
    aspect = scene.render.resolution_x / scene.render.resolution_y
    data.ortho_scale = 2.18 * max(max(abs(p.x), abs(p.y) * aspect) for p in boxes)
    for label, pos, power, width, height, color in (
        ('柔光主灯', (-5, -6, 10), 1250, 7, 6, (1, .93, .83)),
        ('冷色填光', (6, -5, 2), 780, 4, 10, (.65, .82, 1)),
        ('轮廓光', (1, 6, 8), 1450, 6, 4, (.74, .89, 1)),
        ('边缘反射', (-7, -2, -2), 510, 1, 7, (.8, .92, 1)),
    ):
        light = bpy.data.lights.new(label, 'AREA')
        light.shape = 'RECTANGLE'
        light.size, light.size_y = width, height
        light.energy, light.color = power, color
        panel = bpy.data.objects.new(label, light)
        rig.objects.link(panel)
        aim(panel, pos, target)
    for area in bpy.context.screen.areas:
        if area.type == 'VIEW_3D':
            space = area.spaces.active
            space.overlay.show_overlays = False
            space.shading.type = 'MATERIAL'
            space.shading.use_scene_world = False
            space.shading.use_scene_lights = False
            view = space.region_3d
            view.view_perspective = 'ORTHO'
            view.view_rotation = cam.rotation_euler.to_quaternion()
            view.view_location = target
            # Leave room in a landscape editor for the top of the chopsticks.
            view.view_distance = 19.5


def verify(scene):
    model = bpy.data.objects['language_model']
    layers = [bpy.data.objects[key] for key in LAYERS]
    original = len(model.children_recursive) + 1
    assert all(layer.parent == model for layer in layers)
    assert bpy.data.objects['token_card'].users_collection[0].hide_render
    assert bpy.data.objects['query'].parent == bpy.data.objects['attention_symbols']
    assert bpy.data.objects['tomato_plate'].parent == bpy.data.objects['output_symbols']
    assert bpy.data.objects['dish_curd'].parent == bpy.data.objects['tomato_plate']
    assert all(bpy.data.objects[f'socket_bed_{i}'] for i in range(4))
    assert all(bpy.data.objects[f'segment-{i}'] for i in range(4))
    assert all(abs(layer.scale.z - 1) < .00001 for layer in layers)
    assert all(layer.animation_data.action for layer in layers)
    # Only Z is animated. Measure once, then translate each interval for every frame.
    scene.frame_set(1)
    local_z = []
    for layer in layers:
        heights = [point.z - layer.location.z for point in corners(layer)]
        local_z.append((min(heights), max(heights)))
    gap = float('inf')
    border = 1
    for frame in range(scene.frame_start, scene.frame_end + 1):
        scene.frame_set(frame)
        bounds = [(lo + layer.location.z, hi + layer.location.z)
                  for layer, (lo, hi) in zip(layers, local_z)]
        gap = min(gap, *(b[0] - a[1] for a, b in zip(bounds, bounds[1:])))
        if frame in MARKERS or frame in (31, 90):
            for layer in layers:
                for point in corners(layer):
                    p = world_to_camera_view(scene, scene.camera, point)
                    assert p.z > 0
                    border = min(border, p.x, p.y, 1 - p.x, 1 - p.y)
    scene.frame_set(1)
    print(f'VERIFIED {original} GLB nodes, minimum clearance {gap:.3f} m, image margin {border:.2%}')
    assert gap > .05 and border > .01


def main():
    if not bpy.app.background or bpy.data.filepath:
        raise RuntimeError('请使用 Blender --background --factory-startup 在空白后台工程中生成文件。')
    # Start without the default brush library and its installation-specific paths.
    bpy.ops.wm.read_factory_settings(use_empty=True)
    scene = bpy.context.scene
    scene.name = '探秘语言模型'
    scene.unit_settings.system = 'METRIC'
    layers = assemble(scene)
    animate(scene, layers)
    studio(scene, layers)
    bpy.data.texts.new('使用说明').write("""探秘语言模型 · 第八组 · 段凯元

在时间线上按空格播放六秒循环。第 1 帧为展开总览，第 52 帧合拢，第 66 帧开始拆解，第 124 帧完全展开。
小键盘 0 切换到正交相机，F12 渲染单帧。请用视口右上方的“显示叠加层”开关查看辅助对象。
五个教学分区以 language_model 为共同父级。层级组只有 Z 方向的位置关键帧，子部件保留原始变换。
每层的 _base、_surface、_symbols 分别包含底座、展示面、教学部件。按需从大纲视图选中后编辑。
输出层的番茄炒蛋餐盘 tomato_plate 收在底座内。单独编辑时隐藏 noodle_bowl，把餐盘缩放设为 1.13，局部 Z 设为 0.145 米。
独立的 token_card 保存在第 06 个收藏集，默认隐藏。单独查看时先隐藏五步模型，再显示卡片。
GLB 采用 +Y 朝上、+Z 朝前。导入 Blender 后 +Z 朝上、-Y 朝前。单位为米。
五层只表示教学流程。文字、数值、注意力动态连线和遮罩由网页读取教学数据生成。
制作源为 tools/make-exhibit.mjs、tools/noodle.mjs 和 tools/make-reference-model.mjs。
此文件供编辑和演示。这里的修改不会自动同步到网页。
""")
    verify(scene)
    PROJECT.parent.mkdir(exist_ok=True)
    bpy.ops.wm.save_as_mainfile(filepath=str(PROJECT), compress=True)


if __name__ == '__main__':
    main()
