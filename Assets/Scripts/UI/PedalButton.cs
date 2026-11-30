using UnityEngine;
using UnityEngine.EventSystems;
using UnityEngine.UI;

namespace RidgeRush
{
    /// <summary>
    /// Big on-screen pedal. Multi-touch friendly: holds while any finger that pressed it is down,
    /// even if the finger slides off the pedal.
    /// </summary>
    public class PedalButton : MonoBehaviour, IPointerDownHandler, IPointerUpHandler
    {
        public bool IsGas;
        public Image Visual;
        Color _baseColor;
        int _pointers;

        void Start() { if (Visual != null) _baseColor = Visual.color; }

        public void OnPointerDown(PointerEventData e)
        {
            _pointers++;
            Apply();
        }

        public void OnPointerUp(PointerEventData e)
        {
            _pointers = Mathf.Max(0, _pointers - 1);
            Apply();
        }

        void Apply()
        {
            bool down = _pointers > 0;
            if (IsGas) DriveInput.GasPedal = down; else DriveInput.BrakePedal = down;
            transform.localScale = down ? new Vector3(0.94f, 0.9f, 1f) : Vector3.one;
            if (Visual != null) Visual.color = down ? Color.Lerp(_baseColor, Color.white, 0.25f) : _baseColor;
        }

        void OnDisable()
        {
            _pointers = 0;
            if (IsGas) DriveInput.GasPedal = false; else DriveInput.BrakePedal = false;
            transform.localScale = Vector3.one;
            if (Visual != null && _baseColor.a > 0f) Visual.color = _baseColor;
        }
    }
}
