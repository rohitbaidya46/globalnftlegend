using UnityEngine;

namespace RidgeRush
{
    /// <summary>
    /// Shared world-space particle systems (dust/sand/snow, sparks, crash debris, coin sparkle).
    /// Particles are emitted on demand with EmitParams so one system serves every wheel.
    /// </summary>
    public class Effects : MonoBehaviour
    {
        public static Effects Instance { get; private set; }

        ParticleSystem _dust;
        ParticleSystem _sparks;
        ParticleSystem _debris;
        ParticleSystem _sparkle;
        Material _mat;
        float _gravityScale = 1f;

        void Awake()
        {
            Instance = this;
            _mat = new Material(Compat.SpriteMaterial) { name = "Particles" };
            _mat.mainTexture = SpriteFactory.SoftCircleTexture();
            _dust = Create("Dust", 600, 0.35f, 15);
            _sparks = Create("Sparks", 200, 1f, 16);
            _debris = Create("Debris", 120, 1f, 16);
            _sparkle = Create("Sparkle", 150, 0f, 17);
        }

        void OnDestroy() { if (Instance == this) Instance = null; }

        ParticleSystem Create(string name, int max, float gravity, int order)
        {
            var go = new GameObject("FX_" + name);
            go.transform.SetParent(transform, false);
            var ps = go.AddComponent<ParticleSystem>();
            ps.Stop(true, ParticleSystemStopBehavior.StopEmittingAndClear);

            var main = ps.main;
            main.loop = true;
            main.playOnAwake = false;
            main.duration = 1f;
            main.simulationSpace = ParticleSystemSimulationSpace.World;
            main.maxParticles = max;
            main.gravityModifier = gravity;
            main.startLifetime = 0.8f;
            main.startSpeed = 0f;
            main.startSize = 0.3f;

            var emission = ps.emission;
            emission.rateOverTime = 0f;
            var shape = ps.shape;
            shape.enabled = false;

            var col = ps.colorOverLifetime;
            col.enabled = true;
            var g = new Gradient();
            g.SetKeys(new[] { new GradientColorKey(Color.white, 0f), new GradientColorKey(Color.white, 1f) },
                      new[] { new GradientAlphaKey(1f, 0f), new GradientAlphaKey(0.8f, 0.5f), new GradientAlphaKey(0f, 1f) });
            col.color = new ParticleSystem.MinMaxGradient(g);

            var size = ps.sizeOverLifetime;
            size.enabled = true;
            size.size = new ParticleSystem.MinMaxCurve(1f, name == "Dust" ? AnimationCurve.Linear(0f, 0.6f, 1f, 1.6f) : AnimationCurve.Linear(0f, 1f, 1f, 0.2f));

            var r = go.GetComponent<ParticleSystemRenderer>();
            r.sharedMaterial = _mat;
            r.sortingOrder = order;
            r.renderMode = ParticleSystemRenderMode.Billboard;

            ps.Play();
            return ps;
        }

        /// <summary>Gravity multiplier for the current stage (moon dust floats).</summary>
        public void SetStageGravity(float scale)
        {
            _gravityScale = scale;
            var m = _dust.main; m.gravityModifier = 0.35f * scale;
            m = _sparks.main; m.gravityModifier = 1f * scale;
            m = _debris.main; m.gravityModifier = 1f * scale;
        }

        public void Dust(Vector2 pos, Vector2 vel, ParticleStyle style, Color color)
        {
            var p = new ParticleSystem.EmitParams();
            p.position = pos;
            p.applyShapeToPosition = false;
            switch (style)
            {
                case ParticleStyle.Snow:
                    p.velocity = vel * 1.2f + Vector2.up * 0.5f;
                    p.startSize = Random.Range(0.15f, 0.35f);
                    p.startLifetime = Random.Range(0.6f, 1.1f);
                    break;
                case ParticleStyle.Sand:
                    p.velocity = vel * 1.1f;
                    p.startSize = Random.Range(0.25f, 0.5f);
                    p.startLifetime = Random.Range(0.5f, 0.9f);
                    break;
                case ParticleStyle.Gravel:
                    p.velocity = vel * 1.3f;
                    p.startSize = Random.Range(0.1f, 0.25f);
                    p.startLifetime = Random.Range(0.4f, 0.7f);
                    break;
                case ParticleStyle.MoonDust:
                    p.velocity = vel * 0.8f;
                    p.startSize = Random.Range(0.3f, 0.6f);
                    p.startLifetime = Random.Range(1.2f, 2.0f);
                    break;
                default:
                    p.velocity = vel;
                    p.startSize = Random.Range(0.25f, 0.45f);
                    p.startLifetime = Random.Range(0.5f, 0.8f);
                    break;
            }
            Color c = color;
            c.a = style == ParticleStyle.Snow ? 0.95f : 0.7f;
            p.startColor = c;
            _dust.Emit(p, 1);
        }

        public void Burst(Vector2 pos, ParticleStyle style, Color color, int count, float speed)
        {
            for (int i = 0; i < count; i++)
            {
                float a = Random.Range(0.15f, Mathf.PI - 0.15f);
                Dust(pos, new Vector2(Mathf.Cos(a), Mathf.Sin(a) * 0.6f) * Random.Range(0.5f, speed), style, color);
            }
        }

        public void Sparks(Vector2 pos, int count)
        {
            var p = new ParticleSystem.EmitParams();
            p.applyShapeToPosition = false;
            for (int i = 0; i < count; i++)
            {
                p.position = pos;
                float a = Random.Range(0.2f, Mathf.PI - 0.2f);
                p.velocity = new Vector2(Mathf.Cos(a), Mathf.Sin(a)) * Random.Range(2f, 6f);
                p.startSize = Random.Range(0.06f, 0.14f);
                p.startLifetime = Random.Range(0.25f, 0.5f);
                p.startColor = Color.Lerp(new Color(1f, 0.85f, 0.3f), new Color(1f, 0.5f, 0.1f), Random.value);
                _sparks.Emit(p, 1);
            }
        }

        public void Crash(Vector2 pos, Color bodyColor, ParticleStyle style, Color groundColor)
        {
            var p = new ParticleSystem.EmitParams();
            p.applyShapeToPosition = false;
            for (int i = 0; i < 18; i++)
            {
                p.position = pos;
                float a = Random.Range(0.1f, Mathf.PI - 0.1f);
                p.velocity = new Vector2(Mathf.Cos(a), Mathf.Sin(a)) * Random.Range(2f, 5f);
                p.startSize = Random.Range(0.12f, 0.3f);
                p.startLifetime = Random.Range(0.6f, 1.1f);
                p.startColor = i % 3 == 0 ? Color.white : bodyColor;
                _debris.Emit(p, 1);
            }
            Burst(pos, style, groundColor, 20, 3f);
            Sparks(pos, 14);
        }

        public void CoinSparkle(Vector2 pos, Color color)
        {
            var p = new ParticleSystem.EmitParams();
            p.applyShapeToPosition = false;
            for (int i = 0; i < 6; i++)
            {
                p.position = pos;
                float a = Random.Range(0f, Mathf.PI * 2f);
                p.velocity = new Vector2(Mathf.Cos(a), Mathf.Sin(a)) * Random.Range(1f, 2.5f);
                p.startSize = Random.Range(0.1f, 0.2f);
                p.startLifetime = Random.Range(0.25f, 0.45f);
                p.startColor = color;
                _sparkle.Emit(p, 1);
            }
        }

        public void ClearAll()
        {
            _dust.Clear(); _sparks.Clear(); _debris.Clear(); _sparkle.Clear();
        }
    }
}
