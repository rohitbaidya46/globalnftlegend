using UnityEngine;
using UnityEngine.UI;

namespace RidgeRush
{
    /// <summary>Garage: pick a vehicle, see its stats, buy upgrades, then drive.</summary>
    public class VehicleSelectScreen : UIScreen
    {
        Text _coins;
        RectTransform _preview;
        float _t;

        // normalisation ranges for the stat bars (fully upgraded best-in-class ≈ 1)
        const float MaxPower = 40f, MaxSpeed = 32f, MaxGrip = 1.9f, MaxFuel = 75f;

        protected override void Build()
        {
            var dim = UIFactory.FullScreenDim(Root, new Color(0.05f, 0.08f, 0.12f, 0.55f));
            dim.raycastTarget = false;
            UIFactory.Header(Root, Loc.T("choose_vehicle"));
            UIFactory.BackButton(Root, () => UI.Show(ScreenId.StageSelect));
            _coins = UIFactory.CoinBadge(Root);

            var selected = GameDatabase.Vehicle(SaveSystem.Data.selectedVehicle);
            bool unlocked = CoinManager.IsVehicleUnlocked(selected);

            // ---------------- left: vehicle list
            var list = UIFactory.Rect(Root, "List");
            list.Anchor(0.02f, 0.05f, 0.25f, 0.83f);
            var vl = list.gameObject.AddComponent<VerticalLayoutGroup>();
            vl.spacing = 12f;
            vl.childControlHeight = true; vl.childControlWidth = true;
            vl.childForceExpandHeight = true; vl.childForceExpandWidth = true;
            foreach (var v in GameDatabase.Vehicles) BuildListItem(list, v, v == selected);

            // ---------------- centre: preview + stats
            var centre = UIFactory.Panel(Root, "Centre", UIFactory.PanelColor);
            centre.rectTransform.Anchor(0.265f, 0.05f, 0.6f, 0.83f);

            var previewArea = UIFactory.Rect(centre.transform, "PreviewArea");
            previewArea.Anchor(0f, 0.5f, 1f, 1f);
            _preview = VehiclePreview.Build(previewArea, selected, GameDatabase.Outfit(SaveSystem.Data.selectedOutfit), 120f, !unlocked);

            var nameT = UIFactory.Text(centre.transform, selected.displayName, 56, Color.white).Outlined(3f);
            nameT.rectTransform.Anchor(0.04f, 0.4f, 0.96f, 0.5f);
            var descT = UIFactory.Text(centre.transform, Loc.TOr("veh." + selected.id + ".desc", selected.description), 28, new Color(1, 1, 1, 0.8f), TextAnchor.UpperCenter, FontStyle.Normal);
            descT.rectTransform.Anchor(0.06f, 0.31f, 0.94f, 0.4f);

            var eff = UpgradeManager.Compute(selected);
            float power = 0f;
            foreach (var w in selected.wheels) if (w.driven) power += eff.motorTorque * w.torqueShare / Mathf.Max(0.2f, w.radius);
            StatRow(centre.transform, 0, Loc.T("stat_power"), power / MaxPower, UIFactory.Red);
            StatRow(centre.transform, 1, Loc.T("stat_speed"), selected.ApproxTopSpeed(eff.maxWheelSpeed) / MaxSpeed, UIFactory.Blue);
            StatRow(centre.transform, 2, Loc.T("stat_grip"), eff.tireGrip / MaxGrip, UIFactory.Green);
            StatRow(centre.transform, 3, Loc.T("stat_fuel"), eff.fuelCapacity / MaxFuel, UIFactory.Orange);

            // ---------------- right: upgrades or unlock
            var right = UIFactory.Panel(Root, "Right", UIFactory.PanelColor);
            right.rectTransform.Anchor(0.615f, 0.2f, 0.98f, 0.83f);
            if (unlocked)
            {
                var hdr = UIFactory.Text(right.transform, Loc.T("upgrades"), 44, UIFactory.Gold).Outlined(2f);
                hdr.rectTransform.Anchor(0f, 0.86f, 1f, 0.98f);
                int i = 0;
                foreach (var t in UpgradeManager.AllTypes) UpgradeRow(right.transform, selected, t, i++);
            }
            else
            {
                var lockIcon = UIFactory.Icon(right.transform, SpriteFactory.Icon("lock"), Color.white);
                lockIcon.rectTransform.Place(new Vector2(0.5f, 0.68f), Vector2.zero, new Vector2(150f, 150f), new Vector2(0.5f, 0.5f));
                var b = UIFactory.Button(right.transform, Loc.T("unlock") + "  " + Compat.FormatInt(selected.unlockCost), UIFactory.Orange, () => TryUnlock(selected), 44);
                b.GetComponent<RectTransform>().Anchor(0.1f, 0.2f, 0.9f, 0.4f);
                b.SetInteractable(CoinManager.CanAfford(selected.unlockCost));
            }

            // ---------------- drive
            var drive = UIFactory.Button(Root, Loc.T("drive"), UIFactory.Green, () => GameManager.Instance.StartRun(), 64, SpriteFactory.Icon("play"));
            drive.GetComponent<RectTransform>().Anchor(0.615f, 0.05f, 0.98f, 0.18f);
            var stage = GameDatabase.Stage(SaveSystem.Data.selectedStage);
            drive.SetInteractable(unlocked && CoinManager.IsStageUnlocked(stage));
        }

