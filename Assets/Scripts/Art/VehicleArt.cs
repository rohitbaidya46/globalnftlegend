using System.Collections.Generic;
using UnityEngine;

namespace RidgeRush
{
    /// <summary>
    /// Draws vehicles, wheels and Pip (the driver) procedurally. Everything is original,
    /// flat-shaded cartoon art with a dark outline. Results are cached.
    /// </summary>
    public static class VehicleArt
    {
        const float Ppu = 110f;
        static readonly Dictionary<string, Sprite> Cache = new Dictionary<string, Sprite>();

        static Color Darken(Color c, float k) { return new Color(c.r * k, c.g * k, c.b * k, c.a); }
        static Color Lighten(Color c, float k) { return Color.Lerp(c, Color.white, k); }
        static Vector2 V(float x, float y) { return new Vector2(x, y); }

        // ------------------------------------------------------------------ body

        public static Sprite Body(VehicleStats v)
        {
            if (v.bodySpriteOverride != null) return v.bodySpriteOverride;
            string key = "body_" + v.id;
            Sprite s;
            if (Cache.TryGetValue(key, out s)) return s;

            var bounds = OutlineBounds(v.bodyOutline);
            bounds = Expand(bounds, V(-1.75f, -0.9f), V(1.8f, 1.3f));
            var c = TextureCanvas.ForBounds(bounds, Ppu);
            Color ink = OutfitDefinition.Ink;
            Color body = v.bodyColor, accent = v.accentColor, trim = v.trimColor;

            switch (v.shape)
            {
                case VehicleShape.Jeep:
                    // roll bar + windshield frame behind the body
                    c.FillCapsule(V(-1.2f, 0.25f), V(-1.05f, 0.95f), 0.07f, ink);
                    c.FillCapsule(V(-1.05f, 0.95f), V(-0.65f, 0.95f), 0.07f, ink);
                    c.FillCapsule(V(-1.2f, 0.25f), V(-1.05f, 0.95f), 0.045f, trim);
                    c.FillCapsule(V(-1.05f, 0.95f), V(-0.65f, 0.95f), 0.045f, trim);
                    c.FillPolygon(new[] { V(0.42f, 0.25f), V(0.55f, 0.25f), V(0.32f, 0.78f), V(0.2f, 0.78f) }, ink);
                    c.FillPolygon(new[] { V(0.45f, 0.27f), V(0.52f, 0.27f), V(0.3f, 0.75f), V(0.23f, 0.75f) }, new Color(0.7f, 0.9f, 1f, 0.85f));
                    c.FillCircle(V(-1.52f, 0.08f), 0.3f, ink);
                    c.FillCircle(V(-1.52f, 0.08f), 0.25f, Darken(trim, 1.2f));
                    c.FillCircle(V(-1.52f, 0.08f), 0.12f, Lighten(trim, 0.5f));
                    DrawOutlinedBody(c, v.bodyOutline, body, ink);
                    c.FillPolygon(new[] { V(-1.4f, -0.24f), V(1.42f, -0.24f), V(1.46f, -0.08f), V(-1.4f, -0.08f) }, accent);
                    c.FillCapsule(V(-0.6f, 0.02f), V(-0.6f, 0.2f), 0.02f, Darken(body, 0.7f));
                    c.FillCapsule(V(0.3f, 0.02f), V(0.3f, 0.2f), 0.02f, Darken(body, 0.7f));
                    c.FillCircle(V(1.42f, 0.08f), 0.07f, new Color(1f, 0.95f, 0.6f));
                    c.FillCapsule(V(0.3f, 0.45f), V(0.45f, 0.3f), 0.03f, ink); // steering column
                    break;

                case VehicleShape.DirtBike:
                    c.FillCapsule(V(0.5f, 0.3f), V(0.8f, -0.4f), 0.07f, ink);       // fork
                    c.FillCapsule(V(0.5f, 0.3f), V(0.8f, -0.4f), 0.045f, Lighten(trim, 0.6f));
                    c.FillCapsule(V(-0.2f, -0.05f), V(-0.75f, -0.4f), 0.07f, ink); // swingarm
                    c.FillCapsule(V(-0.2f, -0.05f), V(-0.75f, -0.4f), 0.045f, trim);
                    c.FillRoundRect(V(-0.35f, -0.25f), V(0.2f, 0.05f), 0.06f, ink);
                    c.FillRoundRect(V(-0.32f, -0.22f), V(0.17f, 0.02f), 0.05f, Lighten(trim, 0.3f));
                    DrawOutlinedBody(c, v.bodyOutline, body, ink);
                    c.FillPolygon(new[] { V(-0.55f, 0.18f), V(-0.1f, 0.32f), V(0.15f, 0.3f), V(0.1f, 0.18f) }, accent);
                    c.FillCapsule(V(0.42f, 0.5f), V(0.62f, 0.62f), 0.04f, ink); // handlebar
                    c.FillCapsule(V(0.5f, 0.3f), V(0.48f, 0.55f), 0.035f, ink);
                    c.FillPolygon(new[] { V(0.45f, 0.2f), V(0.85f, 0.15f), V(0.7f, 0.3f) }, accent); // front fender
                    c.FillCapsule(V(-0.4f, -0.12f), V(-0.85f, 0.05f), 0.05f, Darken(trim, 0.8f)); // exhaust
                    break;

                case VehicleShape.MonsterTruck:
                    c.FillCapsule(V(-1.1f, 0.35f), V(-0.95f, 1.05f), 0.08f, ink);
                    c.FillCapsule(V(-0.95f, 1.05f), V(0.35f, 1.05f), 0.08f, ink);
                    c.FillCapsule(V(0.35f, 1.05f), V(0.6f, 0.35f), 0.08f, ink);
                    c.FillCapsule(V(-1.1f, 0.35f), V(-0.95f, 1.05f), 0.05f, accent);
                    c.FillCapsule(V(-0.95f, 1.05f), V(0.35f, 1.05f), 0.05f, accent);
                    c.FillCapsule(V(0.35f, 1.05f), V(0.6f, 0.35f), 0.05f, accent);
                    c.FillCircle(V(-0.6f, 1.12f), 0.08f, new Color(1f, 0.95f, 0.6f));
                    c.FillCircle(V(-0.3f, 1.12f), 0.08f, new Color(1f, 0.95f, 0.6f));
                    DrawOutlinedBody(c, v.bodyOutline, body, ink);
                    // flame decal
                    c.FillPolygon(new[] { V(0.2f, -0.12f), V(1.45f, -0.05f), V(0.95f, 0.05f), V(1.3f, 0.12f), V(0.6f, 0.15f), V(0.85f, 0.25f), V(0.2f, 0.2f) }, accent);
                    c.FillRoundRect(V(-1.45f, -0.17f), V(-0.2f, -0.05f), 0.04f, Darken(body, 0.75f));
                    c.FillCircle(V(1.5f, 0.1f), 0.07f, new Color(1f, 0.95f, 0.6f));
                    break;

                case VehicleShape.Tractor:
                    // cab frame and roof
                    c.FillCapsule(V(-1.0f, 0.3f), V(-1.0f, 1.45f), 0.06f, ink);
                    c.FillCapsule(V(-0.05f, 0.3f), V(-0.1f, 1.45f), 0.06f, ink);
                    c.FillCapsule(V(-1.0f, 0.3f), V(-1.0f, 1.45f), 0.035f, trim);
                    c.FillCapsule(V(-0.05f, 0.3f), V(-0.1f, 1.45f), 0.035f, trim);
                    c.FillRoundRect(V(-1.15f, 1.4f), V(0.05f, 1.55f), 0.05f, ink);
                    c.FillRoundRect(V(-1.12f, 1.43f), V(0.02f, 1.52f), 0.04f, accent);
                    // exhaust stack
                    c.FillRoundRect(V(0.75f, 0.2f), V(0.86f, 0.85f), 0.04f, ink);
                    c.FillRoundRect(V(0.77f, 0.22f), V(0.84f, 0.83f), 0.03f, Lighten(trim, 0.4f));
                    DrawOutlinedBody(c, v.bodyOutline, body, ink);
                    for (int i = 0; i < 12; i++) // rear fender arc over the big wheel
                    {
                        float a0 = Mathf.Lerp(20f, 160f, i / 12f) * Mathf.Deg2Rad, a1 = Mathf.Lerp(20f, 160f, (i + 1) / 12f) * Mathf.Deg2Rad;
                        c.FillCapsule(V(-0.75f, -0.25f) + new Vector2(Mathf.Cos(a0), Mathf.Sin(a0)) * 0.97f,
                                      V(-0.75f, -0.25f) + new Vector2(Mathf.Cos(a1), Mathf.Sin(a1)) * 0.97f, 0.07f, ink);
                        c.FillCapsule(V(-0.75f, -0.25f) + new Vector2(Mathf.Cos(a0), Mathf.Sin(a0)) * 0.97f,
                                      V(-0.75f, -0.25f) + new Vector2(Mathf.Cos(a1), Mathf.Sin(a1)) * 0.97f, 0.045f, accent);
                    }
                    c.FillPolygon(new[] { V(0.25f, -0.15f), V(1.22f, -0.15f), V(1.25f, 0.05f), V(0.25f, 0.12f) }, Darken(body, 0.8f));
                    for (int i = 0; i < 4; i++) c.FillCapsule(V(0.45f + i * 0.2f, -0.1f), V(0.45f + i * 0.2f, 0.07f), 0.02f, ink);
                    c.FillCircle(V(1.25f, 0.12f), 0.06f, new Color(1f, 0.95f, 0.6f));
                    c.FillCapsule(V(-0.05f, 0.6f), V(0.05f, 0.35f), 0.03f, ink);
                    break;

                case VehicleShape.RaceKart:
                    c.FillCapsule(V(-1.0f, 0.15f), V(-1.05f, 0.5f), 0.05f, ink); // spoiler post
                    c.FillRoundRect(V(-1.3f, 0.45f), V(-0.8f, 0.6f), 0.04f, ink);
                    c.FillRoundRect(V(-1.27f, 0.48f), V(-0.83f, 0.57f), 0.03f, accent);
                    DrawOutlinedBody(c, v.bodyOutline, body, ink);
                    c.FillPolygon(new[] { V(0.4f, 0.1f), V(1.15f, 0.03f), V(1.18f, -0.05f), V(0.3f, -0.05f) }, accent);
                    c.FillCircle(V(-0.55f, 0.0f), 0.1f, Color.white);
                    c.FillCircle(V(-0.55f, 0.0f), 0.05f, accent);
                    c.FillCapsule(V(0.25f, 0.25f), V(0.35f, 0.1f), 0.03f, ink);
                    c.FillCapsule(V(-0.95f, -0.05f), V(-1.25f, 0.0f), 0.045f, Lighten(trim, 0.4f)); // exhaust
                    break;

                case VehicleShape.MoonRover:
                    // antenna + dish
                    c.FillCapsule(V(-0.9f, 0.2f), V(-0.9f, 1.05f), 0.035f, ink);
                    c.FillEllipse(V(-0.9f, 1.1f), V(0.2f, 0.08f), ink);
                    c.FillEllipse(V(-0.9f, 1.1f), V(0.17f, 0.055f), accent);
                    // solar panel
                    c.FillPolygon(new[] { V(-1.35f, 0.28f), V(-0.2f, 0.28f), V(-0.3f, 0.42f), V(-1.25f, 0.42f) }, ink);
                    c.FillPolygon(new[] { V(-1.31f, 0.3f), V(-0.24f, 0.3f), V(-0.32f, 0.4f), V(-1.23f, 0.4f) }, Compat.Hex("#3A5BA0"));
                    for (int i = 1; i < 5; i++) c.FillCapsule(V(-1.3f + i * 0.21f, 0.3f), V(-1.25f + i * 0.2f, 0.4f), 0.008f, Compat.Hex("#7FA2E0"));
                    DrawOutlinedBody(c, v.bodyOutline, body, ink);
                    c.FillRoundRect(V(-1.25f, -0.1f), V(1.25f, 0.0f), 0.03f, accent);
                    c.FillCircle(V(1.3f, 0.05f), 0.06f, new Color(0.7f, 1f, 1f));
                    c.FillCapsule(V(0.45f, 0.4f), V(0.55f, 0.15f), 0.03f, ink);
                    break;
            }

            s = c.ToSprite(key);
            Cache[key] = s;
            return s;
        }

