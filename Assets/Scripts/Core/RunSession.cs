namespace RidgeRush
{
    public enum GameState { Menu, Playing, Paused, Crashing, RunOver }
    public enum EndReason { None, OutOfFuel, DriverDown, Flipped, Quit }

    /// <summary>Everything about the current run. Coins are committed to the wallet when it ends.</summary>
    public class RunSession
    {
        public StageDefinition Stage;
        public VehicleStats Vehicle;
        public int Seed;
        public float StartX;
        public float Distance;
        public float BestBefore;
        public float BestAfter;

        public int CoinsPicked;
        public int BonusCoins;
        /// <summary>Coins already moved into the wallet (a run can end, continue and end again).</summary>
        public int Committed;
        public float DistanceCommitted;

        public bool Continued;
        public bool Doubled;
        public int DoubledAmount;
        public bool NewBest;
        public bool PassedBest;
        public int Flips;
        public int NextMilestone = 1;
        public EndReason EndReason = EndReason.None;

        public int TotalCoins { get { return CoinsPicked + BonusCoins; } }
    }
}
