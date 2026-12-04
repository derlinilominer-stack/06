public enum FactionType
{
    // The Player is whoever you picked (USA, France, Russia...)
    Player, 
    
    // Nuclear-armed nations
    Russia,
    China,
    France,
    UK,
    Pakistan,
    India,
    Israel,
    North_Korea,
    None,
    AI_Enemy,

    // NEW - appended at the END so existing serialized values do not change.
    // Used when the USA is NOT the player's country.
    USA,
}
