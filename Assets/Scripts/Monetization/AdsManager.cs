using System;
using System.Collections.Generic;
using UnityEngine;

namespace RidgeRush
{
    /// <summary>Anything that can show a rewarded video.</summary>
    public interface IAdsProvider
    {
        void Initialize();
        bool IsRewardedReady { get; }
        /// <summary>Callback receives true when the reward was earned. May be invoked off the main thread.</summary>
        void ShowRewarded(Action<bool> onComplete);
    }

    /// <summary>
    /// Rewarded video only — the game never shows forced ads. Two placements:
    /// "double coins" after a run and "continue with full fuel" once per run.
    /// With "Remove Ads" purchased, both rewards are granted instantly without a video.
    ///
    /// Uses Google AdMob when the RIDGE_ADMOB scripting define is set (see README), otherwise a
    /// simulated provider so the flow can be tested in the editor and in dev builds.
    /// </summary>
    public class AdsManager : MonoBehaviour
    {
        public static AdsManager Instance { get; private set; }

        public const string PlacementDoubleCoins = "double_coins";
        public const string PlacementContinue = "continue_fuel";

        [Header("AdMob rewarded unit IDs (defaults are Google's public TEST ids)")]
        public string androidRewardedId = "ca-app-pub-3940256099942544/5224354917";
        public string iosRewardedId = "ca-app-pub-3940256099942544/1712485313";

        IAdsProvider _provider;
        readonly Queue<Action> _mainThread = new Queue<Action>();
        bool _showing;

        public bool AdsRemoved { get { return SaveSystem.Data.adsRemoved; } }
        public bool IsShowing { get { return _showing; } }

        void Awake()
        {
            Instance = this;
#if RIDGE_ADMOB && (UNITY_ANDROID || UNITY_IOS) && !UNITY_EDITOR
#if UNITY_ANDROID
            _provider = new AdMobAdsProvider(androidRewardedId);
#else
            _provider = new AdMobAdsProvider(iosRewardedId);
#endif
#else
            _provider = new SimulatedAdsProvider();
#endif
            _provider.Initialize();
        }

        void OnDestroy() { if (Instance == this) Instance = null; }

        void Update()
        {
            lock (_mainThread)
            {
                while (_mainThread.Count > 0) _mainThread.Dequeue()();
            }
        }

        public bool CanShowRewarded { get { return AdsRemoved || (_provider != null && _provider.IsRewardedReady); } }

        public void ShowRewarded(string placement, Action<bool> onComplete)
        {
            if (AdsRemoved)
            {
                onComplete(true);
                return;
            }
            if (_showing || _provider == null || !_provider.IsRewardedReady)
            {
                onComplete(false);
                return;
            }
            _showing = true;
            AudioListener.pause = true;
            _provider.ShowRewarded(rewarded =>
            {
                lock (_mainThread)
                {
                    _mainThread.Enqueue(() =>
                    {
                        _showing = false;
                        AudioListener.pause = false;
                        onComplete(rewarded);
                    });
                }
            });
        }
    }

    /// <summary>Editor / test provider: shows an in-game "video" overlay for a few seconds.</summary>
    public class SimulatedAdsProvider : IAdsProvider
    {
        public void Initialize() { }
        public bool IsRewardedReady { get { return true; } }

        public void ShowRewarded(Action<bool> onComplete)
        {
#if UNITY_WEBGL && !UNITY_EDITOR
            // Web build: there are no video ads, so the reward is simply granted.
            onComplete(true);
            return;
#else
            if (UIManager.Instance != null) UIManager.Instance.ShowSimulatedAd(2.5f, onComplete);
            else onComplete(true);
#endif
        }
    }
}
