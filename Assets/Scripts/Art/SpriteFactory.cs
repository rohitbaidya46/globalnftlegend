using System.Collections.Generic;
using UnityEngine;

namespace RidgeRush
{
    public enum CoinTier { Bronze = 0, Silver = 1, Gold = 2 }

    /// <summary>
    /// Procedural sprites for pickups, scenery, backgrounds and UI.
    /// All drawn with <see cref="TextureCanvas"/>; nothing is imported, so every asset is original.
    /// </summary>
    public static class SpriteFactory
    {
        static readonly Dictionary<string, Sprite> Cache = new Dictionary<string, Sprite>();
        static Color Ink { get { return OutfitDefinition.Ink; } }
        static Vector2 V(float x, float y) { return new Vector2(x, y); }

        static Sprite Cached(string key, System.Func<Sprite> make)
        {
            Sprite s;
            if (Cache.TryGetValue(key, out s) && s != null) return s;
            s = make();
            Cache[key] = s;
            return s;
        }

        // ------------------------------------------------------------- pickups

        public static int CoinValue(CoinTier t) { return t == CoinTier.Gold ? 100 : (t == CoinTier.Silver ? 25 : 5); }

        public static Sprite Coin(CoinTier tier)
        {
            return Cached("coin_" + tier, () =>
            {
                Color face, rim;
                switch (tier)
                {
                    case CoinTier.Gold: face = Compat.Hex("#FF6B6B"); rim = Compat.Hex("#C23B3B"); break;     // ruby 100
                    case CoinTier.Silver: face = Compat.Hex("#4FD1A5"); rim = Compat.Hex("#249172"); break;   // jade 25
                    default: face = Compat.Hex("#FFD23F"); rim = Compat.Hex("#D19A12"); break;                // gold 5
                }
                float r = 0.32f;
                var c = TextureCanvas.ForBounds(new Rect(-r, -r, 2 * r, 2 * r), 120f);
                c.FillCircle(Vector2.zero, r, Ink);
                c.FillCircle(Vector2.zero, r - 0.03f, rim);
                c.FillCircle(V(-0.02f, 0.02f), r - 0.08f, face);
                c.FillPolygon(Star(V(-0.02f, 0.02f), 0.14f, 0.065f, 5), Color.Lerp(face, Color.white, 0.55f));
                c.FillEllipse(V(-0.13f, 0.14f), V(0.05f, 0.03f), new Color(1, 1, 1, 0.7f));
                return c.ToSprite("coin_" + tier);
            });
        }

        public static Sprite FuelCan()
        {
            return Cached("fuel", () =>
            {
                var c = TextureCanvas.ForBounds(new Rect(-0.4f, -0.45f, 0.8f, 0.95f), 110f);
                Color red = Compat.Hex("#E5484D");
                c.FillCapsule(V(0.12f, 0.33f), V(0.3f, 0.48f), 0.07f, Ink);       // spout
                c.FillCapsule(V(0.12f, 0.33f), V(0.3f, 0.48f), 0.04f, Compat.Hex("#8D95A3"));
                c.FillRoundRect(V(-0.33f, -0.42f), V(0.33f, 0.38f), 0.1f, Ink);
                c.FillRoundRect(V(-0.29f, -0.38f), V(0.29f, 0.34f), 0.08f, red);
                c.FillRoundRect(V(-0.22f, 0.22f), V(0.05f, 0.42f), 0.05f, Ink);   // handle
                c.FillRoundRect(V(-0.16f, 0.27f), V(-0.01f, 0.36f), 0.03f, red);
                c.FillCircle(V(0f, -0.1f), 0.12f, Color.white);                  // drop symbol
                c.FillTriangle(V(-0.1f, -0.04f), V(0.1f, -0.04f), V(0f, 0.15f), Color.white);
                c.FillEllipse(V(-0.18f, 0.1f), V(0.04f, 0.12f), new Color(1, 1, 1, 0.35f));
                return c.ToSprite("fuel");
            });
        }

