using UnityEngine;

namespace RidgeRush
{
    /// <summary>
    /// Makes the game start from any scene: if no GameManager exists after the first scene
    /// loads, one is created. (The generated Scenes/Main.unity already contains one.)
    /// </summary>
    public static class GameBootstrap
    {
        [RuntimeInitializeOnLoadMethod(RuntimeInitializeLoadType.AfterSceneLoad)]
        static void Boot()
        {
            if (Compat.FindAny<GameManager>() != null) return;
            var go = new GameObject("RidgeRush");
            go.AddComponent<GameManager>();
        }
    }
}
