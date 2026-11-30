using System.Collections.Generic;
using UnityEngine;

namespace RidgeRush
{
    /// <summary>
    /// The shipped tuning values. The editor setup script writes these to .asset files
    /// (Assets/Resources/Vehicles, Assets/Resources/Stages) on first open; after that the
    /// assets are the source of truth. At runtime these are only used as a fallback if
    /// the assets are missing.
    /// </summary>
    public static class DefaultContent
    {
        static Vector2 V(float x, float y) { return new Vector2(x, y); }
        static Color C(string hex) { return Compat.Hex(hex); }

        static WheelSetup W(float x, float y, float r, float mass, bool driven, float share = 1f)
        {
            return new WheelSetup { anchor = V(x, y), radius = r, mass = mass, driven = driven, torqueShare = share };
        }

        public static List<VehicleStats> CreateVehicles()
        {
            var list = new List<VehicleStats>();

            var jeep = ScriptableObject.CreateInstance<VehicleStats>();
            jeep.name = "Vehicle_Jeep";
            jeep.id = "jeep"; jeep.displayName = "Starter Jeep"; jeep.sortOrder = 0; jeep.unlockCost = 0;
            jeep.description = "Dependable, balanced and forgiving. A great first ride.";
            jeep.shape = VehicleShape.Jeep;
            jeep.bodyOutline = new[] { V(-1.45f, -0.3f), V(1.45f, -0.3f), V(1.52f, 0.02f), V(1.3f, 0.2f), V(0.5f, 0.26f), V(-1.45f, 0.32f) };
            jeep.chassisMass = 1.6f; jeep.centerOfMass = V(0f, -0.25f);
            jeep.bodyColor = C("#F2B33D"); jeep.accentColor = C("#2F6F8F"); jeep.trimColor = C("#3B3B3B");
            jeep.wheels = new[] { W(-0.95f, -0.42f, 0.45f, 0.3f, true), W(1.0f, -0.42f, 0.45f, 0.3f, true) };
            jeep.suspensionFrequency = 4.5f; jeep.suspensionDamping = 0.55f;
            jeep.motorTorque = 5.5f; jeep.maxWheelSpeed = 1300f; jeep.brakeTorque = 9f;
            jeep.airControlTorque = 3.5f; jeep.groundTiltTorque = 1f; jeep.tireGrip = 0.95f;
            jeep.fuelCapacity = 28f; jeep.fuelBurnIdle = 0.2f; jeep.fuelBurnThrottle = 0.8f;
            jeep.seatPosition = V(-0.3f, 0.15f); jeep.headPosition = V(-0.25f, 0.95f); jeep.handPosition = V(0.3f, 0.45f); jeep.headRadius = 0.27f;
            jeep.upgradeBaseCost = 150; jeep.engineBaseFrequency = 42f;
            list.Add(jeep);

            var bike = ScriptableObject.CreateInstance<VehicleStats>();
            bike.name = "Vehicle_DirtBike";
            bike.id = "dirtbike"; bike.displayName = "Dirt Bike"; bike.sortOrder = 1; bike.unlockCost = 2500;
            bike.description = "Light and twitchy. Flips easily, lands tricks even more easily.";
            bike.shape = VehicleShape.DirtBike;
            bike.bodyOutline = new[] { V(-0.65f, -0.2f), V(0.7f, -0.15f), V(0.55f, 0.3f), V(-0.1f, 0.35f), V(-0.6f, 0.2f) };
            bike.chassisMass = 0.6f; bike.centerOfMass = V(0f, 0f); bike.chassisAngularDamping = 0.4f;
            bike.bodyColor = C("#D9433B"); bike.accentColor = C("#FFFFFF"); bike.trimColor = C("#2A2A2A");
            bike.wheels = new[] { W(-0.75f, -0.4f, 0.42f, 0.2f, true), W(0.8f, -0.4f, 0.42f, 0.2f, false) };
            bike.suspensionFrequency = 5f; bike.suspensionDamping = 0.5f;
            bike.motorTorque = 6.5f; bike.maxWheelSpeed = 1500f; bike.brakeTorque = 6f;
            bike.airControlTorque = 1.6f; bike.groundTiltTorque = 1.1f; bike.tireGrip = 1f;
            bike.fuelCapacity = 18f; bike.fuelBurnIdle = 0.12f; bike.fuelBurnThrottle = 0.5f;
            bike.seatPosition = V(-0.15f, 0.25f); bike.headPosition = V(0.05f, 1.1f); bike.handPosition = V(0.55f, 0.65f); bike.headRadius = 0.25f;
            bike.driverInFront = true; bike.upgradeBaseCost = 200; bike.engineBaseFrequency = 58f;
            bike.enginePitchMin = 0.7f; bike.enginePitchMax = 2.3f;
            list.Add(bike);

            var tractor = ScriptableObject.CreateInstance<VehicleStats>();
            tractor.name = "Vehicle_Tractor";
            tractor.id = "tractor"; tractor.displayName = "Tractor"; tractor.sortOrder = 2; tractor.unlockCost = 6000;
            tractor.description = "Slow but unstoppable. Huge torque, sips fuel, laughs at hills.";
            tractor.shape = VehicleShape.Tractor;
            tractor.bodyOutline = new[] { V(-1.0f, -0.25f), V(1.2f, -0.25f), V(1.3f, 0.15f), V(0.2f, 0.3f), V(-1.0f, 0.3f) };
            tractor.chassisMass = 2.4f; tractor.centerOfMass = V(-0.2f, -0.2f);
            tractor.bodyColor = C("#3FA34D"); tractor.accentColor = C("#F5D547"); tractor.trimColor = C("#2B2B2B");
            tractor.wheels = new[] { W(-0.75f, -0.25f, 0.85f, 0.6f, true, 1.3f), W(1.0f, -0.65f, 0.45f, 0.25f, true, 0.5f) };
            tractor.suspensionFrequency = 4f; tractor.suspensionDamping = 0.7f;
            tractor.motorTorque = 14f; tractor.maxWheelSpeed = 650f; tractor.brakeTorque = 16f;
            tractor.airControlTorque = 5f; tractor.groundTiltTorque = 1.2f; tractor.tireGrip = 1.2f;
            tractor.fuelCapacity = 40f; tractor.fuelBurnIdle = 0.15f; tractor.fuelBurnThrottle = 0.7f;
            tractor.seatPosition = V(-0.6f, 0.3f); tractor.headPosition = V(-0.55f, 1.1f); tractor.handPosition = V(-0.05f, 0.6f); tractor.headRadius = 0.27f;
            tractor.upgradeBaseCost = 300; tractor.engineBaseFrequency = 30f;
            tractor.enginePitchMin = 0.55f; tractor.enginePitchMax = 1.5f;
            list.Add(tractor);

            var kart = ScriptableObject.CreateInstance<VehicleStats>();
            kart.name = "Vehicle_RaceKart";
            kart.id = "racekart"; kart.displayName = "Race Kart"; kart.sortOrder = 3; kart.unlockCost = 15000;
            kart.description = "Low, stiff and very fast. Thirsty, and hates big bumps.";
            kart.shape = VehicleShape.RaceKart;
            kart.bodyOutline = new[] { V(-1.0f, -0.12f), V(1.1f, -0.12f), V(1.2f, 0.05f), V(0.4f, 0.12f), V(-1.0f, 0.15f) };
            kart.chassisMass = 1.0f; kart.centerOfMass = V(0f, -0.1f);
            kart.bodyColor = C("#2F80ED"); kart.accentColor = C("#FF5A5F"); kart.trimColor = C("#1F1F1F");
            kart.wheels = new[] { W(-0.75f, -0.18f, 0.28f, 0.15f, true), W(0.8f, -0.18f, 0.28f, 0.15f, true) };
            kart.suspensionFrequency = 7f; kart.suspensionDamping = 0.7f;
            kart.motorTorque = 3.5f; kart.maxWheelSpeed = 3000f; kart.brakeTorque = 5f;
            kart.airControlTorque = 2f; kart.groundTiltTorque = 0.6f; kart.tireGrip = 1.1f;
            kart.fuelCapacity = 20f; kart.fuelBurnIdle = 0.2f; kart.fuelBurnThrottle = 1f;
            kart.seatPosition = V(-0.3f, 0.05f); kart.headPosition = V(-0.25f, 0.68f); kart.handPosition = V(0.25f, 0.25f); kart.headRadius = 0.24f;
            kart.upgradeBaseCost = 450; kart.engineBaseFrequency = 64f;
            kart.enginePitchMin = 0.75f; kart.enginePitchMax = 2.4f;
            list.Add(kart);

            var monster = ScriptableObject.CreateInstance<VehicleStats>();
            monster.name = "Vehicle_MonsterTruck";
            monster.id = "monster"; monster.displayName = "Monster Truck"; monster.sortOrder = 4; monster.unlockCost = 30000;
            monster.description = "Giant bouncy wheels roll over anything. Heavy on fuel.";
            monster.shape = VehicleShape.MonsterTruck;
            monster.bodyOutline = new[] { V(-1.5f, -0.2f), V(1.55f, -0.2f), V(1.6f, 0.25f), V(1.0f, 0.35f), V(-1.5f, 0.4f) };
            monster.chassisMass = 2.6f; monster.centerOfMass = V(0f, -0.15f);
            monster.bodyColor = C("#7B4FD1"); monster.accentColor = C("#8EE04F"); monster.trimColor = C("#222222");
            monster.wheels = new[] { W(-1.05f, -0.55f, 0.8f, 0.55f, true), W(1.1f, -0.55f, 0.8f, 0.55f, true) };
            monster.suspensionFrequency = 3.2f; monster.suspensionDamping = 0.45f;
            monster.motorTorque = 16f; monster.maxWheelSpeed = 1000f; monster.brakeTorque = 18f;
            monster.airControlTorque = 9f; monster.groundTiltTorque = 2f; monster.tireGrip = 1.05f;
            monster.fuelCapacity = 36f; monster.fuelBurnIdle = 0.3f; monster.fuelBurnThrottle = 1.2f;
            monster.seatPosition = V(-0.3f, 0.35f); monster.headPosition = V(-0.25f, 1.2f); monster.handPosition = V(0.3f, 0.65f); monster.headRadius = 0.28f;
            monster.upgradeBaseCost = 600; monster.engineBaseFrequency = 34f;
            monster.enginePitchMin = 0.55f; monster.enginePitchMax = 1.6f;
            list.Add(monster);

            var rover = ScriptableObject.CreateInstance<VehicleStats>();
            rover.name = "Vehicle_MoonRover";
            rover.id = "rover"; rover.displayName = "Moon Rover"; rover.sortOrder = 5; rover.unlockCost = 60000;
            rover.description = "Six-wheel drive, cloud-soft suspension and a tiny fuel appetite.";
            rover.shape = VehicleShape.MoonRover;
            rover.bodyOutline = new[] { V(-1.3f, -0.15f), V(1.3f, -0.15f), V(1.35f, 0.15f), V(-1.3f, 0.2f) };
            rover.chassisMass = 1.2f; rover.centerOfMass = V(0f, -0.1f);
            rover.bodyColor = C("#E9EEF2"); rover.accentColor = C("#F28C28"); rover.trimColor = C("#5A6772");
            rover.wheels = new[] { W(-1.05f, -0.45f, 0.38f, 0.2f, true, 0.8f), W(0f, -0.45f, 0.38f, 0.2f, true, 0.8f), W(1.05f, -0.45f, 0.38f, 0.2f, true, 0.8f) };
            rover.suspensionFrequency = 2.6f; rover.suspensionDamping = 0.5f;
            rover.motorTorque = 3f; rover.maxWheelSpeed = 1300f; rover.brakeTorque = 6f;
            rover.airControlTorque = 2.5f; rover.groundTiltTorque = 0.8f; rover.tireGrip = 1f;
            rover.fuelCapacity = 32f; rover.fuelBurnIdle = 0.1f; rover.fuelBurnThrottle = 0.5f;
            rover.seatPosition = V(0f, 0.15f); rover.headPosition = V(0.05f, 0.95f); rover.handPosition = V(0.5f, 0.45f); rover.headRadius = 0.3f;
            rover.upgradeBaseCost = 800; rover.engineBaseFrequency = 48f;
            list.Add(rover);

            return list;
        }

