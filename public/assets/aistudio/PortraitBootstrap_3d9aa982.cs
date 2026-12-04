using UnityEngine;

/// Put on any scene object. Fills every empty general/scientist portrait with the real photo of the
/// person named (Wikipedia thumbnail / Resources/Portraits), falling back to a random face.
public class PortraitBootstrap : MonoBehaviour
{
    private PersonnelRosterManager roster;
    private ProvinceSelector ps;
    private int lastPlayer = int.MinValue, lastInspected = int.MinValue;

    void Update()
    {
        if (roster == null) roster = FindObjectOfType<PersonnelRosterManager>();
        if (ps == null) ps = FindObjectOfType<ProvinceSelector>();
        if (roster == null) return;

        int player = GameState.SelectedPlayerCountryId;
        int inspected = ps != null ? ps.CurrentInspectedCountryId : -1;
        if (player == lastPlayer && inspected == lastInspected) return;
        lastPlayer = player; lastInspected = inspected;

        Fill(player);
        if (inspected >= 0) Fill(inspected);
    }

    private void Fill(int countryId)
    {
        foreach (GeneralProfile g in roster.GetGeneralsFor(countryId))
        {
            if (g == null || g.portrait != null) continue;
            GeneralProfile gg = g;
            PortraitFetcher.Instance.RequestPerson(gg.name, false, spr => { if (spr != null) gg.portrait = spr; });
        }
        foreach (ScientistProfile s in roster.GetScientistsFor(countryId))
        {
            if (s == null || s.portrait != null) continue;
            ScientistProfile ss = s;
            PortraitFetcher.Instance.RequestPerson(ss.name, false, spr => { if (spr != null) ss.portrait = spr; });
        }
    }
}