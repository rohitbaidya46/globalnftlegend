using UnityEngine;
using UnityEngine.UI;

namespace RidgeRush
{
    public class MainMenuScreen : UIScreen
    {
        Text _coins;
        RectTransform _title;
        RectTransform _play;
        float _t;

        protected override void Build()
        {
            var gm = GameManager.Instance;
            _coins = UIFactory.CoinBadge(Root);

            var title = UIFactory.Text(Root, "RIDGE RUSH", 150, UIFactory.Gold).Outlined(7f).Shadowed(10f);
            title.rectTransform.Place(new Vector2(0.5f, 1f), new Vector2(0f, -120f), new Vector2(1500f, 200f), new Vector2(0.5f, 0.5f));
            _title = title.rectTransform;
            var tag = UIFactory.Text(Root, Loc.T("tagline"), 44, Color.white).Outlined(3f);
            tag.rectTransform.Place(new Vector2(0.5f, 1f), new Vector2(0f, -235f), new Vector2(1400f, 70f), new Vector2(0.5f, 0.5f));

            var play = UIFactory.Button(Root, Loc.T("play"), UIFactory.Green, () => UI.Show(ScreenId.StageSelect), 92, SpriteFactory.Icon("play"));
            _play = play.GetComponent<RectTransform>();
            _play.Place(new Vector2(0.5f, 0.5f), new Vector2(0f, -40f), new Vector2(560f, 190f), new Vector2(0.5f, 0.5f));

            // current selection summary
            string summary = "";
            if (gm != null && gm.MenuStage != null && gm.MenuVehicle != null)
            {
                float best = SaveSystem.Data.GetBest(gm.MenuStage.id);
                summary = Loc.TOr("stage." + gm.MenuStage.id, gm.MenuStage.displayName) + "  •  " + gm.MenuVehicle.displayName
                          + (best > 0 ? "  •  " + Loc.T("best_m", Mathf.FloorToInt(best)) : "");
            }
            var info = UIFactory.Text(Root, summary, 38, Color.white).Outlined(2f);
            info.rectTransform.Place(new Vector2(0.5f, 0.5f), new Vector2(0f, -175f), new Vector2(1400f, 60f), new Vector2(0.5f, 0.5f));

            // secondary row
            var row = UIFactory.Rect(Root, "Row");
            row.Place(new Vector2(0.5f, 0f), new Vector2(0f, 60f), new Vector2(1300f, 120f), new Vector2(0.5f, 0f));
            var layout = row.gameObject.AddComponent<HorizontalLayoutGroup>();
            layout.spacing = 30f;
            layout.childAlignment = TextAnchor.MiddleCenter;
            layout.childForceExpandWidth = false;
            layout.childForceExpandHeight = true;
            layout.childControlWidth = true;
            layout.childControlHeight = true;

            AddRowButton(row, Loc.T("choose_vehicle"), UIFactory.Blue, () => UI.Show(ScreenId.VehicleSelect), SpriteFactory.Icon("engine"));
            AddRowButton(row, Loc.T("driver"), UIFactory.Purple, () => UI.Show(ScreenId.Driver), SpriteFactory.Icon("star"));
            AddRowButton(row, Loc.T("settings"), UIFactory.Grey, () => { UI.SettingsReturn = null; UI.Show(ScreenId.Settings); }, SpriteFactory.Icon("gear"));
            if (!SaveSystem.Data.adsRemoved && IAPManager.StoreAvailable)
                AddRowButton(row, Loc.T("remove_ads"), UIFactory.Orange, BuyRemoveAds, SpriteFactory.Icon("video"));
        }

        static void AddRowButton(RectTransform row, string label, Color color, System.Action onClick, Sprite icon)
        {
            var b = UIFactory.Button(row, label, color, onClick, 40, icon);
            var le = b.gameObject.AddComponent<LayoutElement>();
            le.preferredWidth = 300f;
            le.preferredHeight = 110f;
        }

        void BuyRemoveAds()
        {
            if (IAPManager.Instance == null) return;
            IAPManager.Instance.BuyRemoveAds(ok =>
            {
                if (ok)
                {
                    if (AudioManager.Instance != null) AudioManager.Instance.Play(Sfx.Purchase);
                    UI.ShowToast(Loc.T("ads_removed"), UIFactory.Gold);
                }
                else UI.ShowToast(Loc.T("purchase_failed"), UIFactory.Red);
                UI.Rebuild(ScreenId.MainMenu);
            });
        }

        protected override void Tick(float dt)
        {
            _t += dt;
            _coins.text = Compat.FormatInt(CoinManager.Balance);
            _title.localRotation = Quaternion.Euler(0f, 0f, Mathf.Sin(_t * 1.3f) * 1.5f);
            _play.localScale = Vector3.one * (1f + Mathf.Sin(_t * 3.2f) * 0.025f);
        }

        public override bool OnBack()
        {
            Application.Quit();
            return true;
        }
    }
}
