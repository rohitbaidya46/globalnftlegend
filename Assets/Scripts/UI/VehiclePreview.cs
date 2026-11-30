using UnityEngine;
using UnityEngine.UI;

namespace RidgeRush
{
    /// <summary>Assembles a vehicle (body, wheels, Pip) out of UI Images for menus.</summary>
    public static class VehiclePreview
    {
        public static RectTransform Build(Transform parent, VehicleStats v, OutfitDefinition outfit, float pxPerUnit, bool silhouette)
        {
            var root = UIFactory.Rect(parent, "Preview_" + v.id);
            root.Place(new Vector2(0.5f, 0.5f), Vector2.zero, Vector2.zero);
            // centre vertically between the lowest wheel and the top of the head
            float top = v.headPosition.y + v.headRadius;
            float bottom = v.LowestWheelPoint;
            var content = UIFactory.Rect(root, "Content");
            content.Place(new Vector2(0.5f, 0.5f), new Vector2(0f, -(top + bottom) * 0.5f * pxPerUnit), Vector2.zero);

            Color tint = silhouette ? new Color(0.1f, 0.12f, 0.16f, 0.9f) : Color.white;
            if (!v.driverInFront) Add(content, VehicleArt.Torso(v, outfit), Vector2.zero, pxPerUnit, tint);
            Add(content, VehicleArt.Body(v), Vector2.zero, pxPerUnit, tint);
            if (v.driverInFront) Add(content, VehicleArt.Torso(v, outfit), Vector2.zero, pxPerUnit, tint);
            Add(content, VehicleArt.Head(outfit, v.headRadius, false), v.headPosition, pxPerUnit, tint);
            foreach (var w in v.wheels) Add(content, VehicleArt.Wheel(v, w.radius), w.anchor, pxPerUnit, tint);
            return root;
        }

        public static Image Add(Transform parent, Sprite sprite, Vector2 unitPos, float pxPerUnit, Color tint)
        {
            var img = UIFactory.Image(parent, sprite.name, tint, sprite);
            img.type = Image.Type.Simple;
            img.raycastTarget = false;
            var rt = img.rectTransform;
            Vector2 sizeUnits = sprite.rect.size / sprite.pixelsPerUnit;
            Vector2 pivot = new Vector2(sprite.pivot.x / sprite.rect.width, sprite.pivot.y / sprite.rect.height);
            rt.anchorMin = rt.anchorMax = new Vector2(0.5f, 0.5f);
            rt.pivot = pivot;
            rt.sizeDelta = sizeUnits * pxPerUnit;
            rt.anchoredPosition = unitPos * pxPerUnit;
            return img;
        }

        /// <summary>Just Pip's head, for the wardrobe screen.</summary>
        public static Image Head(Transform parent, OutfitDefinition outfit, float px)
        {
            var sprite = VehicleArt.Head(outfit, 0.3f, false);
            return Add(parent, sprite, Vector2.zero, px, Color.white);
        }
    }
}