        static List<Vector2> Star(Vector2 c, float outer, float inner, int points)
        {
            var list = new List<Vector2>();
            for (int i = 0; i < points * 2; i++)
            {
                float a = Mathf.PI / 2f + i * Mathf.PI / points;
                float r = i % 2 == 0 ? outer : inner;
                list.Add(c + new Vector2(Mathf.Cos(a), Mathf.Sin(a)) * r);
            }
            return list;
        }

        // ------------------------------------------------------------- track furniture

        public static Sprite SignPost()
        {
            return Cached("sign", () =>
            {
                var c = TextureCanvas.ForBounds(new Rect(-0.8f, 0f, 1.6f, 2.3f), 80f);
                Color wood = Compat.Hex("#A9744F");
                c.FillRoundRect(V(-0.09f, 0f), V(0.09f, 1.7f), 0.04f, Ink);
                c.FillRoundRect(V(-0.06f, 0f), V(0.06f, 1.68f), 0.03f, wood);
                c.FillRoundRect(V(-0.75f, 1.35f), V(0.75f, 2.2f), 0.12f, Ink);
                c.FillRoundRect(V(-0.7f, 1.4f), V(0.7f, 2.15f), 0.1f, Compat.Hex("#FFF4D6"));
                return c.ToSprite("sign");
            });
        }

        public static Sprite BestFlag()
        {
            return Cached("flag", () =>
            {
                var c = TextureCanvas.ForBounds(new Rect(-0.2f, 0f, 1.5f, 2.8f), 80f);
                c.FillRoundRect(V(-0.06f, 0f), V(0.06f, 2.7f), 0.04f, Ink);
                c.FillRoundRect(V(-0.035f, 0f), V(0.035f, 2.68f), 0.03f, Color.white);
                c.FillPolygon(new[] { V(0.05f, 2.65f), V(1.3f, 2.3f), V(0.05f, 1.9f) }, Ink);
                c.FillPolygon(new[] { V(0.08f, 2.58f), V(1.18f, 2.3f), V(0.08f, 1.98f) }, Compat.Hex("#FFD23F"));
                return c.ToSprite("flag");
            });
        }

        // ------------------------------------------------------------- scenery

