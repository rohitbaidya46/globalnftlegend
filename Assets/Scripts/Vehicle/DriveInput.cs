using UnityEngine;

namespace RidgeRush
{
    /// <summary>
    /// Pedal state. The on-screen pedals write to it; the keyboard (editor/desktop) is OR-ed in.
    /// </summary>
    public static class DriveInput
    {
        public static bool GasPedal;
        public static bool BrakePedal;

        public static bool Gas
        {
            get
            {
                bool k = false;
#if ENABLE_LEGACY_INPUT_MANAGER
                k = Input.GetKey(KeyCode.RightArrow) || Input.GetKey(KeyCode.D) || Input.GetKey(KeyCode.UpArrow);
#endif
                return GasPedal || k;
            }
        }

        public static bool Brake
        {
            get
            {
                bool k = false;
#if ENABLE_LEGACY_INPUT_MANAGER
                k = Input.GetKey(KeyCode.LeftArrow) || Input.GetKey(KeyCode.A) || Input.GetKey(KeyCode.DownArrow);
#endif
                return BrakePedal || k;
            }
        }

        public static bool BackPressed
        {
            get
            {
#if ENABLE_LEGACY_INPUT_MANAGER
                return Input.GetKeyDown(KeyCode.Escape); // Android back button
#else
                return false;
#endif
            }
        }

        public static void Reset()
        {
            GasPedal = false;
            BrakePedal = false;
        }
    }
}
