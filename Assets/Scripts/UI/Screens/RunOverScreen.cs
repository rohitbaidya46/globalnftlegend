using UnityEngine;
using UnityEngine.UI;

namespace RidgeRush
{
    /// <summary>
    /// Results: distance, record, coin breakdown, and optional rewarded-video offers
    /// (double coins, continue with full fuel once per run).
    /// </summary>
    public class RunOverScreen : UIScreen
    {
        public override bool IsOverlay { get { return true; } }
        RectTransform _panel;
        RectTransform _newBest;
        float _t;

        protected override void Build()
        {
            var gm = GameManager.Instance;
            var s = gm.Session;
            UIFactory.FullScreenDim(Root, UIFactory.Dim);

            var panel = UIFactory.Panel(Root, "Panel", UIFactory.PanelColor);
            panel.rectTransform.Place(new Vector2(0.5f, 0.5f), Vector2.zero, new Vector2(1240f, 900f), new Vector2(0.5f, 0.5f));
            panel.Shadowed(14f);
            _panel = panel.rectTransform;

            string reasonKey = s.EndReason == EndReason.OutOfFuel ? "out_of_fuel"
                             : s.EndReason == EndReason.Flipped ? "flipped"
                             : s.EndReason == EndReason.Quit ? "run_quit" : "driver_down";
            var title = UIFactory.Text(panel.transform, Loc.T(reasonKey), 80, s.EndReason == EndReason.OutOfFuel ? UIFactory.Orange : UIFactory.Red).Outlined(4f);
            title.rectTransform.Place(new Vector2(0.5f, 1f), new Vector2(0f, -30f), new Vector2(1180f, 110f), new Vector2(0.5f, 1f));

            var dist = UIFactory.Text(panel.transform, Mathf.FloorToInt(s.Distance) + " m", 120, Color.white).Outlined(5f);
            dist.rectTransform.Place(new Vector2(0.5f, 1f), new Vector2(-180f, -150f), new Vector2(700f, 150f), new Vector2(0.5f, 1f));

            if (s.NewBest)
            {
                var nb = UIFactory.Panel(panel.transform, "NewBest", UIFactory.Gold);
                nb.rectTransform.Place(new Vector2(0.5f, 1f), new Vector2(300f, -185f), new Vector2(380f, 86f), new Vector2(0.5f, 1f));
                var nbt = UIFactory.Text(nb.transform, Loc.T("new_best"), 44, UIFactory.TextDark);
                nbt.rectTransform.Stretch();
                _newBest = nb.rectTransform;
            }
            else
            {
                var bt = UIFactory.Text(panel.transform, Loc.T("best_m", Mathf.FloorToInt(s.BestAfter)), 44, UIFactory.Gold);
                bt.rectTransform.Place(new Vector2(0.5f, 1f), new Vector2(300f, -190f), new Vector2(460f, 80f), new Vector2(0.5f, 1f));
            }

            // coin breakdown
            Line(panel.transform, 0, Loc.T("coins_collected"), s.CoinsPicked);
            Line(panel.transform, 1, Loc.T("trick_bonus"), s.BonusCoins);
            Line(panel.transform, 2, Loc.T("total") + (s.Doubled ? "  (x2)" : ""), s.TotalCoins + s.DoubledAmount, true);

            // rewarded offers
            var ads = AdsManager.Instance;
            bool adFree = !IAPManager.StoreAvailable || (ads != null && ads.AdsRemoved);
            Sprite videoIcon = adFree ? SpriteFactory.Icon("star") : SpriteFactory.Icon("video");
            bool canContinue = !s.Continued && s.EndReason != EndReason.Quit;
            bool canDouble = !s.Doubled && s.TotalCoins > 0;

            if (canContinue)
            {
                var c = UIFactory.Button(panel.transform, Loc.T("continue_fuel"), UIFactory.Purple, () => gm.RequestContinue(), 46, videoIcon);
                c.GetComponent<RectTransform>().Place(new Vector2(0.5f, 0f), new Vector2(-300f, 200f), new Vector2(560f, 120f), new Vector2(0.5f, 0f));
                var sub = UIFactory.Text(panel.transform, Loc.T("continue_desc"), 26, new Color(1, 1, 1, 0.7f), TextAnchor.MiddleCenter, FontStyle.Normal);
                sub.rectTransform.Place(new Vector2(0.5f, 0f), new Vector2(-300f, 160f), new Vector2(560f, 40f), new Vector2(0.5f, 0f));
            }
            if (canDouble)
            {
                var d = UIFactory.Button(panel.transform, Loc.T("double_coins"), UIFactory.Orange, () => gm.RequestDoubleCoins(), 46, videoIcon);
                d.GetComponent<RectTransform>().Place(new Vector2(0.5f, 0f), new Vector2(canContinue ? 300f : 0f, 200f), new Vector2(560f, 120f), new Vector2(0.5f, 0f));
            }

            // main actions
            var retry = UIFactory.Button(panel.transform, Loc.T("retry"), UIFactory.Green, () => gm.Restart(), 50, SpriteFactory.Icon("back"));
            retry.GetComponent<RectTransform>().Place(new Vector2(0.5f, 0f), new Vector2(-390f, 30f), new Vector2(360f, 120f), new Vector2(0.5f, 0f));
            var upg = UIFactory.Button(panel.transform, Loc.T("upgrade_btn"), UIFactory.Blue, () => gm.GoToGarage(), 50, SpriteFactory.Icon("up"));
            upg.GetComponent<RectTransform>().Place(new Vector2(0.5f, 0f), new Vector2(0f, 30f), new Vector2(360f, 120f), new Vector2(0.5f, 0f));
            var menu = UIFactory.Button(panel.transform, Loc.T("quit_menu"), UIFactory.Grey, () => gm.QuitToMenu(), 50);
            menu.GetComponent<RectTransform>().Place(new Vector2(0.5f, 0f), new Vector2(390f, 30f), new Vector2(360f, 120f), new Vector2(0.5f, 0f));
        }

        void Line(Transform parent, int index, string label, int value, bool strong = false)
        {
            float y = -320f - index * 64f;
            var l = UIFactory.Text(parent, label, strong ? 46 : 38, strong ? Color.white : new Color(1, 1, 1, 0.8f), TextAnchor.MiddleLeft);
            l.rectTransform.Place(new Vector2(0.5f, 1f), new Vector2(-260f, y), new Vector2(520f, 60f), new Vector2(0.5f, 1f));
            var v = UIFactory.Text(parent, Compat.FormatInt(value), strong ? 50 : 40, UIFactory.Gold, TextAnchor.MiddleRight).Outlined(2f);
            v.rectTransform.Place(new Vector2(0.5f, 1f), new Vector2(260f, y), new Vector2(520f, 60f), new Vector2(0.5f, 1f));
        }

        protected override void OnShown() { _t = 0f; }

        protected override void Tick(float dt)
        {
            _t += dt;
            float k = Mathf.Clamp01(_t / 0.25f);
            _panel.localScale = Vector3.one * Mathf.Lerp(0.85f, 1f, Compat.Smooth01(k));
            if (_newBest != null) _newBest.localRotation = Quaternion.Euler(0f, 0f, Mathf.Sin(_t * 4f) * 4f);
        }

        public override bool OnBack()
        {
            GameManager.Instance.QuitToMenu();
            return true;
        }
    }
}
