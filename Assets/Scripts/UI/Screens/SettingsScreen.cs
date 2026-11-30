using UnityEngine;
using UnityEngine.UI;

namespace RidgeRush
{
    public class SettingsScreen : UIScreen
    {
        public override bool IsOverlay { get { return true; } }
        float _resetArmedUntil = -1f;

        protected override void Build()
        {
            var s = SaveSystem.Data.settings;
            UIFactory.FullScreenDim(Root, UIFactory.Dim);
            var panel = UIFactory.Panel(Root, "Panel", UIFactory.PanelColor);
            panel.rectTransform.Place(new Vector2(0.5f, 0.5f), Vector2.zero, new Vector2(1100f, 1000f), new Vector2(0.5f, 0.5f));
            panel.Shadowed(14f);

            var title = UIFactory.Text(panel.transform, Loc.T("settings"), 76, Color.white).Outlined(4f);
            title.rectTransform.Place(new Vector2(0.5f, 1f), new Vector2(0f, -26f), new Vector2(1000f, 100f), new Vector2(0.5f, 1f));

            Toggle(panel.transform, 0, Loc.T("sound"), s.sound, () => { s.sound = !s.sound; Apply(); });
            Toggle(panel.transform, 1, Loc.T("music"), s.music, () => { s.music = !s.music; Apply(); });
            Toggle(panel.transform, 2, Loc.T("vibration"), s.vibration, () => { s.vibration = !s.vibration; Apply(); if (s.vibration) Haptics.Vibrate(40, 0.6f); });

            Row(panel.transform, 3, Loc.T("language"), Loc.LanguageNames[(int)Loc.Current], UIFactory.Blue, () => Loc.Cycle());

            // store
            float storeY = -560f;
            if (!IAPManager.StoreAvailable)
            {
                // browser build: no store, nothing to sell
            }
            else if (SaveSystem.Data.adsRemoved)
            {
                var t = UIFactory.Text(panel.transform, Loc.T("ads_removed"), 40, UIFactory.Gold);
                t.rectTransform.Place(new Vector2(0.5f, 1f), new Vector2(0f, storeY), new Vector2(1000f, 90f), new Vector2(0.5f, 1f));
            }
            else
            {
                string price = IAPManager.Instance != null ? IAPManager.Instance.RemoveAdsPrice : "";
                var b = UIFactory.Button(panel.transform, Loc.T("remove_ads") + (string.IsNullOrEmpty(price) ? "" : "  " + price), UIFactory.Orange, BuyRemoveAds, 42, SpriteFactory.Icon("video"));
                b.GetComponent<RectTransform>().Place(new Vector2(0.5f, 1f), new Vector2(-250f, storeY), new Vector2(480f, 100f), new Vector2(0.5f, 1f));
                var d = UIFactory.Text(panel.transform, Loc.T("remove_ads_desc"), 26, new Color(1, 1, 1, 0.7f), TextAnchor.MiddleLeft, FontStyle.Normal);
                d.rectTransform.Place(new Vector2(0.5f, 1f), new Vector2(250f, storeY), new Vector2(480f, 100f), new Vector2(0.5f, 1f));
            }
            if (IAPManager.StoreAvailable)
            {
                var restore = UIFactory.Button(panel.transform, Loc.T("restore"), UIFactory.Grey, Restore, 32);
                restore.GetComponent<RectTransform>().Place(new Vector2(0.5f, 1f), new Vector2(-250f, storeY - 120f), new Vector2(480f, 84f), new Vector2(0.5f, 1f));
            }
            var reset = UIFactory.Button(panel.transform, Loc.T("reset_progress"), UIFactory.Red, ResetProgress, 32);
            reset.GetComponent<RectTransform>().Place(new Vector2(0.5f, 1f), new Vector2(250f, storeY - 120f), new Vector2(480f, 84f), new Vector2(0.5f, 1f));

            var credits = UIFactory.Text(panel.transform, Loc.T("credits") + "   v" + Application.version, 24, new Color(1, 1, 1, 0.55f), TextAnchor.MiddleCenter, FontStyle.Normal);
            credits.rectTransform.Place(new Vector2(0.5f, 0f), new Vector2(0f, 150f), new Vector2(1000f, 50f), new Vector2(0.5f, 0f));

            var back = UIFactory.Button(panel.transform, Loc.T("back"), UIFactory.Green, Close, 46, SpriteFactory.Icon("back"));
            back.GetComponent<RectTransform>().Place(new Vector2(0.5f, 0f), new Vector2(0f, 30f), new Vector2(400f, 110f), new Vector2(0.5f, 0f));
        }

        void Toggle(Transform parent, int index, string label, bool on, System.Action onClick)
        {
            Row(parent, index, label, Loc.T(on ? "on" : "off"), on ? UIFactory.Green : UIFactory.Grey, onClick);
        }

        void Row(Transform parent, int index, string label, string value, Color color, System.Action onClick)
        {
            float y = -150f - index * 100f;
            var l = UIFactory.Text(parent, label, 44, Color.white, TextAnchor.MiddleLeft);
            l.rectTransform.Place(new Vector2(0.5f, 1f), new Vector2(-230f, y), new Vector2(560f, 86f), new Vector2(0.5f, 1f));
            var b = UIFactory.Button(parent, value, color, () => { onClick(); Rebuild(); }, 40);
            b.GetComponent<RectTransform>().Place(new Vector2(0.5f, 1f), new Vector2(280f, y), new Vector2(360f, 86f), new Vector2(0.5f, 1f));
        }

        static void Apply()
        {
            SaveSystem.Save();
            if (AudioManager.Instance != null) AudioManager.Instance.ApplySettings();
        }

        void BuyRemoveAds()
        {
            if (IAPManager.Instance == null) return;
            IAPManager.Instance.BuyRemoveAds(ok =>
            {
                UI.ShowToast(Loc.T(ok ? "ads_removed" : "purchase_failed"), ok ? UIFactory.Gold : UIFactory.Red);
                if (ok && AudioManager.Instance != null) AudioManager.Instance.Play(Sfx.Purchase);
                Rebuild();
            });
        }

        void Restore()
        {
            if (IAPManager.Instance == null) return;
            IAPManager.Instance.Restore(ok => Rebuild());
        }

        void ResetProgress()
        {
            if (Time.unscaledTime > _resetArmedUntil)
            {
                _resetArmedUntil = Time.unscaledTime + 3f;
                UI.ShowToast(Loc.T("reset_confirm"), UIFactory.Red, 48, 0f, 2f);
                return;
            }
            _resetArmedUntil = -1f;
            SaveSystem.ResetAll();
            Loc.Init();
            if (AudioManager.Instance != null) AudioManager.Instance.ApplySettings();
            if (GameManager.Instance != null) GameManager.Instance.OnProgressReset();
        }

        void Close()
        {
            var ret = UI.SettingsReturn;
            UI.SettingsReturn = null;
            UI.HideOverlay();
            if (ret.HasValue) UI.Show(ret.Value);
            else UI.Rebuild(UI.Current);
        }

        public override bool OnBack()
        {
            Close();
            return true;
        }
    }
}
