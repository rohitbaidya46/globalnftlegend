using UnityEngine;
using UnityEngine.UI;

namespace RidgeRush
{
    /// <summary>Pip's wardrobe: unlock and wear cosmetic outfits.</summary>
    public class DriverScreen : UIScreen
    {
        Text _coins;
        RectTransform _bigHead;
        float _t;

        protected override void Build()
        {
            var dim = UIFactory.FullScreenDim(Root, new Color(0.05f, 0.08f, 0.12f, 0.55f));
            dim.raycastTarget = false;
            UIFactory.Header(Root, Loc.T("driver_title"));
            UIFactory.BackButton(Root, () => UI.Show(ScreenId.MainMenu));
            _coins = UIFactory.CoinBadge(Root);

            var current = GameDatabase.Outfit(SaveSystem.Data.selectedOutfit);

            var left = UIFactory.Panel(Root, "Left", UIFactory.PanelColor);
            left.rectTransform.Anchor(0.03f, 0.06f, 0.35f, 0.83f);
            var headArea = UIFactory.Rect(left.transform, "HeadArea");
            headArea.Anchor(0f, 0.35f, 1f, 1f);
            var head = VehiclePreview.Head(headArea, current, 520f);
            _bigHead = head.rectTransform;
            var nm = UIFactory.Text(left.transform, "Pip  —  " + Loc.T(current.nameKey), 46, UIFactory.Gold).Outlined(2f);
            nm.rectTransform.Anchor(0.04f, 0.22f, 0.96f, 0.34f);
            var bio = UIFactory.Text(left.transform, Loc.T("driver_bio"), 30, new Color(1, 1, 1, 0.85f), TextAnchor.UpperCenter, FontStyle.Normal);
            bio.rectTransform.Anchor(0.08f, 0.04f, 0.92f, 0.22f);

            var grid = UIFactory.Rect(Root, "Grid");
            grid.Anchor(0.37f, 0.06f, 0.97f, 0.83f);
            int index = 0;
            foreach (var o in GameDatabase.Outfits) BuildCard(grid, o, o.id == current.id, index++);
        }

        void BuildCard(RectTransform grid, OutfitDefinition o, bool wearing, int index)
        {
            bool unlocked = CoinManager.IsOutfitUnlocked(o);
            var card = UIFactory.Panel(grid, "Outfit_" + o.id, wearing ? UIFactory.Gold : UIFactory.Card);
            card.raycastTarget = false;
            int col = index % 3, row = index / 3;
            card.rectTransform.Anchor(col / 3f, row == 0 ? 0.5f : 0f, (col + 1) / 3f, row == 0 ? 1f : 0.5f);
            card.rectTransform.offsetMin = new Vector2(10f, 10f);
            card.rectTransform.offsetMax = new Vector2(-10f, -10f);
            var inner = UIFactory.Panel(card.transform, "Inner", UIFactory.Card);
            inner.rectTransform.Stretch(8, 8, 8, 8);
            inner.raycastTarget = false;

            var headArea = UIFactory.Rect(inner.transform, "Head");
            headArea.Anchor(0f, 0.38f, 1f, 1f);
            var h = VehiclePreview.Head(headArea, o, 230f);
            if (!unlocked) h.color = new Color(0.25f, 0.27f, 0.32f, 1f);

            var name = UIFactory.Text(inner.transform, Loc.T(o.nameKey), 34, Color.white).Outlined(2f);
            name.rectTransform.Anchor(0.03f, 0.26f, 0.97f, 0.38f);

            Button b;
            if (wearing)
            {
                b = UIFactory.Button(inner.transform, Loc.T("equipped"), UIFactory.Grey, null, 32, SpriteFactory.Icon("check"));
                b.SetInteractable(false);
            }
            else if (unlocked)
            {
                b = UIFactory.Button(inner.transform, Loc.T("equip"), UIFactory.Blue, () => Wear(o), 34);
            }
            else
            {
                b = UIFactory.Button(inner.transform, Compat.FormatInt(o.cost), UIFactory.Orange, () => Buy(o), 34, SpriteFactory.Icon("lock"));
                b.SetInteractable(CoinManager.CanAfford(o.cost));
            }
            b.GetComponent<RectTransform>().Anchor(0.08f, 0.04f, 0.92f, 0.22f);
        }

        void Wear(OutfitDefinition o)
        {
            SaveSystem.Data.selectedOutfit = o.id;
            SaveSystem.Save();
            Rebuild();
        }

        void Buy(OutfitDefinition o)
        {
            if (CoinManager.TryUnlockOutfit(o))
            {
                if (AudioManager.Instance != null) AudioManager.Instance.Play(Sfx.Purchase);
                UI.ShowToast(Loc.T("unlocked_toast"), UIFactory.Gold);
                Wear(o);
            }
            else UI.ShowToast(Loc.T("not_enough_coins"), UIFactory.Red);
        }

        protected override void Tick(float dt)
        {
            _t += dt;
            _coins.text = Compat.FormatInt(CoinManager.Balance);
            if (_bigHead != null) _bigHead.localRotation = Quaternion.Euler(0f, 0f, Mathf.Sin(_t * 1.8f) * 6f);
        }

        public override bool OnBack() { UI.Show(ScreenId.MainMenu); return true; }
    }
}
