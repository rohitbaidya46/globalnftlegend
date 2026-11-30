using System;

namespace RidgeRush
{
    /// <summary>
    /// The persistent wallet. Coins picked up during a run are tallied in the
    /// <see cref="RunSession"/> and committed here when the run ends.
    /// </summary>
    public static class CoinManager
    {
        public static event Action<int> OnBalanceChanged;

        public static int Balance { get { return SaveSystem.Data.coins; } }

        public static void Add(int amount, bool save = true)
        {
            if (amount <= 0) return;
            var d = SaveSystem.Data;
            d.coins = (int)Math.Min((long)d.coins + amount, int.MaxValue);
            d.totalCoinsEarned += amount;
            if (save) SaveSystem.Save();
            OnBalanceChanged?.Invoke(d.coins);
        }

        public static bool CanAfford(int amount) { return Balance >= amount; }

        public static bool TrySpend(int amount)
        {
            if (amount < 0 || !CanAfford(amount)) return false;
            SaveSystem.Data.coins -= amount;
            SaveSystem.Save();
            OnBalanceChanged?.Invoke(SaveSystem.Data.coins);
            return true;
        }

        public static void NotifyChanged() { OnBalanceChanged?.Invoke(Balance); }

        // ---- Unlocks (vehicles, stages, outfits) all go through the wallet ----

        public static bool IsVehicleUnlocked(VehicleStats v) { return v.unlockCost <= 0 || SaveSystem.Data.unlockedVehicles.Contains(v.id); }
        public static bool IsStageUnlocked(StageDefinition s) { return s.unlockCost <= 0 || SaveSystem.Data.unlockedStages.Contains(s.id); }
        public static bool IsOutfitUnlocked(OutfitDefinition o) { return o.cost <= 0 || SaveSystem.Data.unlockedOutfits.Contains(o.id); }

        public static bool TryUnlockVehicle(VehicleStats v)
        {
            if (IsVehicleUnlocked(v)) return true;
            if (!TrySpend(v.unlockCost)) return false;
            SaveSystem.Data.unlockedVehicles.Add(v.id);
            SaveSystem.Save();
            return true;
        }

        public static bool TryUnlockStage(StageDefinition s)
        {
            if (IsStageUnlocked(s)) return true;
            if (!TrySpend(s.unlockCost)) return false;
            SaveSystem.Data.unlockedStages.Add(s.id);
            SaveSystem.Save();
            return true;
        }

        public static bool TryUnlockOutfit(OutfitDefinition o)
        {
            if (IsOutfitUnlocked(o)) return true;
            if (!TrySpend(o.cost)) return false;
            SaveSystem.Data.unlockedOutfits.Add(o.id);
            SaveSystem.Save();
            return true;
        }
    }
}
