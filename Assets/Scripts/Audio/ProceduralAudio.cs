using UnityEngine;

namespace RidgeRush
{
    /// <summary>
    /// Synthesises every sound effect at startup, so the game ships with original,
    /// royalty-free audio and no imported files. Swap any clip for a recorded one via the
    /// override fields on <see cref="VehicleStats"/> / <see cref="StageDefinition"/>, or in AudioManager.
    /// </summary>
    public static class ProceduralAudio
    {
        const int Rate = 22050;

        static AudioClip Make(string name, float seconds, System.Func<float, float> f)
        {
            int n = Mathf.CeilToInt(seconds * Rate);
            var data = new float[n];
            for (int i = 0; i < n; i++) data[i] = Mathf.Clamp(f(i / (float)Rate), -1f, 1f);
            var clip = AudioClip.Create(name, n, 1, Rate, false);
            clip.SetData(data, 0);
            return clip;
        }

        static float Env(float t, float attack, float decay)
        {
            if (t < attack) return t / attack;
            return Mathf.Exp(-(t - attack) / decay);
        }

        static float TwoPi { get { return Mathf.PI * 2f; } }

        /// <summary>
        /// Seamless engine loop. The length holds an exact whole number of cycles of every
        /// component, so it loops without clicks; AudioSource.pitch follows RPM.
        /// </summary>
        public static AudioClip EngineLoop(float baseFreq)
        {
            const float len = 0.5f;
            float f = Mathf.Max(4f, Mathf.Round(baseFreq * len / 2f) * 2f) / len; // even cycle count
            var rng = new System.Random(7);
            int n = Mathf.RoundToInt(len * Rate);
            var noise = new float[n];
            float lp = 0f;
            for (int i = 0; i < n; i++) { lp += ((float)rng.NextDouble() * 2f - 1f - lp) * 0.2f; noise[i] = lp; }
            return Make("engine", len, t =>
            {
                float ph = TwoPi * f * t;
                // firing pulses: sharp attack each cycle gives a "chug"
                float cyc = (f * t) % 1f;
                float pulse = Mathf.Exp(-cyc * 6f);
                float s = 0.45f * Mathf.Sin(ph) + 0.25f * Mathf.Sin(2f * ph + 0.4f) + 0.12f * Mathf.Sin(3f * ph + 1.1f)
                          + 0.22f * Mathf.Sin(0.5f * ph) + 0.3f * pulse * Mathf.Sin(ph * 4f);
                int idx = Mathf.Min(n - 1, Mathf.FloorToInt(t * Rate));
                s += noise[idx] * 0.25f;
                return (float)System.Math.Tanh(s * 1.4f) * 0.7f;
            });
        }

        public static AudioClip Coin()
        {
            return Make("coin", 0.22f, t =>
            {
                float f = t < 0.06f ? 1318.5f : 1975.5f;
                float e = Env(t, 0.003f, t < 0.06f ? 0.05f : 0.08f);
                return (Mathf.Sin(TwoPi * f * t) * 0.6f + Mathf.Sign(Mathf.Sin(TwoPi * f * t)) * 0.12f) * e * 0.6f;
            });
        }

        public static AudioClip Fuel()
        {
            return Make("fuel", 0.5f, t =>
            {
                float glug = 0.6f + 0.4f * Mathf.Sin(TwoPi * 14f * t);
                float ph = TwoPi * (280f * t + (900f - 280f) * t * t / (2f * 0.5f));
                return Mathf.Sin(ph) * glug * Env(t, 0.01f, 0.35f) * 0.55f + Mathf.Sin(ph * 2f) * 0.1f * Env(t, 0.01f, 0.2f);
            });
        }

        public static AudioClip Crash()
        {
            var rng = new System.Random(11);
            float lp = 0f;
            return Make("crash", 0.8f, t =>
            {
                float white = (float)rng.NextDouble() * 2f - 1f;
                lp += (white - lp) * Mathf.Lerp(0.6f, 0.08f, t / 0.8f);
                float thump = Mathf.Sin(TwoPi * Mathf.Lerp(90f, 40f, t / 0.3f) * t) * Env(t, 0.002f, 0.12f);
                return (lp * 0.8f * Env(t, 0.002f, 0.25f) + thump * 0.8f) * 0.8f;
            });
        }

        public static AudioClip Land()
        {
            var rng = new System.Random(5);
            float lp = 0f;
            return Make("land", 0.25f, t =>
            {
                lp += (((float)rng.NextDouble() * 2f - 1f) - lp) * 0.15f;
                float thud = Mathf.Sin(TwoPi * Mathf.Lerp(110f, 55f, t / 0.25f) * t);
                return (thud * 0.7f + lp * 0.5f) * Env(t, 0.002f, 0.07f) * 0.8f;
            });
        }

        public static AudioClip Click()
        {
            return Make("click", 0.06f, t => Mathf.Sin(TwoPi * 1800f * t) * Env(t, 0.001f, 0.012f) * 0.5f);
        }

        public static AudioClip Bonus()
        {
            float[] notes = { 523.25f, 659.25f, 783.99f, 1046.5f };
            return Make("bonus", 0.5f, t =>
            {
                int i = Mathf.Min(3, Mathf.FloorToInt(t / 0.09f));
                float lt = t - i * 0.09f;
                float f = notes[i];
                return (Mathf.Sin(TwoPi * f * t) + 0.3f * Mathf.Sin(TwoPi * f * 2f * t)) * Env(lt, 0.004f, 0.12f) * 0.4f;
            });
        }

        public static AudioClip Purchase()
        {
            return Make("purchase", 0.7f, t =>
            {
                float s = Mathf.Sin(TwoPi * 523.25f * t) + Mathf.Sin(TwoPi * 659.25f * t) + Mathf.Sin(TwoPi * 783.99f * t);
                float sparkle = Mathf.Sin(TwoPi * 2093f * t) * Env(t, 0.002f, 0.05f);
                return (s / 3f * 0.6f + sparkle * 0.3f) * Env(t, 0.01f, 0.3f);
            });
        }

        public static AudioClip Beep()
        {
            return Make("beep", 0.14f, t => (Mathf.Sin(TwoPi * 880f * t) > 0 ? 0.25f : -0.25f) * Env(t, 0.003f, 0.06f));
        }

        public static AudioClip Silence(float seconds)
        {
            var clip = AudioClip.Create("silence", Mathf.CeilToInt(seconds * Rate), 1, Rate, false);
            clip.SetData(new float[Mathf.CeilToInt(seconds * Rate)], 0);
            return clip;
        }
    }
}
