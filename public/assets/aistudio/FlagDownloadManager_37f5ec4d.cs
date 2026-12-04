using UnityEngine;
using UnityEngine.Networking;
using System;
using System.Collections;
using System.Collections.Generic;
using System.IO;

public class FlagDownloadManager : MonoBehaviour
{
    public static FlagDownloadManager Instance { get; private set; }

    private static readonly Dictionary<string, Sprite> memoryCache = new Dictionary<string, Sprite>();
    private string diskCacheDir;

    // ISO mapping for all 30 Major Countries
    private static readonly Dictionary<string, string> countryIsoCodes = new Dictionary<string, string>(StringComparer.OrdinalIgnoreCase)
    {
        { "united states", "us" }, { "usa", "us" }, { "russia", "ru" }, { "soviet union", "ru" },
        { "germany", "de" }, { "united kingdom", "gb" }, { "uk", "gb" }, { "england", "gb" },
        { "france", "fr" }, { "japan", "jp" }, { "italy", "it" }, { "china", "cn" },
        { "poland", "pl" }, { "canada", "ca" }, { "australia", "au" }, { "india", "in" },
        { "turkey", "tr" }, { "spain", "es" }, { "brazil", "br" }, { "sweden", "se" },
        { "netherlands", "nl" }, { "mexico", "mx" }, { "iran", "ir" }, { "egypt", "eg" },
        { "romania", "ro" }, { "yugoslavia", "rs" }, { "greece", "gr" }, { "south africa", "za" },
        { "argentina", "ar" }, { "finland", "fi" }, { "norway", "no" }, { "portugal", "pt" },
        { "hungary", "hu" }, { "czechia", "cz" }, { "czechoslovakia", "cz" }
    };

    // Alt-History URLs for major ideological revolutions
    private static readonly Dictionary<string, string> altIdeologyFlags = new Dictionary<string, string>(StringComparer.OrdinalIgnoreCase)
    {
        { "united states_communist", "https://upload.wikimedia.org/wikipedia/commons/thumb/d/d4/Flag_of_the_Communist_Party_USA.svg/320px-Flag_of_the_Communist_Party_USA.svg.png" },
        { "united states_fascist", "https://upload.wikimedia.org/wikipedia/commons/thumb/3/30/Flag_of_the_American_Bund.svg/320px-Flag_of_the_American_Bund.svg.png" },
        { "united states_monarchist", "https://upload.wikimedia.org/wikipedia/commons/thumb/e/e0/Grand_Union_Flag.svg/320px-Grand_Union_Flag.svg.png" },

        { "russia_communist", "https://upload.wikimedia.org/wikipedia/commons/thumb/a/a9/Flag_of_the_Soviet_Union.svg/320px-Flag_of_the_Soviet_Union.svg.png" },
        { "soviet union_communist", "https://upload.wikimedia.org/wikipedia/commons/thumb/a/a9/Flag_of_the_Soviet_Union.svg/320px-Flag_of_the_Soviet_Union.svg.png" },
        { "russia_monarchist", "https://upload.wikimedia.org/wikipedia/commons/thumb/0/00/Flag_of_the_Russian_Empire_%28black-yellow-white%29.svg/320px-Flag_of_the_Russian_Empire_%28black-yellow-white%29.svg.png" },

        { "germany_communist", "https://upload.wikimedia.org/wikipedia/commons/thumb/a/a1/Flag_of_East_Germany.svg/320px-Flag_of_East_Germany.svg.png" },
        { "germany_monarchist", "https://upload.wikimedia.org/wikipedia/commons/thumb/e/ec/Flag_of_the_German_Empire.svg/320px-Flag_of_the_German_Empire.svg.png" },

        { "united kingdom_communist", "https://upload.wikimedia.org/wikipedia/commons/thumb/6/69/Flag_of_the_Communist_Party_of_Britain.svg/320px-Flag_of_the_Communist_Party_of_Britain.svg.png" },
        { "united kingdom_republican", "https://upload.wikimedia.org/wikipedia/commons/thumb/9/91/British_Republican_Flag.svg/320px-British_Republican_Flag.svg.png" },

        { "france_communist", "https://upload.wikimedia.org/wikipedia/commons/thumb/a/a2/Flag_of_the_French_Communist_Party.svg/320px-Flag_of_the_French_Communist_Party.svg.png" },
        { "france_monarchist", "https://upload.wikimedia.org/wikipedia/commons/thumb/b/b1/Royal_Standard_of_the_King_of_France.svg/320px-Royal_Standard_of_the_King_of_France.svg.png" },

        { "spain_communist", "https://upload.wikimedia.org/wikipedia/commons/thumb/9/95/Flag_of_the_Second_Spanish_Republic.svg/320px-Flag_of_the_Second_Spanish_Republic.svg.png" },
        { "italy_communist", "https://upload.wikimedia.org/wikipedia/commons/thumb/0/09/Flag_of_the_Italian_Communist_Party.svg/320px-Flag_of_the_Italian_Communist_Party.svg.png" },
        { "japan_communist", "https://upload.wikimedia.org/wikipedia/commons/thumb/7/77/Flag_of_the_Japanese_Communist_Party.svg/320px-Flag_of_the_Japanese_Communist_Party.svg.png" },
        { "china_monarchist", "https://upload.wikimedia.org/wikipedia/commons/thumb/0/00/Flag_of_the_Qing_dynasty_%281889%E2%80%931912%29.svg/320px-Flag_of_the_Qing_dynasty_%281889%E2%80%931912%29.svg.png" }
    };

