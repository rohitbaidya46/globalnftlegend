using UnityEngine;
using UnityEngine.UI;

namespace RidgeRush
{
    public class StageSelectScreen : UIScreen
    {
        Text _coins;

        protected override void Build()
        {
            var gm = GameManager.Instance;
            var dim = UIFactory.FullScreenDim(Root, new Color(0.05f, 0.08f, 0.12f, 0.45f));
            dim.raycastTarget = false;
            UIFactory.Header(Root, Loc.T("choose_stage"));
            UIFactory.BackButton(Root, () => UI.Show(ScreenId.MainMenu));
            _coins = UIFactory.CoinBadge(Root);

            var row = UIFactory.Rect(Root, "Cards");
            row.Anchor(0.02f, 0.2f, 0.98f, 0.82f);
            var layout = row.gameObject.AddComponent<HorizontalLayoutGroup>();
            layout.spacing = 18f;
            layout.childAlignment = TextAnchor.MiddleCenter;
            layout.childForceExpandWidth = true;
            layout.childForceExpandHeight = true;
            layout.childControlWidth = true;
            layout.childControlHeight = true;

            string selected = SaveSystem.Data.selectedStage;
            foreach (var stage in GameDatabase.Stages) BuildCard(row, stage, stage.id == selected);

            var current = GameDatabase.Stage(selected);
            var next = UIFactory.Button(Root, Loc.T("next"), UIFactory.Green, () => UI.Show(ScreenId.VehicleSelect), 60, SpriteFactory.Icon("play"));
            next.GetComponent<RectTransform>().Place(new Vector2(1f, 0f), new Vector2(-40f, 36f), new Vector2(380f, 130f));
            next.SetInteractable(CoinManager.IsStageUnlocked(current));
        }

        void BuildCard(RectTransform row, StageDefinition stage, bool selected)
        {
            bool unlocked = CoinManager.IsStageUnlocked(stage);
            var card = UIFactory.Panel(row, "Card_" + stage.id, selected ? UIFactory.Gold : UIFactory.Card);
            card.Shadowed(8f);
            var btn = card.gameObject.AddComponent<Button>();
            btn.targetGraphic = card;
            card.gameObject.AddComponent<ButtonFX>();
            btn.onClick.AddListener(() => Select(stage));

            var inner = UIFactory.Panel(card.transform, "Inner", UIFactory.Card);
            inner.rectTransform.Stretch(8, 8, 8, 8);
            inner.raycastTarget = false;

            var preview = UIFactory.Image(inner.transform, "Preview", unlocked ? Color.white : new Color(0.35f, 0.35f, 0.4f), SpriteFactory.StagePreview(stage));
            preview.type = Image.Type.Simple;
            preview.raycastTarget = false;
            preview.rectTransform.Anchor(0.05f, 0.42f, 0.95f, 0.95f);

            var name = UIFactory.Text(inner.transform, Loc.TOr("stage." + stage.id, stage.displayName), 40, Color.white).Outlined(2f);
            name.rectTransform.Anchor(0.03f, 0.3f, 0.97f, 0.42f);
            name.resizeTextForBestFit = true; name.resizeTextMinSize = 24; name.resizeTextMaxSize = 40;

            if (unlocked)
            {
                var desc = UIFactory.Text(inner.transform, Loc.TOr("stage." + stage.id + ".desc", stage.description), 26, new Color(1, 1, 1, 0.8f), TextAnchor.UpperCenter, FontStyle.Normal);
                desc.rectTransform.Anchor(0.06f, 0.12f, 0.94f, 0.3f);
                float best = SaveSystem.Data.GetBest(stage.id);
                var bestText = UIFactory.Text(inner.transform, best > 0 ? Loc.T("best_m", Mathf.FloorToInt(best)) : Loc.T("no_record"), 30, UIFactory.Gold);
                bestText.rectTransform.Anchor(0.03f, 0.02f, 0.97f, 0.12f);
            }
            else
            {
                var lockIcon = UIFactory.Icon(inner.transform, SpriteFactory.Icon("lock"), Color.white);
                lockIcon.rectTransform.Place(new Vector2(0.5f, 0.68f), Vector2.zero, new Vector2(110f, 110f), new Vector2(0.5f, 0.5f));
                var unlock = UIFactory.Button(inner.transform, Loc.T("unlock") + "  " + Compat.FormatInt(stage.unlockCost), UIFactory.Orange, () => TryUnlock(stage), 32);
                unlock.GetComponent<RectTransform>().Anchor(0.08f, 0.06f, 0.92f, 0.26f);
                unlock.SetInteractable(CoinManager.CanAfford(stage.unlockCost));
            }
        }

        void Select(StageDefinition stage)
        {
            SaveSystem.Data.selectedStage = stage.id;
            if (CoinManager.IsStageUnlocked(stage)) SaveSystem.Save();
            if (GameManager.Instance != null) GameManager.Instance.SetMenuStage(stage);
            Rebuild();
        }

        void TryUnlock(StageDefinition stage)
        {
            if (CoinManager.TryUnlockStage(stage))
            {
                if (AudioManager.Instance != null) AudioManager.Instance.Play(Sfx.Purchase);
                UI.ShowToast(Loc.T("unlocked_toast"), UIFactory.Gold);
                Select(stage);
            }
            else UI.ShowToast(Loc.T("not_enough_coins"), UIFactory.Red);
        }

        protected override void Tick(float dt) { _coins.text = Compat.FormatInt(CoinManager.Balance); }

        public override bool OnBack() { UI.Show(ScreenId.MainMenu); return true; }
    }
}
