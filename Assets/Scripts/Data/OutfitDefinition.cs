using UnityEngine;

namespace RidgeRush
{
    public enum HeadwearStyle { Helmet, ExplorerHat, Beanie, Striped, Bubble, Golden }

    /// <summary>
    /// A look for Pip, the game's driver: a round-faced, goggle-wearing tinkerer.
    /// Outfits are cosmetic only.
    /// </summary>
    public class OutfitDefinition
    {
        public string id;
        public string nameKey;
        public int cost;
        public HeadwearStyle style;
        public Color headwear;
        public Color headwearAccent;
        public Color jacket;
        public Color scarf;

        public OutfitDefinition(string id, int cost, HeadwearStyle style, string headwear, string accent, string jacket, string scarf)
        {
            this.id = id;
            nameKey = "outfit." + id;
            this.cost = cost;
            this.style = style;
            this.headwear = Compat.Hex(headwear);
            headwearAccent = Compat.Hex(accent);
            this.jacket = Compat.Hex(jacket);
            this.scarf = Compat.Hex(scarf);
        }

        public static readonly Color Skin = new Color(0.96f, 0.79f, 0.63f);
        public static readonly Color Cheek = new Color(0.95f, 0.55f, 0.5f, 0.6f);
        public static readonly Color Ink = new Color(0.13f, 0.16f, 0.2f);
    }
}
