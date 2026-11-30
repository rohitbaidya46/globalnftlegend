using UnityEngine;
using UnityEngine.EventSystems;
using UnityEngine.UI;

namespace RidgeRush
{
    /// <summary>Squash on press + click sound for every button.</summary>
    public class ButtonFX : MonoBehaviour, IPointerDownHandler, IPointerUpHandler, IPointerClickHandler
    {
        Vector3 _target = Vector3.one;
        Button _button;

        void Awake() { _button = GetComponent<Button>(); }

        public void OnPointerDown(PointerEventData e)
        {
            if (_button != null && !_button.interactable) return;
            _target = Vector3.one * 0.93f;
        }

        public void OnPointerUp(PointerEventData e) { _target = Vector3.one; }

        public void OnPointerClick(PointerEventData e)
        {
            if (_button != null && !_button.interactable) return;
            if (AudioManager.Instance != null) AudioManager.Instance.Play(Sfx.Click, 0.6f);
            Haptics.Light();
        }

        void OnDisable() { _target = Vector3.one; transform.localScale = Vector3.one; }

        void Update()
        {
            transform.localScale = Vector3.Lerp(transform.localScale, _target, Mathf.Min(1f, Time.unscaledDeltaTime * 22f));
        }
    }
}
