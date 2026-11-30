using UnityEngine;

namespace RidgeRush
{
    /// <summary>
    /// Camera-attached backdrop: sky gradient, sun/planet, and two tiled parallax hill layers.
    /// Scales with the camera's zoom so the composition stays the same.
    /// </summary>
    public class BackgroundRenderer : MonoBehaviour
    {
        const float RefSize = 7f;

        Camera _cam;
        SpriteRenderer _sky, _body;
        readonly SpriteRenderer[] _layers = new SpriteRenderer[2];
        readonly float[] _factor = { 0.1f, 0.25f };
        readonly float[] _baseY = { -6.5f, -8.5f };
        readonly float[] _tileW = { 48f, 36f };
        Transform _root;

        public void Init(Camera cam)
        {
            _cam = cam;
            _root = new GameObject("Background").transform;
            _root.SetParent(cam.transform, false);
            _root.localPosition = new Vector3(0f, 0f, 20f);

            _sky = MakeRenderer("Sky", -100);
            _body = MakeRenderer("SkyBody", -99);
            for (int i = 0; i < 2; i++)
            {
                _layers[i] = MakeRenderer("Hills" + i, -90 + i * 5);
                _layers[i].drawMode = SpriteDrawMode.Tiled;
                _layers[i].tileMode = SpriteTileMode.Continuous;
            }
        }

        SpriteRenderer MakeRenderer(string name, int order)
        {
            var go = new GameObject(name);
            go.transform.SetParent(_root, false);
            var sr = go.AddComponent<SpriteRenderer>();
            sr.sortingOrder = order;
            return sr;
        }

        public void ApplyStage(StageDefinition stage)
        {
            _cam.backgroundColor = stage.skyBottom;
            _sky.sprite = SpriteFactory.SkyGradient(stage);
            _body.sprite = SpriteFactory.SkyBodySprite(stage.skyBody);
            _body.transform.localPosition = new Vector3(RefSize * 0.9f, RefSize * 0.45f, 0f);
            _layers[0].sprite = SpriteFactory.HillsTile(stage.id + "_far", stage.farHills, _tileW[0], 12f, stage.id.GetHashCode(), 0.6f);
            _layers[1].sprite = SpriteFactory.HillsTile(stage.id + "_near", stage.nearHills, _tileW[1], 10f, stage.id.GetHashCode() + 7, 1f);
            Layout();
        }

        void Layout()
        {
            float aspect = Mathf.Max(1f, _cam.aspect);
            float viewW = RefSize * 2f * aspect;
            float viewH = RefSize * 2f;
            if (_sky.sprite != null)
            {
                Vector2 size = _sky.sprite.bounds.size;
                _sky.transform.localScale = new Vector3(viewW * 1.3f / size.x, viewH * 1.3f / size.y, 1f);
            }
            for (int i = 0; i < 2; i++)
            {
                if (_layers[i].sprite == null) continue;
                float h = _layers[i].sprite.bounds.size.y;
                _layers[i].size = new Vector2(viewW + _tileW[i] * 2f, h);
            }
        }

        void LateUpdate()
        {
            if (_cam == null) return;
            float s = _cam.orthographicSize / RefSize;
            _root.localScale = new Vector3(s, s, 1f);
            Layout();
            float camX = _cam.transform.position.x;
            for (int i = 0; i < 2; i++)
            {
                float offset = Mathf.Repeat(camX * _factor[i] / s, _tileW[i]);
                _layers[i].transform.localPosition = new Vector3(-offset, _baseY[i], 0f);
            }
        }
    }
}
