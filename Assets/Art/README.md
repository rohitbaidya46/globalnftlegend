# Art

All art is original and drawn procedurally at startup by
`Scripts/Art/TextureCanvas.cs` (an anti-aliased vector rasteriser), with
`VehicleArt.cs` (vehicles, wheels, Pip the driver) and `SpriteFactory.cs`
(coins, fuel cans, scenery, skies, parallax hills, UI icons).

To use hand-made or CC0 art (for example from kenney.nl), import sprites here
and assign them to the override fields on the `VehicleStats` assets. Keep the
flat-colour cartoon style.
