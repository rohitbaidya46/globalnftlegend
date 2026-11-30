using System;
using System.Collections.Generic;
using UnityEngine;

namespace RidgeRush
{
    /// <summary>
    /// Places coin clusters and fuel cans along newly generated terrain, using pooled objects.
    /// Fuel cans get further apart the further you drive.
    /// </summary>
    public class PickupSpawner
    {
        readonly Transform _root;
        readonly ObjectPool<Pickup> _coins;
        readonly ObjectPool<Pickup> _fuel;
        readonly List<Pickup> _active = new List<Pickup>();

        TerrainGenerator _terrain;
        StageDefinition _stage;
        System.Random _rng;
        float _nextCoinX;
        float _nextFuelX;
        float _lastFuelX = -1000f;

        public event Action<Pickup, VehicleController> OnCollected;
        public float NextFuelX { get { return _nextFuelX; } }

        public PickupSpawner(Transform parent)
        {
            _root = new GameObject("Pickups").transform;
            _root.SetParent(parent, false);
            _coins = new ObjectPool<Pickup>(() => Create("Coin"), 40);
            _fuel = new ObjectPool<Pickup>(() => Create("Fuel"), 3);
        }

        Pickup Create(string name)
        {
            var go = new GameObject(name);
            go.transform.SetParent(_root, false);
            go.AddComponent<SpriteRenderer>();
            go.AddComponent<CircleCollider2D>();
            var p = go.AddComponent<Pickup>();
            p.Init();
            p.Collected = HandleCollected;
            return p;
        }

        public void Begin(TerrainGenerator terrain, StageDefinition stage, int seed)
        {
            Clear();
            _terrain = terrain;
            _stage = stage;
            _rng = new System.Random(seed ^ 0x5f3759df);
            _nextCoinX = 24f;
            _nextFuelX = Mathf.Max(90f, stage.fuelSpacingStart * 0.75f);
            _lastFuelX = -1000f;
        }

        public void Clear()
        {
            for (int i = _active.Count - 1; i >= 0; i--) Release(_active[i]);
            _active.Clear();
        }

        float FuelSpacingAt(float x)
        {
            return Mathf.Min(_stage.fuelSpacingMax, _stage.fuelSpacingStart + _stage.fuelSpacingPerKm * x / 1000f);
        }

        /// <summary>Called by the terrain generator for each new chunk.</summary>
        public void OnChunkBuilt(float fromX, float toX)
        {
            if (_terrain == null || toX <= 0f) return;
            while (_nextFuelX < toX)
            {
                SpawnFuel(_nextFuelX);
                _nextFuelX += FuelSpacingAt(_nextFuelX) * Mathf.Lerp(0.9f, 1.1f, (float)_rng.NextDouble());
            }
            while (_nextCoinX < toX)
            {
                bool overlapsFuel = _nextCoinX + 9f > _lastFuelX && _nextCoinX < _lastFuelX + 3f;
                if (!overlapsFuel) SpawnCoinCluster(_nextCoinX);
                _nextCoinX += _stage.coinClusterSpacing * Mathf.Lerp(0.7f, 1.4f, (float)_rng.NextDouble());
            }
        }

        void SpawnFuel(float x)
        {
            _lastFuelX = x;
            var p = _fuel.Get();
            p.Setup(PickupKind.Fuel, 0, SpriteFactory.FuelCan(), new Vector3(x, _terrain.HeightAt(x) + 0.95f, 0f), (float)_rng.NextDouble() * 6f);
            _active.Add(p);
        }

        void SpawnCoinCluster(float x)
        {
            int count = _rng.Next(5, 10);
            float spacing = 0.9f;
            // value tier gets richer with distance
            double roll = _rng.NextDouble();
            float km = x / 1000f;
            CoinTier tier = CoinTier.Bronze;
            if (roll < Mathf.Clamp01(0.04f + km * 0.08f)) tier = CoinTier.Gold;
            else if (roll < Mathf.Clamp01(0.2f + km * 0.15f)) tier = CoinTier.Silver;

            bool arc = _rng.NextDouble() < 0.3;
            int value = Mathf.Max(1, Mathf.RoundToInt(SpriteFactory.CoinValue(tier) * _stage.coinValueMultiplier));
            var sprite = SpriteFactory.Coin(tier);
            for (int i = 0; i < count; i++)
            {
                float cx = x + i * spacing;
                float lift = 1.0f + (arc ? Mathf.Sin(i / (float)(count - 1) * Mathf.PI) * 1.4f : 0f);
                var p = _coins.Get();
                p.Setup(PickupKind.Coin, value, sprite, new Vector3(cx, _terrain.HeightAt(cx) + lift, 0f), i * 0.25f);
                _active.Add(p);
            }
        }

        /// <summary>Recycle everything that has fallen far behind the camera.</summary>
        public void Cull(float behindX)
        {
            for (int i = _active.Count - 1; i >= 0; i--)
            {
                if (_active[i].X < behindX)
                {
                    Release(_active[i]);
                    _active.RemoveAt(i);
                }
            }
        }

        void HandleCollected(Pickup p, VehicleController v)
        {
            if (OnCollected != null) OnCollected(p, v);
            int idx = _active.IndexOf(p);
            if (idx >= 0) _active.RemoveAt(idx);
            Release(p);
        }

        void Release(Pickup p)
        {
            if (p.Kind == PickupKind.Fuel) _fuel.Release(p); else _coins.Release(p);
        }
    }
}
