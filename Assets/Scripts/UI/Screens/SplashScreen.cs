using UnityEngine;
using UnityEngine.UI;

namespace RidgeRush
{
    /// <summary>Animated logo: a wheel rolls over a hill while the title pops in.</summary>
    public class SplashScreen : UIScreen
    {
        const float Duration = 2.4f;
        float _t;
        RectTransform _wheel, _title, _tag;
        Image _bg;
        bool _done;

        protected override void Build()
        {
            _bg = UIFactory.Image(Root, "Bg", UIFactory.Dark);
            _bg.rectTransform.Stretch(-300, -300, -300, -300);

            var hill = UIFactory.Image(Root, "Hill", Compat.Hex("#6CC24A"), SpriteFactory.Circle());
            hill.rectTransform.Place(new Vector2(0.5f, 0.5f), new Vector2(0f, -760f), new Vector2(1900f, 1300f));

            var title = UIFactory.Text(Root, "RIDGE RUSH", 170, UIFactory.Gold).Outlined(7f);
            title.rectTransform.Place(new Vector2(0.5f, 0.5f), new Vector2(0f, 150f), new Vector2(1600f, 220f));
            _title = title.rectTransform;

            var tag = UIFactory.Text(Root, Loc.T("tagline"), 50, Color.white);
            tag.rectTransform.Place(new Vector2(0.5f, 0.5f), new Vector2(0f, 10f), new Vector2(1600f, 80f));
            _tag = tag.rectTransform;

            var wheel = UIFactory.Image(Root, "Wheel", Color.white, VehicleArt.Wheel(GameDatabase.Vehicles[0], 0.45f));
            wheel.type = Image.Type.Simple;
            wheel.preserveAspect = true;
            wheel.rectTransform.Place(new Vector2(0.5f, 0.5f), new Vector2(-700f, -60f), new Vector2(150f, 150f));
            _wheel = wheel.rectTransform;
        }

        protected override void OnShown()
        {
            _t = 0f;
            _done = false;
        }

        protected override void Tick(float dt)
        {
            _t += dt;
            float k = Mathf.Clamp01(_t / 1.4f);
            float x = Mathf.Lerp(-760f, 760f, Compat.Smooth01(k));
            float yArc = -60f - 0f;
            _wheel.anchoredPosition = new Vector2(x, yArc);
            _wheel.localRotation = Quaternion.Euler(0f, 0f, -x * 0.5f);

            float pop = Mathf.Clamp01((_t - 0.2f) / 0.35f);
            float s = pop < 1f ? Mathf.Lerp(0.3f, 1.08f, pop) : Mathf.Lerp(1.08f, 1f, Mathf.Clamp01((_t - 0.55f) / 0.2f));
            _title.localScale = Vector3.one * s;
            _tag.localScale = Vector3.one * Mathf.Clamp01((_t - 0.6f) / 0.3f);

            if (!_done && _t >= Duration)
            {
                _done = true;
                if (GameManager.Instance != null) GameManager.Instance.OnSplashFinished();
            }
        }

        public override bool OnBack() { return true; }
    }
}
