using UnityEngine;
using UnityEngine.Networking;
using System;
using System.IO;
using System.Collections;
using System.Collections.Generic;

public static class FocusIconProvider
{
    private static readonly Dictionary<string, Sprite> iconCache = new Dictionary<string, Sprite>();
    private static readonly Queue<DownloadTask> downloadQueue = new Queue<DownloadTask>();
    private static bool isDownloadingQueue = false;
    private static bool hasTriggeredPreload = false;
public static void PreloadMajorNations() => PreloadAllCountries();
    private struct DownloadTask
    {
        public string key;
        public string focusId;
        public string title;
        public string savePath;
        public Action<Sprite> onLoaded;
    }

    public static void GetIconAsync(string focusId, string focusTitle, Action<Sprite> onLoaded)
    {
        string key = (string.IsNullOrEmpty(focusId) ? "default" : focusId).ToLower().Trim();

        if (iconCache.TryGetValue(key, out Sprite cached) && cached != null)
        {
            onLoaded?.Invoke(cached);
            return;
        }

        Texture2D resTex = Resources.Load<Texture2D>("FocusIcons/" + key);
        if (resTex != null)
        {
            Sprite sp = CreateSprite(resTex);
            iconCache[key] = sp;
            onLoaded?.Invoke(sp);
            return;
        }

        string savePath = Path.Combine(Application.dataPath, "Resources", "FocusIcons", key + ".png");
        if (downloadQueue.ContainsTask(key)) return;

        downloadQueue.Enqueue(new DownloadTask
        {
            key = key,
            focusId = focusId,
            title = focusTitle,
            savePath = savePath,
            onLoaded = onLoaded
        });

        if (!isDownloadingQueue && Application.isPlaying)
        {
            FocusIconFetcherRunner.Instance.StartQueueProcessor();
        }
    }

    /// <summary>
    /// Reads every country from countries.json and preloads their focus icons.
    /// </summary>
    public static void PreloadAllCountries()
    {
        if (hasTriggeredPreload) return;
        hasTriggeredPreload = true;

        List<string> countryNames = GetAllCountryNames();
        foreach (string nation in countryNames)
        {
            int dummyId = nation.GetHashCode();
            List<NationalFocus> tree = HOI4FocusDatabase.GenerateTreeForCountry(dummyId, nation);
            foreach (var focus in tree)
            {
                GetIconAsync(focus.id, focus.title, null);
            }
        }
    }

    public static List<string> GetAllCountryNames()
    {
        List<string> names = new List<string>();
        string path = Path.Combine(Application.dataPath, "Resources/countries.json");
        if (File.Exists(path))
        {
            string json = File.ReadAllText(path);
            WorldData data = JsonUtility.FromJson<WorldData>(json);
            if (data != null && data.countries != null)
            {
                foreach (var c in data.countries)
                {
                    if (!string.IsNullOrEmpty(c.name) && !names.Contains(c.name))
                        names.Add(c.name);
                }
            }
        }
        if (names.Count == 0)
        {
            names.AddRange(new string[] { "USA", "Germany", "Soviet Union", "United Kingdom", "France", "Italy", "Japan", "China", "Poland", "Canada" });
        }
        return names;
    }

    private static bool ContainsTask(this Queue<DownloadTask> queue, string key)
    {
        foreach (var task in queue)
        {
            if (task.key == key) return true;
        }
        return false;
    }

    internal static Sprite CreateSprite(Texture2D tex)
    {
        tex.filterMode = FilterMode.Bilinear;
        return Sprite.Create(tex, new Rect(0, 0, tex.width, tex.height), new Vector2(0.5f, 0.5f), 100f, 0, SpriteMeshType.FullRect);
    }

    private class FocusIconFetcherRunner : MonoBehaviour
    {
        private static FocusIconFetcherRunner _instance;
        public static FocusIconFetcherRunner Instance
        {
            get
            {
                if (_instance == null)
                {
                    GameObject go = new GameObject("FocusIconFetcherRunner");
                    if (Application.isPlaying)
                    {
                        UnityEngine.Object.DontDestroyOnLoad(go);
                    }
                    _instance = go.AddComponent<FocusIconFetcherRunner>();
                }
                return _instance;
            }
        }

