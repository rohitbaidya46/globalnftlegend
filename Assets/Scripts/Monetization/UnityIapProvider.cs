#if RIDGE_IAP
using System;
using UnityEngine;
using UnityEngine.Purchasing;
using UnityEngine.Purchasing.Extension;

namespace RidgeRush
{
    /// <summary>
    /// Unity IAP 4.x store (uses Google Play Billing on Android, StoreKit on iOS).
    /// Compiled only when RIDGE_IAP is defined and the com.unity.purchasing package is installed.
    /// Create the non-consumable product "ridgerush.remove_ads" in Play Console / App Store Connect.
    /// </summary>
    public class UnityIapProvider : IIapProvider, IDetailedStoreListener
    {
        IStoreController _controller;
        IExtensionProvider _extensions;
        Action<string> _onOwned;
        Action<bool> _pendingBuy;

        public bool IsReady { get { return _controller != null; } }

        public void Initialize(string[] nonConsumables, Action<string> onOwned)
        {
            _onOwned = onOwned;
            var builder = ConfigurationBuilder.Instance(StandardPurchasingModule.Instance());
            foreach (var id in nonConsumables) builder.AddProduct(id, ProductType.NonConsumable);
            UnityPurchasing.Initialize(this, builder);
        }

        public void OnInitialized(IStoreController controller, IExtensionProvider extensions)
        {
            _controller = controller;
            _extensions = extensions;
            foreach (var p in controller.products.all)
                if (p.definition.type == ProductType.NonConsumable && p.hasReceipt) _onOwned(p.definition.id);
        }

        public void OnInitializeFailed(InitializationFailureReason error) { Debug.LogWarning("[RidgeRush] IAP init failed: " + error); }
        public void OnInitializeFailed(InitializationFailureReason error, string message) { Debug.LogWarning("[RidgeRush] IAP init failed: " + error + " " + message); }

        public PurchaseProcessingResult ProcessPurchase(PurchaseEventArgs args)
        {
            _onOwned(args.purchasedProduct.definition.id);
            var cb = _pendingBuy; _pendingBuy = null;
            if (cb != null) cb(true);
            return PurchaseProcessingResult.Complete;
        }

        public void OnPurchaseFailed(Product product, PurchaseFailureReason reason)
        {
            Debug.LogWarning("[RidgeRush] Purchase failed: " + reason);
            var cb = _pendingBuy; _pendingBuy = null;
            if (cb != null) cb(false);
        }

        public void OnPurchaseFailed(Product product, PurchaseFailureDescription description)
        {
            OnPurchaseFailed(product, description.reason);
        }

        public void Buy(string productId, Action<bool> onComplete)
        {
            if (_controller == null) { onComplete(false); return; }
            var product = _controller.products.WithID(productId);
            if (product == null || !product.availableToPurchase) { onComplete(false); return; }
            _pendingBuy = onComplete;
            _controller.InitiatePurchase(product);
        }

        public void Restore(Action<bool> onComplete)
        {
            if (_extensions == null) { onComplete(false); return; }
#if UNITY_IOS
            _extensions.GetExtension<IAppleExtensions>().RestoreTransactions((ok, msg) => onComplete(ok));
#else
            // Google Play restores non-consumables automatically during initialisation.
            onComplete(true);
#endif
        }

        public string GetPrice(string productId)
        {
            if (_controller == null) return "";
            var p = _controller.products.WithID(productId);
            return p != null ? p.metadata.localizedPriceString : "";
        }
    }
}
#endif
