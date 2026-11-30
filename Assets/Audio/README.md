# Audio

Every sound is synthesised in code, so it is all original and royalty-free:
- `ProceduralAudio.cs`: engine loop (pitched by RPM at runtime), coin, fuel,
  crash, landing, click, bonus, purchase and low-fuel beep.
- `MusicSynth.cs`: a calm generative track per stage (key, scale, tempo and
  timbre come from each `StageDefinition`).

To use recorded royalty-free / CC0 audio instead, import it here and assign it to
`VehicleStats.engineLoopOverride`, `StageDefinition.musicOverride`, or the
override fields on `AudioManager`.
