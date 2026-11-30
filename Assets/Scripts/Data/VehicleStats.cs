using System;
using UnityEngine;

namespace RidgeRush
{
    public enum VehicleShape { Jeep, DirtBike, MonsterTruck, Tractor, RaceKart, MoonRover }

    [Serializable]
    public class WheelSetup
    {
        [Tooltip("Wheel centre in chassis-local metres (rest position of the suspension).")]
        public Vector2 anchor = new Vector2(1f, -0.4f);
        public float radius = 0.45f;
        public float mass = 0.3f;
        [Tooltip("Driven wheels receive engine torque. All wheels brake.")]
        public bool driven = true;
        [Tooltip("Multiplier on the engine torque for this wheel.")]
        [Range(0f, 2f)] public float torqueShare = 1f;
    }

    /// <summary>
    /// All tunable physics for one vehicle. Lives in Assets/Resources/Vehicles so it can be
    /// edited in the Inspector; values are applied when a run starts.
    /// </summary>
    [CreateAssetMenu(menuName = "Ridge Rush/Vehicle Stats", fileName = "Vehicle_New")]
    public class VehicleStats : ScriptableObject
    {
        [Header("Identity")]
        public string id = "jeep";
        public string displayName = "Starter Jeep";
        [TextArea] public string description = "";
        public int unlockCost = 0;
        public int sortOrder = 0;
        public VehicleShape shape = VehicleShape.Jeep;

        [Header("Chassis")]
        [Tooltip("Collider outline in chassis-local metres. Also used to draw the body art.")]
        public Vector2[] bodyOutline = new Vector2[0];
        public float chassisMass = 1.6f;
        public Vector2 centerOfMass = new Vector2(0f, -0.25f);
        public float chassisAngularDamping = 0.3f;
        public Color bodyColor = Color.yellow;
        public Color accentColor = Color.cyan;
        public Color trimColor = new Color(0.2f, 0.2f, 0.2f);

        [Header("Wheels & Suspension (WheelJoint2D)")]
        public WheelSetup[] wheels = new WheelSetup[0];
        [Tooltip("Spring frequency in Hz. Higher = stiffer.")]
        public float suspensionFrequency = 4.5f;
        [Range(0f, 1f)] public float suspensionDamping = 0.55f;
        public float suspensionAngle = 90f;

        [Header("Engine")]
        [Tooltip("Max motor torque per driven wheel (x torqueShare).")]
        public float motorTorque = 5.5f;
        [Tooltip("Target wheel spin in degrees per second at full throttle.")]
        public float maxWheelSpeed = 1300f;
        [Range(0.1f, 1f)] public float reverseSpeedFactor = 0.45f;
        public float brakeTorque = 9f;
        [Tooltip("Torque applied to the chassis by the pedals while airborne (tilt control).")]
        public float airControlTorque = 3.5f;
        [Tooltip("Smaller lean torque applied while on the ground.")]
        public float groundTiltTorque = 1f;

        [Header("Tires")]
        public float tireGrip = 0.95f;
        [Range(0f, 1f)] public float tireBounce = 0f;

        [Header("Fuel")]
        public float fuelCapacity = 28f;
        [Tooltip("Litres per second just by running.")]
        public float fuelBurnIdle = 0.2f;
        [Tooltip("Extra litres per second at full throttle.")]
        public float fuelBurnThrottle = 0.8f;

        [Header("Driver placement")]
        public Vector2 seatPosition = new Vector2(-0.3f, 0.15f);
        public Vector2 headPosition = new Vector2(-0.25f, 0.95f);
        public Vector2 handPosition = new Vector2(0.3f, 0.45f);
        public float headRadius = 0.27f;
        [Tooltip("Draw the driver in front of the body (bikes).")]
        public bool driverInFront = false;

        [Header("Upgrades (bonus per level, 10 levels)")]
        public float engineTorquePerLevel = 0.10f;
        public float engineSpeedPerLevel = 0.04f;
        public float suspensionFrequencyPerLevel = 0.03f;
        public float suspensionDampingPerLevel = 0.025f;
        public float tireGripPerLevel = 0.05f;
        public float fuelCapacityPerLevel = 0.12f;
        public int upgradeBaseCost = 150;
        public float upgradeCostGrowth = 1.45f;

        [Header("Audio")]
        [Tooltip("Base frequency of the procedural engine loop (Hz).")]
        public float engineBaseFrequency = 42f;
        public float enginePitchMin = 0.6f;
        public float enginePitchMax = 1.9f;
        [Tooltip("Optional recorded engine loop (royalty-free). Replaces the procedural one.")]
        public AudioClip engineLoopOverride;

        [Header("Optional art overrides")]
        public Sprite bodySpriteOverride;
        public Sprite wheelSpriteOverride;

        /// <summary>Lowest point of any wheel, relative to the chassis origin (negative).</summary>
        public float LowestWheelPoint
        {
            get
            {
                float min = 0f;
                foreach (var w in wheels) min = Mathf.Min(min, w.anchor.y - w.radius);
                return min;
            }
        }

        /// <summary>Approximate top speed in m/s from the largest driven wheel.</summary>
        public float ApproxTopSpeed(float wheelSpeedDeg)
        {
            float r = 0.4f;
            foreach (var w in wheels) if (w.driven) r = Mathf.Max(r, w.radius);
            return wheelSpeedDeg * Mathf.Deg2Rad * r;
        }
    }
}
