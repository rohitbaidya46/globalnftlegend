using System.Collections.Generic;
using UnityEngine;

namespace RidgeRush
{
    /// <summary>Signposts every 100 m and a flag at the player's best distance for the stage.</summary>
    public class TrackMarkers
    {
        readonly Transform _root;
        readonly ObjectPool<SpriteRenderer> _signs;
        readonly List<SpriteRenderer> _active = new List<SpriteRenderer>();
        readonly SpriteRenderer _flag;
        TerrainGenerator _terrain;
        float _startX;
        int _nextMarker;

        public const float Interval = 100f;

        public TrackMarkers(Transform parent)
        {
            _root = new GameObject("Markers").transform;
            _root.SetParent(parent, false);
            _signs = new ObjectPool<SpriteRenderer>(CreateSign, 3);

            var flagGo = new GameObject("BestFlag");
            flagGo.transform.SetParent(_root, false);
            _flag = flagGo.AddComponent<SpriteRenderer>();
            _flag.sprite = SpriteFactory.BestFlag();
            _flag.sortingOrder = -3;
            AddLabel(flagGo.transform, new Vector3(0.62f, 2.0f, 0f), 0.09f, new Color(0.13f, 0.16f, 0.2f)).text = "BEST";
            flagGo.SetActive(false);
        }

        SpriteRenderer CreateSign()
        {
            var go = new GameObject("Sign");
            go.transform.SetParent(_root, false);
            var sr = go.AddComponent<SpriteRenderer>();
            sr.sprite = SpriteFactory.SignPost();
            sr.sortingOrder = -3;
            AddLabel(go.transform, new Vector3(0f, 1.78f, 0f), 0.1f, new Color(0.13f, 0.16f, 0.2f));
            return sr;
        }

        static TextMesh AddLabel(Transform parent, Vector3 localPos, float charSize, Color color)
        {
            var go = new GameObject("Label");
            go.transform.SetParent(parent, false);
            go.transform.localPosition = localPos;
            var tm = go.AddComponent<TextMesh>();
            tm.font = Compat.DefaultFont;
            tm.fontSize = 64;
            tm.characterSize = charSize;
            tm.anchor = TextAnchor.MiddleCenter;
            tm.alignment = TextAlignment.Center;
            tm.fontStyle = FontStyle.Bold;
            tm.color = color;
            var mr = go.GetComponent<MeshRenderer>();
            mr.sharedMaterial = Compat.DefaultFont.material;
            mr.sortingOrder = -2;
            return tm;
        }

        public void Begin(TerrainGenerator terrain, float startX, float bestDistance)
        {
            Clear();
            _terrain = terrain;
            _startX = startX;
            _nextMarker = 1;
            if (bestDistance > 20f)
            {
                float x = startX + bestDistance;
                _flag.transform.position = new Vector3(x, terrain.HeightAt(x) - 0.1f, 0f);
                _flag.gameObject.SetActive(true);
            }
        }

        public void Clear()
        {
            foreach (var s in _active) _signs.Release(s);
            _active.Clear();
            _flag.gameObject.SetActive(false);
        }

        public void OnChunkBuilt(float fromX, float toX)
        {
            if (_terrain == null) return;
            while (_startX + _nextMarker * Interval < toX)
            {
                float x = _startX + _nextMarker * Interval;
                var s = _signs.Get();
                s.transform.position = new Vector3(x, _terrain.HeightAt(x) - 0.1f, 0f);
                s.GetComponentInChildren<TextMesh>().text = Mathf.RoundToInt(_nextMarker * Interval) + " m";
                _active.Add(s);
                _nextMarker++;
            }
        }

        public void Cull(float behindX)
        {
            for (int i = _active.Count - 1; i >= 0; i--)
            {
                if (_active[i].transform.position.x < behindX)
                {
                    _signs.Release(_active[i]);
                    _active.RemoveAt(i);
                }
            }
        }
    }
}
