using System;
using UnityEngine;

namespace RidgeRush
{
    public enum TrickType { AirTime, BackFlip, FrontFlip, CloseCall }

    /// <summary>
    /// Watches the chassis for air time, full rotations and near-flips (tilting past ~105°
    /// and recovering). Raises <see cref="OnTrick"/> with a coin bonus.
    /// </summary>
    public class AirTrickTracker : MonoBehaviour
    {
        public float minAirTimeForBonus = 1.0f;
        public int coinsPerAirSecond = 10;
        public int coinsPerFlip = 50;
        public int closeCallCoins = 25;
        public float closeCallTilt = 105f;

        /// <summary>(type, coins, detail) — detail = seconds for AirTime, count for flips.</summary>
        public event Action<TrickType, int, float> OnTrick;

        public bool Airborne { get; private set; }
        public float AirTime { get; private set; }
        public int TotalFlips { get; private set; }

        float _accumRotation;
        float _lastAngle;
        bool _danger;
        bool _flipAwarded;

        public void ResetState(float angle)
        {
            Airborne = false;
            AirTime = 0f;
            _accumRotation = 0f;
            _lastAngle = angle;
            _danger = false;
            _flipAwarded = false;
        }

        /// <summary>Call every physics step. <paramref name="angle"/> is the chassis z rotation in degrees.</summary>
        public void Step(bool grounded, float angle, float dt, bool crashed)
        {
            float delta = Mathf.DeltaAngle(_lastAngle, angle);
            _lastAngle = angle;
            float tilt = Mathf.Abs(Mathf.DeltaAngle(0f, angle));

            if (crashed)
            {
                Airborne = false;
                _danger = false;
                return;
            }

            if (!grounded)
            {
                if (!Airborne)
                {
                    Airborne = true;
                    AirTime = 0f;
                    _accumRotation = 0f;
                }
                AirTime += dt;
                _accumRotation += delta;
            }
            else if (Airborne)
            {
                Airborne = false;
                Land(tilt);
            }

            if (tilt > closeCallTilt) _danger = true;
            if (_danger && grounded && tilt < 25f)
            {
                _danger = false;
                if (!_flipAwarded) Raise(TrickType.CloseCall, closeCallCoins, 0f);
                _flipAwarded = false;
            }
        }

        void Land(float tilt)
        {
            if (tilt > 80f) { AirTime = 0f; return; } // landed badly — no award
            int flips = Mathf.FloorToInt((Mathf.Abs(_accumRotation) + 40f) / 360f);
            if (flips > 0)
            {
                TotalFlips += flips;
                _flipAwarded = true;
                // Positive rotation (counter-clockwise) while driving right = nose up = back flip.
                Raise(_accumRotation > 0f ? TrickType.BackFlip : TrickType.FrontFlip, coinsPerFlip * flips * flips, flips);
            }
            if (AirTime >= minAirTimeForBonus)
                Raise(TrickType.AirTime, Mathf.RoundToInt(AirTime * coinsPerAirSecond), AirTime);
            AirTime = 0f;
        }

        void Raise(TrickType t, int coins, float detail)
        {
            if (OnTrick != null) OnTrick(t, coins, detail);
        }
    }
}
