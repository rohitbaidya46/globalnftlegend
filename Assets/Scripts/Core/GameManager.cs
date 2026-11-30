using System.Collections;
using UnityEngine;

namespace RidgeRush
{
    /// <summary>
    /// Top-level flow: Splash → Menu (attract-mode terrain) → Run → Run Over, plus pause,
    /// continue, double coins and records. Creates every subsystem at startup so the game
    /// needs no hand-built scene content.
    /// </summary>
    public class GameManager : MonoBehaviour
    {
        public static GameManager Instance { get; private set; }

        public GameState State { get; private set; }
        public RunSession Session { get; private set; }
        public VehicleController Vehicle { get; private set; }
        public StageDefinition MenuStage { get; private set; }
        public VehicleStats MenuVehicle { get; set; }
        public TerrainGenerator Terrain { get { return _terrain; } }

        const int MenuSeed = 424242;
        const float EarthGravity = 9.81f;

        TerrainGenerator _terrain;
        CameraFollow _cam;
        BackgroundRenderer _bg;
        PickupSpawner _pickups;
        TrackMarkers _markers;
        Transform _world;
        UIManager _ui;
        AudioManager _audio;
        float _flipTimer;
        Coroutine _crashRoutine;

        void Awake()
        {
            if (Instance != null && Instance != this) { Destroy(gameObject); return; }
            Instance = this;

#if UNITY_WEBGL && !UNITY_EDITOR
            Application.targetFrameRate = -1; // the browser paces frames
#else
            Application.targetFrameRate = 60;
            QualitySettings.vSyncCount = 0;
#endif
            Screen.sleepTimeout = SleepTimeout.NeverSleep;
            Screen.autorotateToPortrait = false;
            Screen.autorotateToPortraitUpsideDown = false;
            Screen.autorotateToLandscapeLeft = true;
            Screen.autorotateToLandscapeRight = true;
            Screen.orientation = ScreenOrientation.AutoRotation;
            Time.fixedDeltaTime = 1f / 60f;
            Physics2D.velocityIterations = 10;
            Physics2D.positionIterations = 4;
#if ENABLE_LEGACY_INPUT_MANAGER
            Input.multiTouchEnabled = true;
#endif

            SaveSystem.Load();
            Loc.Init();
            GameDatabase.EnsureLoaded();

            SetupCamera();

            _world = new GameObject("World").transform;
            _terrain = new GameObject("Terrain").AddComponent<TerrainGenerator>();
            _terrain.transform.SetParent(_world, false);
            _pickups = new PickupSpawner(_world);
            _markers = new TrackMarkers(_world);
            _terrain.OnChunkBuilt += HandleChunkBuilt;
            _pickups.OnCollected += HandlePickup;

            gameObject.AddComponent<Effects>();
            _audio = gameObject.AddComponent<AudioManager>();
            gameObject.AddComponent<AdsManager>();
            gameObject.AddComponent<IAPManager>();
            _ui = gameObject.AddComponent<UIManager>();

            MenuStage = GameDatabase.Stage(SaveSystem.Data.selectedStage);
            MenuVehicle = GameDatabase.Vehicle(SaveSystem.Data.selectedVehicle);
            EnterMenuWorld();
            _ui.Show(ScreenId.Splash);
        }

        void SetupCamera()
        {
            Camera cam = Camera.main;
            if (cam == null)
            {
                var go = new GameObject("Main Camera");
                go.tag = "MainCamera";
                cam = go.AddComponent<Camera>();
            }
            if (Compat.FindAny<AudioListener>() == null) cam.gameObject.AddComponent<AudioListener>();
            cam.clearFlags = CameraClearFlags.SolidColor;
            cam.orthographic = true;
            cam.nearClipPlane = 0.3f;
            cam.farClipPlane = 100f;
            cam.transform.position = new Vector3(0f, 0f, -10f);
            cam.transform.rotation = Quaternion.identity;
            _cam = cam.GetComponent<CameraFollow>();
            if (_cam == null) _cam = cam.gameObject.AddComponent<CameraFollow>();
            _bg = cam.GetComponent<BackgroundRenderer>();
            if (_bg == null) _bg = cam.gameObject.AddComponent<BackgroundRenderer>();
            _bg.Init(cam);
        }

        // ================================================================== menu

        void EnterMenuWorld()
        {
            State = GameState.Menu;
            Time.timeScale = 1f;
            Physics2D.gravity = new Vector2(0f, -EarthGravity);
            if (Effects.Instance != null) { Effects.Instance.SetStageGravity(1f); Effects.Instance.ClearAll(); }
            _terrain.Begin(MenuStage, MenuSeed);
            _bg.ApplyStage(MenuStage);
            _cam.Attract(0f, _terrain.HeightAt, 3f);
            if (_audio != null) _audio.PlayMusic(MenuStage);
        }