        public void StartQueueProcessor()
        {
            if (!isDownloadingQueue && Application.isPlaying) StartCoroutine(ProcessQueueRoutine());
        }

        private IEnumerator ProcessQueueRoutine()
        {
            isDownloadingQueue = true;

            while (downloadQueue.Count > 0)
            {
                DownloadTask task = downloadQueue.Dequeue();
                if (File.Exists(task.savePath))
                {
                    byte[] bytes = File.ReadAllBytes(task.savePath);
                    Texture2D tex = new Texture2D(2, 2);
                    if (tex.LoadImage(bytes))
                    {
                        Sprite sp = CreateSprite(tex);
                        iconCache[task.key] = sp;
                        task.onLoaded?.Invoke(sp);
                    }
                    continue;
                }

                yield return StartCoroutine(DownloadSingleTask(task));
                yield return new WaitForSeconds(0.05f);
            }

            isDownloadingQueue = false;
#if UNITY_EDITOR
            UnityEditor.AssetDatabase.Refresh();
#endif
        }

        private IEnumerator DownloadSingleTask(DownloadTask task)
        {
            string query = task.title;
            if (task.focusId.Contains("_root") || (task.title != null && task.title.ToLower().Contains("sovereignty")))
            {
                string countryPart = task.title.Replace("Sovereignty", "").Trim();
                query = $"{countryPart} coat of arms";
            }
            else if (string.IsNullOrEmpty(query)) query = "Military strategy";

            string encodedQuery = UnityWebRequest.EscapeURL(query);
            string apiUrl = $"https://en.wikipedia.org/w/api.php?action=query&generator=search&gsrsearch={encodedQuery}&gsrlimit=1&prop=pageimages&pithumbsize=128&format=json&origin=*";

            using (UnityWebRequest req = UnityWebRequest.Get(apiUrl))
            {
                req.SetRequestHeader("User-Agent", "UnityStrategyGame/1.0");
                yield return req.SendWebRequest();

                if (req.result == UnityWebRequest.Result.Success)
                {
                    string json = req.downloadHandler.text;
                    string imageUrl = ExtractThumbnailUrl(json);

                    if (!string.IsNullOrEmpty(imageUrl))
                    {
                        using (UnityWebRequest imgReq = UnityWebRequestTexture.GetTexture(imageUrl))
                        {
                            imgReq.SetRequestHeader("User-Agent", "UnityStrategyGame/1.0");
                            yield return imgReq.SendWebRequest();

                            if (imgReq.result == UnityWebRequest.Result.Success)
                            {
                                Texture2D tex = DownloadHandlerTexture.GetContent(imgReq);
                                if (tex != null)
                                {
                                    byte[] bytes = tex.EncodeToPNG();
                                    try
                                    {
                                        Directory.CreateDirectory(Path.GetDirectoryName(task.savePath));
                                        File.WriteAllBytes(task.savePath, bytes);
                                    }
                                    catch { }

                                    Sprite sp = CreateSprite(tex);
                                    iconCache[task.key] = sp;
                                    task.onLoaded?.Invoke(sp);
                                    yield break;
                                }
                            }
                        }
                    }
                }
            }
            task.onLoaded?.Invoke(null);
        }

        private string ExtractThumbnailUrl(string json)
        {
            int thumbIdx = json.IndexOf("\"thumbnail\"");
            if (thumbIdx == -1) return null;
            int srcIdx = json.IndexOf("\"source\":\"", thumbIdx);
            if (srcIdx == -1) return null;
            srcIdx += 10;
            int endIdx = json.IndexOf("\"", srcIdx);
            if (endIdx == -1) return null;
            return json.Substring(srcIdx, endIdx - srcIdx).Replace("\\/", "/");
        }
    }
}