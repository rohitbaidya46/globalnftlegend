# Prefabs

Ridge Rush builds its vehicles, pickups, terrain chunks and UI from code
(`VehicleBuilder`, `PickupSpawner`, `TerrainChunk`, `UIFactory`), driven by the
ScriptableObjects in `Assets/Resources`. That keeps every tunable value in one
place and means there are no prefab references to break.

If you want artist-made prefabs later, put them here and either:
- assign sprites through the override fields on each `VehicleStats` asset
  (`bodySpriteOverride`, `wheelSpriteOverride`), or
- extend `VehicleBuilder.Build` to instantiate a prefab when one is assigned.
