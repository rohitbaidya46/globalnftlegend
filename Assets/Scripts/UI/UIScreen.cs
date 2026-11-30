using UnityEngine;

namespace RidgeRush
{
    /// <summary>
    /// Base class for a code-built screen. Content is rebuilt every time the screen is shown,
    /// which keeps text in the current language and numbers fresh without manual bookkeeping.
    /// </summary>
    public abstract class UIScreen
    {
        public RectTransform Root { get; private set; }
        protected UIManager UI { get; private set; }
        public virtual bool IsOverlay { get { return false; } }
        public bool Visible { get { return Root != null && Root.gameObject.activeSelf; } }
        CanvasGroup _group;
        float _fade;

        public void Init(UIManager ui, RectTransform parent, string name)
        {
            UI = ui;
            Root = UIFactory.Rect(parent, name).Stretch();
            _group = Root.gameObject.AddComponent<CanvasGroup>();
            Root.gameObject.SetActive(false);
        }

        public void Show()
        {
            Rebuild();
            Root.gameObject.SetActive(true);
            Root.SetAsLastSibling();
            _fade = 0f;
            _group.alpha = 0f;
            OnShown();
        }

        public void Hide()
        {
            if (!Visible) return;
            Root.gameObject.SetActive(false);
            OnHidden();
        }

        public void Rebuild()
        {
            for (int i = Root.childCount - 1; i >= 0; i--)
            {
                var c = Root.GetChild(i).gameObject;
                c.SetActive(false);
                Object.Destroy(c);
            }
            Build();
        }

        public void InternalTick(float dt)
        {
            if (_fade < 1f)
            {
                _fade = Mathf.Min(1f, _fade + dt * 6f);
                _group.alpha = _fade;
            }
            Tick(dt);
        }

        protected abstract void Build();
        protected virtual void OnShown() { }
        protected virtual void OnHidden() { }
        protected virtual void Tick(float dt) { }

        /// <summary>Android back button. Return true if handled.</summary>
        public virtual bool OnBack() { return false; }
    }
}
