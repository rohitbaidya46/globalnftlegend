using System.IO;
using System.Linq;
using UnityEditor;
using UnityEditor.Build;
using UnityEditor.SceneManagement;
using UnityEngine;
using UnityEngine.SceneManagement;

namespace RidgeRush.EditorTools
{
    /// <summary>
    /// One-click project setup. Runs automatically the first time the project is opened:
    /// writes the tuning ScriptableObjects, creates Scenes/Main.unity with a GameManager,
    /// adds it to Build Settings and applies sensible Android/iOS player settings.
    /// </summary>
    [InitializeOnLoad]
    public static class RidgeRushSetup
    {
        const string VehiclesDir = "Assets/Resources/Vehicles";
        const string StagesDir = "Assets/Resources/Stages";
        const string ScenePath = "Assets/Scenes/Main.unity";
        const string DoneKey = "RidgeRush.SetupDone.v1";

        static RidgeRushSetup()
        {
            EditorApplication.delayCall += () =>
            {
                if (EditorApplication.isPlayingOrWillChangePlaymode) return;
                bool missing = !AssetDatabase.IsValidFolder(VehiclesDir) || AssetDatabase.FindAssets("t:VehicleStats", new[] { VehiclesDir }).Length == 0
                               || !File.Exists(ScenePath);
                if (missing && !SessionState.GetBool(DoneKey, false))
                {
                    SessionState.SetBool(DoneKey, true);
                    RunSetup(false);
                }
            };
        }

        [MenuItem("Ridge Rush/Setup Project", priority = 0)]
        public static void SetupMenu() { RunSetup(false); }

        [MenuItem("Ridge Rush/Regenerate Content Assets (overwrite tuning)", priority = 1)]
        public static void RegenerateMenu()
        {
            if (EditorUtility.DisplayDialog("Ridge Rush", "Overwrite all vehicle and stage assets with the default tuning?", "Overwrite", "Cancel"))
                RunSetup(true);
        }

        public static void RunSetup(bool overwrite)
        {
            EnsureFolder("Assets/Resources");
            EnsureFolder(VehiclesDir);
            EnsureFolder(StagesDir);
            EnsureFolder("Assets/Scenes");
            EnsureFolder("Assets/Prefabs");
            EnsureFolder("Assets/Art");
            EnsureFolder("Assets/Audio");

            int created = 0;
            foreach (var v in DefaultContent.CreateVehicles()) created += WriteAsset(v, VehiclesDir + "/" + v.name + ".asset", overwrite);
            foreach (var s in DefaultContent.CreateStages()) created += WriteAsset(s, StagesDir + "/" + s.name + ".asset", overwrite);
            AssetDatabase.SaveAssets();
            AssetDatabase.Refresh();

            CreateSceneIfMissing();
            ApplyPlayerSettings();
            Debug.Log("[RidgeRush] Setup complete (" + created + " assets written). Open Scenes/Main and press Play.");
        }

        static int WriteAsset(ScriptableObject so, string path, bool overwrite)
        {
            var existing = AssetDatabase.LoadAssetAtPath<ScriptableObject>(path);
            if (existing != null)
            {
                if (!overwrite) return 0;
                EditorUtility.CopySerialized(so, existing);
                EditorUtility.SetDirty(existing);
                return 1;
            }
            AssetDatabase.CreateAsset(so, path);
            return 1;
        }

        static void EnsureFolder(string path)
        {
            if (AssetDatabase.IsValidFolder(path)) return;
            string parent = Path.GetDirectoryName(path).Replace('\\', '/');
            string leaf = Path.GetFileName(path);
            if (!AssetDatabase.IsValidFolder(parent)) EnsureFolder(parent);
            AssetDatabase.CreateFolder(parent, leaf);
        }

        static void CreateSceneIfMissing()
        {
            if (!File.Exists(ScenePath))
            {
                if (!EditorSceneManager.SaveCurrentModifiedScenesIfUserWantsTo()) return;
                var scene = EditorSceneManager.NewScene(NewSceneSetup.EmptyScene, NewSceneMode.Single);

                var camGo = new GameObject("Main Camera");
                camGo.tag = "MainCamera";
                var cam = camGo.AddComponent<Camera>();
                cam.orthographic = true;
                cam.orthographicSize = 6.5f;
                cam.clearFlags = CameraClearFlags.SolidColor;
                cam.backgroundColor = new Color(0.43f, 0.78f, 1f);
                camGo.transform.position = new Vector3(0f, 0f, -10f);
                camGo.AddComponent<AudioListener>();

                new GameObject("RidgeRush").AddComponent<GameManager>();

                EditorSceneManager.SaveScene(scene, ScenePath);
            }

            var scenes = EditorBuildSettings.scenes.ToList();
            if (!scenes.Any(s => s.path == ScenePath))
            {
                scenes.Insert(0, new EditorBuildSettingsScene(ScenePath, true));
                EditorBuildSettings.scenes = scenes.ToArray();
            }
        }

