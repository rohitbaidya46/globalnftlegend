using System;
using UnityEngine;

namespace RidgeRush
{
    /// <summary>
    /// Drives a chassis + wheels rig built by <see cref="VehicleBuilder"/>.
    /// Gas spins driven wheels through each WheelJoint2D motor (whose reaction torque
    /// tilts the chassis back, like a real car); brake holds the wheels and then reverses.
    /// In the air the pedals rotate the chassis directly.
    /// </summary>
    [RequireComponent(typeof(Rigidbody2D))]
    public class VehicleController : MonoBehaviour
    {
        // ---- set up by VehicleBuilder
        [NonSerialized] public VehicleStats Stats;
        [NonSerialized] public EffectiveStats Eff;
        [NonSerialized] public Rigidbody2D Body;
        [NonSerialized] public Rigidbody2D[] Wheels;
        [NonSerialized] public CircleCollider2D[] WheelColliders;
        [NonSerialized] public WheelJoint2D[] Joints;
        [NonSerialized] public FuelSystem Fuel;
        [NonSerialized] public AirTrickTracker Tricks;
        [NonSerialized] public DriverHead Head;
        [NonSerialized] public Sprite HeadNormal, HeadDizzy;
        [NonSerialized] public Transform Rig;
        [NonSerialized] public ParticleStyle DustStyle;
        [NonSerialized] public Color DustColor;

        /// <summary>Unity's WheelJoint2D motor spins the connected wheel clockwise (forward) for negative speeds.</summary>
        const float MotorSign = -1f;

        public bool InputEnabled = true;
        public bool Crashed { get; private set; }
        public bool EngineRunning { get { return Fuel != null && Fuel.HasFuel && !Crashed; } }
        public int GroundedWheels { get; private set; }
        public bool Grounded { get { return GroundedWheels > 0; } }
        public float Throttle { get; private set; }
        public float Rpm01 { get; private set; }
        public float Speed { get { return Body.GetVelocity().magnitude; } }
        public float ForwardSpeed { get { return Vector2.Dot(Body.GetVelocity(), (Vector2)transform.right); } }
        public float Tilt { get { return Mathf.Abs(Mathf.DeltaAngle(0f, Body.rotation)); } }
        public float X { get { return Body.position.x; } }

        public event Action<Vector2> OnHeadHit;
        /// <summary>Landing after air time; argument = impact speed (m/s).</summary>
        public event Action<float> OnLanded;
        public event Action<Vector2, float> OnScrape;

        readonly ContactPoint2D[] _contacts = new ContactPoint2D[4];
        ContactFilter2D _filter;
        float[] _dustAccum;
        float _airTime;
        float _lastAirVy;
        float _scrapeCooldown;

        void Awake()
        {
            _filter = new ContactFilter2D();
            _filter.useTriggers = false;
        }

        public void OnBuilt()
        {
            _dustAccum = new float[Wheels.Length];
            Crashed = false;
            if (Tricks != null) Tricks.ResetState(Body.rotation);
        }

        void FixedUpdate()
        {
            if (Body == null || Wheels == null) return;
            float dt = Time.fixedDeltaTime;

            // ---------------- grounded check
            int grounded = 0;
            for (int i = 0; i < WheelColliders.Length; i++)
                if (WheelColliders[i].GetContacts(_filter, _contacts) > 0) grounded++;
            bool wasGrounded = GroundedWheels > 0;
            GroundedWheels = grounded;

            if (grounded == 0)
            {
                _airTime += dt;
                _lastAirVy = Body.GetVelocity().y;
            }
            else
            {
                if (!wasGrounded && _airTime > 0.35f && OnLanded != null) OnLanded(Mathf.Abs(_lastAirVy));
                _airTime = 0f;
            }

            // ---------------- input
            bool gas = InputEnabled && DriveInput.Gas;
            bool brake = InputEnabled && DriveInput.Brake;
            bool running = EngineRunning;
            if (!running) gas = false;
            Throttle = gas && !brake ? 1f : (brake && !gas && ForwardSpeed < 0.5f && running ? -1f : 0f);

            float fwd = ForwardSpeed;
            for (int i = 0; i < Joints.Length; i++)
            {
                var joint = Joints[i];
                var setup = Stats.wheels[i];
                var motor = joint.motor;
                bool use = false;

                if (gas && !brake && setup.driven)
                {
                    motor.motorSpeed = MotorSign * Eff.maxWheelSpeed;
                    motor.maxMotorTorque = Eff.motorTorque * setup.torqueShare;
                    use = true;
                }
                else if (brake && !gas)
                {
                    if (fwd > 0.6f || !running || !setup.driven)
                    {
                        motor.motorSpeed = 0f; // hold the wheel = brake
                        motor.maxMotorTorque = Eff.brakeTorque * (setup.driven ? setup.torqueShare : 0.6f);
                        use = true;
                    }
                    else
                    {
                        motor.motorSpeed = -MotorSign * Eff.maxWheelSpeed * Stats.reverseSpeedFactor;
                        motor.maxMotorTorque = Eff.motorTorque * setup.torqueShare * 0.8f;
                        use = true;
                    }
                }
                else if (gas && brake)
                {
                    motor.motorSpeed = 0f;
                    motor.maxMotorTorque = Eff.brakeTorque;
                    use = true;
                }

                joint.useMotor = use;
                if (use) joint.motor = motor;
            }

            // ---------------- tilt control
            float tiltInput = (gas ? 1f : 0f) - (brake ? 1f : 0f);
            if (InputEnabled && !Crashed && Mathf.Abs(tiltInput) > 0f)
            {
                // Pedals rotate the chassis: gas = lean back (counter-clockwise), brake = lean forward.
                // Air control works even on an empty tank so the player can still save a landing.
                float torque = grounded == 0 ? Eff.airControlTorque : Eff.groundTiltTorque;
                Body.AddTorque(tiltInput * torque);
            }

            // ---------------- rpm (audio) and fuel
            float spin = 0f; int driven = 0;
            for (int i = 0; i < Wheels.Length; i++)
            {
                if (!Stats.wheels[i].driven) continue;
                spin += Mathf.Abs(Wheels[i].angularVelocity - Body.angularVelocity);
                driven++;
            }
            float target = driven > 0 ? Mathf.Clamp01(spin / driven / Mathf.Max(1f, Eff.maxWheelSpeed)) : 0f;
            if (gas) target = Mathf.Max(target, 0.35f);
            if (!running) target = 0f;
            Rpm01 = Mathf.MoveTowards(Rpm01, target, dt * (target > Rpm01 ? 2.5f : 1.6f));

            if (Fuel != null && !Crashed) Fuel.Burn(gas ? 1f : (Throttle < 0f ? 0.6f : 0f), dt);
            if (Tricks != null) Tricks.Step(grounded > 0, Body.rotation, dt, Crashed);

            EmitDust(dt);
            if (_scrapeCooldown > 0f) _scrapeCooldown -= dt;
        }

