using UnityEngine;

namespace RidgeRush
{
    /// <summary>
    /// Pip's head collider (part of the chassis rigidbody). Touching the ground ends the run.
    /// </summary>
    [RequireComponent(typeof(CircleCollider2D))]
    public class DriverHead : MonoBehaviour
    {
        public VehicleController Vehicle;
        public CircleCollider2D Collider { get; private set; }
        public SpriteRenderer Renderer;

        void Awake()
        {
            Collider = GetComponent<CircleCollider2D>();
        }

        void OnCollisionEnter2D(Collision2D c) { Check(c); }
        void OnCollisionStay2D(Collision2D c) { Check(c); }

        void Check(Collision2D c)
        {
            if (Vehicle == null || Vehicle.Crashed) return;
            // Only react if *this* collider is involved (messages can also arrive for sibling colliders).
            if (c.otherCollider != Collider && c.collider != Collider) return;
            var other = c.collider == Collider ? c.otherCollider : c.collider;
            if (other == null || other.isTrigger) return;
            if (other.GetComponent<TerrainChunk>() == null) return;
            Vector2 point = c.contactCount > 0 ? c.GetContact(0).point : (Vector2)transform.position;
            Vehicle.NotifyHeadHit(point);
        }
    }
}