        public static Sprite Decoration(DecorationKind kind, int variant, Color tint)
        {
            string key = "deco_" + kind + "_" + variant + "_" + ColorUtility.ToHtmlStringRGB(tint);
            return Cached(key, () =>
            {
                TextureCanvas c;
                Color dark = tint * 0.75f; dark.a = 1f;
                Color light = Color.Lerp(tint, Color.white, 0.2f);
                switch (kind)
                {
                    case DecorationKind.Trees:
                        c = TextureCanvas.ForBounds(new Rect(-1.1f, 0f, 2.2f, 3.0f), 64f);
                        c.FillRoundRect(V(-0.14f, 0f), V(0.14f, 1.4f), 0.06f, Compat.Hex("#7A5134"));
                        if (variant == 0)
                        {
                            c.FillCircle(V(-0.45f, 1.5f), 0.55f, dark);
                            c.FillCircle(V(0.45f, 1.55f), 0.55f, dark);
                            c.FillCircle(V(0f, 2.1f), 0.7f, tint);
                            c.FillCircle(V(-0.2f, 2.3f), 0.3f, light);
                        }
                        else
                        {
                            c.FillEllipse(V(0f, 1.9f), V(0.65f, 0.95f), tint);
                            c.FillEllipse(V(-0.18f, 2.1f), V(0.25f, 0.4f), light);
                        }
                        break;
                    case DecorationKind.Cacti:
                        c = TextureCanvas.ForBounds(new Rect(-0.9f, 0f, 1.8f, 2.4f), 64f);
                        c.FillCapsule(V(0f, 0.1f), V(0f, 1.9f), 0.24f, dark);
                        c.FillCapsule(V(0f, 0.1f), V(0f, 1.9f), 0.19f, tint);
                        if (variant == 0)
                        {
                            c.FillCapsule(V(0f, 0.9f), V(-0.55f, 0.9f), 0.15f, tint);
                            c.FillCapsule(V(-0.55f, 0.9f), V(-0.55f, 1.5f), 0.15f, tint);
                        }
                        c.FillCapsule(V(0f, 1.2f), V(0.5f, 1.2f), 0.14f, tint);
                        c.FillCapsule(V(0.5f, 1.2f), V(0.5f, 1.65f), 0.14f, tint);
                        c.FillCapsule(V(-0.05f, 0.3f), V(-0.05f, 1.8f), 0.04f, light);
                        c.FillCircle(V(0f, 1.98f), 0.09f, Compat.Hex("#FF7EB6"));
                        break;
                    case DecorationKind.Pines:
                        c = TextureCanvas.ForBounds(new Rect(-1f, 0f, 2f, 3.2f), 64f);
                        c.FillRoundRect(V(-0.12f, 0f), V(0.12f, 0.8f), 0.05f, Compat.Hex("#6B4A33"));
                        for (int i = 0; i < 3; i++)
                        {
                            float y = 0.5f + i * 0.75f, w = 0.95f - i * 0.22f;
                            c.FillTriangle(V(-w, y), V(w, y), V(0f, y + 1.0f), tint);
                            c.FillTriangle(V(-w * 0.45f, y + 0.55f), V(w * 0.45f, y + 0.55f), V(0f, y + 1.0f), Color.white);
                        }
                        break;
                    case DecorationKind.Rocks:
                        c = TextureCanvas.ForBounds(new Rect(-1.2f, 0f, 2.4f, 1.6f), 64f);
                        var pts = variant == 0
                            ? new[] { V(-1.1f, 0f), V(1.1f, 0f), V(0.85f, 0.9f), V(0.2f, 1.4f), V(-0.6f, 1.1f) }
                            : new[] { V(-0.7f, 0f), V(0.8f, 0f), V(0.55f, 0.7f), V(-0.4f, 0.8f) };
                        c.FillPolygon(pts, tint);
                        c.StrokePolygon(pts, 0.06f, dark);
                        c.FillPolygon(new[] { pts[pts.Length - 1], V(0f, pts[pts.Length - 1].y * 0.6f), V(-0.2f, 0.1f), V(-0.6f, 0.1f) }, light);
                        break;
                    case DecorationKind.Antennas:
                        c = TextureCanvas.ForBounds(new Rect(-1.4f, 0f, 2.8f, 2.6f), 64f);
                        if (variant == 0)
                        {
                            c.FillCapsule(V(0f, 0f), V(0f, 1.9f), 0.06f, dark);
                            c.FillEllipse(V(0.1f, 2.0f), V(0.55f, 0.2f), tint);
                            c.FillCircle(V(0f, 2.35f), 0.09f, Compat.Hex("#FF6B6B"));
                        }
                        else
                        {
                            c.FillPolygon(Dome(V(0f, 0f), 1.2f), tint);
                            c.FillRoundRect(V(-0.25f, 0f), V(0.25f, 0.55f), 0.1f, dark);
                            c.FillCircle(V(0.6f, 0.45f), 0.12f, Compat.Hex("#7FD3FF"));
                            c.FillCircle(V(-0.6f, 0.45f), 0.12f, Compat.Hex("#7FD3FF"));
                        }
                        break;
                    default:
                        c = new TextureCanvas(2, 2, 64f, Vector2.zero);
                        break;
                }
                return c.ToSprite(key);
            });
        }

        static List<Vector2> Dome(Vector2 basePos, float r)
        {
            var list = new List<Vector2>();
            for (int i = 0; i <= 16; i++)
            {
                float a = Mathf.PI * i / 16f;
                list.Add(basePos + new Vector2(Mathf.Cos(a) * r, Mathf.Sin(a) * r * 0.85f));
            }
            return list;
        }

        // ------------------------------------------------------------- background

        public static Sprite SkyGradient(StageDefinition stage)
        {
            return Cached("sky_" + stage.id, () =>
            {
                var c = new TextureCanvas(64, 256, 64f, new Vector2(32, 128));
                c.VerticalGradient(stage.skyBottom, stage.skyTop);
                if (stage.stars)
                {
                    var rng = new System.Random(stage.id.GetHashCode());
                    for (int i = 0; i < 70; i++)
                    {
                        int x = rng.Next(64), y = 60 + rng.Next(196);
                        c.SetPixel(x, y, new Color(1, 1, 1, 0.5f + (float)rng.NextDouble() * 0.5f));
                    }
                }
                return c.ToSprite("sky_" + stage.id);
            });
        }

