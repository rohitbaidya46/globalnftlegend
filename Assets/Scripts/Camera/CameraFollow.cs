using System;
using UnityEngine;

namespace RidgeRush
{
    /// <summary>
    /// Smooth side-view follow with look-ahead; zooms out as speed rises. In menus it pans
    /// slowly along the terrain ("attract mode").
    /// </summary>
    [RequireComponent(typeof(Camera))]
    public class CameraFollow : MonoBehaviour
    {
        public Rigidbody2D Target;
        public Vector2 offset = new Vector2(3.2f, 1.4f);
        public float lookAhead = 0.35f;
        public float maxLookAhead = 5f;
        public float smoothTime = 0.16f;
        public float minSize = 6.5f;
        public float maxSize = 10.5f;
        public float speedForMaxZoom = 22f;
        public float zoomSmoothTime = 0.6f;

        public Camera Cam { get; private set; }

        Vector3 _vel;
        float _sizeVel;
        float _lookVel;
        float _look;
        float _shake;
        bool _attract;
        float _attractX;
        float _attractSpeed = 3f;
        Func<float, float> _heightAt;

        void Awake()
        {
            Cam = GetComponent<Camera>();
            Cam.orthographic = true;
            Cam.orthographicSize = minSize;
        }

        public void Follow(Rigidbody2D target, bool snap)
        {
            Target = target;
            _attract = false;
            if (snap && target != null)
            {
                Vector3 p = (Vector3)(target.position + offset);
                p.z = -10f;
                transform.position = p;
                Cam.orthographicSize = minSize;
                _vel = Vector3.zero;
                _look = 0f;
            }
        }

        public void Attract(float startX, Func<float, float> heightAt, float speed = 3f)
        {
            Target = null;
            _attract = true;
            _attractX = startX;
            _heightAt = heightAt;
            _attractSpeed = speed;
            transform.position = new Vector3(startX, heightAt(startX) + 3f, -10f);
            Cam.orthographicSize = minSize + 1f;
        }

        public float AttractX { get { return _attractX; } }
        public bool IsAttract { get { return _attract; } }

        public void Shake(float amount) { _shake = Mathf.Max(_shake, amount); }

        void LateUpdate()
        {
            float dt = Time.unscaledDeltaTime;
            Vector3 desired;
            float desiredSize;

            if (_attract && _heightAt != null)
            {
                _attractX += _attractSpeed * dt;
                // look at the average height around the point for a calm pan
                float h = (_heightAt(_attractX - 6f) + _heightAt(_attractX) + _heightAt(_attractX + 6f)) / 3f;
                desired = new Vector3(_attractX, h + 3f, -10f);
                desiredSize = minSize + 1f;
                transform.position = Vector3.SmoothDamp(transform.position, desired, ref _vel, 0.8f, Mathf.Infinity, dt);
            }
            else if (Target != null)
            {
                Vector2 v = Target.GetVelocity();
                _look = Mathf.SmoothDamp(_look, Mathf.Clamp(v.x * lookAhead, -maxLookAhead * 0.5f, maxLookAhead), ref _lookVel, 0.5f, Mathf.Infinity, dt);
                Vector3 tp = Target.transform.position;
                desired = new Vector3(tp.x + offset.x + _look, tp.y + offset.y, -10f);
                desiredSize = Mathf.Lerp(minSize, maxSize, Mathf.Clamp01(v.magnitude / speedForMaxZoom));
                transform.position = Vector3.SmoothDamp(transform.position, desired, ref _vel, smoothTime, Mathf.Infinity, dt);
            }
            else return;

            Cam.orthographicSize = Mathf.SmoothDamp(Cam.orthographicSize, desiredSize, ref _sizeVel, zoomSmoothTime, Mathf.Infinity, dt);

            if (_shake > 0.001f)
            {
                transform.position += (Vector3)(UnityEngine.Random.insideUnitCircle * _shake);
                _shake = Mathf.MoveTowards(_shake, 0f, dt * 2.5f);
            }
        }

        /// <summary>Left edge of the view in world units.</summary>
        public float LeftEdge { get { return transform.position.x - Cam.orthographicSize * Cam.aspect; } }
        public float RightEdge { get { return transform.position.x + Cam.orthographicSize * Cam.aspect; } }
    }
}
