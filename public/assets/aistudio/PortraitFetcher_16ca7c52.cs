using System;
using System.Collections;
using System.Collections.Generic;
using System.IO;
using System.Text.RegularExpressions;
using UnityEngine;
using UnityEngine.Networking;

/// <summary>
/// Image fetcher for portraits and tech pictures.
/// Lookup order: Resources (offline, instant) -> disk cache -> network.
///   RequestPerson(name, female, cb): Resources/Portraits/<name>  ->  Wikipedia thumbnail of the article
///                                    with that name (250px ~15KB, fast)  ->  random face fallback.
///   RequestWiki(articleTitle, width, cb): any Wikipedia article thumbnail (use 120 or 250 - standard sizes).
///   Request(name, female, cb): random face only (randomuser.me).
/// Max 4 parallel downloads, everything cached on disk.
/// </summary>
public class PortraitFetcher : MonoBehaviour
{
    private static PortraitFetcher _inst;
    public static PortraitFetcher Instance
    {
        get
        {
            if (_inst == null)
            {
                GameObject go = new GameObject("PortraitFetcher");
                DontDestroyOnLoad(go);
                _inst = go.AddComponent<PortraitFetcher>();
            }
            return _inst;
        }
    }

    public int maxParallel = 4;
    public float timeoutSeconds = 8f;
    [Tooltip("false = general/scientist photos come ONLY from Resources/Portraits (no internet at all).")]
    public bool downloadPeople = false;
    public string userAgent = "StrategyGame/1.0 (your_email@example.com)"; // Wikimedia rejects (403) UAs without real contact info - put your email

    private class Job { public string url; public string wikiTitle; public int width; }
    [Serializable] private class WikiThumb { public string source; }
    [Serializable] private class WikiSummary { public WikiThumb thumbnail; }

    private readonly Dictionary<string, Sprite> memory = new Dictionary<string, Sprite>();
    private readonly HashSet<string> failed = new HashSet<string>();
    private readonly Dictionary<string, List<Action<Sprite>>> waiting = new Dictionary<string, List<Action<Sprite>>>();
    private readonly Dictionary<string, Job> jobs = new Dictionary<string, Job>();
    private readonly Queue<string> queue = new Queue<string>();
    private int running;
    private string cacheDir;

    void Awake()
    {
        cacheDir = Path.Combine(Application.persistentDataPath, "portraits");
        try { Directory.CreateDirectory(cacheDir); } catch { }
    }

    // ---------------------------------------------------------------- public API
    private readonly HashSet<string> warnedMissing = new HashSet<string>();

    // Looks for Resources/Portraits/<name>.(jpg|png). Tries a few spellings of the name.
    private Sprite TryLocal(string personName)
    {
        string[] variants =
        {
            personName,
            personName.Replace(' ', '_'),
            personName.Replace(".", ""),
            personName.ToLowerInvariant(),
            personName.ToLowerInvariant().Replace(' ', '_')
        };
        foreach (string v in variants)
        {
            string path = "Portraits/" + v;
            Sprite sp = Resources.Load<Sprite>(path);
            if (sp != null) return sp;
            Texture2D tex = Resources.Load<Texture2D>(path);   // works even if not imported as "Sprite"
            if (tex != null)
            {
                string key = "local_" + v;
                if (!memory.TryGetValue(key, out Sprite made))
                {
                    made = Sprite.Create(tex, new Rect(0, 0, tex.width, tex.height), new Vector2(0.5f, 0.5f));
                    memory[key] = made;
                }
                return made;
            }
        }
        return null;
    }

    /// Returns the photo you saved in Resources/Portraits for this name (or null). Use it to override generated placeholders.
    public Sprite TryGetLocal(string personName)
    {
        return string.IsNullOrEmpty(personName) ? null : TryLocal(personName);
    }

    public void RequestPerson(string personName, bool female, Action<Sprite> onReady, int width = 250)
    {
        if (string.IsNullOrEmpty(personName) || onReady == null) return;

        Sprite local = TryLocal(personName);
        if (local != null) { onReady(local); return; }

        if (!downloadPeople)
        {
            if (warnedMissing.Add(personName))
                Debug.LogWarning("[PortraitFetcher] No photo for \"" + personName + "\". Put it at Assets/Resources/Portraits/" + personName + ".jpg");
            onReady(null);
            return;
        }

        RequestWiki(personName, width, spr =>
        {
            if (spr != null) onReady(spr);
            else Request(personName, female, onReady);
        });
    }

