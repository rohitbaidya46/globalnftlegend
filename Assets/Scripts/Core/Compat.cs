using UnityEngine;

namespace RidgeRush
{
    /// <summary>
    /// Small helpers that hide API differences between Unity 2022 LTS and Unity 6,
    /// plus a few math utilities shared across systems.
    /// </summary>
    public static class Compat
    {
        public static Vector2 GetVelocity(this Rigidbody2D rb)
        {
#if UNITY_6000_0_OR_NEWER
            return rb.linearVelocity;
#else
            return rb.velocity;
#endif
        }

        public static void SetVelocity(this Rigidbody2D rb, Vector2 v)
        {
#if UNITY_6000_0_OR_NEWER
            rb.linearVelocity = v;
#else
            rb.velocity = v;
#endif
        }

        public static void SetAngularDamping(this Rigidbody2D rb, float d)
        {
#if UNITY_6000_0_OR_NEWER
            rb.angularDamping = d;
#else
            rb.angularDrag = d;
#endif
        }

        public static void SetLinearDamping(this Rigidbody2D rb, float d)
        {
#if UNITY_6000_0_OR_NEWER
            rb.linearDamping = d;
#else
            rb.drag = d;
#endif
        }

        public static T FindAny<T>() where T : Object
        {
#if UNITY_2023_1_OR_NEWER
            return Object.FindFirstObjectByType<T>();
#else
            return Object.FindObjectOfType<T>();
#endif
        }

        static Font _font;
        public static Font DefaultFont
        {
            get
            {
                if (_font != null) return _font;
#if UNITY_2022_2_OR_NEWER
                _font = Resources.GetBuiltinResource<Font>("LegacyRuntime.ttf");
#else
                _font = Resources.GetBuiltinResource<Font>("Arial.ttf");
#endif
                if (_font == null) _font = Font.CreateDynamicFontFromOSFont("Arial", 32);
                return _font;
            }
        }

        static Material _spriteMaterial;
        /// <summary>The built-in default sprite material (vertex-coloured, unlit). Used for meshes and particles.</summary>
        public static Material SpriteMaterial
        {
            get
            {
                if (_spriteMaterial != null) return _spriteMaterial;
                var go = new GameObject("~SpriteMaterialProbe");
                var sr = go.AddComponent<SpriteRenderer>();
                _spriteMaterial = sr.sharedMaterial;
                Object.Destroy(go);
                if (_spriteMaterial == null)
                {
                    var shader = Shader.Find("Sprites/Default");
                    _spriteMaterial = new Material(shader);
                }
                return _spriteMaterial;
            }
        }

        /// <summary>Deterministic hash of an integer to [0,1).</summary>
        public static float Hash01(int n, int seed)
        {
            unchecked
            {
                uint h = (uint)n * 374761393u + (uint)seed * 668265263u + 0x9E3779B9u;
                h = (h ^ (h >> 13)) * 1274126177u;
                h ^= h >> 16;
                return (h & 0xFFFFFF) / 16777216f;
            }
        }

        public static float Smooth01(float t)
        {
            t = Mathf.Clamp01(t);
            return t * t * (3f - 2f * t);
        }

        public static string FormatInt(int value)
        {
            return value.ToString("N0", System.Globalization.CultureInfo.InvariantCulture);
        }

        public static Color Hex(string hex)
        {
            Color c;
            if (!hex.StartsWith("#")) hex = "#" + hex;
            return ColorUtility.TryParseHtmlString(hex, out c) ? c : Color.magenta;
        }
    }
}
