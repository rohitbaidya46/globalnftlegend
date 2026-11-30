using UnityEngine;

namespace RidgeRush
{
    /// <summary>
    /// Short vibrations for landings, crashes and pickups. Uses the Android Vibrator service with
    /// amplitude control when available (API 26+), falls back to Handheld.Vibrate elsewhere.
    /// Respects the Vibration setting.
    /// </summary>
    public static class Haptics
    {
        static float _lastTime = -10f;

#if UNITY_ANDROID && !UNITY_EDITOR
        static AndroidJavaObject _vibrator;
        static AndroidJavaClass _effectClass;
        static int _sdk = -1;

        static void EnsureAndroid()
        {
            if (_sdk >= 0) return;
            try
            {
                using (var version = new AndroidJavaClass("android.os.Build$VERSION")) _sdk = version.GetStatic<int>("SDK_INT");
                using (var player = new AndroidJavaClass("com.unity3d.player.UnityPlayer"))
                using (var activity = player.GetStatic<AndroidJavaObject>("currentActivity"))
                    _vibrator = activity.Call<AndroidJavaObject>("getSystemService", "vibrator");
                if (_sdk >= 26) _effectClass = new AndroidJavaClass("android.os.VibrationEffect");
            }
            catch (System.Exception e)
            {
                Debug.LogWarning("[RidgeRush] Vibrator unavailable: " + e.Message);
                _sdk = 0;
            }
        }
#endif

        /// <param name="milliseconds">Duration.</param>
        /// <param name="strength">0..1 amplitude (ignored on devices without amplitude control).</param>
        public static void Vibrate(int milliseconds, float strength)
        {
            if (!SaveSystem.Data.settings.vibration) return;
            if (Time.unscaledTime - _lastTime < 0.08f) return;
            _lastTime = Time.unscaledTime;
#if UNITY_ANDROID && !UNITY_EDITOR
            EnsureAndroid();
            if (_vibrator == null) return;
            try
            {
                if (_sdk >= 26 && _effectClass != null)
                {
                    int amp = Mathf.Clamp(Mathf.RoundToInt(strength * 255f), 1, 255);
                    using (var effect = _effectClass.CallStatic<AndroidJavaObject>("createOneShot", (long)milliseconds, amp))
                        _vibrator.Call("vibrate", effect);
                }
                else
                {
                    _vibrator.Call("vibrate", (long)milliseconds);
                }
            }
            catch (System.Exception) { }
#elif UNITY_IOS && !UNITY_EDITOR
            if (strength > 0.5f) Handheld.Vibrate();
#endif
        }

        public static void Light() { Vibrate(15, 0.3f); }
        public static void Landing(float impact) { Vibrate(Mathf.RoundToInt(Mathf.Lerp(20, 60, impact)), Mathf.Lerp(0.3f, 0.9f, impact)); }
        public static void Crash() { Vibrate(180, 1f); }
    }
}
