using System;
using UnityEngine;

namespace RidgeRush
{
    public interface IIapProvider
    {
        /// <param name="onOwned">Called with a product id each time ownership is confirmed (purchase or restore).</param>
        void Initialize(string[] nonConsumables, Action<string> onOwned);
        bool IsReady { get; }
        void Buy(string productId, Action<bool> onComplete);
        void Restore(Action<bool> onComplete);
        string GetPrice(string productId);
    }

    /// <summary>
    /// One non-consumable product: "Remove Ads". On Android, Unity IAP talks to Google Play Billing.
    /// Uses Unity IAP when the RIDGE_IAP define is set; otherwise a simulated store (editor/dev).
    /// </summary>
    public class IAPManager : MonoBehaviour
    {
        public static IAPManager Instance { get; private set; }
        public const string RemoveAdsId = "ridgerush.remove_ads";

        public event Action OnAdsRemoved;

        /// <summary>False in the browser (WebGL): there is no app store, so purchase buttons are hidden.</summary>
        public static bool StoreAvailable
        {
            get
            {
#if UNITY_WEBGL && !UNITY_EDITOR
                return false;
#else
                return true;
#endif
            }
        }
        IIapProvider _provider;

        void Awake()
        {
            Instance = this;
#if RIDGE_IAP
            _provider = new UnityIapProvider();
#else
            _provider = new SimulatedIapProvider();
#endif
            _provider.Initialize(new[] { RemoveAdsId }, GrantOwned);
        }

        void OnDestroy() { if (Instance == this) Instance = null; }

        void GrantOwned(string productId)
        {
            if (productId != RemoveAdsId) return;
            if (SaveSystem.Data.adsRemoved) return;
            SaveSystem.Data.adsRemoved = true;
            SaveSystem.Save();
            if (OnAdsRemoved != null) OnAdsRemoved();
        }

        public string RemoveAdsPrice { get { return _provider.GetPrice(RemoveAdsId); } }

        public void BuyRemoveAds(Action<bool> onComplete)
        {
            _provider.Buy(RemoveAdsId, ok =>
            {
                if (ok) GrantOwned(RemoveAdsId);
                if (onComplete != null) onComplete(ok);
            });
        }

        public void Restore(Action<bool> onComplete)
        {
            _provider.Restore(ok => { if (onComplete != null) onComplete(ok); });
        }
    }

    public class SimulatedIapProvider : IIapProvider
    {
        Action<string> _onOwned;
        public void Initialize(string[] ids, Action<string> onOwned) { _onOwned = onOwned; }
        public bool IsReady { get { return true; } }
        public void Buy(string productId, Action<bool> onComplete)
        {
            Debug.Log("[RidgeRush] Simulated purchase of " + productId);
            onComplete(true);
        }
        public void Restore(Action<bool> onComplete) { onComplete(true); }
        public string GetPrice(string productId) { return "$2.99"; }
    }
}
