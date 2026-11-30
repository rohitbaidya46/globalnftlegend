#if RIDGE_ADMOB
using System;
using GoogleMobileAds.Api;
using UnityEngine;

namespace RidgeRush
{
    /// <summary>
    /// Google AdMob rewarded video (Google Mobile Ads Unity plugin v9+).
    /// Compiled only when the RIDGE_ADMOB scripting define symbol is set, so the project builds
    /// without the SDK. Before release: replace the test unit ids in AdsManager, set your AdMob
    /// App ID under Assets > Google Mobile Ads > Settings, and add a UMP consent flow.
    /// </summary>
    public class AdMobAdsProvider : IAdsProvider
    {
        readonly string _unitId;
        RewardedAd _ad;
        bool _loading;
        float _retryDelay = 2f;

        public AdMobAdsProvider(string unitId) { _unitId = unitId; }

        public void Initialize()
        {
            MobileAds.RaiseAdEventsOnUnityMainThread = true;
            MobileAds.Initialize(status => Load());
        }

        public bool IsRewardedReady { get { return _ad != null && _ad.CanShowAd(); } }

        void Load()
        {
            if (_loading) return;
            _loading = true;
            if (_ad != null) { _ad.Destroy(); _ad = null; }
            RewardedAd.Load(_unitId, new AdRequest(), (RewardedAd ad, LoadAdError error) =>
            {
                _loading = false;
                if (error != null || ad == null)
                {
                    Debug.LogWarning("[RidgeRush] Rewarded ad failed to load: " + error);
                    _retryDelay = Mathf.Min(_retryDelay * 2f, 64f);
                    RetryLater();
                    return;
                }
                _retryDelay = 2f;
                _ad = ad;
            });
        }

        void RetryLater()
        {
            var host = AdsManager.Instance;
            if (host != null) host.StartCoroutine(RetryRoutine());
        }

        System.Collections.IEnumerator RetryRoutine()
        {
            yield return new WaitForSecondsRealtime(_retryDelay);
            Load();
        }

        public void ShowRewarded(Action<bool> onComplete)
        {
            if (!IsRewardedReady) { onComplete(false); return; }
            bool earned = false;
            bool finished = false;
            Action finish = () =>
            {
                if (finished) return;
                finished = true;
                onComplete(earned);
                Load();
            };
            _ad.OnAdFullScreenContentClosed += () => finish();
            _ad.OnAdFullScreenContentFailed += (AdError e) => finish();
            _ad.Show((Reward reward) => { earned = true; });
        }
    }
}
#endif
