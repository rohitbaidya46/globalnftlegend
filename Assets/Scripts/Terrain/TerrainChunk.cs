using System.Collections.Generic;
using UnityEngine;

namespace RidgeRush
{
    /// <summary>
    /// One 40 m slice of ground: a vertex-coloured mesh for the visuals and an
    /// EdgeCollider2D for physics. Chunks are recycled by <see cref="TerrainGenerator"/>.
    /// </summary>
    [RequireComponent(typeof(MeshFilter), typeof(MeshRenderer), typeof(EdgeCollider2D))]
    public class TerrainChunk : MonoBehaviour
    {
        public int Index { get; private set; }
        public float StartX { get; private set; }
        public float EndX { get; private set; }

        Mesh _mesh;
        EdgeCollider2D _edge;
        MeshRenderer _renderer;
        readonly List<Vector3> _verts = new List<Vector3>();
        readonly List<Color32> _colors = new List<Color32>();
        readonly List<Vector2> _uvs = new List<Vector2>();
        readonly List<int> _tris = new List<int>();
        readonly List<SpriteRenderer> _decor = new List<SpriteRenderer>();
        Vector2[] _points;

        const float SurfaceBand = 0.35f;
        const float EdgeBand = 0.12f;
        const float DeepGradient = 9f;

        public void Init(Material material, PhysicsMaterial2D groundMaterial)
        {
            _mesh = new Mesh { name = "TerrainChunk" };
            _mesh.MarkDynamic();
            GetComponent<MeshFilter>().sharedMesh = _mesh;
            _renderer = GetComponent<MeshRenderer>();
            _renderer.sharedMaterial = material;
            _renderer.sortingOrder = 0;
            _renderer.shadowCastingMode = UnityEngine.Rendering.ShadowCastingMode.Off;
            _renderer.receiveShadows = false;
            _edge = GetComponent<EdgeCollider2D>();
            _edge.sharedMaterial = groundMaterial;
        }

        public void SetGroundMaterial(PhysicsMaterial2D mat) { _edge.sharedMaterial = mat; }

        public void Build(int index, float startX, float length, float spacing, TerrainGenerator gen, StageDefinition stage, int seed)
        {
            Index = index;
            StartX = startX;
            EndX = startX + length;
            transform.position = new Vector3(startX, 0f, 0f);
            gameObject.name = "Chunk_" + index;

            int n = Mathf.RoundToInt(length / spacing) + 1;
            if (_points == null || _points.Length != n) _points = new Vector2[n];
            float minH = float.MaxValue;
            for (int i = 0; i < n; i++)
            {
                float x = i * spacing;
                float h = gen.HeightAt(startX + x);
                _points[i] = new Vector2(x, h);
                if (h < minH) minH = h;
            }

            // ---- collider (with ghost vertices so wheels don't snag on the seams)
            _edge.points = _points;
            _edge.useAdjacentStartPoint = true;
            _edge.adjacentStartPoint = new Vector2(-spacing, gen.HeightAt(startX - spacing));
            _edge.useAdjacentEndPoint = true;
            _edge.adjacentEndPoint = new Vector2(length + spacing, gen.HeightAt(startX + length + spacing));

            // ---- mesh: surface band, edge band, fill with depth gradient
            _verts.Clear(); _colors.Clear(); _uvs.Clear(); _tris.Clear();
            float bottom = minH - 40f;
            Color32 surf = stage.groundSurface, edge = stage.groundEdge, fill = stage.groundFill, deep = stage.groundDeep;

            AddBand(n, 0f, SurfaceBand, surf, surf, false, bottom);
            AddBand(n, SurfaceBand, SurfaceBand + EdgeBand, edge, edge, false, bottom);
            AddBand(n, SurfaceBand + EdgeBand, SurfaceBand + EdgeBand + DeepGradient, fill, deep, false, bottom);
            AddBand(n, SurfaceBand + EdgeBand + DeepGradient, 0f, deep, deep, true, bottom);

            _mesh.Clear();
            _mesh.SetVertices(_verts);
            _mesh.SetColors(_colors);
            _mesh.SetUVs(0, _uvs);
            _mesh.SetTriangles(_tris, 0);
            _mesh.RecalculateBounds();

            BuildDecorations(stage, seed);
        }

        /// <summary>A strip that follows the surface, from depth a to depth b below it (or to <paramref name="bottom"/>).</summary>
        void AddBand(int n, float depthA, float depthB, Color32 colA, Color32 colB, bool toBottom, float bottom)
        {
            int start = _verts.Count;
            for (int i = 0; i < n; i++)
            {
                var p = _points[i];
                float yA = p.y - depthA;
                float yB = toBottom ? bottom : p.y - depthB;
                if (yB > yA) yB = yA;
                _verts.Add(new Vector3(p.x, yA, 0f));
                _verts.Add(new Vector3(p.x, yB, 0f));
                _colors.Add(colA);
                _colors.Add(colB);
                _uvs.Add(Vector2.zero);
                _uvs.Add(Vector2.zero);
            }
            for (int i = 0; i < n - 1; i++)
            {
                int a = start + i * 2, b = a + 1, c = a + 2, d = a + 3;
                _tris.Add(a); _tris.Add(c); _tris.Add(b);
                _tris.Add(b); _tris.Add(c); _tris.Add(d);
            }
        }

        void BuildDecorations(StageDefinition stage, int seed)
        {
            foreach (var d in _decor) d.gameObject.SetActive(false);
            if (stage.decorations == DecorationKind.None || Index < 0) return;

            float length = EndX - StartX;
            int count = Mathf.RoundToInt(stage.decorationDensity * length / 10f);
            for (int k = 0; k < count; k++)
            {
                float rx = Compat.Hash01(Index * 131 + k * 7, seed);
                float rv = Compat.Hash01(Index * 977 + k * 13, seed + 1);
                float rs = Compat.Hash01(Index * 389 + k * 31, seed + 2);
                float localX = rx * length;
                if (StartX + localX < 8f) continue; // keep the start line clear

                int i = Mathf.Clamp(Mathf.RoundToInt(localX / (length / (_points.Length - 1))), 0, _points.Length - 1);
                int i2 = Mathf.Clamp(i + 1, 0, _points.Length - 1);
                float slope = Mathf.Abs(_points[i2].y - _points[i].y) / Mathf.Max(0.01f, _points[i2].x - _points[i].x);
                if (slope > 0.9f) continue;

                SpriteRenderer sr = GetDecor(k);
                sr.sprite = SpriteFactory.Decoration(stage.decorations, rv < 0.5f ? 0 : 1, stage.decorationColor);
                float scale = Mathf.Lerp(0.8f, 1.35f, rs);
                sr.transform.localPosition = new Vector3(localX, _points[i].y - 0.25f, 0f);
                sr.transform.localScale = new Vector3(rv > 0.75f ? -scale : scale, scale, 1f);
                sr.gameObject.SetActive(true);
            }
        }

        SpriteRenderer GetDecor(int k)
        {
            while (_decor.Count <= k)
            {
                var go = new GameObject("Decor");
                go.transform.SetParent(transform, false);
                var sr = go.AddComponent<SpriteRenderer>();
                sr.sortingOrder = -5;
                _decor.Add(sr);
            }
            return _decor[k];
        }
    }
}