        void BuildListItem(RectTransform list, VehicleStats v, bool selected)
        {
            bool unlocked = CoinManager.IsVehicleUnlocked(v);
            var b = UIFactory.Button(list, "", selected ? UIFactory.Gold : UIFactory.Card, () => Select(v), 36);
            var label = UIFactory.Text(b.transform, v.displayName, 36, selected ? UIFactory.TextDark : Color.white, TextAnchor.MiddleLeft);
            label.rectTransform.Stretch(28f, 120f, 0f, 0f);
            label.resizeTextForBestFit = true; label.resizeTextMinSize = 20; label.resizeTextMaxSize = 36;
            if (!unlocked)
            {
                var icon = UIFactory.Icon(b.transform, SpriteFactory.Icon("lock"), selected ? UIFactory.TextDark : Color.white);
                icon.rectTransform.Place(new Vector2(1f, 0.5f), new Vector2(-24f, 0f), new Vector2(46f, 46f));
            }
            else
            {
                int lv = UpgradeManager.TotalLevels(v);
                if (lv > 0)
                {
                    var lvT = UIFactory.Text(b.transform, "+" + lv, 30, selected ? UIFactory.TextDark : UIFactory.Gold, TextAnchor.MiddleRight);
                    lvT.rectTransform.Stretch(0f, 24f, 0f, 0f);
                }
            }
        }

        void StatRow(Transform parent, int index, string label, float value, Color color)
        {
            float top = 0.3f - index * 0.07f;
            var t = UIFactory.Text(parent, label, 30, Color.white, TextAnchor.MiddleLeft);
            t.rectTransform.Anchor(0.06f, top - 0.06f, 0.35f, top);
            var bar = UIFactory.ProgressBar(parent, new Color(1, 1, 1, 0.12f), color);
            bar.Rect.Anchor(0.36f, top - 0.05f, 0.94f, top - 0.01f);
            bar.Set(Mathf.Clamp(value, 0.05f, 1f));
        }

