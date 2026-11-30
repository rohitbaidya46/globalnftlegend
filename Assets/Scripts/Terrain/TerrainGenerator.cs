using System;
using System.Collections.Generic;
using UnityEngine;

namespace RidgeRush
{
    /// <summary>
    /// Procedural, endless terrain. Height is a deterministic function of x (layered Perlin
    /// noise + stage features such as cliffs and craters) that grows harder with distance.
    /// The ground is built in chunks ahead of the focus point and recycled behind it.
    /// </summary>
    public class TerrainGenerator : MonoBehaviour
    {
        [Tooltip("Metres per chunk.")]
        public float chunkLength = 40f;
        [Tooltip("Distance between surface samples.")]
        public float sampleSpacing = 0.5f;
        public int chunksAhead = 2;
        public int chunksBehind = 1;

        /// <summary>Raised when a new chunk covering [fromX, toX) is built (used to spawn pickups).</summary>
        public event Action<float, float> OnChunkBuilt;

        public StageDefinition Stage { get; private set; }
        public int Seed { get; private set; }

        readonly List<TerrainChunk> _active = new List<TerrainChunk>();
        readonly Stack<TerrainChunk> _pool = new Stack<TerrainChunk>();
        Vector2[] _octaveOffsets = new Vector2[0];
        PhysicsMaterial2D _groundMaterial;
        int _highestBuiltIndex = int.MinValue;

        const float WallStart = -6f;

        public void Begin(StageDefinition stage, int seed)
        {
            Stage = stage;
            Seed = seed;
            var rng = new System.Random(seed);
            _octaveOffsets = new Vector2[stage.octaves.Length];
            for (int i = 0; i < _octaveOffsets.Length; i++)
                _octaveOffsets[i] = new Vector2(100f + (float)rng.NextDouble() * 900f, 100f + (float)rng.NextDouble() * 900f);

            if (_groundMaterial == null) _groundMaterial = new PhysicsMaterial2D("Ground");
            _groundMaterial.friction = stage.groundFriction;
            _groundMaterial.bounciness = 0f;

            for (int i = _active.Count - 1; i >= 0; i--) Recycle(_active[i]);
            _active.Clear();
            _highestBuiltIndex = int.MinValue;
            UpdateFocus(0f);
        }

        public void Clear()
        {
            for (int i = _active.Count - 1; i >= 0; i--) Recycle(_active[i]);
            _active.Clear();
            _highestBuiltIndex = int.MinValue;
        }

        // ------------------------------------------------------------ height function

        public float HeightAt(float x)
        {
            if (Stage == null) return 0f;
            if (x < WallStart)
            {
                // A steep slope behind the start line acts as a natural wall.
                float d = WallStart - x;
                return CoreHeight(WallStart) + d * 2.2f + d * d * 0.05f;
            }
            return CoreHeight(x);
        }

        float CoreHeight(float x)
        {
            var s = Stage;
            float px = Mathf.Max(0f, x);
            float blend = Compat.Smooth01((px - s.flatStartLength * 0.35f) / Mathf.Max(1f, s.flatStartLength * 0.65f));
            float difficulty = Mathf.Min(s.maxDifficulty, 1f + s.difficultyPerKm * px / 1000f);

            float h = 0f;
            for (int i = 0; i < s.octaves.Length; i++)
            {
                var o = s.octaves[i];
                float n = Mathf.PerlinNoise(px / Mathf.Max(1f, o.wavelength) + _octaveOffsets[i].x, _octaveOffsets[i].y);
                float shaped;
                switch (o.kind)
                {
                    case NoiseKind.Ridged: shaped = (1f - Mathf.Abs(2f * n - 1f)) * 2f - 1f; break;
                    case NoiseKind.Billowed: shaped = Mathf.Abs(2f * n - 1f) * 2f - 1f; break;
                    default: shaped = (n - 0.5f) * 2f; break;
                }
                h += shaped * o.amplitude;
            }
            h *= difficulty;
            h += FeatureHeight(px, difficulty);
            h *= blend;
            h += s.uphillBias * px;
            return h;
        }

