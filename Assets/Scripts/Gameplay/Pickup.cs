using System;
using UnityEngine;

namespace RidgeRush
{
    public enum PickupKind { Coin, Fuel }

    /// <summary>A pooled coin or fuel can. Trigger collider; collected by any vehicle part.</summary>
    [RequireComponent(typeof(SpriteRenderer), typeof(CircleCollider2D))]
    public class Pickup : MonoBehaviour
    {
        public PickupKind Kind { get; private set; }
        public int Value { get; private set; }
        public float X { get { return _basePos.x; } }

        public Action<Pickup, VehicleController> Collected;

        SpriteRenderer _sr;
        CircleCollider2D _col;
        Vector3 _basePos;
        float _phase;
        bool _taken;

        public void Init()
        {
            _sr = GetComponent<SpriteRenderer>();
            _sr.sortingOrder = 6;
            _col = GetComponent<CircleCollider2D>();
            _col.isTrigger = true;
        }

        public void Setup(PickupKind kind, int value, Sprite sprite, Vector3 position, float phase)
        {
            Kind = kind;
            Value = value;
            _sr.sprite = sprite;
            _col.radius = kind == PickupKind.Fuel ? 0.5f : 0.36f;
            _basePos = position;
            transform.position = position;
            transform.localScale = Vector3.one;
            _phase = phase;
            _taken = false;
            _col.enabled = true;
        }

        void Update()
        {
            float t = Time.time + _phase;
            if (Kind == PickupKind.Coin)
            {
                float spin = Mathf.Abs(Mathf.Cos(t * 2.6f));
                transform.localScale = new Vector3(Mathf.Max(0.2f, spin), 1f, 1f);
                transform.position = _basePos + new Vector3(0f, Mathf.Sin(t * 3f) * 0.05f, 0f);
            }
            else
            {
                transform.position = _basePos + new Vector3(0f, Mathf.Sin(t * 2.2f) * 0.12f, 0f);
                transform.rotation = Quaternion.Euler(0f, 0f, Mathf.Sin(t * 1.7f) * 8f);
            }
        }

        void OnTriggerEnter2D(Collider2D other)
        {
            if (_taken) return;
            var rb = other.attachedRigidbody;
            if (rb == null) return;
            var part = rb.GetComponent<VehiclePart>();
            if (part == null || part.Vehicle == null) return;
            _taken = true;
            _col.enabled = false;
            if (Collected != null) Collected(this, part.Vehicle);
        }
    }
}
