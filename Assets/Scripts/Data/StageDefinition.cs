using System;
using UnityEngine;

namespace RidgeRush
{
    public enum NoiseKind { Smooth, Ridged, Billowed }
    public enum TerrainFeature { None, Cliffs, Craters }
    public enum ParticleStyle { Dust, Sand, Snow, Gravel, MoonDust }
    public enum DecorationKind { None, Trees, Cacti, Pines, Rocks, Antennas }
    public enum SkyBody { Sun, PaleSun, Planet }
    public enum MusicScale { MajorPentatonic, MinorPentatonic, Major, Minor, Dorian, Lydian }
    public enum MusicTimbre { Soft, Pluck, Bell, Pad }

    [Serializable]
    public class NoiseOctave
    {
        [Tooltip("Distance in metres between hill crests.")]
        public float wavelength = 40f;
        [Tooltip("Height in metres.")]
        public float amplitude = 3f;
        public NoiseKind kind = NoiseKind.Smooth;

        public NoiseOctave() { }
        public NoiseOctave(float wavelength, float amplitude, NoiseKind kind = NoiseKind.Smooth)
        {
            this.wavelength = wavelength; this.amplitude = amplitude; this.kind = kind;
        }
    }

    /// <summary>One stage: terrain profile, physics, colours, pickups and music.</summary>
    [CreateAssetMenu(menuName = "Ridge Rush/Stage Definition", fileName = "Stage_New")]
    public class StageDefinition : ScriptableObject
    {
        [Header("Identity")]
        public string id = "meadow";
        public string displayName = "Clover Meadow";
        [TextArea] public string description = "";
        public int unlockCost = 0;
        public int sortOrder = 0;

        [Header("Terrain shape")]
        public NoiseOctave[] octaves = { new NoiseOctave(60, 4), new NoiseOctave(22, 1.5f), new NoiseOctave(8, 0.25f) };
        [Tooltip("Flat runway length at the start, in metres.")]
        public float flatStartLength = 20f;
        [Tooltip("How much hill amplitude grows every 1000 m (0.4 = +40%).")]
        public float difficultyPerKm = 0.4f;
        public float maxDifficulty = 2.2f;
        [Tooltip("Average rise in metres per metre (Snow Peak climbs).")]
        public float uphillBias = 0f;
        public TerrainFeature feature = TerrainFeature.None;
        public float featureSpacing = 70f;
        [Range(0f, 1f)] public float featureChance = 0.5f;
        [Tooltip("Min/max depth of cliffs or craters in metres.")]
        public Vector2 featureDepth = new Vector2(2f, 5f);
        [Tooltip("Cliff drop width, or crater radius, in metres.")]
        public float featureWidth = 2f;

        [Header("Physics")]
        [Tooltip("Ground friction. Combined with tyre grip (geometric mean).")]
        public float groundFriction = 1f;
        [Tooltip("Multiplier on Earth gravity.")]
        public float gravityScale = 1f;

        [Header("Look")]
        public Color skyTop = Color.cyan;
        public Color skyBottom = Color.white;
        public SkyBody skyBody = SkyBody.Sun;
        public bool stars = false;
        public Color groundSurface = Color.green;
        public Color groundEdge = Color.green;
        public Color groundFill = new Color(0.55f, 0.35f, 0.24f);
        public Color groundDeep = new Color(0.37f, 0.23f, 0.15f);
        public Color farHills = Color.green;
        public Color nearHills = Color.green;
        public ParticleStyle particles = ParticleStyle.Dust;
        public Color particleColor = new Color(0.72f, 0.54f, 0.36f);
        public DecorationKind decorations = DecorationKind.Trees;
        public Color decorationColor = new Color(0.3f, 0.65f, 0.3f);
        [Tooltip("Decorations per 10 metres.")]
        public float decorationDensity = 0.25f;

        [Header("Pickups")]
        public float fuelSpacingStart = 200f;
        public float fuelSpacingPerKm = 50f;
        public float fuelSpacingMax = 420f;
        public float coinClusterSpacing = 55f;
        public float coinValueMultiplier = 1f;

        [Header("Music (procedural)")]
        [Tooltip("MIDI note of the key's root (60 = C4).")]
        public int musicRoot = 60;
        public MusicScale musicScale = MusicScale.MajorPentatonic;
        public float musicTempo = 84f;
        public MusicTimbre musicTimbre = MusicTimbre.Soft;
        [Tooltip("Optional royalty-free track that replaces the procedural music.")]
        public AudioClip musicOverride;
    }
}