        public static Sprite SkyBodySprite(SkyBody body)
        {
            return Cached("skybody_" + body, () =>
            {
                var c = TextureCanvas.ForBounds(new Rect(-1.6f, -1.6f, 3.2f, 3.2f), 64f);
                switch (body)
                {
                    case SkyBody.Sun:
                        c.FillCircle(Vector2.zero, 1.5f, new Color(1f, 0.95f, 0.7f, 0.25f));
                        c.FillCircle(Vector2.zero, 1.05f, Compat.Hex("#FFE27A"));
                        break;
                    case SkyBody.PaleSun:
                        c.FillCircle(Vector2.zero, 1.5f, new Color(1f, 1f, 1f, 0.25f));
                        c.FillCircle(Vector2.zero, 1.0f, Compat.Hex("#FFF8E1"));
                        break;
                    case SkyBody.Planet:
                        c.FillCircle(Vector2.zero, 1.4f, new Color(0.5f, 0.7f, 1f, 0.2f));
                        c.FillCircle(Vector2.zero, 1.1f, Compat.Hex("#3D7DD8"));
                        c.FillEllipse(V(-0.3f, 0.3f), V(0.45f, 0.3f), Compat.Hex("#5FBF6A"));
                        c.FillEllipse(V(0.45f, -0.35f), V(0.35f, 0.22f), Compat.Hex("#5FBF6A"));
                        c.FillEllipse(V(0.1f, 0.75f), V(0.5f, 0.12f), new Color(1, 1, 1, 0.8f));
                        break;
                }
                return c.ToSprite("skybody_" + body);
            });
        }

        /// <summary>Seamlessly tiling hill silhouette (width in units = <paramref name="tileWidth"/>).</summary>
        public static Sprite HillsTile(string key, Color color, float tileWidth, float height, int seed, float roughness)
        {
            return Cached("hills_" + key, () =>
            {
                const float ppu = 24f;
                int w = Mathf.RoundToInt(tileWidth * ppu), h = Mathf.RoundToInt(height * ppu);
                var c = new TextureCanvas(w, h, ppu, Vector2.zero);
                var rng = new System.Random(seed);
                float p1 = (float)rng.NextDouble() * 6.28f, p2 = (float)rng.NextDouble() * 6.28f, p3 = (float)rng.NextDouble() * 6.28f;
                var colArr = new float[w];
                for (int x = 0; x < w; x++)
                {
                    float t = x / (float)w * Mathf.PI * 2f; // integer periods => seamless
                    float y = 0.55f + 0.22f * Mathf.Sin(t * 2f + p1) + 0.12f * Mathf.Sin(t * 5f + p2) * roughness + 0.05f * Mathf.Sin(t * 11f + p3) * roughness;
                    colArr[x] = Mathf.Clamp01(y) * h;
                }
                for (int x = 0; x < w; x++)
                {
                    for (int y = 0; y < h; y++)
                    {
                        float d = colArr[x] - y;
                        if (d > 0f) c.SetPixel(x, y, new Color(color.r, color.g, color.b, Mathf.Clamp01(d)));
                    }
                }
                var tex = c.ToTexture(FilterMode.Bilinear, TextureWrapMode.Repeat);
                var s = Sprite.Create(tex, new Rect(0, 0, w, h), new Vector2(0.5f, 0f), ppu, 0, SpriteMeshType.FullRect);
                s.name = "hills_" + key;
                return s;
            });
        }