    public void RequestWiki(string articleTitle, int width, Action<Sprite> onReady)
    {
        if (string.IsNullOrEmpty(articleTitle) || onReady == null) return;
        Enqueue("p_" + Hash(articleTitle) + "_" + width,
                new Job { wikiTitle = articleTitle, width = width }, onReady);
    }

    public void Request(string personName, bool female, Action<Sprite> onReady)
    {
        if (string.IsNullOrEmpty(personName) || onReady == null) return;
        int idx = (int)(Hash(personName) % 100);
        Enqueue((female ? "w_" : "m_") + Hash(personName),
                new Job { url = "https://randomuser.me/api/portraits/" + (female ? "women" : "men") + "/" + idx + ".jpg" },
                onReady);
    }

    // ---------------------------------------------------------------- internals
    private void Enqueue(string key, Job job, Action<Sprite> cb)
    {
        if (memory.TryGetValue(key, out Sprite s)) { cb(s); return; }
        if (failed.Contains(key)) { cb(null); return; }
        if (waiting.TryGetValue(key, out List<Action<Sprite>> list)) { list.Add(cb); return; }
        waiting[key] = new List<Action<Sprite>> { cb };

        string file = Path.Combine(cacheDir, key + ".img");
        if (File.Exists(file))
        {
            Sprite cached = LoadSprite(File.ReadAllBytes(file));
            if (cached != null) { Finish(key, cached); return; }
        }
        jobs[key] = job;
        queue.Enqueue(key);
        Pump();
    }

    private void Pump()
    {
        while (running < maxParallel && queue.Count > 0)
        {
            running++;
            StartCoroutine(Download(queue.Dequeue()));
        }
    }

    private void Setup(UnityWebRequest r)
    {
        r.timeout = Mathf.CeilToInt(timeoutSeconds);
        r.SetRequestHeader("User-Agent", userAgent);
    }

    private IEnumerator Download(string key)
    {
        Job job = jobs[key];
        string url = job.url;
        byte[] data = null;

        if (job.wikiTitle != null)
        {
            string api = "https://en.wikipedia.org/api/rest_v1/page/summary/" +
                         UnityWebRequest.EscapeURL(job.wikiTitle.Replace(' ', '_'));
            using (UnityWebRequest r = UnityWebRequest.Get(api))
            {
                Setup(r);
                yield return r.SendWebRequest();
                if (r.result == UnityWebRequest.Result.Success)
                {
                    WikiSummary sum = JsonUtility.FromJson<WikiSummary>(r.downloadHandler.text);
                    string src = (sum != null && sum.thumbnail != null) ? sum.thumbnail.source : null;
                    if (!string.IsNullOrEmpty(src))
                        url = Regex.Replace(src, @"/\d+px-", "/" + job.width + "px-");
                }
            }
        }

        if (!string.IsNullOrEmpty(url))
        {
            using (UnityWebRequest r = UnityWebRequest.Get(url))
            {
                Setup(r);
                yield return r.SendWebRequest();
                if (r.result == UnityWebRequest.Result.Success) data = r.downloadHandler.data;
                else Debug.LogWarning("[PortraitFetcher] " + r.error + " " + url);
            }
        }

        Sprite sprite = data != null ? LoadSprite(data) : null;
        if (sprite != null) { try { File.WriteAllBytes(Path.Combine(cacheDir, key + ".img"), data); } catch { } }

        running--;
        Finish(key, sprite);
        Pump();
    }

    private void Finish(string key, Sprite sprite)
    {
        if (sprite != null) memory[key] = sprite; else failed.Add(key);
        if (waiting.TryGetValue(key, out List<Action<Sprite>> list))
        {
            waiting.Remove(key);
            foreach (var cb in list) { try { cb(sprite); } catch (Exception e) { Debug.LogException(e); } }
        }
    }

    private static Sprite LoadSprite(byte[] bytes)
    {
        Texture2D tex = new Texture2D(2, 2, TextureFormat.RGBA32, false);
        if (!tex.LoadImage(bytes)) { Destroy(tex); return null; }
        tex.wrapMode = TextureWrapMode.Clamp;
        return Sprite.Create(tex, new Rect(0, 0, tex.width, tex.height), new Vector2(0.5f, 0.5f));
    }

    private static uint Hash(string s)
    {
        uint h = 2166136261;
        foreach (char c in s) { h ^= c; h *= 16777619; }
        return h;
    }
}