        static void DrawOutlinedBody(TextureCanvas c, Vector2[] outline, Color body, Color ink)
        {
            c.FillPolygon(outline, body);
            // soft highlight on the top half
            var top = new List<Vector2>();
            foreach (var p in outline) top.Add(new Vector2(p.x * 0.96f, Mathf.Max(p.y, 0f) * 0.9f + 0.02f));
            c.FillPolygon(top, Lighten(body, 0.12f));
            c.StrokePolygon(outline, 0.06f, ink);
        }

        static Rect OutlineBounds(Vector2[] pts)
        {
            if (pts == null || pts.Length == 0) return new Rect(-1, -0.5f, 2, 1);
            Vector2 min = pts[0], max = pts[0];
            foreach (var p in pts) { min = Vector2.Min(min, p); max = Vector2.Max(max, p); }
            return Rect.MinMaxRect(min.x, min.y, max.x, max.y);
        }

        static Rect Expand(Rect r, Vector2 min, Vector2 max)
        {
            return Rect.MinMaxRect(Mathf.Min(r.xMin, min.x), Mathf.Min(r.yMin, min.y), Mathf.Max(r.xMax, max.x), Mathf.Max(r.yMax, max.y));
        }

        // ------------------------------------------------------------------ wheels

        public static Sprite Wheel(VehicleStats v, float radius)
        {
            if (v.wheelSpriteOverride != null) return v.wheelSpriteOverride;
            string key = "wheel_" + v.id + "_" + radius.ToString("0.00");
            Sprite s;
            if (Cache.TryGetValue(key, out s)) return s;

            float pad = 0.04f;
            var c = TextureCanvas.ForBounds(new Rect(-radius, -radius, radius * 2, radius * 2), Ppu, pad);
            Color ink = OutfitDefinition.Ink;
            Color tire = Compat.Hex("#2B2E33");
            Color rim = v.shape == VehicleShape.MoonRover ? Compat.Hex("#C9CED6") : Lighten(v.trimColor, 0.55f);
            Vector2 o = Vector2.zero;

            c.FillCircle(o, radius, ink);
            c.FillCircle(o, radius - 0.03f, tire);
            // tread blocks
            int treads = Mathf.Clamp(Mathf.RoundToInt(radius * 26f), 10, 26);
            for (int i = 0; i < treads; i++)
            {
                float a = i * Mathf.PI * 2f / treads;
                Vector2 dir = new Vector2(Mathf.Cos(a), Mathf.Sin(a));
                c.FillCapsule(dir * (radius - 0.09f), dir * (radius - 0.02f), radius * 0.06f, Compat.Hex("#3C4047"));
            }
            float rimR = radius * (v.shape == VehicleShape.MonsterTruck || v.shape == VehicleShape.Tractor ? 0.5f : 0.58f);
            c.FillCircle(o, rimR + 0.025f, ink);
            c.FillCircle(o, rimR, rim);
            if (v.shape == VehicleShape.MoonRover)
            {
                for (int i = 0; i < 6; i++)
                {
                    float a = i * Mathf.PI / 3f;
                    c.FillCapsule(Vector2.zero, new Vector2(Mathf.Cos(a), Mathf.Sin(a)) * (radius - 0.06f), 0.018f, Compat.Hex("#8D95A3"));
                }
                c.FillCircle(o, rimR, new Color(rim.r, rim.g, rim.b, 0.6f));
            }
            for (int i = 0; i < 5; i++)
            {
                float a = i * Mathf.PI * 2f / 5f + 0.3f;
                c.FillCapsule(Vector2.zero, new Vector2(Mathf.Cos(a), Mathf.Sin(a)) * rimR * 0.85f, rimR * 0.09f, Darken(rim, 0.7f));
            }
            c.FillCircle(o, rimR * 0.32f, v.accentColor);
            c.FillCircle(o, rimR * 0.14f, ink);

            s = c.ToSprite(key);
            Cache[key] = s;
            return s;
        }