        void EmitDust(float dt)
        {
            if (Effects.Instance == null) return;
            for (int i = 0; i < Wheels.Length; i++)
            {
                if (WheelColliders[i].GetContacts(_filter, _contacts) == 0) continue;
                var w = Wheels[i];
                float r = Stats.wheels[i].radius;
                float surfaceSpeed = Mathf.Abs(w.angularVelocity * Mathf.Deg2Rad * r);
                float bodySpeed = w.GetVelocity().magnitude;
                float slip = Mathf.Abs(surfaceSpeed - bodySpeed);
                float rate = bodySpeed * 1.2f + slip * 4f; // particles per second
                if (rate < 2f) continue;
                _dustAccum[i] += rate * dt;
                while (_dustAccum[i] >= 1f)
                {
                    _dustAccum[i] -= 1f;
                    Vector2 point = _contacts[0].point;
                    Vector2 back = -(Vector2)transform.right * Mathf.Sign(w.angularVelocity * MotorSign + 0.0001f);
                    Vector2 vel = back * UnityEngine.Random.Range(0.5f, 2.5f) + Vector2.up * UnityEngine.Random.Range(0.6f, 2f);
                    Effects.Instance.Dust(point, vel, DustStyle, DustColor);
                }
            }
        }

        // ---------------- collisions on the chassis (scrapes, and a fallback head check)

        void OnCollisionEnter2D(Collision2D c) { HandleChassisCollision(c, true); }
        void OnCollisionStay2D(Collision2D c) { HandleChassisCollision(c, false); }

        void HandleChassisCollision(Collision2D c, bool enter)
        {
            if (Crashed) return;
            if (c.collider == null || c.collider.GetComponent<TerrainChunk>() == null) return;
            if (Head != null && c.otherCollider == Head.Collider)
            {
                NotifyHeadHit(c.contactCount > 0 ? c.GetContact(0).point : (Vector2)Head.transform.position);
                return;
            }
            float rel = c.relativeVelocity.magnitude;
            if (_scrapeCooldown <= 0f && rel > (enter ? 2.5f : 4f) && c.contactCount > 0)
            {
                _scrapeCooldown = 0.08f;
                if (OnScrape != null) OnScrape(c.GetContact(0).point, rel);
            }
        }

        public void NotifyHeadHit(Vector2 point)
        {
            if (Crashed) return;
            Crashed = true;
            InputEnabled = false;
            for (int i = 0; i < Joints.Length; i++) Joints[i].useMotor = false;
            if (Head != null && Head.Renderer != null && HeadDizzy != null) Head.Renderer.sprite = HeadDizzy;
            if (OnHeadHit != null) OnHeadHit(point);
        }

        /// <summary>Puts the vehicle upright on the ground at <paramref name="x"/> (used by "continue").</summary>
        public void ResetAt(float x, TerrainGenerator terrain)
        {
            float y = terrain.HeightAt(x) - Stats.LowestWheelPoint + 0.35f;
            Body.position = new Vector2(x, y);
            Body.rotation = 0f;
            Body.SetVelocity(Vector2.zero);
            Body.angularVelocity = 0f;
            transform.position = new Vector3(x, y, 0f);
            transform.rotation = Quaternion.identity;
            for (int i = 0; i < Wheels.Length; i++)
            {
                Vector2 p = new Vector2(x, y) + Stats.wheels[i].anchor;
                Wheels[i].position = p;
                Wheels[i].transform.position = p;
                Wheels[i].rotation = 0f;
                Wheels[i].SetVelocity(Vector2.zero);
                Wheels[i].angularVelocity = 0f;
            }
            Crashed = false;
            InputEnabled = true;
            if (Head != null && Head.Renderer != null && HeadNormal != null) Head.Renderer.sprite = HeadNormal;
            if (Tricks != null) Tricks.ResetState(0f);
            _airTime = 0f;
        }

        public void Freeze(bool frozen)
        {
            Body.simulated = !frozen;
            foreach (var w in Wheels) w.simulated = !frozen;
        }

        public void DestroyRig()
        {
            if (Rig != null) Destroy(Rig.gameObject);
        }
    }
}
