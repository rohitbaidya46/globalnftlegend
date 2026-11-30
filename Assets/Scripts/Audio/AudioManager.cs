using System.Collections.Generic;
using UnityEngine;

namespace RidgeRush
{
    public enum Sfx { Coin, Fuel, Crash, Land, Click, Bonus, Purchase, Beep }

    /// <summary>
    /// Engine loop (pitched by RPM), one-shot effects and per-stage music. Honours the
    /// Sound and Music settings.
    /// </summary>
    public class AudioManager : MonoBehaviour
    {
        public static AudioManager Instance { get; private set; }

        [Header("Optional recorded overrides (royalty-free / CC0)")]
        public AudioClip coinOverride;
        public AudioClip fuelOverride;
        public AudioClip crashOverride;

        AudioSource _engine;
        readonly AudioSource[] _sfx = new AudioSource[6];
        int _nextSfx;
        AudioSource _musicClip;
        MusicSynth _synth;
        readonly Dictionary<Sfx, AudioClip> _clips = new Dictionary<Sfx, AudioClip>();
        readonly Dictionary<string, AudioClip> _engineClips = new Dictionary<string, AudioClip>();
        VehicleStats _engineVehicle;
        float _engineVolume;

        void Awake()
        {
            Instance = this;
            _engine = gameObject.AddComponent<AudioSource>();
            _engine.loop = true;
            _engine.playOnAwake = false;
            _engine.volume = 0f;

            // a small pool so per-sound pitch changes don't affect sounds already playing
            for (int i = 0; i < _sfx.Length; i++)
            {
                _sfx[i] = gameObject.AddComponent<AudioSource>();
                _sfx[i].playOnAwake = false;
            }

            _musicClip = gameObject.AddComponent<AudioSource>();
            _musicClip.loop = true;
            _musicClip.playOnAwake = false;
            _musicClip.volume = 0.5f;

            var synthGo = new GameObject("MusicSynth");
            synthGo.transform.SetParent(transform, false);
            synthGo.AddComponent<AudioSource>();
            _synth = synthGo.AddComponent<MusicSynth>();

            _clips[Sfx.Coin] = coinOverride != null ? coinOverride : ProceduralAudio.Coin();
            _clips[Sfx.Fuel] = fuelOverride != null ? fuelOverride : ProceduralAudio.Fuel();
            _clips[Sfx.Crash] = crashOverride != null ? crashOverride : ProceduralAudio.Crash();
            _clips[Sfx.Land] = ProceduralAudio.Land();
            _clips[Sfx.Click] = ProceduralAudio.Click();
            _clips[Sfx.Bonus] = ProceduralAudio.Bonus();
            _clips[Sfx.Purchase] = ProceduralAudio.Purchase();
            _clips[Sfx.Beep] = ProceduralAudio.Beep();

            ApplySettings();
        }

        void OnDestroy() { if (Instance == this) Instance = null; }

        public void ApplySettings()
        {
            var s = SaveSystem.Data.settings;
            foreach (var src in _sfx) src.mute = !s.sound;
            _engine.mute = !s.sound;
            _musicClip.mute = !s.music;
            var synthSrc = _synth.GetComponent<AudioSource>();
            synthSrc.mute = !s.music;
        }

        public void Play(Sfx sfx, float volume = 1f, float pitch = 1f)
        {
            AudioClip clip;
            if (!_clips.TryGetValue(sfx, out clip) || clip == null) return;
            var src = _sfx[_nextSfx];
            _nextSfx = (_nextSfx + 1) % _sfx.Length;
            src.pitch = pitch;
            src.PlayOneShot(clip, volume);
        }

        public void PlayCoin()
        {
            // small random pitch so coin streams sparkle instead of repeating
            Play(Sfx.Coin, 0.7f, Random.Range(0.95f, 1.1f));
        }

        // ---------------- music

        public void PlayMusic(StageDefinition stage)
        {
            if (stage.musicOverride != null)
            {
                _synth.Stop();
                if (_musicClip.clip != stage.musicOverride)
                {
                    _musicClip.clip = stage.musicOverride;
                    _musicClip.Play();
                }
            }
            else
            {
                _musicClip.Stop();
                _musicClip.clip = null;
                _synth.Play(stage);
            }
        }

        public void StopMusic()
        {
            _synth.Stop();
            _musicClip.Stop();
        }

        // ---------------- engine

        public void StartEngine(VehicleStats v)
        {
            _engineVehicle = v;
            AudioClip clip = v.engineLoopOverride;
            if (clip == null && !_engineClips.TryGetValue(v.id, out clip))
            {
                clip = ProceduralAudio.EngineLoop(v.engineBaseFrequency);
                _engineClips[v.id] = clip;
            }
            _engine.clip = clip;
            _engine.volume = 0f;
            _engineVolume = 0f;
            _engine.Play();
        }

        public void UpdateEngine(float rpm01, float throttle, bool running)
        {
            if (_engineVehicle == null) return;
            float pitch = Mathf.Lerp(_engineVehicle.enginePitchMin, _engineVehicle.enginePitchMax, rpm01);
            _engine.pitch = Mathf.Lerp(_engine.pitch, pitch, 0.25f);
            float target = running ? 0.18f + 0.3f * Mathf.Clamp01(Mathf.Abs(throttle)) + 0.1f * rpm01 : 0f;
            _engineVolume = Mathf.MoveTowards(_engineVolume, target, Time.unscaledDeltaTime * 1.5f);
            _engine.volume = _engineVolume;
        }

        public void StopEngine()
        {
            _engine.Stop();
            _engineVehicle = null;
        }

        public void SetPaused(bool paused)
        {
            if (paused) { _engine.Pause(); }
            else if (_engineVehicle != null) { _engine.UnPause(); }
        }
    }
}