        public static List<StageDefinition> CreateStages()
        {
            var list = new List<StageDefinition>();

            var meadow = ScriptableObject.CreateInstance<StageDefinition>();
            meadow.name = "Stage_Meadow";
            meadow.id = "meadow"; meadow.displayName = "Clover Meadow"; meadow.sortOrder = 0; meadow.unlockCost = 0;
            meadow.description = "Gentle green hills. Perfect for learning the pedals.";
            meadow.octaves = new[] { new NoiseOctave(60, 4f), new NoiseOctave(22, 1.5f), new NoiseOctave(8, 0.25f) };
            meadow.difficultyPerKm = 0.45f; meadow.maxDifficulty = 2.6f;
            meadow.groundFriction = 1f; meadow.gravityScale = 1f;
            meadow.skyTop = C("#6EC6FF"); meadow.skyBottom = C("#CFF1FF"); meadow.skyBody = SkyBody.Sun;
            meadow.groundSurface = C("#6CC24A"); meadow.groundEdge = C("#3E8E2F"); meadow.groundFill = C("#8B5A3C"); meadow.groundDeep = C("#5E3B26");
            meadow.farHills = C("#A5DDB0"); meadow.nearHills = C("#7CC583");
            meadow.particles = ParticleStyle.Dust; meadow.particleColor = C("#B9895B");
            meadow.decorations = DecorationKind.Trees; meadow.decorationColor = C("#4FA845"); meadow.decorationDensity = 0.25f;
            meadow.fuelSpacingStart = 190f; meadow.fuelSpacingPerKm = 100f; meadow.fuelSpacingMax = 600f;
            meadow.musicRoot = 60; meadow.musicScale = MusicScale.MajorPentatonic; meadow.musicTempo = 88f; meadow.musicTimbre = MusicTimbre.Soft;
            list.Add(meadow);

            var desert = ScriptableObject.CreateInstance<StageDefinition>();
            desert.name = "Stage_Desert";
            desert.id = "desert"; desert.displayName = "Amber Dunes"; desert.sortOrder = 1; desert.unlockCost = 1500;
            desert.description = "Long rolling dunes and loose sand. Mind your grip.";
            desert.octaves = new[] { new NoiseOctave(75, 5.5f), new NoiseOctave(28, 1.8f), new NoiseOctave(11, 0.3f, NoiseKind.Ridged) };
            desert.difficultyPerKm = 0.4f; desert.maxDifficulty = 2.4f;
            desert.groundFriction = 0.55f; desert.gravityScale = 1f;
            desert.skyTop = C("#FFB35C"); desert.skyBottom = C("#FFE7B0"); desert.skyBody = SkyBody.Sun;
            desert.groundSurface = C("#F2C46D"); desert.groundEdge = C("#D9A24E"); desert.groundFill = C("#E0A458"); desert.groundDeep = C("#B5763A");
            desert.farHills = C("#F7D69A"); desert.nearHills = C("#EDBF77");
            desert.particles = ParticleStyle.Sand; desert.particleColor = C("#E8C07D");
            desert.decorations = DecorationKind.Cacti; desert.decorationColor = C("#5E9E4A"); desert.decorationDensity = 0.12f;
            desert.fuelSpacingStart = 200f; desert.fuelSpacingPerKm = 105f; desert.fuelSpacingMax = 620f;
            desert.musicRoot = 62; desert.musicScale = MusicScale.MinorPentatonic; desert.musicTempo = 76f; desert.musicTimbre = MusicTimbre.Pluck;
            list.Add(desert);

            var snow = ScriptableObject.CreateInstance<StageDefinition>();
            snow.name = "Stage_SnowPeak";
            snow.id = "snowpeak"; snow.displayName = "Frostcap Peak"; snow.sortOrder = 2; snow.unlockCost = 5000;
            snow.description = "An icy climb toward the summit. Feather the gas.";
            snow.octaves = new[] { new NoiseOctave(50, 3.5f), new NoiseOctave(18, 1.4f, NoiseKind.Ridged), new NoiseOctave(6, 0.2f) };
            snow.difficultyPerKm = 0.35f; snow.maxDifficulty = 2f; snow.uphillBias = 0.035f;
            snow.groundFriction = 0.3f; snow.gravityScale = 1f;
            snow.skyTop = C("#8FB8E8"); snow.skyBottom = C("#EAF5FF"); snow.skyBody = SkyBody.PaleSun;
            snow.groundSurface = C("#FFFFFF"); snow.groundEdge = C("#BFD8EE"); snow.groundFill = C("#8AA6C1"); snow.groundDeep = C("#5D7A96");
            snow.farHills = C("#D8E8F6"); snow.nearHills = C("#BCD5EC");
            snow.particles = ParticleStyle.Snow; snow.particleColor = C("#FFFFFF");
            snow.decorations = DecorationKind.Pines; snow.decorationColor = C("#2E6B4F"); snow.decorationDensity = 0.2f;
            snow.fuelSpacingStart = 180f; snow.fuelSpacingPerKm = 90f; snow.fuelSpacingMax = 560f;
            snow.musicRoot = 64; snow.musicScale = MusicScale.Major; snow.musicTempo = 70f; snow.musicTimbre = MusicTimbre.Bell;
            list.Add(snow);

            var canyon = ScriptableObject.CreateInstance<StageDefinition>();
            canyon.name = "Stage_Canyon";
            canyon.id = "canyon"; canyon.displayName = "Redrock Canyon"; canyon.sortOrder = 3; canyon.unlockCost = 12000;
            canyon.description = "Mesas that end in sudden drops. Land it or lose it.";
            canyon.octaves = new[] { new NoiseOctave(45, 4f), new NoiseOctave(16, 1.6f, NoiseKind.Ridged), new NoiseOctave(6, 0.3f) };
            canyon.difficultyPerKm = 0.35f; canyon.maxDifficulty = 2f;
            canyon.feature = TerrainFeature.Cliffs; canyon.featureSpacing = 70f; canyon.featureChance = 0.55f;
            canyon.featureDepth = new Vector2(2.5f, 6f); canyon.featureWidth = 1.8f;
            canyon.groundFriction = 0.95f; canyon.gravityScale = 1f;
            canyon.skyTop = C("#F7A072"); canyon.skyBottom = C("#FFDCB8"); canyon.skyBody = SkyBody.Sun;
            canyon.groundSurface = C("#C8553D"); canyon.groundEdge = C("#8F3B2A"); canyon.groundFill = C("#D97E4A"); canyon.groundDeep = C("#A0522D");
            canyon.farHills = C("#EBAA82"); canyon.nearHills = C("#DB8E63");
            canyon.particles = ParticleStyle.Gravel; canyon.particleColor = C("#B5653F");
            canyon.decorations = DecorationKind.Rocks; canyon.decorationColor = C("#9C4A33"); canyon.decorationDensity = 0.15f;
            canyon.fuelSpacingStart = 190f; canyon.fuelSpacingPerKm = 95f; canyon.fuelSpacingMax = 580f;
            canyon.musicRoot = 57; canyon.musicScale = MusicScale.Dorian; canyon.musicTempo = 80f; canyon.musicTimbre = MusicTimbre.Pluck;
            list.Add(canyon);

            var moon = ScriptableObject.CreateInstance<StageDefinition>();
            moon.name = "Stage_MoonBase";
            moon.id = "moonbase"; moon.displayName = "Moon Base Selene"; moon.sortOrder = 4; moon.unlockCost = 25000;
            moon.description = "Low gravity, big craters, bigger jumps.";
            moon.octaves = new[] { new NoiseOctave(55, 4f), new NoiseOctave(20, 1.2f) };
            moon.difficultyPerKm = 0.3f; moon.maxDifficulty = 1.8f;
            moon.feature = TerrainFeature.Craters; moon.featureSpacing = 45f; moon.featureChance = 0.6f;
            moon.featureDepth = new Vector2(1.2f, 3f); moon.featureWidth = 6f;
            moon.groundFriction = 0.8f; moon.gravityScale = 0.3f;
            moon.skyTop = C("#0B1033"); moon.skyBottom = C("#2A2F5E"); moon.skyBody = SkyBody.Planet; moon.stars = true;
            moon.groundSurface = C("#C9CED6"); moon.groundEdge = C("#8D95A3"); moon.groundFill = C("#9AA1AD"); moon.groundDeep = C("#5F6673");
            moon.farHills = C("#3B4170"); moon.nearHills = C("#565D8A");
            moon.particles = ParticleStyle.MoonDust; moon.particleColor = C("#D8DCE3");
            moon.decorations = DecorationKind.Antennas; moon.decorationColor = C("#AEB6C4"); moon.decorationDensity = 0.06f;
            moon.fuelSpacingStart = 220f; moon.fuelSpacingPerKm = 100f; moon.fuelSpacingMax = 650f;
            moon.musicRoot = 53; moon.musicScale = MusicScale.Lydian; moon.musicTempo = 64f; moon.musicTimbre = MusicTimbre.Pad;
            list.Add(moon);

            return list;
        }

        public static List<OutfitDefinition> CreateOutfits()
        {
            return new List<OutfitDefinition>
            {
                new OutfitDefinition("classic", 0, HeadwearStyle.Helmet, "#F28C28", "#2D3A4A", "#2F6F8F", "#E5484D"),
                new OutfitDefinition("explorer", 1500, HeadwearStyle.ExplorerHat, "#C9A66B", "#7A5C35", "#6B8E4E", "#F2D16B"),
                new OutfitDefinition("frost", 3000, HeadwearStyle.Beanie, "#3D7DD8", "#FFFFFF", "#E9EEF2", "#3D7DD8"),
                new OutfitDefinition("racer", 6000, HeadwearStyle.Striped, "#E63946", "#FFFFFF", "#1F1F1F", "#FFFFFF"),
                new OutfitDefinition("astro", 12000, HeadwearStyle.Bubble, "#BFE7FF", "#F28C28", "#E9EEF2", "#F28C28"),
                new OutfitDefinition("golden", 40000, HeadwearStyle.Golden, "#F5C542", "#B8860B", "#7B4FD1", "#F5C542"),
            };
        }
    }
}
