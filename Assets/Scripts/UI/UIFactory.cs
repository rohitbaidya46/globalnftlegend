using System;
using UnityEngine;
using UnityEngine.UI;

namespace RidgeRush
{
    /// <summary>Code-built uGUI helpers so no prefabs are needed. Reference resolution 1920x1080.</summary>
    public static class UIFactory
    {
        public static readonly Color Dark = Compat.Hex("#1E2A38");
        public static readonly Color PanelColor = new Color(0.12f, 0.17f, 0.23f, 0.94f);
        public static readonly Color Card = Compat.Hex("#2C3E50");
        public static readonly Color CardLight = Compat.Hex("#3A5068");
        public static readonly Color Green = Compat.Hex("#4CC264");
        public static readonly Color Orange = Compat.Hex("#F5A623");
        public static readonly Color Blue = Compat.Hex("#3D8BFD");
        public static readonly Color Red = Compat.Hex("#E5484D");
        public static readonly Color Gold = Compat.Hex("#FFD23F");
        public static readonly Color Purple = Compat.Hex("#7B4FD1");
        public static readonly Color Grey = Compat.Hex("#6B7785");
        public static readonly Color TextDark = Compat.Hex("#22303C");
        public static readonly Color Dim = new Color(0.05f, 0.08f, 0.12f, 0.7f);

        // ------------------------------------------------------------ rect helpers

        public static RectTransform Rect(Transform parent, string name)
        {
            var go = new GameObject(name, typeof(RectTransform));
            go.layer = 5; // UI
            var rt = (RectTransform)go.transform;
            rt.SetParent(parent, false);
            return rt;
        }

        public static RectTransform Stretch(this RectTransform rt, float left = 0, float right = 0, float top = 0, float bottom = 0)
        {
            rt.anchorMin = Vector2.zero;
            rt.anchorMax = Vector2.one;
            rt.pivot = new Vector2(0.5f, 0.5f);
            rt.offsetMin = new Vector2(left, bottom);
            rt.offsetMax = new Vector2(-right, -top);
            return rt;
        }

        public static RectTransform Anchor(this RectTransform rt, float minX, float minY, float maxX, float maxY)
        {
            rt.anchorMin = new Vector2(minX, minY);
            rt.anchorMax = new Vector2(maxX, maxY);
            rt.pivot = new Vector2(0.5f, 0.5f);
            rt.offsetMin = Vector2.zero;
            rt.offsetMax = Vector2.zero;
            return rt;
        }

        /// <summary>Fixed-size rect at an anchor point. Pivot defaults to the anchor.</summary>
        public static RectTransform Place(this RectTransform rt, Vector2 anchor, Vector2 pos, Vector2 size, Vector2? pivot = null)
        {
            rt.anchorMin = anchor;
            rt.anchorMax = anchor;
            rt.pivot = pivot ?? anchor;
            rt.anchoredPosition = pos;
            rt.sizeDelta = size;
            return rt;
        }

        // ------------------------------------------------------------ graphics

        public static Image Image(Transform parent, string name, Color color, Sprite sprite = null)
        {
            var rt = Rect(parent, name);
            var img = rt.gameObject.AddComponent<Image>();
            img.sprite = sprite;
            img.color = color;
            if (sprite != null && sprite.border.sqrMagnitude > 0f) img.type = UnityEngine.UI.Image.Type.Sliced;
            return img;
        }

        public static Image Panel(Transform parent, string name, Color color)
        {
            return Image(parent, name, color, SpriteFactory.RoundedRect());
        }

        public static Image FullScreenDim(Transform parent, Color color)
        {
            var img = Image(parent, "Dim", color);
            img.rectTransform.Stretch(-200, -200, -200, -200);
            return img;
        }

        public static Text Text(Transform parent, string text, int size, Color color, TextAnchor align = TextAnchor.MiddleCenter, FontStyle style = FontStyle.Bold)
        {
            var rt = Rect(parent, "Text");
            var t = rt.gameObject.AddComponent<Text>();
            t.font = Compat.DefaultFont;
            t.text = text;
            t.fontSize = size;
            t.color = color;
            t.alignment = align;
            t.fontStyle = style;
            t.horizontalOverflow = HorizontalWrapMode.Wrap;
            t.verticalOverflow = VerticalWrapMode.Overflow;
            t.raycastTarget = false;
            return t;
        }

        public static Text Outlined(this Text t, float thickness = 3f)
        {
            var o = t.gameObject.AddComponent<Outline>();
            o.effectColor = new Color(0.07f, 0.1f, 0.14f, 0.9f);
            o.effectDistance = new Vector2(thickness, -thickness);
            return t;
        }

        public static T Shadowed<T>(this T g, float distance = 6f) where T : Graphic
        {
            var s = g.gameObject.AddComponent<Shadow>();
            s.effectColor = new Color(0f, 0f, 0f, 0.35f);
            s.effectDistance = new Vector2(0f, -distance);
            return g;
        }