        void UpgradeRow(Transform parent, VehicleStats v, UpgradeType type, int index)
        {
            float top = 0.84f - index * 0.21f;
            var row = UIFactory.Panel(parent, "Upg_" + type, UIFactory.Card);
            row.rectTransform.Anchor(0.03f, top - 0.19f, 0.97f, top);
            row.raycastTarget = false;

            string iconName, key;
            switch (type)
            {
                case UpgradeType.Engine: iconName = "engine"; key = "engine"; break;
                case UpgradeType.Suspension: iconName = "suspension"; key = "suspension"; break;
                case UpgradeType.Tires: iconName = "tires"; key = "tires"; break;
                default: iconName = "fueltank"; key = "fuel_tank"; break;
            }
            var icon = UIFactory.Icon(row.transform, SpriteFactory.Icon(iconName), Color.white);
            icon.rectTransform.Place(new Vector2(0f, 0.5f), new Vector2(18f, 0f), new Vector2(70f, 70f));

            int level = UpgradeManager.GetLevel(v, type);
            var name = UIFactory.Text(row.transform, Loc.T(key), 34, Color.white, TextAnchor.UpperLeft);
            name.rectTransform.Anchor(0f, 0.45f, 0.62f, 0.95f);
            name.rectTransform.offsetMin = new Vector2(104f, 0f);
            var lvl = UIFactory.Text(row.transform, Loc.T("level_short", level, UpgradeManager.MaxLevel), 26, UIFactory.Gold, TextAnchor.UpperRight);
            lvl.rectTransform.Anchor(0.4f, 0.45f, 0.6f, 0.95f);

            // pips
            var pips = UIFactory.Rect(row.transform, "Pips");
            pips.Anchor(0f, 0.12f, 0.6f, 0.42f);
            pips.offsetMin = new Vector2(104f, 0f);
            var hl = pips.gameObject.AddComponent<HorizontalLayoutGroup>();
            hl.spacing = 5f;
            hl.childControlWidth = true; hl.childControlHeight = true;
            hl.childForceExpandWidth = true; hl.childForceExpandHeight = true;
            for (int i = 0; i < UpgradeManager.MaxLevel; i++)
                UIFactory.Panel(pips, "Pip", i < level ? UIFactory.Gold : new Color(1, 1, 1, 0.15f)).raycastTarget = false;

            int cost = UpgradeManager.GetNextCost(v, type);
            Button buy;
            if (cost < 0)
            {
                buy = UIFactory.Button(row.transform, Loc.T("max"), UIFactory.Grey, null, 36);
                buy.SetInteractable(false);
            }
            else
            {
                buy = UIFactory.Button(row.transform, Compat.FormatInt(cost), UIFactory.Green, () => TryUpgrade(v, type), 34, SpriteFactory.Icon("up"));
                buy.SetInteractable(CoinManager.CanAfford(cost));
            }
            buy.GetComponent<RectTransform>().Anchor(0.64f, 0.15f, 0.97f, 0.85f);
        }

        void Select(VehicleStats v)
        {
            SaveSystem.Data.selectedVehicle = v.id;
            if (CoinManager.IsVehicleUnlocked(v)) SaveSystem.Save();
            if (GameManager.Instance != null) GameManager.Instance.MenuVehicle = v;
            Rebuild();
        }

        void TryUnlock(VehicleStats v)
        {
            if (CoinManager.TryUnlockVehicle(v))
            {
                if (AudioManager.Instance != null) AudioManager.Instance.Play(Sfx.Purchase);
                UI.ShowToast(Loc.T("unlocked_toast"), UIFactory.Gold);
                Select(v);
            }
            else UI.ShowToast(Loc.T("not_enough_coins"), UIFactory.Red);
        }

        void TryUpgrade(VehicleStats v, UpgradeType t)
        {
            if (UpgradeManager.TryUpgrade(v, t))
            {
                if (AudioManager.Instance != null) AudioManager.Instance.Play(Sfx.Purchase, 0.8f);
                UI.ShowToast(Loc.T("upgraded_toast"), UIFactory.Green, 54, 300f, 1f);
                Rebuild();
            }
            else UI.ShowToast(Loc.T("not_enough_coins"), UIFactory.Red);
        }

        protected override void Tick(float dt)
        {
            _t += dt;
            _coins.text = Compat.FormatInt(CoinManager.Balance);
            if (_preview != null) _preview.anchoredPosition = new Vector2(0f, Mathf.Sin(_t * 2f) * 6f);
        }

        public override bool OnBack() { UI.Show(ScreenId.StageSelect); return true; }
    }
}
