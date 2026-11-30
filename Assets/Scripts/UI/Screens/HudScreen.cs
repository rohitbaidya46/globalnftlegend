using UnityEngine;
using UnityEngine.UI;

namespace RidgeRush
{
    /// <summary>In-run HUD: fuel bar, run coins, distance + best, pause, and the two pedals.</summary>
    public class HudScreen : UIScreen
    {
        UIFactory.Bar _fuel;
        Image _fuelIcon;
        Text _coins, _distance, _best, _lowFuel;
        float _t;
        float _beepTimer;
        int _shownCoins;
        int _lastCoinsText = -1, _lastDistance = -1, _lastBest = -1;

        protected override void Build()
        {
            // fuel
            var fuelGroup = UIFactory.Panel(Root, "Fuel", new Color(0f, 0f, 0f, 0.4f));
            fuelGroup.rectTransform.Place(new Vector2(0f, 1f), new Vector2(36f, -30f), new Vector2(520f, 86f));
            _fuelIcon = UIFactory.Icon(fuelGroup.transform, SpriteFactory.FuelCan(), Color.white);
            _fuelIcon.rectTransform.Place(new Vector2(0f, 0.5f), new Vector2(12f, 0f), new Vector2(70f, 76f));
            _fuel = UIFactory.ProgressBar(fuelGroup.transform, new Color(1, 1, 1, 0.15f), UIFactory.Green);
            _fuel.Rect.Anchor(0f, 0f, 1f, 1f);
            _fuel.Rect.offsetMin = new Vector2(96f, 18f);
            _fuel.Rect.offsetMax = new Vector2(-18f, -18f);

            _lowFuel = UIFactory.Text(Root, Loc.T("low_fuel"), 40, UIFactory.Red).Outlined(3f);
            _lowFuel.rectTransform.Place(new Vector2(0f, 1f), new Vector2(40f, -124f), new Vector2(520f, 60f));
            _lowFuel.alignment = TextAnchor.MiddleLeft;
            _lowFuel.enabled = false;

            // coins
            var coinGroup = UIFactory.Panel(Root, "Coins", new Color(0f, 0f, 0f, 0.4f));
            coinGroup.rectTransform.Place(new Vector2(0f, 1f), new Vector2(36f, -186f), new Vector2(300f, 80f));
            var coinIcon = UIFactory.Icon(coinGroup.transform, SpriteFactory.Coin(CoinTier.Bronze), Color.white);
            coinIcon.rectTransform.Place(new Vector2(0f, 0.5f), new Vector2(12f, 0f), new Vector2(60f, 60f));
            _coins = UIFactory.Text(coinGroup.transform, "0", 48, UIFactory.Gold, TextAnchor.MiddleLeft).Outlined(2f);
            _coins.rectTransform.Stretch(86f, 12f, 0f, 0f);

            // distance
            _distance = UIFactory.Text(Root, "0 m", 84, Color.white).Outlined(5f);
            _distance.rectTransform.Place(new Vector2(0.5f, 1f), new Vector2(0f, -24f), new Vector2(700f, 110f));
            _best = UIFactory.Text(Root, "", 36, UIFactory.Gold).Outlined(3f);
            _best.rectTransform.Place(new Vector2(0.5f, 1f), new Vector2(0f, -128f), new Vector2(700f, 54f));

            // pause
            var pause = UIFactory.Button(Root, "", new Color(0f, 0f, 0f, 0.45f), () => GameManager.Instance.Pause(), 40, SpriteFactory.Icon("pause"));
            pause.GetComponent<RectTransform>().Place(new Vector2(1f, 1f), new Vector2(-36f, -30f), new Vector2(120f, 120f));

            // pedals
            BuildPedal(false);
            BuildPedal(true);

            _shownCoins = 0;
            _lastCoinsText = _lastDistance = _lastBest = -1;
        }

        void BuildPedal(bool gas)
        {
            var anchor = gas ? new Vector2(1f, 0f) : new Vector2(0f, 0f);
            var img = UIFactory.Panel(Root, gas ? "Gas" : "Brake", gas ? new Color(0.3f, 0.76f, 0.39f, 0.88f) : new Color(0.9f, 0.28f, 0.3f, 0.88f));
            img.rectTransform.Place(anchor, new Vector2(gas ? -40f : 40f, 40f), new Vector2(300f, 330f));
            img.Shadowed(10f);
            var icon = UIFactory.Icon(img.transform, SpriteFactory.Icon(gas ? "gas" : "brake"), new Color(1, 1, 1, 0.9f));
            icon.rectTransform.Stretch(55f, 55f, 55f, 75f);
            var label = UIFactory.Text(img.transform, gas ? "GAS" : "BRAKE", 34, Color.white).Outlined(2f);
            label.rectTransform.Place(new Vector2(0.5f, 0f), new Vector2(0f, 14f), new Vector2(280f, 50f), new Vector2(0.5f, 0f));
            var pedal = img.gameObject.AddComponent<PedalButton>();
            pedal.IsGas = gas;
            pedal.Visual = img;
        }

        protected override void Tick(float dt)
        {
            var gm = GameManager.Instance;
            if (gm == null || gm.Session == null) return;
            var s = gm.Session;
            _t += dt;

            float fuel = gm.Vehicle != null && gm.Vehicle.Fuel != null ? gm.Vehicle.Fuel.Normalized : 0f;
            _fuel.Set(fuel);
            _fuel.Fill.color = fuel > 0.5f ? Color.Lerp(UIFactory.Orange, UIFactory.Green, (fuel - 0.5f) * 2f)
                                           : Color.Lerp(UIFactory.Red, UIFactory.Orange, fuel * 2f);
            bool low = fuel < 0.25f && gm.State == GameState.Playing;
            _lowFuel.enabled = low && Mathf.Repeat(_t, 0.8f) < 0.5f;
            _fuelIcon.rectTransform.localScale = Vector3.one * (low ? 1f + Mathf.Abs(Mathf.Sin(_t * 6f)) * 0.15f : 1f);
            if (fuel < 0.15f && fuel > 0f && gm.State == GameState.Playing)
            {
                _beepTimer -= dt;
                if (_beepTimer <= 0f)
                {
                    _beepTimer = 1f;
                    if (AudioManager.Instance != null) AudioManager.Instance.Play(Sfx.Beep, 0.5f);
                }
            }

            // count coins up smoothly
            int target = s.TotalCoins;
            if (_shownCoins < target) _shownCoins = Mathf.Min(target, _shownCoins + Mathf.Max(1, Mathf.CeilToInt((target - _shownCoins) * dt * 10f)));
            else _shownCoins = target;
            // only touch Text when the number changes (avoids per-frame string garbage)
            if (_shownCoins != _lastCoinsText) { _lastCoinsText = _shownCoins; _coins.text = Compat.FormatInt(_shownCoins); }
            int dist = Mathf.FloorToInt(s.Distance);
            if (dist != _lastDistance) { _lastDistance = dist; _distance.text = dist + " m"; }
            int best = s.BestBefore > 0f ? Mathf.FloorToInt(Mathf.Max(s.BestBefore, s.Distance)) : 0;
            if (best != _lastBest) { _lastBest = best; _best.text = best > 0 ? Loc.T("best_m", best) : ""; }
        }

        public override bool OnBack()
        {
            if (GameManager.Instance != null && GameManager.Instance.State == GameState.Playing) GameManager.Instance.Pause();
            return true;
        }
    }
}
