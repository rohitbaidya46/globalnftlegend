using System;
using UnityEngine;

namespace RidgeRush
{
    /// <summary>Where the JSON blob is stored. Swap or wrap this to add cloud save.</summary>
    public interface ISaveBackend
    {
        bool TryRead(string key, out string json);
        void Write(string key, string json);
        void Delete(string key);
    }

    /// <summary>
    /// Optional remote copy (Google Play Games Saved Games, iCloud, your own server...).
    /// Implement this and call <see cref="SaveSystem.SetCloudProvider"/>; local save keeps working offline.
    /// </summary>
    public interface ICloudSaveProvider
    {
        bool IsSignedIn { get; }
        void Push(string json);
        void Pull(Action<string> onResult);
    }

    public class PlayerPrefsSaveBackend : ISaveBackend
    {
        public bool TryRead(string key, out string json)
        {
            json = PlayerPrefs.GetString(key, null);
            return !string.IsNullOrEmpty(json);
        }

        public void Write(string key, string json)
        {
            PlayerPrefs.SetString(key, json);
            PlayerPrefs.Save();
        }

        public void Delete(string key)
        {
            PlayerPrefs.DeleteKey(key);
            PlayerPrefs.Save();
        }
    }

    /// <summary>
    /// JSON + PlayerPrefs persistence with a backup slot. All gameplay code reads and
    /// writes <see cref="Data"/> and calls <see cref="Save"/> after meaningful changes.
    /// </summary>
    public static class SaveSystem
    {
        const string Key = "ridgerush.save";
        const string BackupKey = "ridgerush.save.bak";

        static ISaveBackend _backend = new PlayerPrefsSaveBackend();
        static ICloudSaveProvider _cloud;
        static SaveData _data;

        public static event Action OnLoaded;
        public static event Action OnSaved;

        public static SaveData Data
        {
            get
            {
                if (_data == null) Load();
                return _data;
            }
        }

        public static void SetBackend(ISaveBackend backend) { _backend = backend ?? new PlayerPrefsSaveBackend(); }

        public static void SetCloudProvider(ICloudSaveProvider cloud)
        {
            _cloud = cloud;
            if (_cloud == null || !_cloud.IsSignedIn) return;
            _cloud.Pull(json =>
            {
                var remote = Parse(json);
                if (remote == null) return;
                _data = SaveData.Merge(Data, remote);
                Save();
                OnLoaded?.Invoke();
            });
        }

        public static void Load()
        {
            string json;
            SaveData loaded = null;
            if (_backend.TryRead(Key, out json)) loaded = Parse(json);
            if (loaded == null && _backend.TryRead(BackupKey, out json))
            {
                loaded = Parse(json);
                if (loaded != null) Debug.LogWarning("[RidgeRush] Primary save unreadable, restored from backup.");
            }
            _data = loaded ?? new SaveData();
            _data.Validate();
            OnLoaded?.Invoke();
        }

        static SaveData Parse(string json)
        {
            if (string.IsNullOrEmpty(json)) return null;
            try
            {
                var d = JsonUtility.FromJson<SaveData>(json);
                if (d != null) d.Validate();
                return d;
            }
            catch (Exception e)
            {
                Debug.LogWarning("[RidgeRush] Could not parse save: " + e.Message);
                return null;
            }
        }

        public static void Save()
        {
            if (_data == null) return;
            _data.lastModifiedUtcTicks = DateTime.UtcNow.Ticks;
            string json = JsonUtility.ToJson(_data);
            string previous;
            if (_backend.TryRead(Key, out previous)) _backend.Write(BackupKey, previous);
            _backend.Write(Key, json);
            if (_cloud != null && _cloud.IsSignedIn) _cloud.Push(json);
            OnSaved?.Invoke();
        }

        public static void ResetAll()
        {
            _backend.Delete(Key);
            _backend.Delete(BackupKey);
            _data = new SaveData();
            _data.Validate();
            Save();
            OnLoaded?.Invoke();
        }

        public static string ExportJson() { return JsonUtility.ToJson(Data, true); }
    }
}
