using UnityEngine;

namespace RidgeRush
{
    /// <summary>
    /// A small generative music engine (OnAudioFilterRead; pre-rendered loop on WebGL): soft pad chords, a gentle
    /// arpeggio, a bass line and a sparse melody, in the stage's key, scale, tempo and timbre.
    /// Original and endless; it costs a few oscillators per sample.
    /// </summary>
    [RequireComponent(typeof(AudioSource))]
    public class MusicSynth : MonoBehaviour
    {
        [Range(0f, 1f)] public float volume = 0.22f;

        // parameters copied to plain fields for the audio thread
#pragma warning disable 0414, 0169 // _playing/_fade are only read by the OnAudioFilterRead path (not WebGL)
        volatile bool _playing;
        int _root = 60;
        int[] _scale = { 0, 2, 4, 5, 7, 9, 11 };
        int[] _melodyScale = { 0, 2, 4, 7, 9 };
        int[] _progression = { 0, 4, 5, 3 };
        float _tempo = 84f;
        MusicTimbre _timbre;
        int _seed;
        double _sampleRate = 48000;
        double _time;
        float _fade;
#pragma warning restore 0414, 0169

        // per-step note state
        float[] _padFreqs = new float[3];
        float _arpFreq, _bassFreq, _melFreq;
        double _arpStart = -10, _bassStart = -10, _melStart = -10;
        int _lastStep = -1;
        double _ph0, _ph1, _ph2, _phArp, _phBass, _phMel;

        AudioSource _src;
        static readonly int[] ArpPattern = { 0, 2, 4, 7, 4, 2, 4, 2 };

        void Awake()
        {
            _src = GetComponent<AudioSource>();
            _sampleRate = AudioSettings.outputSampleRate;
            _src.clip = ProceduralAudio.Silence(1f);
            _src.loop = true;
            _src.playOnAwake = false;
            _src.spatialBlend = 0f;
        }

        public void Play(StageDefinition stage)
        {
            _root = stage.musicRoot;
            _tempo = Mathf.Clamp(stage.musicTempo, 40f, 160f);
            _timbre = stage.musicTimbre;
            _seed = stage.id.Length * 7919 + stage.musicRoot;
            switch (stage.musicScale)
            {
                case MusicScale.Major:
                case MusicScale.MajorPentatonic:
                    _scale = new[] { 0, 2, 4, 5, 7, 9, 11 };
                    _progression = new[] { 0, 4, 5, 3 };
                    break;
                case MusicScale.Minor:
                case MusicScale.MinorPentatonic:
                    _scale = new[] { 0, 2, 3, 5, 7, 8, 10 };
                    _progression = new[] { 0, 5, 2, 6 };
                    break;
                case MusicScale.Dorian:
                    _scale = new[] { 0, 2, 3, 5, 7, 9, 10 };
                    _progression = new[] { 0, 3, 0, 6 };
                    break;
                case MusicScale.Lydian:
                    _scale = new[] { 0, 2, 4, 6, 7, 9, 11 };
                    _progression = new[] { 0, 1, 0, 4 };
                    break;
            }
            _melodyScale = stage.musicScale == MusicScale.MajorPentatonic ? new[] { 0, 2, 4, 7, 9 }
                         : stage.musicScale == MusicScale.MinorPentatonic ? new[] { 0, 3, 5, 7, 10 }
                         : _scale;
            _playing = true;
#if UNITY_WEBGL && !UNITY_EDITOR
            PlayRendered(stage.id);
#else
            ResetVoices();
            _fade = 0f;
            if (!_src.isPlaying) _src.Play();
#endif
        }

        public void Stop()
        {
            _playing = false;
#if UNITY_WEBGL && !UNITY_EDITOR
            _src.Stop();
#endif
        }

        static float Midi(int note) { return 440f * Mathf.Pow(2f, (note - 69) / 12f); }

        int ScaleNote(int degree, int octaveShift)
        {
            int len = _scale.Length;
            int oct = Mathf.FloorToInt(degree / (float)len);
            int d = ((degree % len) + len) % len;
            return _root + _scale[d] + 12 * (oct + octaveShift);
        }

        // deterministic per-step randomness
        float Rand(int step, int salt) { return Compat.Hash01(step * 31 + salt, _seed); }

        void OnStep(int step)
        {
            // 8th-note steps, 8 per bar, chord per bar, 4-bar loop with variation every 8 bars
            int bar = step / 8;
            int inBar = step % 8;
            int chordDegree = _progression[bar % _progression.Length];

            if (inBar == 0)
            {
                _padFreqs[0] = Midi(ScaleNote(chordDegree, 0));
                _padFreqs[1] = Midi(ScaleNote(chordDegree + 2, 0));
                _padFreqs[2] = Midi(ScaleNote(chordDegree + 4, 0));
            }
            if (inBar == 0 || inBar == 4 || (inBar == 6 && Rand(step, 1) < 0.4f))
            {
                _bassFreq = Midi(ScaleNote(chordDegree + (inBar == 6 ? 4 : 0), -2));
                _bassStart = _time;
            }
            // arpeggio up and down the chord
            if (Rand(step, 2) < 0.85f)
            {
                _arpFreq = Midi(ScaleNote(chordDegree + ArpPattern[inBar], 1));
                _arpStart = _time;
            }
            // sparse pentatonic melody
            bool variation = (bar / 4) % 2 == 1;
            if ((inBar % 2 == 0) && Rand(step % 32 + (variation ? 100 : 0), 3) < 0.35f)
            {
                int idx = Mathf.FloorToInt(Rand(step % 32 + (variation ? 100 : 0), 4) * _melodyScale.Length);
                _melFreq = Midi(_root + 12 + _melodyScale[Mathf.Clamp(idx, 0, _melodyScale.Length - 1)]);
                _melStart = _time;
            }
        }