        // ------------------------------------------------------------------ driver

        /// <summary>Torso + arm in chassis space (pivot = chassis origin).</summary>
        public static Sprite Torso(VehicleStats v, OutfitDefinition o)
        {
            string key = "torso_" + v.id + "_" + o.id;
            Sprite s;
            if (Cache.TryGetValue(key, out s)) return s;

            Vector2 seat = v.seatPosition;
            Vector2 neck = v.headPosition - new Vector2(0f, v.headRadius * 0.85f);
            Vector2 shoulder = Vector2.Lerp(seat, neck, 0.78f);
            Vector2 hand = v.handPosition;
            Rect b = Rect.MinMaxRect(
                Mathf.Min(seat.x, Mathf.Min(neck.x, hand.x)) - 0.3f, Mathf.Min(seat.y, hand.y) - 0.3f,
                Mathf.Max(seat.x, Mathf.Max(neck.x, hand.x)) + 0.3f, Mathf.Max(neck.y, hand.y) + 0.3f);
            var c = TextureCanvas.ForBounds(b, Ppu);
            Color ink = OutfitDefinition.Ink;

            c.FillCapsule(seat, neck, 0.17f, ink);
            c.FillCapsule(seat, neck, 0.135f, o.jacket);
            c.FillCapsule(seat + new Vector2(0.03f, 0.05f), neck - new Vector2(0.02f, 0.05f), 0.05f, Lighten(o.jacket, 0.2f));
            Vector2 elbow = Vector2.Lerp(shoulder, hand, 0.5f) + new Vector2(0f, -0.08f);
            c.FillCapsule(shoulder, elbow, 0.075f, ink);
            c.FillCapsule(elbow, hand, 0.075f, ink);
            c.FillCapsule(shoulder, elbow, 0.05f, Darken(o.jacket, 0.85f));
            c.FillCapsule(elbow, hand, 0.05f, Darken(o.jacket, 0.85f));
            c.FillCircle(hand, 0.07f, ink);
            c.FillCircle(hand, 0.05f, OutfitDefinition.Skin);
            // scarf
            c.FillCapsule(neck + new Vector2(-0.12f, 0.02f), neck + new Vector2(0.12f, 0.02f), 0.06f, o.scarf);
            c.FillCapsule(neck + new Vector2(-0.1f, 0.0f), neck + new Vector2(-0.35f, -0.12f), 0.04f, o.scarf);

            s = c.ToSprite(key);
            Cache[key] = s;
            return s;
        }