    void Awake()
    {
        if (Instance == null) Instance = this;
        else { Destroy(gameObject); return; }

        diskCacheDir = Path.Combine(Application.persistentDataPath, "DownloadedFlags");
        if (!Directory.Exists(diskCacheDir)) Directory.CreateDirectory(diskCacheDir);
    }

    public void GetFlag(string countryName, string ideology, Action<Sprite> onComplete)
    {
        if (string.IsNullOrEmpty(countryName)) { onComplete?.Invoke(null); return; }

        string cleanName = countryName.Trim().ToLower();
        string cleanIdeo = string.IsNullOrEmpty(ideology) ? "neutral" : ideology.Trim().ToLower();
        string cacheKey = $"{cleanName}_{cleanIdeo}";

        if (memoryCache.TryGetValue(cacheKey, out Sprite cached))
        {
            onComplete?.Invoke(cached);
            return;
        }

        string localPath = Path.Combine(diskCacheDir, $"{cacheKey.Replace(" ", "_")}.png");
        if (File.Exists(localPath))
        {
            byte[] bytes = File.ReadAllBytes(localPath);
            Texture2D tex = new Texture2D(2, 2);
            if (tex.LoadImage(bytes))
            {
                Sprite sp = Sprite.Create(tex, new Rect(0, 0, tex.width, tex.height), new Vector2(0.5f, 0.5f));
                memoryCache[cacheKey] = sp;
                onComplete?.Invoke(sp);
                return;
            }
        }

        string downloadUrl = DetermineFlagUrl(cleanName, cleanIdeo);
        if (!string.IsNullOrEmpty(downloadUrl))
        {
            StartCoroutine(DownloadFlagRoutine(downloadUrl, cacheKey, localPath, cleanName, cleanIdeo, onComplete));
        }
        else
        {
            Sprite procedural = CreateProceduralIdeologyFlag(cleanName, cleanIdeo);
            memoryCache[cacheKey] = procedural;
            onComplete?.Invoke(procedural);
        }
    }

    private string DetermineFlagUrl(string country, string ideology)
    {
        string comboKey = $"{country}_{ideology}";
        if (altIdeologyFlags.TryGetValue(comboKey, out string url)) return url;

        if (countryIsoCodes.TryGetValue(country, out string iso))
        {
            return $"https://flagcdn.com/w320/{iso}.png";
        }
        return null;
    }

    private IEnumerator DownloadFlagRoutine(string url, string cacheKey, string diskPath, string country, string ideology, Action<Sprite> onComplete)
    {
        using (UnityWebRequest req = UnityWebRequestTexture.GetTexture(url))
        {
            req.SetRequestHeader("User-Agent", "Mozilla/5.0 (Windows NT 10.0; Win64; x64) Chrome/115.0.0.0 Safari/537.36");
            yield return req.SendWebRequest();

            if (req.result == UnityWebRequest.Result.Success)
            {
                Texture2D downloadedTex = DownloadHandlerTexture.GetContent(req);

                if (!ideology.Equals("neutral", StringComparison.OrdinalIgnoreCase) && !altIdeologyFlags.ContainsKey($"{country}_{ideology}"))
                {
                    ApplyIdeologyEmblem(downloadedTex, ideology);
                }

                try { File.WriteAllBytes(diskPath, downloadedTex.EncodeToPNG()); } catch { }

                Sprite sp = Sprite.Create(downloadedTex, new Rect(0, 0, downloadedTex.width, downloadedTex.height), new Vector2(0.5f, 0.5f));
                memoryCache[cacheKey] = sp;
                onComplete?.Invoke(sp);
            }
            else
            {
                Sprite fallback = CreateProceduralIdeologyFlag(country, ideology);
                memoryCache[cacheKey] = fallback;
                onComplete?.Invoke(fallback);
            }
        }
    }

    private void ApplyIdeologyEmblem(Texture2D tex, string ideology)
    {
        Color col = ideology.Contains("communist") ? Color.red : (ideology.Contains("monarch") ? new Color(1f, 0.84f, 0f) : Color.black);
        int w = tex.width;
        int h = tex.height;
        int cantonW = w / 4;
        int cantonH = h / 4;

        for (int x = 6; x < cantonW; x++)
        {
            for (int y = h - cantonH; y < h - 6; y++)
            {
                if (x == 6 || x == cantonW - 1 || y == h - cantonH || y == h - 7)
                    tex.SetPixel(x, y, col);
            }
        }
        tex.Apply();
    }

    private Sprite CreateProceduralIdeologyFlag(string name, string ideology)
    {
        Texture2D tex = new Texture2D(64, 42);
        Color baseColor = new Color(0.25f, 0.32f, 0.42f);
        string ideo = ideology.ToLower();

        if (ideo.Contains("communist")) baseColor = new Color(0.78f, 0.12f, 0.12f);
        else if (ideo.Contains("monarch")) baseColor = new Color(0.20f, 0.18f, 0.52f);
        else if (ideo.Contains("fascist")) baseColor = new Color(0.32f, 0.22f, 0.18f);
        else if (ideo.Contains("democrat")) baseColor = new Color(0.14f, 0.45f, 0.80f);

        Color gold = new Color(1f, 0.84f, 0f);
        Color[] pixels = new Color[64 * 42];
        for (int i = 0; i < pixels.Length; i++) pixels[i] = baseColor;

        for (int x = 24; x < 40; x++)
        {
            for (int y = 14; y < 28; y++)
            {
                pixels[y * 64 + x] = gold;
            }
        }

        tex.SetPixels(pixels);
        tex.Apply();
        return Sprite.Create(tex, new Rect(0, 0, 64, 42), new Vector2(0.5f, 0.5f));
    }
}