        /// <summary>Small landscape thumbnail for the stage-select cards.</summary>
        public static Sprite StagePreview(StageDefinition stage)
        {
            return Cached("preview_" + stage.id, () =>
            {
                int w = 256, h = 150;
                var c = new TextureCanvas(w, h, 1f, Vector2.zero);
                c.VerticalGradient(stage.skyBottom, stage.skyTop);
                if (stage.stars)
                {
                    var rng = new System.Random(3);
                    for (int i = 0; i < 25; i++) c.SetPixel(rng.Next(w), 60 + rng.Next(90), Color.white);
                }
                Color body = stage.skyBody == SkyBody.Planet ? Compat.Hex("#3D7DD8") : Compat.Hex("#FFE27A");
                c.FillCircle(V(200, 112), 16, body);
                DrawPreviewHills(c, stage.farHills, 0.62f, 0.12f, 1.3f, 0.5f);
                DrawPreviewHills(c, stage.nearHills, 0.5f, 0.12f, 2.1f, 1.7f);
                // foreground terrain profile sampled from the stage's own octaves
                for (int x = 0; x < w; x++)
                {
                    float wx = x * 0.35f;
                    float hh = 0f;
                    foreach (var o in stage.octaves) hh += (Mathf.PerlinNoise(wx / o.wavelength + 13.7f, 4.2f) - 0.5f) * 2f * o.amplitude;
                    float top = 42f + hh * 3.2f + x * stage.uphillBias * 30f;
                    for (int y = 0; y < h; y++)
                    {
                        if (y > top) break;
                        Color col = y > top - 5 ? stage.groundSurface : (y > top - 7 ? stage.groundEdge : Color.Lerp(stage.groundDeep, stage.groundFill, y / Mathf.Max(1f, top)));
                        c.SetPixel(x, y, col);
                    }
                }
                return c.ToSprite("preview_" + stage.id);
            });
        }

        static void DrawPreviewHills(TextureCanvas c, Color col, float baseY, float amp, float freq, float phase)
        {
            for (int x = 0; x < c.Width; x++)
            {
                float top = (baseY + amp * Mathf.Sin(x / (float)c.Width * Mathf.PI * 2f * freq + phase)) * c.Height;
                for (int y = 0; y < top && y < c.Height; y++) c.SetPixel(x, y, col);
            }
        }

        // ------------------------------------------------------------- particles

        public static Texture2D SoftCircleTexture()
        {
            var s = Cached("soft", () =>
            {
                var c = new TextureCanvas(32, 32, 32f, new Vector2(16, 16));
                for (int y = 0; y < 32; y++)
                    for (int x = 0; x < 32; x++)
                    {
                        float d = new Vector2(x + 0.5f - 16f, y + 0.5f - 16f).magnitude / 16f;
                        float a = Mathf.Clamp01(1f - d);
                        c.SetPixel(x, y, new Color(1, 1, 1, a * a * (3 - 2 * a)));
                    }
                return c.ToSprite("soft");
            });
            return s.texture;
        }

        // ------------------------------------------------------------- UI

        public static Sprite RoundedRect()
        {
            return Cached("ui_round", () =>
            {
                var c = new TextureCanvas(96, 96, 1f, Vector2.zero);
                c.FillRoundRect(V(0, 0), V(96, 96), 30, Color.white);
                return c.ToSlicedSprite("ui_round", 34);
            });
        }

        public static Sprite RoundedOutline()
        {
            return Cached("ui_round_outline", () =>
            {
                var c = new TextureCanvas(96, 96, 1f, Vector2.zero);
                // border only: inside the outer rounded rect AND outside the inner one
                for (int y = 0; y < 96; y++)
                    for (int x = 0; x < 96; x++)
                    {
                        float outer = RoundRectSdf(new Vector2(x + 0.5f, y + 0.5f), new Vector2(48, 48), new Vector2(48, 48), 30);
                        float innerD = RoundRectSdf(new Vector2(x + 0.5f, y + 0.5f), new Vector2(48, 48), new Vector2(42, 42), 24);
                        float a = Mathf.Clamp01(0.5f - outer) * Mathf.Clamp01(0.5f + innerD);
                        if (a > 0) c.SetPixel(x, y, new Color(1, 1, 1, a));
                    }
                return c.ToSlicedSprite("ui_round_outline", 34);
            });
        }

        static float RoundRectSdf(Vector2 p, Vector2 center, Vector2 half, float r)
        {
            Vector2 q = new Vector2(Mathf.Abs(p.x - center.x) - (half.x - r), Mathf.Abs(p.y - center.y) - (half.y - r));
            Vector2 qm = new Vector2(Mathf.Max(q.x, 0f), Mathf.Max(q.y, 0f));
            return qm.magnitude + Mathf.Min(Mathf.Max(q.x, q.y), 0f) - r;
        }