        /// <summary>Pip's head with the outfit's headwear. Pivot at the head centre.</summary>
        public static Sprite Head(OutfitDefinition o, float radius, bool dizzy)
        {
            string key = "head_" + o.id + "_" + radius.ToString("0.00") + (dizzy ? "_dizzy" : "");
            Sprite s;
            if (Cache.TryGetValue(key, out s)) return s;
            float r = radius;
            var c = TextureCanvas.ForBounds(new Rect(-r * 1.5f, -r * 1.3f, r * 3f, r * 3f), Ppu * 1.4f);
            Color ink = OutfitDefinition.Ink;
            Color skin = OutfitDefinition.Skin;

            // face
            c.FillCircle(Vector2.zero, r, ink);
            c.FillCircle(Vector2.zero, r * 0.9f, skin);
            c.FillCircle(new Vector2(r * 0.55f, -r * 0.25f), r * 0.16f, OutfitDefinition.Cheek);

            // eyes (Pip faces right)
            if (dizzy)
            {
                Vector2 e1 = new Vector2(r * 0.35f, r * 0.1f), e2 = new Vector2(r * 0.75f, r * 0.1f);
                foreach (var e in new[] { e1, e2 })
                {
                    c.FillCapsule(e + new Vector2(-r * 0.1f, -r * 0.1f), e + new Vector2(r * 0.1f, r * 0.1f), r * 0.04f, ink);
                    c.FillCapsule(e + new Vector2(-r * 0.1f, r * 0.1f), e + new Vector2(r * 0.1f, -r * 0.1f), r * 0.04f, ink);
                }
                c.FillEllipse(new Vector2(r * 0.55f, -r * 0.45f), new Vector2(r * 0.12f, r * 0.08f), ink);
            }
            else
            {
                c.FillCircle(new Vector2(r * 0.35f, r * 0.1f), r * 0.12f, ink);
                c.FillCircle(new Vector2(r * 0.75f, r * 0.1f), r * 0.12f, ink);
                c.FillCircle(new Vector2(r * 0.38f, r * 0.14f), r * 0.04f, Color.white);
                c.FillCircle(new Vector2(r * 0.78f, r * 0.14f), r * 0.04f, Color.white);
                // smile
                for (int i = 0; i <= 8; i++)
                {
                    float t = i / 8f;
                    float a = Mathf.Lerp(-2.4f, -0.7f, t);
                    c.FillCircle(new Vector2(r * 0.55f, -r * 0.15f) + new Vector2(Mathf.Cos(a), Mathf.Sin(a)) * r * 0.28f, r * 0.045f, ink);
                }
            }

            Color hw = o.headwear, acc = o.headwearAccent;
            switch (o.style)
            {
                case HeadwearStyle.Helmet:
                case HeadwearStyle.Striped:
                case HeadwearStyle.Golden:
                    c.FillPolygon(Arc(Vector2.zero, r * 1.08f, 10f, 190f, 18, true), ink);
                    c.FillPolygon(Arc(Vector2.zero, r * 1.0f, 12f, 188f, 18, true), hw);
                    if (o.style == HeadwearStyle.Striped)
                        c.FillPolygon(Arc(Vector2.zero, r * 1.0f, 75f, 105f, 6, true), acc);
                    if (o.style == HeadwearStyle.Golden)
                        c.FillCircle(new Vector2(-r * 0.3f, r * 0.65f), r * 0.14f, Color.Lerp(hw, Color.white, 0.6f));
                    // goggles band + lens
                    c.FillCapsule(new Vector2(-r * 0.9f, r * 0.45f), new Vector2(r * 0.95f, r * 0.45f), r * 0.1f, ink);
                    c.FillRoundRect(new Vector2(r * 0.2f, r * 0.33f), new Vector2(r * 0.9f, r * 0.62f), r * 0.12f, ink);
                    c.FillRoundRect(new Vector2(r * 0.26f, r * 0.38f), new Vector2(r * 0.84f, r * 0.57f), r * 0.09f,
                        o.style == HeadwearStyle.Helmet ? Compat.Hex("#7FD3FF") : Color.Lerp(acc, Color.white, 0.3f));
                    break;

                case HeadwearStyle.ExplorerHat:
                    c.FillEllipse(new Vector2(0f, r * 0.45f), new Vector2(r * 1.45f, r * 0.22f), ink);
                    c.FillEllipse(new Vector2(0f, r * 0.45f), new Vector2(r * 1.38f, r * 0.16f), hw);
                    c.FillPolygon(Arc(new Vector2(0f, r * 0.45f), r * 0.82f, 0f, 180f, 14, true), ink);
                    c.FillPolygon(Arc(new Vector2(0f, r * 0.47f), r * 0.75f, 0f, 180f, 14, true), hw);
                    c.FillRoundRect(new Vector2(-r * 0.75f, r * 0.5f), new Vector2(r * 0.75f, r * 0.66f), r * 0.04f, acc);
                    break;

                case HeadwearStyle.Beanie:
                    c.FillPolygon(Arc(new Vector2(0f, r * 0.15f), r * 1.0f, 0f, 180f, 16, true), ink);
                    c.FillPolygon(Arc(new Vector2(0f, r * 0.17f), r * 0.93f, 0f, 180f, 16, true), hw);
                    c.FillRoundRect(new Vector2(-r * 1.0f, r * 0.08f), new Vector2(r * 1.0f, r * 0.36f), r * 0.1f, ink);
                    c.FillRoundRect(new Vector2(-r * 0.96f, r * 0.11f), new Vector2(r * 0.96f, r * 0.33f), r * 0.09f, acc);
                    c.FillCircle(new Vector2(0f, r * 1.15f), r * 0.26f, ink);
                    c.FillCircle(new Vector2(0f, r * 1.15f), r * 0.21f, acc);
                    break;

                case HeadwearStyle.Bubble:
                    c.FillCircle(Vector2.zero, r * 1.32f, new Color(hw.r, hw.g, hw.b, 0.35f));
                    c.FillRing(Vector2.zero, r * 1.36f, r * 1.28f, ink);
                    c.FillCircle(new Vector2(-r * 0.5f, r * 0.7f), r * 0.18f, new Color(1f, 1f, 1f, 0.7f));
                    c.FillRoundRect(new Vector2(-r * 0.9f, -r * 1.35f), new Vector2(r * 0.9f, -r * 1.1f), r * 0.08f, acc);
                    break;
            }

            s = c.ToSprite(key);
            Cache[key] = s;
            return s;
        }

        /// <summary>Polygon points of a circular arc (closed to centre-chord when <paramref name="chord"/>).</summary>
        static List<Vector2> Arc(Vector2 center, float radius, float fromDeg, float toDeg, int steps, bool chord)
        {
            var pts = new List<Vector2>();
            for (int i = 0; i <= steps; i++)
            {
                float a = Mathf.Lerp(fromDeg, toDeg, i / (float)steps) * Mathf.Deg2Rad;
                pts.Add(center + new Vector2(Mathf.Cos(a), Mathf.Sin(a)) * radius);
            }
            return pts;
        }

        public static void ClearCache() { Cache.Clear(); }
    }
}
