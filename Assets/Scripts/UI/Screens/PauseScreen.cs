using UnityEngine;
using UnityEngine.UI;

namespace RidgeRush
{
    public class PauseScreen : UIScreen
    {
        public override bool IsOverlay { get { return true; } }

        protected override void Build()
        {
            UIFactory.FullScreenDim(Root, UIFactory.Dim);
            var panel = UIFactory.Panel(Root, "Panel", UIFactory.PanelColor);
            panel.rectTransform.Place(new Vector2(0.5f, 0.5f), Vector2.zero, new Vector2(700f, 800f), new Vector2(0.5f, 0.5f));
            panel.Shadowed(14f);

            var title = UIFactory.Text(panel.transform, Loc.T("paused"), 84, Color.white).Outlined(4f);
            title.rectTransform.Place(new Vector2(0.5f, 1f), new Vector2(0f, -40f), new Vector2(640f, 120f), new Vector2(0.5f, 1f));

            var gm = GameManager.Instance;
            AddButton(panel.transform, 0, Loc.T("resume"), UIFactory.Green, () => gm.Resume(), "play");
            AddButton(panel.transform, 1, Loc.T("restart"), UIFactory.Blue, () => gm.Restart(), "back");
            AddButton(panel.transform, 2, Loc.T("settings"), UIFactory.Grey, () => { UI.SettingsReturn = ScreenId.Pause; UI.Show(ScreenId.Settings); }, "gear");
            AddButton(panel.transform, 3, Loc.T("quit_menu"), UIFactory.Red, () => gm.QuitToMenu(), null);
        }

        static void AddButton(Transform parent, int index, string label, Color color, System.Action onClick, string icon)
        {
            var b = UIFactory.Button(parent, label, color, onClick, 54, icon != null ? SpriteFactory.Icon(icon) : null);
            b.GetComponent<RectTransform>().Place(new Vector2(0.5f, 1f), new Vector2(0f, -190f - index * 145f), new Vector2(520f, 120f), new Vector2(0.5f, 1f));
        }

        public override bool OnBack()
        {
            GameManager.Instance.Resume();
            return true;
        }
    }
}
