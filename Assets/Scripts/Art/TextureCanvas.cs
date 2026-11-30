using System.Collections.Generic;
using UnityEngine;

namespace RidgeRush
{
    /// <summary>
    /// A tiny anti-aliased vector rasteriser used to draw every sprite in the game at startup
    /// (flat-colour cartoon style). Shapes are given in "units"; <see cref="Ppu"/> converts to pixels.
    /// Each shape is drawn with a signed-distance coverage test, so edges come out smooth.
    /// </summary>
    public class TextureCanvas
    {
        public readonly int Width;
        public readonly int Height;
        public readonly float Ppu;
        /// <summary>Pixel position of unit-space (0,0).</summary>
        public readonly Vector2 Origin;
        readonly Color[] _px;

        public TextureCanvas(int width, int height, float ppu, Vector2 originPx)
        {
            Width = Mathf.Max(1, width);
            Height = Mathf.Max(1, height);
            Ppu = ppu;
            Origin = originPx;
            _px = new Color[Width * Height];
            for (int i = 0; i < _px.Length; i++) _px[i] = new Color(0, 0, 0, 0);
        }

        /// <summary>Creates a canvas that covers <paramref name="unitBounds"/> plus padding.</summary>
        public static TextureCanvas ForBounds(Rect unitBounds, float ppu, float padUnits = 0.06f)
        {
            float x0 = unitBounds.xMin - padUnits, y0 = unitBounds.yMin - padUnits;
            float x1 = unitBounds.xMax + padUnits, y1 = unitBounds.yMax + padUnits;
            int w = Mathf.CeilToInt((x1 - x0) * ppu);
            int h = Mathf.CeilToInt((y1 - y0) * ppu);
            return new TextureCanvas(w, h, ppu, new Vector2(-x0 * ppu, -y0 * ppu));
        }

        Vector2 ToPx(Vector2 u) { return Origin + u * Ppu; }

        void Blend(int x, int y, Color c, float coverage)
        {
            if (x < 0 || y < 0 || x >= Width || y >= Height) return;
            float a = c.a * Mathf.Clamp01(coverage);
            if (a <= 0f) return;
            int i = y * Width + x;
            Color d = _px[i];
            float outA = a + d.a * (1f - a);
            if (outA <= 0.0001f) return;
            float r = (c.r * a + d.r * d.a * (1f - a)) / outA;
            float g = (c.g * a + d.g * d.a * (1f - a)) / outA;
            float b = (c.b * a + d.b * d.a * (1f - a)) / outA;
            _px[i] = new Color(r, g, b, outA);
        }

        delegate float Sdf(Vector2 p);

        /// <summary>Rasterise a signed distance field (pixel units) inside a pixel bounding box.</summary>
        void FillSdf(Vector2 minPx, Vector2 maxPx, Color col, Sdf sdf)
        {
            int x0 = Mathf.Max(0, Mathf.FloorToInt(minPx.x) - 1);
            int y0 = Mathf.Max(0, Mathf.FloorToInt(minPx.y) - 1);
            int x1 = Mathf.Min(Width - 1, Mathf.CeilToInt(maxPx.x) + 1);
            int y1 = Mathf.Min(Height - 1, Mathf.CeilToInt(maxPx.y) + 1);
            for (int y = y0; y <= y1; y++)
            {
                for (int x = x0; x <= x1; x++)
                {
                    float d = sdf(new Vector2(x + 0.5f, y + 0.5f));
                    if (d < 0.5f) Blend(x, y, col, 0.5f - d);
                }
            }
        }

        public void FillCircle(Vector2 center, float radius, Color col)
        {
            Vector2 c = ToPx(center);
            float r = radius * Ppu;
            FillSdf(c - Vector2.one * r, c + Vector2.one * r, col, p => (p - c).magnitude - r);
        }

        public void FillRing(Vector2 center, float outer, float inner, Color col)
        {
            Vector2 c = ToPx(center);
            float ro = outer * Ppu, ri = inner * Ppu;
            FillSdf(c - Vector2.one * ro, c + Vector2.one * ro, col, p =>
            {
                float d = (p - c).magnitude;
                return Mathf.Max(d - ro, ri - d);
            });
        }

        public void FillEllipse(Vector2 center, Vector2 radii, Color col)
        {
            Vector2 c = ToPx(center);
            Vector2 r = radii * Ppu;
            float k = Mathf.Min(r.x, r.y);
            FillSdf(c - r, c + r, col, p =>
            {
                Vector2 q = new Vector2((p.x - c.x) / r.x, (p.y - c.y) / r.y);
                return (q.magnitude - 1f) * k;
            });
        }