        public void OnSplashFinished()
        {
            _ui.Show(ScreenId.MainMenu);
        }

        /// <summary>Stage select changed: show that stage behind the menus.</summary>
        public void SetMenuStage(StageDefinition stage)
        {
            if (stage == MenuStage) return;
            MenuStage = stage;
            if (State == GameState.Menu) EnterMenuWorld();
        }

        public void OnBackUnhandled() { }

        public void OnProgressReset()
        {
            CleanupRun();
            MenuStage = GameDatabase.Stage(SaveSystem.Data.selectedStage);
            MenuVehicle = GameDatabase.Vehicle(SaveSystem.Data.selectedVehicle);
            EnterMenuWorld();
            _ui.Show(ScreenId.MainMenu);
            CoinManager.NotifyChanged();
        }

        // ================================================================== run lifecycle

        public void StartRun()
        {
            var data = SaveSystem.Data;
            var stage = GameDatabase.Stage(data.selectedStage);
            if (!CoinManager.IsStageUnlocked(stage)) stage = GameDatabase.Stages[0];
            var vehicle = GameDatabase.Vehicle(data.selectedVehicle);
            if (!CoinManager.IsVehicleUnlocked(vehicle)) vehicle = GameDatabase.Vehicles[0];
            var outfit = GameDatabase.Outfit(data.selectedOutfit);

            CleanupRun();
            Time.timeScale = 1f;
            Physics2D.gravity = new Vector2(0f, -EarthGravity * stage.gravityScale);
            if (Effects.Instance != null) { Effects.Instance.SetStageGravity(stage.gravityScale); Effects.Instance.ClearAll(); }

            int seed = Random.Range(1, int.MaxValue);
            Session = new RunSession
            {
                Stage = stage,
                Vehicle = vehicle,
                Seed = seed,
                BestBefore = data.GetBest(stage.id),
            };
            _pickups.Begin(_terrain, stage, seed);
            _markers.Begin(_terrain, 0f, Session.BestBefore);
            _terrain.Begin(stage, seed);
            _bg.ApplyStage(stage);

            Vector2 spawn = VehicleBuilder.SpawnPosition(vehicle, _terrain, 0f);
            Session.StartX = spawn.x;
            Vehicle = VehicleBuilder.Build(vehicle, outfit, stage, spawn, _world);
            Vehicle.OnHeadHit += HandleHeadHit;
            Vehicle.OnLanded += HandleLanded;
            Vehicle.OnScrape += HandleScrape;
            Vehicle.Tricks.OnTrick += HandleTrick;

            _cam.Follow(Vehicle.Body, true);
            _audio.PlayMusic(stage);
            _audio.StartEngine(vehicle);
            DriveInput.Reset();
            _flipTimer = 0f;
            data.totalRuns++;

            State = GameState.Playing;
            _ui.ClearToasts();
            _ui.Show(ScreenId.Hud);
        }

        void CleanupRun()
        {
            if (_crashRoutine != null) { StopCoroutine(_crashRoutine); _crashRoutine = null; }
            if (Vehicle != null)
            {
                Vehicle.OnHeadHit -= HandleHeadHit;
                Vehicle.OnLanded -= HandleLanded;
                Vehicle.OnScrape -= HandleScrape;
                if (Vehicle.Tricks != null) Vehicle.Tricks.OnTrick -= HandleTrick;
                Vehicle.DestroyRig();
                Vehicle = null;
            }
            Session = null;
            _pickups.Clear();
            _markers.Clear();
            if (_audio != null) _audio.StopEngine();
            DriveInput.Reset();
            if (_ui != null) _ui.ClearToasts();
        }

        void HandleChunkBuilt(float fromX, float toX)
        {
            if (Session == null) return; // menu terrain has no pickups
            _pickups.OnChunkBuilt(fromX, toX);
            _markers.OnChunkBuilt(fromX, toX);
        }

        void Update()
        {
            if (State == GameState.Menu)
            {
                _terrain.UpdateFocus(_cam.transform.position.x);
                return;
            }
            if (Vehicle == null || Session == null) return;

            if (State == GameState.Playing || State == GameState.Crashing)
            {
                float x = Vehicle.X;
                _terrain.UpdateFocus(x);
                float behind = _cam.LeftEdge - 12f;
                _pickups.Cull(behind);
                _markers.Cull(behind);

                float d = x - Session.StartX;
                if (d > Session.Distance) Session.Distance = d;
                _audio.UpdateEngine(Vehicle.Rpm01, Vehicle.Throttle, Vehicle.EngineRunning);
            }

            if (State == GameState.Playing)
            {
                CheckMilestones();
                CheckEndConditions(Time.deltaTime);
            }
        }

