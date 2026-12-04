using UnityEngine;

/// Puts a canvas in front of EVERY other overlay canvas (whatever order the rest of your HUD uses).
public static class UiLayer
{
    private static Canvas Find(GameObject root)
    {
        if (root == null) return null;
        Canvas c = root.GetComponent<Canvas>();
        if (c == null) c = root.GetComponentInChildren<Canvas>(true);
        return c;
    }

    public static void Raise(GameObject canvasRoot)
    {
        Canvas c = Find(canvasRoot);
        if (c == null) return;
        int max = 0;
        foreach (Canvas o in Object.FindObjectsOfType<Canvas>())
        {
            if (o == c || !o.isRootCanvas || o.renderMode != RenderMode.ScreenSpaceOverlay) continue;
            if (o.sortingOrder > max) max = o.sortingOrder;
        }
        c.overrideSorting = true;
        c.sortingOrder = max + 1;
    }

    public static void Lower(GameObject canvasRoot, int baseOrder)
    {
        Canvas c = Find(canvasRoot);
        if (c != null) c.sortingOrder = baseOrder;
    }
}