        public void FillRoundRect(Vector2 min, Vector2 max, float radius, Color col)
        {
            Vector2 a = ToPx(min), b = ToPx(max);
            Vector2 center = (a + b) * 0.5f;
            Vector2 half = (b - a) * 0.5f;
            float r = Mathf.Min(radius * Ppu, Mathf.Min(half.x, half.y));
            FillSdf(a, b, col, p =>
            {
                Vector2 q = new Vector2(Mathf.Abs(p.x - center.x) - (half.x - r), Mathf.Abs(p.y - center.y) - (half.y - r));
                Vector2 qm = new Vector2(Mathf.Max(q.x, 0f), Mathf.Max(q.y, 0f));
                return qm.magnitude + Mathf.Min(Mathf.Max(q.x, q.y), 0f) - r;
            });
        }

        /// <summary>Thick line with round caps.</summary>
        public void FillCapsule(Vector2 from, Vector2 to, float radius, Color col)
        {
            Vector2 a = ToPx(from), b = ToPx(to);
            float r = radius * Ppu;
            Vector2 min = Vector2.Min(a, b) - Vector2.one * r;
            Vector2 max = Vector2.Max(a, b) + Vector2.one * r;
            Vector2 ab = b - a;
            float len2 = Mathf.Max(ab.sqrMagnitude, 0.0001f);
            FillSdf(min, max, col, p =>
            {
                float t = Mathf.Clamp01(Vector2.Dot(p - a, ab) / len2);
                return (p - (a + ab * t)).magnitude - r;
            });
        }

        public void FillPolygon(IList<Vector2> points, Color col)
        {
            int n = points.Count;
            if (n < 3) return;
            var px = new Vector2[n];
            Vector2 min = new Vector2(float.MaxValue, float.MaxValue), max = new Vector2(float.MinValue, float.MinValue);
            for (int i = 0; i < n; i++)
            {
                px[i] = ToPx(points[i]);
                min = Vector2.Min(min, px[i]);
                max = Vector2.Max(max, px[i]);
            }
            FillSdf(min, max, col, p =>
            {
                float best = float.MaxValue;
                bool inside = false;
                for (int i = 0, j = n - 1; i < n; j = i++)
                {
                    Vector2 a = px[j], b = px[i];
                    Vector2 e = b - a;
                    float t = Mathf.Clamp01(Vector2.Dot(p - a, e) / Mathf.Max(e.sqrMagnitude, 0.0001f));
                    float d = (p - (a + e * t)).sqrMagnitude;
                    if (d < best) best = d;
                    if (((a.y > p.y) != (b.y > p.y)) && (p.x < (b.x - a.x) * (p.y - a.y) / (b.y - a.y) + a.x)) inside = !inside;
                }
                float dist = Mathf.Sqrt(best);
                return inside ? -dist : dist;
            });
        }

        public void StrokePolygon(IList<Vector2> points, float width, Color col)
        {
            for (int i = 0; i < points.Count; i++)
                FillCapsule(points[i], points[(i + 1) % points.Count], width * 0.5f, col);
        }

        public void FillTriangle(Vector2 a, Vector2 b, Vector2 c, Color col)
        {
            FillPolygon(new[] { a, b, c }, col);
        }

        /// <summary>Vertical gradient over the whole canvas.</summary>
        public void VerticalGradient(Color bottom, Color top)
        {
            for (int y = 0; y < Height; y++)
            {
                Color c = Color.Lerp(bottom, top, Height <= 1 ? 0f : y / (float)(Height - 1));
                for (int x = 0; x < Width; x++) _px[y * Width + x] = c;
            }
        }

        public void SetPixel(int x, int y, Color c)
        {
            if (x < 0 || y < 0 || x >= Width || y >= Height) return;
            Blend(x, y, c, 1f);
        }

        public Texture2D ToTexture(FilterMode filter = FilterMode.Bilinear, TextureWrapMode wrap = TextureWrapMode.Clamp)
        {
            var tex = new Texture2D(Width, Height, TextureFormat.RGBA32, false);
            tex.filterMode = filter;
            tex.wrapMode = wrap;
            tex.SetPixels(_px);
            tex.Apply(false, true);
            return tex;
        }

        /// <summary>Sprite whose pivot is unit-space (0,0).</summary>
        public Sprite ToSprite(string name)
        {
            var tex = ToTexture();
            tex.name = name;
            var pivot = new Vector2(Origin.x / Width, Origin.y / Height);
            var s = Sprite.Create(tex, new Rect(0, 0, Width, Height), pivot, Ppu, 0, SpriteMeshType.FullRect);
            s.name = name;
            return s;
        }

        /// <summary>Sprite with a 9-slice border (for UI).</summary>
        public Sprite ToSlicedSprite(string name, float border)
        {
            var tex = ToTexture();
            tex.name = name;
            var s = Sprite.Create(tex, new Rect(0, 0, Width, Height), new Vector2(0.5f, 0.5f), 100f, 0,
                SpriteMeshType.FullRect, new Vector4(border, border, border, border));
            s.name = name;
            return s;
        }
    }
}