        public static Image Icon(Transform parent, Sprite sprite, Color color)
        {
            var img = Image(parent, "Icon", color, sprite);
            img.type = UnityEngine.UI.Image.Type.Simple;
            img.preserveAspect = true;
            img.raycastTarget = false;
            return img;
        }

        // ------------------------------------------------------------ controls

        public static Button Button(Transform parent, string label, Color color, Action onClick, int fontSize = 46, Sprite icon = null)
        {
            var img = Panel(parent, "Button_" + label, color);
            img.Shadowed(7f);
            var btn = img.gameObject.AddComponent<Button>();
            var colors = btn.colors;
            colors.normalColor = Color.white;
            colors.highlightedColor = new Color(1f, 1f, 1f, 1f);
            colors.pressedColor = new Color(0.85f, 0.85f, 0.85f, 1f);
            colors.disabledColor = new Color(0.55f, 0.55f, 0.6f, 0.8f);
            btn.colors = colors;
            btn.targetGraphic = img;
            img.gameObject.AddComponent<ButtonFX>();
            if (onClick != null) btn.onClick.AddListener(() => onClick());

            if (icon != null)
            {
                var ic = Icon(img.transform, icon, Color.white);
                if (string.IsNullOrEmpty(label))
                    ic.rectTransform.Stretch(18, 18, 18, 18);
                else
                    ic.rectTransform.Place(new Vector2(0f, 0.5f), new Vector2(22f, 0f), new Vector2(fontSize * 1.1f, fontSize * 1.1f));
            }
            if (!string.IsNullOrEmpty(label))
            {
                var t = Text(img.transform, label, fontSize, Color.white).Outlined(2f);
                t.rectTransform.Stretch(icon != null ? fontSize * 1.4f : 12f, 12f, 4f, 4f);
                t.resizeTextForBestFit = true;
                t.resizeTextMinSize = Mathf.Max(14, fontSize / 2);
                t.resizeTextMaxSize = fontSize;
            }
            return btn;
        }

        public static void SetInteractable(this Button b, bool on)
        {
            b.interactable = on;
            var cg = b.GetComponent<CanvasGroup>();
            if (cg == null) cg = b.gameObject.AddComponent<CanvasGroup>();
            cg.alpha = on ? 1f : 0.6f;
        }

        /// <summary>Rounded progress bar; returns a handle to set its value.</summary>
        public static Bar ProgressBar(Transform parent, Color back, Color fill)
        {
            var bg = Panel(parent, "Bar", back);
            var fillImg = Panel(bg.transform, "Fill", fill);
            fillImg.raycastTarget = false;
            var frt = fillImg.rectTransform;
            frt.anchorMin = new Vector2(0f, 0f);
            frt.anchorMax = new Vector2(1f, 1f);
            frt.offsetMin = new Vector2(5f, 5f);
            frt.offsetMax = new Vector2(-5f, -5f);
            return new Bar(bg, fillImg);
        }

        public class Bar
        {
            public readonly Image Background;
            public readonly Image Fill;
            public Bar(Image bg, Image fill) { Background = bg; Fill = fill; }

            public void Set(float value)
            {
                value = Mathf.Clamp01(value);
                var rt = Fill.rectTransform;
                rt.anchorMax = new Vector2(value, 1f);
                Fill.enabled = value > 0.01f;
            }

            public RectTransform Rect { get { return Background.rectTransform; } }
        }

        /// <summary>Coin icon + balance text (top-right on most screens).</summary>
        public static Text CoinBadge(Transform parent)
        {
            var bg = Panel(parent, "CoinBadge", new Color(0f, 0f, 0f, 0.45f));
            bg.rectTransform.Place(new Vector2(1f, 1f), new Vector2(-40f, -36f), new Vector2(330f, 96f));
            var icon = Image(bg.transform, "Coin", Color.white, SpriteFactory.Coin(CoinTier.Bronze));
            icon.type = UnityEngine.UI.Image.Type.Simple;
            icon.preserveAspect = true;
            icon.rectTransform.Place(new Vector2(0f, 0.5f), new Vector2(16f, 0f), new Vector2(70f, 70f));
            var t = Text(bg.transform, Compat.FormatInt(CoinManager.Balance), 52, Gold, TextAnchor.MiddleRight).Outlined(2f);
            t.rectTransform.Stretch(92f, 22f, 0f, 0f);
            return t;
        }

        public static Text Header(Transform parent, string text)
        {
            var t = Text(parent, text, 78, Color.white).Outlined(4f);
            t.rectTransform.Place(new Vector2(0.5f, 1f), new Vector2(0f, -40f), new Vector2(1100f, 110f));
            return t;
        }

        public static Button BackButton(Transform parent, Action onClick)
        {
            var b = Button(parent, Loc.T("back"), Grey, onClick, 40, SpriteFactory.Icon("back"));
            b.GetComponent<RectTransform>().Place(new Vector2(0f, 1f), new Vector2(40f, -36f), new Vector2(260f, 96f));
            return b;
        }
    }
}