        static double Wrap(double ph) { return ph > 1.0 ? ph - System.Math.Floor(ph) : ph; }
        static float Sin01(double ph) { return (float)System.Math.Sin(ph * 2.0 * System.Math.PI); }
        static float Tri(double ph) { double p = ph - System.Math.Floor(ph); return (float)(p < 0.5 ? 4.0 * p - 1.0 : 3.0 - 4.0 * p); }

        /// <summary>Advances the synth by one sample and returns it (before volume/fade).</summary>
        float NextSample(double dt, double stepLen)
        {
            int step = (int)(_time / stepLen);
            if (step != _lastStep) { _lastStep = step; OnStep(step); }

            _ph0 = Wrap(_ph0 + _padFreqs[0] * dt);
            _ph1 = Wrap(_ph1 + _padFreqs[1] * dt);
            _ph2 = Wrap(_ph2 + _padFreqs[2] * dt);
            _phArp = Wrap(_phArp + _arpFreq * dt);
            _phBass = Wrap(_phBass + _bassFreq * dt);
            _phMel = Wrap(_phMel + _melFreq * dt);

            // pad: slow swell with gentle LFO
            double barLen = stepLen * 8;
            float barPos = (float)((_time % barLen) / barLen);
            float padEnv = Mathf.Clamp01(barPos * 6f) * (0.75f + 0.25f * Mathf.Cos(barPos * Mathf.PI * 2f));
            float pad = (Sin01(_ph0) + Sin01(_ph1) + Sin01(_ph2)) * 0.12f * padEnv;
            if (_timbre == MusicTimbre.Pad) pad *= 1.6f;

            float ta = (float)(_time - _arpStart);
            float arp;
            switch (_timbre)
            {
                case MusicTimbre.Pluck: arp = Tri(_phArp) * Mathf.Exp(-ta * 9f) * 0.22f; break;
                case MusicTimbre.Bell: arp = (Sin01(_phArp) + 0.4f * Sin01(_phArp * 2.76)) * Mathf.Exp(-ta * 4f) * 0.16f; break;
                case MusicTimbre.Pad: arp = Sin01(_phArp) * Mathf.Exp(-ta * 3f) * 0.08f; break;
                default: arp = Sin01(_phArp) * Mathf.Exp(-ta * 6f) * 0.16f; break;
            }
            float tb = (float)(_time - _bassStart);
            float bass = Sin01(_phBass) * Mathf.Exp(-tb * 2.5f) * 0.3f * Mathf.Clamp01(tb * 200f);
            float tm = (float)(_time - _melStart);
            float mel = (Sin01(_phMel) * 0.7f + Tri(_phMel) * 0.3f) * Mathf.Exp(-tm * 2.2f) * 0.14f * Mathf.Clamp01(tm * 100f);

            _time += dt;
            return pad + arp + bass + mel;
        }

        void ResetVoices()
        {
            _time = 0;
            _lastStep = -1;
            _arpStart = _bassStart = _melStart = -10;
            _ph0 = _ph1 = _ph2 = _phArp = _phBass = _phMel = 0;
        }

#if UNITY_WEBGL && !UNITY_EDITOR
        // Browsers don't support OnAudioFilterRead, so on WebGL the same synth renders an
        // 8-bar loop into an AudioClip once per stage, which then loops seamlessly enough.
        const int WebRate = 22050;
        readonly System.Collections.Generic.Dictionary<string, AudioClip> _webClips = new System.Collections.Generic.Dictionary<string, AudioClip>();

        void PlayRendered(string key)
        {
            AudioClip clip;
            if (!_webClips.TryGetValue(key, out clip))
            {
                ResetVoices();
                double stepLen = 60.0 / _tempo / 2.0;
                int n = (int)(stepLen * 64 * WebRate); // 8 bars of 8 steps
                var data = new float[n];
                double dt = 1.0 / WebRate;
                for (int i = 0; i < n; i++) data[i] = NextSample(dt, stepLen) * volume;
                clip = AudioClip.Create("music_" + key, n, 1, WebRate, false);
                clip.SetData(data, 0);
                _webClips[key] = clip;
            }
            _src.Stop();
            _src.clip = clip;
            _src.loop = true;
            _src.Play();
        }
#else
        void OnAudioFilterRead(float[] data, int channels)
        {
            if (!_playing && _fade <= 0f) return;
            double dt = 1.0 / _sampleRate;
            double stepLen = 60.0 / _tempo / 2.0;
            for (int i = 0; i < data.Length; i += channels)
            {
                float target = _playing ? 1f : 0f;
                _fade += (target - _fade) * 0.0002f;
                float s = NextSample(dt, stepLen) * volume * _fade;
                for (int c = 0; c < channels; c++) data[i + c] += s;
            }
        }
#endif
    }
}
