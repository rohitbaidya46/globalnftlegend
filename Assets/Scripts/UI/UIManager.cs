using System;
using System.Collections.Generic;
using UnityEngine;
using UnityEngine.EventSystems;
using UnityEngine.UI;

namespace RidgeRush
{
    public enum ScreenId { Splash, MainMenu, StageSelect, VehicleSelect, Driver, Hud, Pause, RunOver, Settings }

    /// <summary>
    /// Owns the canvas, the screen stack (one base screen + optional overlay), toasts and the
    /// simulated-ad overlay. Screens are plain C# classes deriving from <see cref="UIScreen"/>.
    /// </summary>
    public class UIManager : MonoBehaviour
    {
        public static UIManager Instance { get; private set; }

        public ScreenId Current { get; private set; }
        public ScreenId? Overlay { get; private set; }
        /// <summary>Which overlay Settings returns to (Pause when opened in a run).</summary>
        public ScreenId? SettingsReturn;

        Canvas _canvas;
        RectTransform _safe;
        RectTransform _screensLayer;
        RectTransform _toastLayer;
        RectTransform _modalLayer;
        Rect _lastSafeArea;
        Vector2Int _lastScreen;
        readonly Dictionary<ScreenId, UIScreen> _screens = new Dictionary<ScreenId, UIScreen>();

        class Toast { public RectTransform rt; public Text text; public float age; public float life; public float rise; }
        readonly List<Toast> _toasts = new List<Toast>();

        // simulated ad state
        GameObject _adOverlay;
        UIFactory.Bar _adBar;
        Text _adCountdown;
        float _adTime, _adDuration;
        Action<bool> _adDone;

        void Awake()
        {
            Instance = this;
            BuildCanvas();
            Register(ScreenId.Splash, new SplashScreen());
            Register(ScreenId.MainMenu, new MainMenuScreen());
            Register(ScreenId.StageSelect, new StageSelectScreen());
            Register(ScreenId.VehicleSelect, new VehicleSelectScreen());
            Register(ScreenId.Driver, new DriverScreen());
            Register(ScreenId.Hud, new HudScreen());
            Register(ScreenId.Pause, new PauseScreen());
            Register(ScreenId.RunOver, new RunOverScreen());
            Register(ScreenId.Settings, new SettingsScreen());
            Loc.OnChanged += RebuildVisible;
        }

        void OnDestroy()
        {
            Loc.OnChanged -= RebuildVisible;
            if (Instance == this) Instance = null;
        }

        void BuildCanvas()
        {
            var canvasGo = new GameObject("UI", typeof(RectTransform));
            canvasGo.layer = 5;
            canvasGo.transform.SetParent(transform, false);
            _canvas = canvasGo.AddComponent<Canvas>();
            _canvas.renderMode = RenderMode.ScreenSpaceOverlay;
            _canvas.sortingOrder = 10;
            var scaler = canvasGo.AddComponent<CanvasScaler>();
            scaler.uiScaleMode = CanvasScaler.ScaleMode.ScaleWithScreenSize;
            scaler.referenceResolution = new Vector2(1920f, 1080f);
            scaler.screenMatchMode = CanvasScaler.ScreenMatchMode.MatchWidthOrHeight;
            scaler.matchWidthOrHeight = 1f;
            canvasGo.AddComponent<GraphicRaycaster>();

            _safe = UIFactory.Rect(canvasGo.transform, "SafeArea").Stretch();
            _screensLayer = UIFactory.Rect(_safe, "Screens").Stretch();
            _toastLayer = UIFactory.Rect(_safe, "Toasts").Stretch();
            _modalLayer = UIFactory.Rect(canvasGo.transform, "Modal").Stretch();
            ApplySafeArea();

            if (Compat.FindAny<EventSystem>() == null)
            {
                var es = new GameObject("EventSystem", typeof(EventSystem));
                es.transform.SetParent(transform, false);
#if ENABLE_INPUT_SYSTEM && !ENABLE_LEGACY_INPUT_MANAGER
                var moduleType = Type.GetType("UnityEngine.InputSystem.UI.InputSystemUIInputModule, Unity.InputSystem");
                if (moduleType != null) es.AddComponent(moduleType);
                else Debug.LogError("[RidgeRush] Input System UI module not found. Set Active Input Handling to 'Both' or 'Input Manager (Old)'.");
#else
                es.AddComponent<StandaloneInputModule>();
#endif
            }
        }

        void ApplySafeArea()
        {
            Rect sa = Screen.safeArea;
            _lastSafeArea = sa;
            _lastScreen = new Vector2Int(Screen.width, Screen.height);
            if (Screen.width <= 0 || Screen.height <= 0) return;
            Vector2 min = sa.position, max = sa.position + sa.size;
            min.x /= Screen.width; min.y /= Screen.height;
            max.x /= Screen.width; max.y /= Screen.height;
            _safe.anchorMin = min;
            _safe.anchorMax = max;
            _safe.offsetMin = Vector2.zero;
            _safe.offsetMax = Vector2.zero;
        }

        void Register(ScreenId id, UIScreen screen)
        {
            screen.Init(this, _screensLayer, id.ToString());
            _screens[id] = screen;
        }

        public T Get<T>(ScreenId id) where T : UIScreen { return _screens[id] as T; }

