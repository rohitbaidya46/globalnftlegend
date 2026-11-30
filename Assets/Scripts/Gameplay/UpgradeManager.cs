using System;
using UnityEngine;

namespace RidgeRush
{
    /// <summary>Vehicle values after upgrades are applied. Built once per run.</summary>
    public struct EffectiveStats
    {
        public float motorTorque;
        public float maxWheelSpeed;
        public float brakeTorque;
        public float airControlTorque;
        public float groundTiltTorque;
        public float suspensionFrequency;
        public float suspensionDamping;
        public float tireGrip;
        public float fuelCapacity;
        public float fuelBurnIdle;
        public float fuelBurnThrottle;
    }

    /// <summary>Four upgrade tracks per vehicle, 10 levels each, with rising coin costs.</summary>
    public static class UpgradeManager
    {
        public const int MaxLevel = 10;
        public static readonly UpgradeType[] AllTypes = { UpgradeType.Engine, UpgradeType.Suspension, UpgradeType.Tires, UpgradeType.FuelTank };

        public static event Action<VehicleStats, UpgradeType, int> OnUpgraded;

        public static int GetLevel(VehicleStats v, UpgradeType t)
        {
            return SaveSystem.Data.GetUpgrades(v.id).Get(t);
        }

        static float TypeCostMultiplier(UpgradeType t)
        {
            switch (t)
            {
                case UpgradeType.Engine: return 1.2f;
                case UpgradeType.Suspension: return 0.9f;
                case UpgradeType.Tires: return 1f;
                default: return 0.8f;
            }
        }

        /// <summary>Cost to go from <paramref name="currentLevel"/> to the next level.</summary>
        public static int GetCost(VehicleStats v, UpgradeType t, int currentLevel)
        {
            float raw = v.upgradeBaseCost * TypeCostMultiplier(t) * Mathf.Pow(v.upgradeCostGrowth, currentLevel);
            return RoundNice(raw);
        }

        public static int GetNextCost(VehicleStats v, UpgradeType t)
        {
            int lvl = GetLevel(v, t);
            return lvl >= MaxLevel ? -1 : GetCost(v, t, lvl);
        }

        static int RoundNice(float value)
        {
            int step = value < 1000 ? 10 : (value < 10000 ? 50 : 250);
            return Mathf.Max(step, Mathf.RoundToInt(value / step) * step);
        }

        public static bool CanUpgrade(VehicleStats v, UpgradeType t)
        {
            int cost = GetNextCost(v, t);
            return cost > 0 && CoinManager.CanAfford(cost);
        }

        public static bool TryUpgrade(VehicleStats v, UpgradeType t)
        {
            var state = SaveSystem.Data.GetUpgrades(v.id);
            int lvl = state.Get(t);
            if (lvl >= MaxLevel) return false;
            int cost = GetCost(v, t, lvl);
            if (!CoinManager.TrySpend(cost)) return false;
            state.Set(t, lvl + 1);
            SaveSystem.Save();
            OnUpgraded?.Invoke(v, t, lvl + 1);
            return true;
        }

        public static EffectiveStats Compute(VehicleStats v)
        {
            var u = SaveSystem.Data.GetUpgrades(v.id);
            return Compute(v, u.engine, u.suspension, u.tires, u.fuelTank);
        }

        public static EffectiveStats Compute(VehicleStats v, int engine, int suspension, int tires, int fuel)
        {
            return new EffectiveStats
            {
                motorTorque = v.motorTorque * (1f + engine * v.engineTorquePerLevel),
                maxWheelSpeed = v.maxWheelSpeed * (1f + engine * v.engineSpeedPerLevel),
                brakeTorque = v.brakeTorque * (1f + engine * 0.05f),
                airControlTorque = v.airControlTorque * (1f + suspension * 0.03f),
                groundTiltTorque = v.groundTiltTorque,
                suspensionFrequency = v.suspensionFrequency * (1f + suspension * v.suspensionFrequencyPerLevel),
                suspensionDamping = Mathf.Min(0.95f, v.suspensionDamping + suspension * v.suspensionDampingPerLevel),
                tireGrip = v.tireGrip * (1f + tires * v.tireGripPerLevel),
                fuelCapacity = v.fuelCapacity * (1f + fuel * v.fuelCapacityPerLevel),
                fuelBurnIdle = v.fuelBurnIdle,
                fuelBurnThrottle = v.fuelBurnThrottle,
            };
        }

        public static int TotalLevels(VehicleStats v)
        {
            var u = SaveSystem.Data.GetUpgrades(v.id);
            return u.engine + u.suspension + u.tires + u.fuelTank;
        }
    }
}