        void CheckMilestones()
        {
            var s = Session;
            if (s.Distance >= s.NextMilestone * TrackMarkers.Interval)
            {
                _ui.ShowToast(Mathf.RoundToInt(s.NextMilestone * TrackMarkers.Interval) + " m", Color.white, 64, 260f, 1.1f);
                s.NextMilestone++;
            }
            if (!s.PassedBest && s.BestBefore > 20f && s.Distance > s.BestBefore)
            {
                s.PassedBest = true;
                _ui.ShowToast(Loc.T("passed_best"), UIFactory.Gold, 76, 120f, 2f);
                _audio.Play(Sfx.Bonus);
                Haptics.Vibrate(40, 0.5f);
            }
        }

        void CheckEndConditions(float dt)
        {
            var v = Vehicle;
            if (!v.Fuel.HasFuel)
            {
                bool stopped = v.Speed < 0.4f && v.Grounded;
                if ((stopped && v.Fuel.TimeEmpty > 1.2f) || v.Fuel.TimeEmpty > 8f)
                {
                    EndRun(EndReason.OutOfFuel);
                    return;
                }
            }
            if (v.Tilt > 110f && v.Speed < 1.2f)
            {
                _flipTimer += dt;
                if (_flipTimer > 2.5f) EndRun(EndReason.Flipped);
            }
            else _flipTimer = 0f;
        }

        void HandleHeadHit(Vector2 point)
        {
            if (State != GameState.Playing) return;
            State = GameState.Crashing;
            _audio.Play(Sfx.Crash);
            Haptics.Crash();
            _cam.Shake(0.35f);
            if (Effects.Instance != null) Effects.Instance.Crash(point, Vehicle.Stats.bodyColor, Session.Stage.particles, Session.Stage.particleColor);
            _crashRoutine = StartCoroutine(CrashSequence());
        }

        IEnumerator CrashSequence()
        {
            Time.timeScale = 0.35f;
            yield return new WaitForSecondsRealtime(0.9f);
            Time.timeScale = 1f;
            yield return new WaitForSecondsRealtime(0.3f);
            _crashRoutine = null;
            EndRun(EndReason.DriverDown);
        }

        void EndRun(EndReason reason)
        {
            if (Session == null || State == GameState.RunOver) return;
            Session.EndReason = reason;
            State = GameState.RunOver;
            Time.timeScale = 1f;
            Vehicle.InputEnabled = false;
            Vehicle.Fuel.Draining = false;
            DriveInput.Reset();
            FinalizeRunData();
            _audio.StopEngine();
            _ui.Show(ScreenId.RunOver);
        }

        /// <summary>Commits coins, the distance record and lifetime stats. Safe to call repeatedly.</summary>
        void FinalizeRunData()
        {
            var s = Session;
            if (s == null) return;
            var data = SaveSystem.Data;

            int pending = s.TotalCoins - s.Committed;
            if (pending > 0) CoinManager.Add(pending, false);
            s.Committed = s.TotalCoins;

            if (data.SubmitDistance(s.Stage.id, s.Distance)) s.NewBest = true;
            s.BestAfter = Mathf.Max(s.BestBefore, s.Distance);

            data.totalDistance += Mathf.Max(0f, s.Distance - s.DistanceCommitted);
            s.DistanceCommitted = s.Distance;
            data.totalFlips += s.Flips;
            s.Flips = 0;
            SaveSystem.Save();
        }

        // ================================================================== player actions

        public void Pause()
        {
            if (State != GameState.Playing) return;
            State = GameState.Paused;
            Time.timeScale = 0f;
            DriveInput.Reset();
            _audio.SetPaused(true);
            _ui.Show(ScreenId.Pause);
        }

        public void Resume()
        {
            if (State != GameState.Paused) return;
            State = GameState.Playing;
            Time.timeScale = 1f;
            _audio.SetPaused(false);
            _ui.HideOverlay();
        }

        public void Restart()
        {
            if (State == GameState.Playing || State == GameState.Paused || State == GameState.Crashing) FinalizeRunData();
            StartRun();
        }

        public void QuitToMenu() { LeaveRun(ScreenId.MainMenu); }
        public void GoToGarage() { LeaveRun(ScreenId.VehicleSelect); }

        void LeaveRun(ScreenId target)
        {
            if (State == GameState.Playing || State == GameState.Paused || State == GameState.Crashing) FinalizeRunData();
            Time.timeScale = 1f;
            if (Session != null) MenuStage = Session.Stage;
            CleanupRun();
            EnterMenuWorld();
            _ui.Show(target);
        }

