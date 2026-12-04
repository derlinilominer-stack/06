using UnityEngine;

/// <summary>
/// Generates general/scientist portraits PROCEDURALLY -- zero network calls, zero wait, ever.
/// This is the direct fix for "don't use wiki, downloads are too slow for every country":
/// instead of fetching a real photo per person (what FlagDownloadManager/FocusIconProvider do,
/// and why they're slow), each portrait is a small deterministic bust icon generated from a seed
/// (same seed -> same portrait every time, so it's stable across saves/reloads). It won't look
/// like a real photograph, but it's instant and works fully offline.
///
/// If you later DO want real photos, keep this as the instant fallback and layer a disk-cached
/// downloader on top (same pattern as FlagDownloadManager) that overwrites the sprite once/if a
/// download finishes -- never block gameplay waiting on it.
/// </summary>
public static class PortraitGenerator
{
    private const int Size = 64;

    public static Sprite GenerateGeneralPortrait(int seed, Color accentColor, int rankStars)
    {
        Texture2D tex = BuildBust(seed, accentColor, skinToneVariance: true);
        DrawRankStars(tex, Mathf.Clamp(rankStars, 1, 5));
        tex.Apply();
        return Sprite.Create(tex, new Rect(0, 0, Size, Size), new Vector2(0.5f, 0.5f));
    }

    public static Sprite GenerateScientistPortrait(int seed, Color accentColor)
    {
        Texture2D tex = BuildBust(seed, accentColor, skinToneVariance: true);
        DrawLabBadge(tex);
        tex.Apply();
        return Sprite.Create(tex, new Rect(0, 0, Size, Size), new Vector2(0.5f, 0.5f));
    }

    private static Texture2D BuildBust(int seed, Color accentColor, bool skinToneVariance)
    {
        System.Random rng = new System.Random(seed);
        Texture2D tex = new Texture2D(Size, Size, TextureFormat.RGBA32, false);
        tex.filterMode = FilterMode.Bilinear;

        Color bg = new Color(0.12f, 0.13f, 0.16f);
        Color uniform = Color.Lerp(accentColor, Color.black, 0.35f);
        Color skin = skinToneVariance
            ? new Color(0.55f + (float)rng.NextDouble() * 0.25f, 0.40f + (float)rng.NextDouble() * 0.20f, 0.30f + (float)rng.NextDouble() * 0.15f)
            : new Color(0.75f, 0.60f, 0.48f);
        Color hair = Color.Lerp(Color.black, Color.gray, (float)rng.NextDouble() * 0.6f);

        Vector2 center = new Vector2(Size * 0.5f, Size * 0.42f);
        float headRadius = Size * 0.22f;

        for (int y = 0; y < Size; y++)
        {
            for (int x = 0; x < Size; x++)
            {
                Color pixel = bg;

                // shoulders / uniform (lower trapezoid)
                float shoulderTop = Size * 0.58f;
                if (y < shoulderTop)
                {
                    float widthAtY = Mathf.Lerp(Size * 0.75f, Size * 0.30f, (shoulderTop - y) / (shoulderTop * 0.6f));
                    float left = Size * 0.5f - widthAtY * 0.5f;
                    float right = Size * 0.5f + widthAtY * 0.5f;
                    if (x >= left && x <= right) pixel = uniform;
                }

                // head (circle)
                float dx = x - center.x;
                float dy = y - center.y;
                if (dx * dx + dy * dy <= headRadius * headRadius)
                {
                    pixel = skin;
                    // hair cap on top third of the head circle
                    if (dy < -headRadius * 0.15f) pixel = hair;
                }

                tex.SetPixel(x, y, pixel);
            }
        }
        return tex;
    }

    private static void DrawRankStars(Texture2D tex, int count)
    {
        Color gold = new Color(1f, 0.85f, 0.15f);
        int startX = Size / 2 - (count * 7) / 2;
        int y = Size - 8;
        for (int i = 0; i < count; i++)
        {
            int cx = startX + i * 7;
            for (int dx = -2; dx <= 2; dx++)
                for (int dy = -2; dy <= 2; dy++)
                    if (Mathf.Abs(dx) + Mathf.Abs(dy) <= 2)
                        SafeSet(tex, cx + dx, y + dy, gold);
        }
    }

    private static void DrawLabBadge(Texture2D tex)
    {
        Color glass = new Color(0.55f, 0.85f, 0.95f, 0.9f);
        int cx = Size - 12, cy = 10;
        // tiny flask silhouette: neck + bulb
        for (int dy = -6; dy <= 6; dy++)
        {
            int width = dy < -2 ? 2 : Mathf.Clamp(6 - Mathf.Abs(dy), 2, 6);
            for (int dx = -width; dx <= width; dx++)
                SafeSet(tex, cx + dx, cy + dy, glass);
        }
    }

    private static void SafeSet(Texture2D tex, int x, int y, Color c)
    {
        if (x < 0 || y < 0 || x >= Size || y >= Size) return;
        tex.SetPixel(x, y, c);
    }
}

[System.Serializable]
public class GeneralProfile
{
    public string id;
    public string name;
    public int countryId;
    public int skillLevel; // 1-5, drives rank stars
    public string trait;
    public Sprite portrait;
}

[System.Serializable]
public class ScientistProfile
{
    public string id;
    public string name;
    public int countryId;
    public string specialty; // e.g. "Land Doctrine", "Electronics", "Nuclear"
    public Sprite portrait;
}
