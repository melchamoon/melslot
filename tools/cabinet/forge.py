"""Render the machine once per variant and save its images. Blender runs this file."""

from pathlib import Path
import sys

import bpy
import numpy as np
import OpenImageIO as oiio

sys.path.append(str(Path(__file__).resolve().parent))
from develop import develop
from shapes import H, W
from wing import build


def render(kit, folder, width, samples):
    """Render the studio and every light group into layers of linear light."""
    scene = kit.scene
    scene.render.engine = "CYCLES"
    devices = bpy.context.preferences.addons["cycles"].preferences
    for kind in ("METAL", "OPTIX", "CUDA"):
        try:
            devices.compute_device_type = kind
        except TypeError:
            continue
        devices.get_devices()
        for device in devices.devices:
            device.use = device.type == kind
            if device.use:
                scene.cycles.device = "GPU"
    scene.cycles.samples, scene.cycles.use_adaptive_sampling = samples, False
    scene.cycles.use_denoising = False
    scene.cycles.max_bounces, scene.cycles.diffuse_bounces = 6, 3
    scene.cycles.glossy_bounces, scene.cycles.transmission_bounces = 4, 4
    scene.cycles.sample_clamp_indirect = 8
    scene.render.resolution_x = width
    scene.render.resolution_y = round(width * H / W)
    scene.render.film_transparent = True

    groups = ["studio", *kit.groups]
    view = bpy.context.view_layer
    for name in groups:
        view.lightgroups.add(name=name)
    view.cycles.denoising_store_passes = True
    tree = bpy.data.node_groups.new("layers", "CompositorNodeTree")
    scene.compositing_node_group = tree
    source = tree.nodes.new("CompositorNodeRLayers")
    target = tree.nodes.new("CompositorNodeOutputFile")
    target.directory, target.file_name = str(folder), "layers"
    target.format.file_format = "OPEN_EXR_MULTILAYER"
    target.format.color_depth = "16"
    target.file_output_items.clear()
    for name in groups:
        clean = tree.nodes.new("CompositorNodeDenoise")
        tree.links.new(source.outputs["Combined_" + name], clean.inputs["Image"])
        for guide in ("Albedo", "Normal"):
            tree.links.new(source.outputs["Denoising " + guide], clean.inputs[guide])
        target.file_output_items.new("RGBA", name)
        tree.links.new(clean.outputs[0], target.inputs[name])
    target.file_output_items.new("FLOAT", "alpha")
    tree.links.new(source.outputs["Alpha"], target.inputs["alpha"])
    scene.render.use_compositing = True
    bpy.ops.render.render()

    path = next(Path(folder).glob("layers*.exr"))
    channels = read(path)
    path.unlink()
    layers = {"alpha": pick(channels, "alpha")}
    for name in groups:
        color = np.stack([pick(channels, f"{name}.{c}") for c in "RGB"], -1)
        layers[name] = color if name == "studio" else color.mean(-1)
    return layers


def read(path):
    source = oiio.ImageInput.open(str(path))
    channels, part = {}, 0
    while source.seek_subimage(part, 0):
        spec = source.spec()
        pixels = source.read_image(part, 0, 0, spec.nchannels, "float")
        channels |= {n: pixels[..., i] for i, n in enumerate(spec.channelnames)}
        part += 1
    source.close()
    return channels


def pick(channels, name):
    match = next(n for n in channels if f".{n}.".find(f".{name}.") >= 0)
    return np.maximum(np.nan_to_num(channels[match]), 0)


def save(path, image):
    pixels = (np.clip(image, 0, 1) * 255 + 0.5).astype(np.uint8)
    h, w, n = pixels.shape
    target = oiio.ImageOutput.create(str(path))
    target.open(str(path), oiio.ImageSpec(w, h, n, "uint8"))
    target.write_image(np.ascontiguousarray(pixels))
    target.close()


if __name__ == "__main__":
    folder, width, samples, *variants = sys.argv[sys.argv.index("--") + 1 :]
    for variant in variants:
        layers = render(build(variant), folder, int(width), int(samples))
        for name, image in develop(variant, layers):
            save(Path(folder) / f"{variant}-{name}.png", image)
        print("RENDERED", variant, flush=True)
