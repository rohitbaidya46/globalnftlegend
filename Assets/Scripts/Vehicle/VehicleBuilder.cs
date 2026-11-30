using UnityEngine;

namespace RidgeRush
{
    /// <summary>
    /// Builds a playable vehicle from a <see cref="VehicleStats"/> asset: chassis rigidbody with a
    /// polygon collider and Pip's head, one rigidbody per wheel, joined by WheelJoint2D suspension.
    /// </summary>
    public static class VehicleBuilder
    {
        public const int OrderBody = 10;
        public const int OrderWheels = 14;

        public static VehicleController Build(VehicleStats v, OutfitDefinition outfit, StageDefinition stage, Vector2 spawnPos, Transform parent)
        {
            var eff = UpgradeManager.Compute(v);

            var rig = new GameObject("Vehicle_" + v.id).transform;
            rig.SetParent(parent, false);

            // ---------------- chassis
            var chassisGo = new GameObject("Chassis");
            chassisGo.transform.SetParent(rig, false);
            chassisGo.transform.position = spawnPos;

            var body = chassisGo.AddComponent<Rigidbody2D>();
            body.useAutoMass = false;
            body.mass = v.chassisMass;
            body.SetAngularDamping(v.chassisAngularDamping);
            body.SetLinearDamping(0.02f);
            body.interpolation = RigidbodyInterpolation2D.Interpolate;
            body.collisionDetectionMode = CollisionDetectionMode2D.Continuous;

            var chassisMat = new PhysicsMaterial2D("Chassis") { friction = 0.4f, bounciness = 0.05f };
            var poly = chassisGo.AddComponent<PolygonCollider2D>();
            poly.points = v.bodyOutline;
            poly.sharedMaterial = chassisMat;

            var controller = chassisGo.AddComponent<VehicleController>();
            var part = chassisGo.AddComponent<VehiclePart>();
            part.Vehicle = controller;
            var fuel = chassisGo.AddComponent<FuelSystem>();
            fuel.Configure(eff.fuelCapacity, eff.fuelBurnIdle, eff.fuelBurnThrottle);
            var tricks = chassisGo.AddComponent<AirTrickTracker>();

            // body art
            var bodyArt = new GameObject("BodyArt");
            bodyArt.transform.SetParent(chassisGo.transform, false);
            var bodySr = bodyArt.AddComponent<SpriteRenderer>();
            bodySr.sprite = VehicleArt.Body(v);
            bodySr.sortingOrder = OrderBody;

            // driver torso
            var torso = new GameObject("Driver");
            torso.transform.SetParent(chassisGo.transform, false);
            var torsoSr = torso.AddComponent<SpriteRenderer>();
            torsoSr.sprite = VehicleArt.Torso(v, outfit);
            torsoSr.sortingOrder = v.driverInFront ? OrderBody + 2 : OrderBody - 2;

            // head (collider is part of the chassis body)
            var headGo = new GameObject("Head");
            headGo.transform.SetParent(chassisGo.transform, false);
            headGo.transform.localPosition = v.headPosition;
            var headCol = headGo.AddComponent<CircleCollider2D>();
            headCol.radius = v.headRadius * 0.95f;
            headCol.sharedMaterial = chassisMat;
            var head = headGo.AddComponent<DriverHead>();
            head.Vehicle = controller;
            var headSr = headGo.AddComponent<SpriteRenderer>();
            headSr.sprite = VehicleArt.Head(outfit, v.headRadius, false);
            headSr.sortingOrder = v.driverInFront ? OrderBody + 3 : OrderBody + 1;
            head.Renderer = headSr;

            // centre of mass must be set after all colliders exist
            body.centerOfMass = v.centerOfMass;

            // ---------------- wheels
            int n = v.wheels.Length;
            var wheels = new Rigidbody2D[n];
            var wheelCols = new CircleCollider2D[n];
            var joints = new WheelJoint2D[n];
            var tireMat = new PhysicsMaterial2D("Tire") { friction = eff.tireGrip, bounciness = v.tireBounce };

            for (int i = 0; i < n; i++)
            {
                var w = v.wheels[i];
                var wGo = new GameObject("Wheel_" + i);
                wGo.transform.SetParent(rig, false);
                wGo.transform.position = spawnPos + w.anchor;

                var wrb = wGo.AddComponent<Rigidbody2D>();
                wrb.useAutoMass = false;
                wrb.mass = w.mass;
                wrb.SetAngularDamping(0.05f);
                wrb.interpolation = RigidbodyInterpolation2D.Interpolate;
                wrb.collisionDetectionMode = CollisionDetectionMode2D.Continuous;

                var wc = wGo.AddComponent<CircleCollider2D>();
                wc.radius = w.radius;
                wc.sharedMaterial = tireMat;
                wGo.AddComponent<VehiclePart>().Vehicle = controller;

                var wsr = wGo.AddComponent<SpriteRenderer>();
                wsr.sprite = VehicleArt.Wheel(v, w.radius);
                wsr.sortingOrder = OrderWheels;

                var joint = chassisGo.AddComponent<WheelJoint2D>();
                joint.autoConfigureConnectedAnchor = false;
                joint.enableCollision = false;
                joint.anchor = w.anchor;
                joint.connectedBody = wrb;
                joint.connectedAnchor = Vector2.zero;
                var susp = joint.suspension;
                susp.frequency = eff.suspensionFrequency;
                susp.dampingRatio = eff.suspensionDamping;
                susp.angle = v.suspensionAngle;
                joint.suspension = susp;
                joint.useMotor = false;

                wheels[i] = wrb;
                wheelCols[i] = wc;
                joints[i] = joint;
            }

            // wheels never collide with each other or the chassis
            for (int i = 0; i < n; i++)
            {
                Physics2D.IgnoreCollision(wheelCols[i], poly);
                Physics2D.IgnoreCollision(wheelCols[i], headCol);
                for (int j = i + 1; j < n; j++) Physics2D.IgnoreCollision(wheelCols[i], wheelCols[j]);
            }

            controller.Stats = v;
            controller.Eff = eff;
            controller.Body = body;
            controller.Wheels = wheels;
            controller.WheelColliders = wheelCols;
            controller.Joints = joints;
            controller.Fuel = fuel;
            controller.Tricks = tricks;
            controller.Head = head;
            controller.HeadNormal = headSr.sprite;
            controller.HeadDizzy = VehicleArt.Head(outfit, v.headRadius, true);
            controller.Rig = rig;
            controller.DustStyle = stage != null ? stage.particles : ParticleStyle.Dust;
            controller.DustColor = stage != null ? stage.particleColor : new Color(0.7f, 0.55f, 0.4f);
            controller.OnBuilt();
            return controller;
        }

        /// <summary>Spawn position so the wheels rest just above the ground at x.</summary>
        public static Vector2 SpawnPosition(VehicleStats v, TerrainGenerator terrain, float x)
        {
            return new Vector2(x, terrain.HeightAt(x) - v.LowestWheelPoint + 0.25f);
        }
    }
}