        public void RequestDoubleCoins()
        {
            var s = Session;
            if (s == null || s.Doubled || State != GameState.RunOver) return;
            AdsManager.Instance.ShowRewarded(AdsManager.PlacementDoubleCoins, ok =>
            {
                if (Session != s) return;
                if (ok && !s.Doubled)
                {
                    s.Doubled = true;
                    s.DoubledAmount = s.TotalCoins;
                    CoinManager.Add(s.DoubledAmount);
                    _audio.Play(Sfx.Purchase);
                    _ui.ShowToast(Loc.T("doubled"), UIFactory.Gold, 64, 380f);
                }
                else if (!ok) _ui.ShowToast(Loc.T("ad_unavailable"), UIFactory.Red, 48, 380f);
                _ui.Rebuild(ScreenId.RunOver);
            });
        }

        public void RequestContinue()
        {
            var s = Session;
            if (s == null || s.Continued || State != GameState.RunOver) return;
            AdsManager.Instance.ShowRewarded(AdsManager.PlacementContinue, ok =>
            {
                if (Session != s || State != GameState.RunOver) return;
                if (!ok)
                {
                    _ui.ShowToast(Loc.T("ad_unavailable"), UIFactory.Red, 48, 380f);
                    return;
                }
                ContinueRun();
            });
        }

        void ContinueRun()
        {
            var s = Session;
            s.Continued = true;
            s.EndReason = EndReason.None;
            Vehicle.Fuel.Refill();
            Vehicle.Fuel.Draining = true;
            if (Vehicle.Crashed || Vehicle.Tilt > 60f) Vehicle.ResetAt(Vehicle.X, _terrain);
            Vehicle.InputEnabled = true;
            _flipTimer = 0f;
            DriveInput.Reset();
            State = GameState.Playing;
            _audio.StartEngine(s.Vehicle);
            _ui.HideOverlay();
            _ui.ShowToast(Loc.T("refueled"), UIFactory.Green, 64);
        }

        // ================================================================== gameplay events

        void HandlePickup(Pickup p, VehicleController v)
        {
            if (State != GameState.Playing || Session == null) return;
            if (p.Kind == PickupKind.Coin)
            {
                Session.CoinsPicked += p.Value;
                _audio.PlayCoin();
                if (Effects.Instance != null) Effects.Instance.CoinSparkle(p.transform.position, UIFactory.Gold);
            }
            else
            {
                v.Fuel.Refill();
                _audio.Play(Sfx.Fuel);
                Haptics.Vibrate(30, 0.4f);
                _ui.ShowToast(Loc.T("refueled"), UIFactory.Green, 54, 220f, 1f);
            }
        }

        void HandleTrick(TrickType type, int coins, float detail)
        {
            if (State != GameState.Playing || Session == null || coins <= 0) return;
            Session.BonusCoins += coins;
            string label;
            switch (type)
            {
                case TrickType.AirTime: label = Loc.T("air_time", detail); break;
                case TrickType.BackFlip: label = Loc.T("back_flip") + (detail > 1 ? " x" + (int)detail : ""); Session.Flips += (int)detail; break;
                case TrickType.FrontFlip: label = Loc.T("front_flip") + (detail > 1 ? " x" + (int)detail : ""); Session.Flips += (int)detail; break;
                default: label = Loc.T("close_call"); break;
            }
            _ui.ShowToast(label + "  +" + coins, type == TrickType.CloseCall ? UIFactory.Orange : UIFactory.Gold, 62, 160f, 1.5f);
            _audio.Play(Sfx.Bonus, 0.8f);
        }

        void HandleLanded(float impact)
        {
            if (Vehicle == null) return;
            float k = Mathf.Clamp01(impact / 12f);
            Haptics.Landing(k);
            if (impact > 3f) _audio.Play(Sfx.Land, Mathf.Lerp(0.4f, 1f, k));
            _cam.Shake(Mathf.Lerp(0f, 0.18f, k));
            if (Effects.Instance != null && Session != null)
            {
                for (int i = 0; i < Vehicle.Wheels.Length; i++)
                {
                    Vector2 p = Vehicle.Wheels[i].position + Vector2.down * Vehicle.Stats.wheels[i].radius;
                    Effects.Instance.Burst(p, Session.Stage.particles, Session.Stage.particleColor, Mathf.RoundToInt(Mathf.Lerp(3, 10, k)), 2.5f);
                }
            }
        }

        void HandleScrape(Vector2 point, float speed)
        {
            if (Effects.Instance != null) Effects.Instance.Sparks(point, Mathf.Clamp(Mathf.RoundToInt(speed), 2, 8));
        }

        // ================================================================== app lifecycle

        void OnApplicationPause(bool paused)
        {
            if (!paused) return;
            if (State == GameState.Playing) Pause();
            SaveSystem.Save();
        }

        void OnApplicationQuit()
        {
            SaveSystem.Save();
        }
    }
}