        public static Sprite Circle()
        {
            return Cached("ui_circle", () =>
            {
                var c = new TextureCanvas(128, 128, 1f, Vector2.zero);
                c.FillCircle(V(64, 64), 63, Color.white);
                return c.ToSlicedSprite("ui_circle", 0);
            });
        }

        public static Sprite Icon(string name)
        {
            return Cached("icon_" + name, () =>
            {
                var c = new TextureCanvas(128, 128, 1f, Vector2.zero);
                Color w = Color.white;
                switch (name)
                {
                    case "pause":
                        c.FillRoundRect(V(34, 26), V(56, 102), 8, w);
                        c.FillRoundRect(V(72, 26), V(94, 102), 8, w);
                        break;
                    case "play":
                        c.FillPolygon(new[] { V(38, 22), V(106, 64), V(38, 106) }, w);
                        break;
                    case "gear":
                        for (int i = 0; i < 8; i++)
                        {
                            float a = i * Mathf.PI / 4f;
                            Vector2 d = new Vector2(Mathf.Cos(a), Mathf.Sin(a));
                            c.FillCapsule(V(64, 64) + d * 30, V(64, 64) + d * 50, 11, w);
                        }
                        c.FillRing(V(64, 64), 40, 16, w);
                        break;
                    case "lock":
                        c.FillRing(V(64, 76), 30, 18, w);
                        c.FillRoundRect(V(26, 18), V(102, 76), 10, w);
                        break;
                    case "up":
                        c.FillPolygon(new[] { V(64, 112), V(110, 62), V(82, 62), V(82, 16), V(46, 16), V(46, 62), V(18, 62) }, w);
                        break;
                    case "gas":
                        c.FillRoundRect(V(30, 10), V(98, 118), 18, w);
                        for (int i = 0; i < 4; i++) c.FillRoundRect(V(42, 26 + i * 22), V(86, 34 + i * 22), 4, new Color(0, 0, 0, 0.35f));
                        break;
                    case "brake":
                        c.FillRoundRect(V(18, 30), V(110, 98), 18, w);
                        for (int i = 0; i < 4; i++) c.FillRoundRect(V(30 + i * 21, 44), V(38 + i * 21, 84), 4, new Color(0, 0, 0, 0.35f));
                        break;
                    case "star":
                        c.FillPolygon(Star(V(64, 62), 58, 26, 5), w);
                        break;
                    case "check":
                        c.FillCapsule(V(22, 66), V(52, 34), 11, w);
                        c.FillCapsule(V(52, 34), V(106, 94), 11, w);
                        break;
                    case "video":
                        c.FillRoundRect(V(10, 30), V(86, 98), 12, w);
                        c.FillPolygon(new[] { V(84, 64), V(120, 34), V(120, 94) }, w);
                        break;
                    case "back":
                        c.FillPolygon(new[] { V(18, 64), V(66, 110), V(66, 82), V(110, 82), V(110, 46), V(66, 46), V(66, 18) }, w);
                        break;
                    case "engine":
                        c.FillRoundRect(V(22, 30), V(100, 92), 10, w);
                        c.FillRoundRect(V(40, 92), V(82, 108), 4, w);
                        c.FillRoundRect(V(100, 50), V(116, 76), 4, w);
                        c.FillRoundRect(V(8, 50), V(22, 76), 4, w);
                        break;
                    case "suspension":
                        for (int i = 0; i < 5; i++) c.FillCapsule(V(34, 20 + i * 20), V(94, 30 + i * 20), 7, w);
                        c.FillRoundRect(V(20, 6), V(108, 18), 4, w);
                        c.FillRoundRect(V(20, 112), V(108, 124), 4, w);
                        break;
                    case "tires":
                        c.FillRing(V(64, 64), 56, 26, w);
                        c.FillCircle(V(64, 64), 12, w);
                        break;
                    case "fueltank":
                        c.FillRoundRect(V(26, 10), V(102, 104), 14, w);
                        c.FillRoundRect(V(40, 100), V(70, 122), 6, w);
                        break;
                    case "coin":
                        c.FillCircle(V(64, 64), 58, w);
                        break;
                }
                return c.ToSlicedSprite("icon_" + name, 0);
            });
        }

        public static void ClearCache() { Cache.Clear(); }
    }
}
