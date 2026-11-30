using System;
using System.Collections.Generic;

namespace RidgeRush
{
    public enum UpgradeType { Engine = 0, Suspension = 1, Tires = 2, FuelTank = 3 }

    [Serializable]
    public class VehicleUpgradeState
    {
        public string vehicleId;
        public int engine;
        public int suspension;
        public int tires;
        public int fuelTank;

        public int Get(UpgradeType t)
        {
            switch (t)
            {
                case UpgradeType.Engine: return engine;
                case UpgradeType.Suspension: return suspension;
                case UpgradeType.Tires: return tires;
                default: return fuelTank;
            }
        }

        public void Set(UpgradeType t, int value)
        {
            switch (t)
            {
                case UpgradeType.Engine: engine = value; break;
                case UpgradeType.Suspension: suspension = value; break;
                case UpgradeType.Tires: tires = value; break;
                default: fuelTank = value; break;
            }
        }
    }

    [Serializable]
    public class StageRecord
    {
        public string stageId;
        public float bestDistance;
    }

    [Serializable]
    public class SettingsData
    {
        public bool sound = true;
        public bool music = true;
        public bool vibration = true;
        /// <summary>-1 = follow the device language.</summary>
        public int language = -1;
    }

    /// <summary>
    /// Everything that persists between runs. Plain serialisable data (JsonUtility-friendly:
    /// lists instead of dictionaries) so it can be sent to a cloud save backend as-is.
    /// </summary>
    [Serializable]
    public class SaveData
    {
        public const int CurrentVersion = 1;

        public int version = CurrentVersion;
        public long lastModifiedUtcTicks;

        public int coins;
        public long totalCoinsEarned;

        public List<string> unlockedVehicles = new List<string> { "jeep" };
        public List<string> unlockedStages = new List<string> { "meadow" };
        public List<string> unlockedOutfits = new List<string> { "classic" };

        public string selectedVehicle = "jeep";
        public string selectedStage = "meadow";
        public string selectedOutfit = "classic";

        public List<VehicleUpgradeState> upgrades = new List<VehicleUpgradeState>();
        public List<StageRecord> records = new List<StageRecord>();
        public SettingsData settings = new SettingsData();

        public bool adsRemoved;

        public int totalRuns;
        public float totalDistance;
        public int totalFlips;

        /// <summary>Repairs nulls left by older/corrupt JSON.</summary>
        public void Validate()
        {
            if (unlockedVehicles == null) unlockedVehicles = new List<string>();
            if (unlockedStages == null) unlockedStages = new List<string>();
            if (unlockedOutfits == null) unlockedOutfits = new List<string>();
            if (!unlockedVehicles.Contains("jeep")) unlockedVehicles.Add("jeep");
            if (!unlockedStages.Contains("meadow")) unlockedStages.Add("meadow");
            if (!unlockedOutfits.Contains("classic")) unlockedOutfits.Add("classic");
            if (upgrades == null) upgrades = new List<VehicleUpgradeState>();
            if (records == null) records = new List<StageRecord>();
            if (settings == null) settings = new SettingsData();
            if (string.IsNullOrEmpty(selectedVehicle) || !unlockedVehicles.Contains(selectedVehicle)) selectedVehicle = "jeep";
            if (string.IsNullOrEmpty(selectedStage) || !unlockedStages.Contains(selectedStage)) selectedStage = "meadow";
            if (string.IsNullOrEmpty(selectedOutfit) || !unlockedOutfits.Contains(selectedOutfit)) selectedOutfit = "classic";
            if (coins < 0) coins = 0;
            foreach (var u in upgrades)
            {
                u.engine = Clamp(u.engine); u.suspension = Clamp(u.suspension);
                u.tires = Clamp(u.tires); u.fuelTank = Clamp(u.fuelTank);
            }
            version = CurrentVersion;
        }

        static int Clamp(int lvl) { return lvl < 0 ? 0 : (lvl > UpgradeManager.MaxLevel ? UpgradeManager.MaxLevel : lvl); }

        public VehicleUpgradeState GetUpgrades(string vehicleId)
        {
            foreach (var u in upgrades) if (u.vehicleId == vehicleId) return u;
            var s = new VehicleUpgradeState { vehicleId = vehicleId };
            upgrades.Add(s);
            return s;
        }

        public float GetBest(string stageId)
        {
            foreach (var r in records) if (r.stageId == stageId) return r.bestDistance;
            return 0f;
        }

        /// <summary>Returns true if this is a new record.</summary>
        public bool SubmitDistance(string stageId, float distance)
        {
            foreach (var r in records)
            {
                if (r.stageId != stageId) continue;
                if (distance <= r.bestDistance) return false;
                r.bestDistance = distance;
                return true;
            }
            records.Add(new StageRecord { stageId = stageId, bestDistance = distance });
            return distance > 0f;
        }

        /// <summary>
        /// Conflict resolution for cloud save: unlocks and records are unioned / maxed,
        /// the wallet comes from whichever copy was modified most recently.
        /// </summary>
        public static SaveData Merge(SaveData a, SaveData b)
        {
            if (a == null) return b;
            if (b == null) return a;
            var newer = a.lastModifiedUtcTicks >= b.lastModifiedUtcTicks ? a : b;
            var older = newer == a ? b : a;

            var m = UnityEngine.JsonUtility.FromJson<SaveData>(UnityEngine.JsonUtility.ToJson(newer));
            foreach (var v in older.unlockedVehicles) if (!m.unlockedVehicles.Contains(v)) m.unlockedVehicles.Add(v);
            foreach (var s in older.unlockedStages) if (!m.unlockedStages.Contains(s)) m.unlockedStages.Add(s);
            foreach (var o in older.unlockedOutfits) if (!m.unlockedOutfits.Contains(o)) m.unlockedOutfits.Add(o);
            foreach (var u in older.upgrades)
            {
                var mu = m.GetUpgrades(u.vehicleId);
                for (int t = 0; t < 4; t++)
                {
                    var type = (UpgradeType)t;
                    if (u.Get(type) > mu.Get(type)) mu.Set(type, u.Get(type));
                }
            }
            foreach (var r in older.records) m.SubmitDistance(r.stageId, r.bestDistance);
            m.adsRemoved = a.adsRemoved || b.adsRemoved;
            m.totalCoinsEarned = Math.Max(a.totalCoinsEarned, b.totalCoinsEarned);
            m.Validate();
            return m;
        }
    }
}
