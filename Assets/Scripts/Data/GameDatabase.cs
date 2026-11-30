using System.Collections.Generic;
using System.Linq;
using UnityEngine;

namespace RidgeRush
{
    /// <summary>
    /// Loads vehicle and stage ScriptableObjects from Resources. Falls back to
    /// <see cref="DefaultContent"/> so the game still runs if the assets were never generated.
    /// </summary>
    public static class GameDatabase
    {
        static List<VehicleStats> _vehicles;
        static List<StageDefinition> _stages;
        static List<OutfitDefinition> _outfits;

        public static IReadOnlyList<VehicleStats> Vehicles { get { EnsureLoaded(); return _vehicles; } }
        public static IReadOnlyList<StageDefinition> Stages { get { EnsureLoaded(); return _stages; } }
        public static IReadOnlyList<OutfitDefinition> Outfits { get { EnsureLoaded(); return _outfits; } }

        public static void EnsureLoaded()
        {
            if (_vehicles != null) return;

            _vehicles = Resources.LoadAll<VehicleStats>("Vehicles").ToList();
            if (_vehicles.Count == 0)
            {
                Debug.LogWarning("[RidgeRush] No VehicleStats assets in Resources/Vehicles – using built-in defaults. " +
                                 "Run 'Ridge Rush > Setup Project' in the editor to generate editable assets.");
                _vehicles = DefaultContent.CreateVehicles();
            }
            _vehicles = _vehicles.OrderBy(v => v.sortOrder).ToList();

            _stages = Resources.LoadAll<StageDefinition>("Stages").ToList();
            if (_stages.Count == 0)
            {
                Debug.LogWarning("[RidgeRush] No StageDefinition assets in Resources/Stages – using built-in defaults.");
                _stages = DefaultContent.CreateStages();
            }
            _stages = _stages.OrderBy(s => s.sortOrder).ToList();

            _outfits = DefaultContent.CreateOutfits();
        }

        public static VehicleStats Vehicle(string id)
        {
            EnsureLoaded();
            return _vehicles.FirstOrDefault(v => v.id == id) ?? _vehicles[0];
        }

        public static StageDefinition Stage(string id)
        {
            EnsureLoaded();
            return _stages.FirstOrDefault(s => s.id == id) ?? _stages[0];
        }

        public static OutfitDefinition Outfit(string id)
        {
            EnsureLoaded();
            return _outfits.FirstOrDefault(o => o.id == id) ?? _outfits[0];
        }
    }
}