        float FeatureHeight(float x, float difficulty)
        {
            var s = Stage;
            if (s.feature == TerrainFeature.None || s.featureSpacing <= 1f) return 0f;
            float cell = s.featureSpacing;
            int ci = Mathf.FloorToInt(x / cell);
            if (ci < 1) return 0f;
            if (Compat.Hash01(ci, Seed) > s.featureChance) return 0f;
            float local = x - ci * cell;
            float depth = Mathf.Lerp(s.featureDepth.x, s.featureDepth.y, Compat.Hash01(ci * 7 + 3, Seed)) * Mathf.Min(difficulty, 1.6f);

            if (s.feature == TerrainFeature.Cliffs)
            {
                // Gentle ramp up across the cell, then a sudden drop back to zero.
                float w = Mathf.Clamp(s.featureWidth, 0.5f, cell * 0.5f);
                if (local < cell - w) return depth * Compat.Smooth01(local / (cell - w));
                return depth * (1f - Compat.Smooth01((local - (cell - w)) / w));
            }

            // Craters: a bowl with a raised rim.
            float radius = s.featureWidth * (0.7f + 0.6f * Compat.Hash01(ci * 13 + 5, Seed));
            radius = Mathf.Min(radius, cell * 0.4f);
            float d = Mathf.Abs(local - cell * 0.5f);
            float f = 0f;
            if (d < radius) f -= depth * 0.5f * (1f + Mathf.Cos(Mathf.PI * d / radius));
            float rimW = radius * 0.3f;
            float rd = (d - radius) / rimW;
            f += depth * 0.3f * Mathf.Exp(-rd * rd);
            return f;
        }

        public Vector2 NormalAt(float x)
        {
            const float e = 0.25f;
            float dy = HeightAt(x + e) - HeightAt(x - e);
            return new Vector2(-dy, 2f * e).normalized;
        }

        // ------------------------------------------------------------ chunk streaming

        public void UpdateFocus(float focusX)
        {
            if (Stage == null) return;
            int center = Mathf.FloorToInt(focusX / chunkLength);
            int min = center - chunksBehind, max = center + chunksAhead;

            for (int i = _active.Count - 1; i >= 0; i--)
            {
                var c = _active[i];
                if (c.Index < min || c.Index > max)
                {
                    Recycle(c);
                    _active.RemoveAt(i);
                }
            }

            for (int idx = min; idx <= max; idx++)
            {
                bool exists = false;
                for (int i = 0; i < _active.Count; i++) if (_active[i].Index == idx) { exists = true; break; }
                if (exists) continue;
                var chunk = GetChunk();
                chunk.Build(idx, idx * chunkLength, chunkLength, sampleSpacing, this, Stage, Seed);
                _active.Add(chunk);
                if (idx > _highestBuiltIndex)
                {
                    _highestBuiltIndex = idx;
                    if (OnChunkBuilt != null) OnChunkBuilt(idx * chunkLength, (idx + 1) * chunkLength);
                }
            }
        }

        TerrainChunk GetChunk()
        {
            TerrainChunk c;
            if (_pool.Count > 0)
            {
                c = _pool.Pop();
                c.gameObject.SetActive(true);
                c.SetGroundMaterial(_groundMaterial);
                return c;
            }
            var go = new GameObject("Chunk");
            go.transform.SetParent(transform, false);
            go.AddComponent<MeshFilter>();
            go.AddComponent<MeshRenderer>();
            go.AddComponent<EdgeCollider2D>();
            c = go.AddComponent<TerrainChunk>();
            c.Init(Compat.SpriteMaterial, _groundMaterial);
            return c;
        }

        void Recycle(TerrainChunk c)
        {
            c.gameObject.SetActive(false);
            _pool.Push(c);
        }

        public bool IsTerrain(Collider2D col)
        {
            return col != null && col.GetComponent<TerrainChunk>() != null;
        }
    }
}
