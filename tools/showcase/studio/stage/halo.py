# The halo travels with the 3D lights.
nodes = sc.compositing_node_group = bp.data.node_groups.new(
    "Concert", "CompositorNodeTree"
)
out = nodes.interface.new_socket(
    name="Image", in_out="OUTPUT", socket_type="NodeSocketColor"
)
image = nodes.nodes.new("CompositorNodeRLayers")
target = nodes.nodes.new("NodeGroupOutput")
bloom = nodes.nodes.new("CompositorNodeGlare")
bloom.inputs["Type"].default_value = "Fog Glow"
bloom.inputs["Quality"].default_value = "High"
bloom.inputs["Size"].default_value = 0.273
bloom.inputs["Strength"].default_value = 0.504
bloom.inputs["Threshold"].default_value = 1.881
nodes.links.new(image.outputs["Image"], bloom.inputs["Image"])
nodes.links.new(bloom.outputs["Image"], target.inputs["Image"])
