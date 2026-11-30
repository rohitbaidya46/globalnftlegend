using System.IO;
using System.Linq;
using UnityEditor;
using UnityEditor.Build.Reporting;
using UnityEngine;

namespace RidgeRush.EditorTools
{
    /// <summary>
    /// Builds the browser (WebGL) version into the WebBuild/ folder at the project root.
    /// Commit and push WebBuild/, then run deploy/update.sh on the VPS.
    /// Batch mode:  Unity -batchmode -quit -projectPath . -executeMethod RidgeRush.EditorTools.WebGLBuilder.BuildWebGL
    /// </summary>
    public static class WebGLBuilder
    {
        public const string OutputDir = "WebBuild";

        [MenuItem("Ridge Rush/Build WebGL for VPS", priority = 80)]
        public static void BuildWebGL()
        {
            RidgeRushSetup.RunSetup(false); // make sure the scene + assets exist

            // Uncompressed files + on-the-fly compression by the web server: works with Caddy,
            // nginx and Apache without any special Content-Encoding headers.
            PlayerSettings.WebGL.compressionFormat = WebGLCompressionFormat.Disabled;
            PlayerSettings.WebGL.decompressionFallback = false;
            PlayerSettings.WebGL.dataCaching = true;
            PlayerSettings.WebGL.template = "PROJECT:RidgeRush";
            PlayerSettings.runInBackground = false;

            var scenes = EditorBuildSettings.scenes.Where(s => s.enabled).Select(s => s.path).ToArray();
            if (scenes.Length == 0)
            {
                Fail("No scenes in Build Settings. Run 'Ridge Rush > Setup Project' first.");
                return;
            }

            if (Directory.Exists(OutputDir)) Directory.Delete(OutputDir, true);
            var report = BuildPipeline.BuildPlayer(new BuildPlayerOptions
            {
                scenes = scenes,
                locationPathName = OutputDir,
                target = BuildTarget.WebGL,
                options = BuildOptions.None,
            });

            if (report.summary.result != BuildResult.Succeeded)
            {
                Fail("WebGL build failed: " + report.summary.result + ". See the Console for details.");
                return;
            }

            string size = (report.summary.totalSize / (1024f * 1024f)).ToString("0.0");
            Debug.Log("[RidgeRush] WebGL build ready in " + Path.GetFullPath(OutputDir) + " (" + size + " MB).");
            if (!Application.isBatchMode)
                EditorUtility.DisplayDialog("Ridge Rush",
                    "WebGL build ready in the WebBuild folder (" + size + " MB).\n\n" +
                    "Next: commit and push WebBuild to GitHub, then on the VPS run:\n" +
                    "SITE_DIR=WebBuild bash /opt/globalnftlegend/deploy/install.sh", "OK");
        }

        static void Fail(string message)
        {
            Debug.LogError("[RidgeRush] " + message);
            if (Application.isBatchMode) EditorApplication.Exit(1);
            else EditorUtility.DisplayDialog("Ridge Rush", message, "OK");
        }
    }
}