        static void ApplyPlayerSettings()
        {
            PlayerSettings.productName = "Ridge Rush";
            if (string.IsNullOrEmpty(PlayerSettings.companyName) || PlayerSettings.companyName == "DefaultCompany")
                PlayerSettings.companyName = "YourStudio";
            PlayerSettings.defaultInterfaceOrientation = UIOrientation.AutoRotation;
            PlayerSettings.allowedAutorotateToPortrait = false;
            PlayerSettings.allowedAutorotateToPortraitUpsideDown = false;
            PlayerSettings.allowedAutorotateToLandscapeLeft = true;
            PlayerSettings.allowedAutorotateToLandscapeRight = true;
            PlayerSettings.colorSpace = ColorSpace.Gamma;

            var android = NamedBuildTarget.Android;
            var ios = NamedBuildTarget.iOS;
            if (PlayerSettings.GetApplicationIdentifier(android).StartsWith("com.DefaultCompany") ||
                string.IsNullOrEmpty(PlayerSettings.GetApplicationIdentifier(android)))
                PlayerSettings.SetApplicationIdentifier(android, "com.yourstudio.ridgerush");
            if (PlayerSettings.GetApplicationIdentifier(ios).StartsWith("com.DefaultCompany") ||
                string.IsNullOrEmpty(PlayerSettings.GetApplicationIdentifier(ios)))
                PlayerSettings.SetApplicationIdentifier(ios, "com.yourstudio.ridgerush");

            PlayerSettings.SetScriptingBackend(android, ScriptingImplementation.IL2CPP);
            PlayerSettings.Android.targetArchitectures = AndroidArchitecture.ARM64 | AndroidArchitecture.ARMv7;
            PlayerSettings.Android.minSdkVersion = (AndroidSdkVersions)24;
            PlayerSettings.SetManagedStrippingLevel(android, ManagedStrippingLevel.Low);
        }

        // ---------------------------------------------------------------- helpers

        [MenuItem("Ridge Rush/Open Main Scene", priority = 20)]
        public static void OpenMain()
        {
            if (File.Exists(ScenePath) && EditorSceneManager.SaveCurrentModifiedScenesIfUserWantsTo())
                EditorSceneManager.OpenScene(ScenePath);
        }

        [MenuItem("Ridge Rush/Save Data/Give 100,000 Coins (testing)", priority = 40)]
        public static void GiveCoins()
        {
            if (!Application.isPlaying) { Debug.LogWarning("Enter Play mode first."); return; }
            CoinManager.Add(100000);
        }

        [MenuItem("Ridge Rush/Save Data/Reset Save Data", priority = 41)]
        public static void ResetSave()
        {
            if (!EditorUtility.DisplayDialog("Ridge Rush", "Delete all saved progress (coins, upgrades, records)?", "Delete", "Cancel")) return;
            if (Application.isPlaying) SaveSystem.ResetAll();
            else { PlayerPrefs.DeleteKey("ridgerush.save"); PlayerPrefs.DeleteKey("ridgerush.save.bak"); PlayerPrefs.Save(); }
        }

        [MenuItem("Ridge Rush/Save Data/Print Save JSON", priority = 42)]
        public static void PrintSave()
        {
            Debug.Log(Application.isPlaying ? SaveSystem.ExportJson() : PlayerPrefs.GetString("ridgerush.save", "(none)"));
        }

        [MenuItem("Ridge Rush/Monetization/Enable AdMob (RIDGE_ADMOB)", priority = 60)]
        public static void EnableAdMob() { ToggleDefine("RIDGE_ADMOB", true); }

        [MenuItem("Ridge Rush/Monetization/Disable AdMob", priority = 61)]
        public static void DisableAdMob() { ToggleDefine("RIDGE_ADMOB", false); }

        [MenuItem("Ridge Rush/Monetization/Enable Unity IAP (RIDGE_IAP)", priority = 62)]
        public static void EnableIap() { ToggleDefine("RIDGE_IAP", true); }

        [MenuItem("Ridge Rush/Monetization/Disable Unity IAP", priority = 63)]
        public static void DisableIap() { ToggleDefine("RIDGE_IAP", false); }

        static void ToggleDefine(string symbol, bool on)
        {
            foreach (var target in new[] { NamedBuildTarget.Android, NamedBuildTarget.iOS, NamedBuildTarget.Standalone })
            {
                var defines = PlayerSettings.GetScriptingDefineSymbols(target).Split(';').Where(d => !string.IsNullOrEmpty(d)).ToList();
                if (on && !defines.Contains(symbol)) defines.Add(symbol);
                if (!on) defines.Remove(symbol);
                PlayerSettings.SetScriptingDefineSymbols(target, string.Join(";", defines));
            }
            Debug.Log("[RidgeRush] " + symbol + (on ? " enabled" : " disabled") + ". Make sure the matching SDK/package is installed.");
        }
    }
}