        public void Show(ScreenId id)
        {
            var screen = _screens[id];
            if (screen.IsOverlay)
            {
                if (Overlay.HasValue && Overlay.Value != id) _screens[Overlay.Value].Hide();
                Overlay = id;
                screen.Show();
                return;
            }
            HideOverlay();
            if (_screens[Current] != screen) _screens[Current].Hide();
            Current = id;
            screen.Show();
        }

        public void HideOverlay()
        {
            if (!Overlay.HasValue) return;
            _screens[Overlay.Value].Hide();
            Overlay = null;
        }

        public bool IsVisible(ScreenId id) { return _screens[id].Visible; }

        public void RebuildVisible()
        {
            foreach (var s in _screens.Values) if (s.Visible) s.Rebuild();
        }

        public void Rebuild(ScreenId id)
        {
            var s = _screens[id];
            if (s.Visible) s.Rebuild();
        }

        void Update()
        {
            if (Screen.safeArea != _lastSafeArea || Screen.width != _lastScreen.x || Screen.height != _lastScreen.y) ApplySafeArea();

            float dt = Time.unscaledDeltaTime;
            foreach (var s in _screens.Values) if (s.Visible) s.InternalTick(dt);

            UpdateToasts(dt);
            UpdateAd(dt);

            if (DriveInput.BackPressed && _adOverlay == null) HandleBack();
        }

        void HandleBack()
        {
            if (Overlay.HasValue && _screens[Overlay.Value].OnBack()) return;
            if (_screens[Current].OnBack()) return;
            if (GameManager.Instance != null) GameManager.Instance.OnBackUnhandled();
        }

        // ------------------------------------------------------------ toasts

        /// <summary>Floating message that rises and fades (trick bonuses, warnings, milestones).</summary>
        public void ShowToast(string message, Color color, int size = 60, float yOffset = 160f, float life = 1.4f)
        {
            var t = UIFactory.Text(_toastLayer, message, size, color).Outlined(4f);
            t.rectTransform.Place(new Vector2(0.5f, 0.5f), new Vector2(0f, yOffset - _toasts.Count * 12f), new Vector2(1400f, size * 1.6f));
            _toasts.Add(new Toast { rt = t.rectTransform, text = t, age = 0f, life = life, rise = 90f });
        }

        void UpdateToasts(float dt)
        {
            for (int i = _toasts.Count - 1; i >= 0; i--)
            {
                var t = _toasts[i];
                t.age += dt;
                float k = t.age / t.life;
                if (k >= 1f)
                {
                    Destroy(t.rt.gameObject);
                    _toasts.RemoveAt(i);
                    continue;
                }
                t.rt.anchoredPosition += new Vector2(0f, t.rise * dt);
                float pop = k < 0.12f ? Mathf.Lerp(0.6f, 1.12f, k / 0.12f) : Mathf.Lerp(1.12f, 1f, Mathf.Clamp01((k - 0.12f) / 0.15f));
                t.rt.localScale = Vector3.one * pop;
                var c = t.text.color;
                c.a = k > 0.7f ? 1f - (k - 0.7f) / 0.3f : 1f;
                t.text.color = c;
            }
        }

        public void ClearToasts()
        {
            foreach (var t in _toasts) Destroy(t.rt.gameObject);
            _toasts.Clear();
        }

        // ------------------------------------------------------------ simulated ad

        public void ShowSimulatedAd(float seconds, Action<bool> done)
        {
            if (_adOverlay != null) { done(false); return; }
            _adDone = done;
            _adTime = 0f;
            _adDuration = seconds;

            var dim = UIFactory.Image(_modalLayer, "SimulatedAd", new Color(0.03f, 0.05f, 0.08f, 0.96f));
            dim.rectTransform.Stretch();
            _adOverlay = dim.gameObject;
            var icon = UIFactory.Icon(dim.transform, SpriteFactory.Icon("video"), UIFactory.Gold);
            icon.rectTransform.Place(new Vector2(0.5f, 0.5f), new Vector2(0f, 140f), new Vector2(160f, 160f));
            var title = UIFactory.Text(dim.transform, Loc.T("simulated_ad"), 54, Color.white);
            title.rectTransform.Place(new Vector2(0.5f, 0.5f), new Vector2(0f, 0f), new Vector2(1400f, 90f));
            _adBar = UIFactory.ProgressBar(dim.transform, new Color(1, 1, 1, 0.15f), UIFactory.Gold);
            _adBar.Rect.Place(new Vector2(0.5f, 0.5f), new Vector2(0f, -110f), new Vector2(800f, 40f));
            _adBar.Set(0f);
            _adCountdown = UIFactory.Text(dim.transform, "", 44, new Color(1, 1, 1, 0.7f));
            _adCountdown.rectTransform.Place(new Vector2(0.5f, 0.5f), new Vector2(0f, -190f), new Vector2(600f, 70f));
        }

        void UpdateAd(float dt)
        {
            if (_adOverlay == null) return;
            _adTime += dt;
            _adBar.Set(_adTime / _adDuration);
            _adCountdown.text = Mathf.CeilToInt(Mathf.Max(0f, _adDuration - _adTime)).ToString();
            if (_adTime >= _adDuration)
            {
                Destroy(_adOverlay);
                _adOverlay = null;
                var cb = _adDone;
                _adDone = null;
                if (cb != null) cb(true);
            }
        }
    }
}
