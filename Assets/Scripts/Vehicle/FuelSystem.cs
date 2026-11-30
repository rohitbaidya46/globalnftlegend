using System;
using UnityEngine;

namespace RidgeRush
{
    /// <summary>Fuel tank: drains while the engine runs (more on throttle), refilled by fuel cans.</summary>
    public class FuelSystem : MonoBehaviour
    {
        public float Capacity { get; private set; }
        public float Current { get; private set; }
        public float Normalized { get { return Capacity <= 0f ? 0f : Current / Capacity; } }
        public bool HasFuel { get { return Current > 0f; } }
        /// <summary>When false (menus, run over) the tank does not drain.</summary>
        public bool Draining = true;
        public float TimeEmpty { get; private set; }

        public event Action OnEmpty;
        public event Action OnRefilled;

        float _idleBurn;
        float _throttleBurn;

        public void Configure(float capacity, float idleBurn, float throttleBurn)
        {
            Capacity = Mathf.Max(1f, capacity);
            Current = Capacity;
            _idleBurn = idleBurn;
            _throttleBurn = throttleBurn;
            TimeEmpty = 0f;
        }

        /// <summary>Call from FixedUpdate with throttle in [0,1].</summary>
        public void Burn(float throttle01, float dt)
        {
            if (!Draining) return;
            if (Current <= 0f)
            {
                TimeEmpty += dt;
                return;
            }
            Current -= (_idleBurn + _throttleBurn * Mathf.Clamp01(throttle01)) * dt;
            if (Current <= 0f)
            {
                Current = 0f;
                TimeEmpty = 0f;
                if (OnEmpty != null) OnEmpty();
            }
        }

        public void Refill()
        {
            Current = Capacity;
            TimeEmpty = 0f;
            if (OnRefilled != null) OnRefilled();
        }
    }
}
