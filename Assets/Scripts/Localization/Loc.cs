using System;
using System.Collections.Generic;
using UnityEngine;

namespace RidgeRush
{
    public enum Language { English = 0, Spanish = 1, French = 2, German = 3, Portuguese = 4 }

    /// <summary>
    /// Tiny string table. Columns: English, Español, Français, Deutsch, Português.
    /// Missing translations fall back to English, then to the key.
    /// </summary>
    public static class Loc
    {
        public static Language Current { get; private set; }
        public static event Action OnChanged;

        public static readonly string[] LanguageNames = { "English", "Español", "Français", "Deutsch", "Português" };

        public static void Init()
        {
            int saved = SaveSystem.Data.settings.language;
            if (saved >= 0 && saved < LanguageNames.Length) Current = (Language)saved;
            else Current = FromSystem(Application.systemLanguage);
        }

        static Language FromSystem(SystemLanguage l)
        {
            switch (l)
            {
                case SystemLanguage.Spanish: return Language.Spanish;
                case SystemLanguage.French: return Language.French;
                case SystemLanguage.German: return Language.German;
                case SystemLanguage.Portuguese: return Language.Portuguese;
                default: return Language.English;
            }
        }

        public static void Set(Language lang)
        {
            Current = lang;
            SaveSystem.Data.settings.language = (int)lang;
            SaveSystem.Save();
            if (OnChanged != null) OnChanged();
        }

        public static void Cycle() { Set((Language)(((int)Current + 1) % LanguageNames.Length)); }

        public static string T(string key)
        {
            string[] row;
            if (!Table.TryGetValue(key, out row)) return key;
            int i = (int)Current;
            if (i < row.Length && !string.IsNullOrEmpty(row[i])) return row[i];
            return row[0];
        }

        public static string T(string key, params object[] args)
        {
            return string.Format(T(key), args);
        }

        /// <summary>Lookup with a fallback when the key is not in the table (e.g. user-made content).</summary>
        public static string TOr(string key, string fallback)
        {
            return Table.ContainsKey(key) ? T(key) : fallback;
        }

        static readonly Dictionary<string, string[]> Table = new Dictionary<string, string[]>
        {
            // ---- general
            { "tagline", new[] { "Climb. Flip. Refuel. Repeat.", "Sube. Gira. Reposta. Repite.", "Grimpe. Retourne. Fais le plein. Recommence.", "Klettern. Flippen. Tanken. Wiederholen.", "Suba. Gire. Abasteça. Repita." } },
            { "play", new[] { "PLAY", "JUGAR", "JOUER", "SPIELEN", "JOGAR" } },
            { "driver", new[] { "DRIVER", "PILOTO", "PILOTE", "FAHRER", "PILOTO" } },
            { "settings", new[] { "SETTINGS", "AJUSTES", "RÉGLAGES", "EINSTELLUNGEN", "AJUSTES" } },
            { "back", new[] { "BACK", "ATRÁS", "RETOUR", "ZURÜCK", "VOLTAR" } },
            { "next", new[] { "NEXT", "SIGUIENTE", "SUIVANT", "WEITER", "PRÓXIMO" } },
            { "drive", new[] { "DRIVE!", "¡A CONDUCIR!", "EN ROUTE !", "LOS GEHT'S!", "ACELERAR!" } },
            { "choose_stage", new[] { "CHOOSE A STAGE", "ELIGE UN ESCENARIO", "CHOISIS UNE ÉTAPE", "WÄHLE EINE STRECKE", "ESCOLHA UMA FASE" } },
            { "choose_vehicle", new[] { "GARAGE", "GARAJE", "GARAGE", "GARAGE", "GARAGEM" } },
            { "locked", new[] { "LOCKED", "BLOQUEADO", "VERROUILLÉ", "GESPERRT", "BLOQUEADO" } },
            { "unlock", new[] { "UNLOCK", "DESBLOQUEAR", "DÉBLOQUER", "FREISCHALTEN", "DESBLOQUEAR" } },
            { "equip", new[] { "WEAR", "VESTIR", "PORTER", "ANZIEHEN", "VESTIR" } },
            { "equipped", new[] { "WEARING", "PUESTO", "PORTÉ", "AN", "VESTINDO" } },
            { "selected", new[] { "SELECTED", "ELEGIDO", "CHOISI", "GEWÄHLT", "ESCOLHIDO" } },
            { "max", new[] { "MAX", "MÁX", "MAX", "MAX", "MÁX" } },
            { "level_short", new[] { "Lv {0}/{1}", "Nv {0}/{1}", "Niv {0}/{1}", "St {0}/{1}", "Nv {0}/{1}" } },
            { "best", new[] { "BEST", "RÉCORD", "RECORD", "BESTWERT", "RECORDE" } },
            { "best_m", new[] { "Best: {0} m", "Récord: {0} m", "Record : {0} m", "Bestwert: {0} m", "Recorde: {0} m" } },
            { "no_record", new[] { "No record yet", "Sin récord", "Aucun record", "Noch kein Rekord", "Sem recorde" } },
            { "not_enough_coins", new[] { "Not enough NLT Points!", "¡NLT Points insuficientes!", "Pas assez de NLT Points !", "Nicht genug NLT Points!", "NLT Points insuficientes!" } },
            { "unlocked_toast", new[] { "Unlocked!", "¡Desbloqueado!", "Débloqué !", "Freigeschaltet!", "Desbloqueado!" } },
            { "upgraded_toast", new[] { "Upgraded!", "¡Mejorado!", "Amélioré !", "Verbessert!", "Melhorado!" } },

            // ---- upgrades / stats
            { "engine", new[] { "Engine", "Motor", "Moteur", "Motor", "Motor" } },
            { "suspension", new[] { "Suspension", "Suspensión", "Suspension", "Federung", "Suspensão" } },
            { "tires", new[] { "Tires", "Neumáticos", "Pneus", "Reifen", "Pneus" } },
            { "fuel_tank", new[] { "Fuel Tank", "Depósito", "Réservoir", "Tank", "Tanque" } },
            { "upgrades", new[] { "UPGRADES", "MEJORAS", "AMÉLIORATIONS", "UPGRADES", "MELHORIAS" } },
            { "stat_power", new[] { "Power", "Potencia", "Puissance", "Leistung", "Potência" } },
            { "stat_speed", new[] { "Speed", "Velocidad", "Vitesse", "Tempo", "Velocidade" } },
            { "stat_grip", new[] { "Grip", "Agarre", "Adhérence", "Grip", "Aderência" } },
            { "stat_fuel", new[] { "Fuel", "Combustible", "Carburant", "Kraftstoff", "Combustível" } },

            // ---- hud / run
            { "paused", new[] { "PAUSED", "PAUSA", "PAUSE", "PAUSE", "PAUSADO" } },
            { "resume", new[] { "RESUME", "CONTINUAR", "REPRENDRE", "WEITER", "CONTINUAR" } },
            { "restart", new[] { "RESTART", "REINICIAR", "RECOMMENCER", "NEUSTART", "REINICIAR" } },
            { "quit_menu", new[] { "MENU", "MENÚ", "MENU", "MENÜ", "MENU" } },
            { "out_of_fuel", new[] { "OUT OF FUEL!", "¡SIN COMBUSTIBLE!", "PANNE SÈCHE !", "TANK LEER!", "SEM COMBUSTÍVEL!" } },
            { "driver_down", new[] { "DRIVER DOWN!", "¡PILOTO KO!", "PILOTE K.O. !", "FAHRER K.O.!", "PILOTO NOCAUTE!" } },
            { "flipped", new[] { "FLIPPED OVER!", "¡VOLCADO!", "RETOURNÉ !", "ÜBERSCHLAGEN!", "CAPOTOU!" } },
            { "run_quit", new[] { "RUN ENDED", "CARRERA TERMINADA", "COURSE TERMINÉE", "FAHRT BEENDET", "CORRIDA ENCERRADA" } },
            { "new_best", new[] { "NEW BEST!", "¡NUEVO RÉCORD!", "NOUVEAU RECORD !", "NEUER REKORD!", "NOVO RECORDE!" } },
            { "distance", new[] { "Distance", "Distancia", "Distance", "Strecke", "Distância" } },
            { "coins_collected", new[] { "NLT Points collected", "NLT Points recogidos", "NLT Points ramassés", "Gesammelte NLT Points", "NLT Points coletados" } },
            { "trick_bonus", new[] { "Trick bonus", "Bonus de trucos", "Bonus figures", "Trick-Bonus", "Bônus de manobras" } },
            { "total", new[] { "Total", "Total", "Total", "Gesamt", "Total" } },
            { "retry", new[] { "RETRY", "REINTENTAR", "REJOUER", "NOCHMAL", "DE NOVO" } },
            { "upgrade_btn", new[] { "UPGRADE", "MEJORAR", "AMÉLIORER", "VERBESSERN", "MELHORAR" } },
            { "double_coins", new[] { "x2 NLT POINTS", "x2 NLT POINTS", "x2 NLT POINTS", "x2 NLT POINTS", "x2 NLT POINTS" } },
            { "continue_fuel", new[] { "CONTINUE", "CONTINUAR", "CONTINUER", "WEITERFAHREN", "CONTINUAR" } },
            { "continue_desc", new[] { "Full tank, once per run", "Depósito lleno, una vez", "Plein, une fois par course", "Voller Tank, einmal pro Fahrt", "Tanque cheio, uma vez" } },
            { "doubled", new[] { "NLT Points doubled!", "¡NLT Points duplicados!", "NLT Points doublés !", "NLT Points verdoppelt!", "NLT Points dobrados!" } },
            { "ad_unavailable", new[] { "Video not available right now", "Vídeo no disponible ahora", "Vidéo indisponible pour le moment", "Video gerade nicht verfügbar", "Vídeo indisponível agora" } },
            { "low_fuel", new[] { "LOW FUEL", "POCO COMBUSTIBLE", "CARBURANT BAS", "WENIG SPRIT", "POUCO COMBUSTÍVEL" } },
            { "air_time", new[] { "AIR TIME {0:0.0}s", "TIEMPO EN EL AIRE {0:0.0}s", "TEMPS EN L'AIR {0:0.0}s", "FLUGZEIT {0:0.0}s", "TEMPO NO AR {0:0.0}s" } },
            { "back_flip", new[] { "BACK FLIP", "MORTAL ATRÁS", "SALTO ARRIÈRE", "RÜCKWÄRTSSALTO", "MORTAL PARA TRÁS" } },
            { "front_flip", new[] { "FRONT FLIP", "MORTAL ADELANTE", "SALTO AVANT", "VORWÄRTSSALTO", "MORTAL PARA FRENTE" } },
            { "close_call", new[] { "CLOSE CALL", "¡POR POCO!", "DE JUSTESSE", "KNAPP!", "POR POUCO!" } },
            { "refueled", new[] { "REFUELED!", "¡REPOSTADO!", "PLEIN FAIT !", "AUFGETANKT!", "ABASTECIDO!" } },
            { "passed_best", new[] { "NEW RECORD!", "¡NUEVO RÉCORD!", "NOUVEAU RECORD !", "NEUER REKORD!", "NOVO RECORDE!" } },

            // ---- settings / store
            { "sound", new[] { "Sound", "Sonido", "Son", "Sound", "Som" } },
            { "music", new[] { "Music", "Música", "Musique", "Musik", "Música" } },
            { "vibration", new[] { "Vibration", "Vibración", "Vibration", "Vibration", "Vibração" } },
            { "language", new[] { "Language", "Idioma", "Langue", "Sprache", "Idioma" } },
            { "on", new[] { "ON", "SÍ", "OUI", "AN", "LIG" } },
            { "off", new[] { "OFF", "NO", "NON", "AUS", "DESL" } },
            { "remove_ads", new[] { "REMOVE ADS", "QUITAR ANUNCIOS", "SUPPRIMER LES PUBS", "WERBUNG ENTFERNEN", "REMOVER ANÚNCIOS" } },
            { "remove_ads_desc", new[] { "Get every video reward instantly, no ads ever.", "Recompensas al instante, sin anuncios.", "Récompenses instantanées, sans pub.", "Alle Belohnungen sofort, ohne Werbung.", "Recompensas na hora, sem anúncios." } },
            { "ads_removed", new[] { "Ad-free — thank you!", "Sin anuncios — ¡gracias!", "Sans pub — merci !", "Werbefrei — danke!", "Sem anúncios — obrigado!" } },
            { "restore", new[] { "RESTORE PURCHASES", "RESTAURAR COMPRAS", "RESTAURER LES ACHATS", "KÄUFE WIEDERHERSTELLEN", "RESTAURAR COMPRAS" } },
            { "purchase_failed", new[] { "Purchase failed", "Compra fallida", "Échec de l'achat", "Kauf fehlgeschlagen", "Falha na compra" } },
            { "credits", new[] { "All art, music and sound are original and generated in-game.", "Todo el arte, música y sonido son originales y generados en el juego.", "Graphismes, musique et sons originaux, générés dans le jeu.", "Alle Grafiken, Musik und Sounds sind original und im Spiel erzeugt.", "Arte, música e som originais, gerados no jogo." } },
            { "reset_progress", new[] { "RESET PROGRESS", "BORRAR PROGRESO", "RÉINITIALISER", "FORTSCHRITT LÖSCHEN", "APAGAR PROGRESSO" } },
            { "reset_confirm", new[] { "Tap again to erase everything", "Toca otra vez para borrar todo", "Touche encore pour tout effacer", "Nochmal tippen zum Löschen", "Toque de novo para apagar tudo" } },
            { "simulated_ad", new[] { "Sponsored video (test mode)", "Vídeo patrocinado (modo prueba)", "Vidéo sponsorisée (mode test)", "Gesponsertes Video (Testmodus)", "Vídeo patrocinado (modo teste)" } },

            // ---- driver screen
            { "driver_title", new[] { "PIP'S WARDROBE", "ARMARIO DE PIP", "GARDE-ROBE DE PIP", "PIPS KLEIDERSCHRANK", "GUARDA-ROUPA DO PIP" } },
            { "driver_bio", new[] { "Pip Pebbleton: tinkerer, hill-chaser, goggle enthusiast.", "Pip Pebbleton: inventor, cazacolinas y fan de las gafas.", "Pip Pebbleton : bricoleur, chasseur de collines, fan de lunettes.", "Pip Pebbleton: Tüftler, Hügeljäger, Brillenfan.", "Pip Pebbleton: inventor, caçador de colinas e fã de óculos." } },
            { "outfit.classic", new[] { "Classic", "Clásico", "Classique", "Klassisch", "Clássico" } },
            { "outfit.explorer", new[] { "Explorer", "Explorador", "Explorateur", "Entdecker", "Explorador" } },
            { "outfit.frost", new[] { "Frost Beanie", "Gorro Polar", "Bonnet Givré", "Frostmütze", "Gorro Polar" } },
            { "outfit.racer", new[] { "Racer Stripes", "Rayas de Carrera", "Bandes de Course", "Rennstreifen", "Listras de Corrida" } },
            { "outfit.astro", new[] { "Astro Bubble", "Burbuja Astral", "Bulle Astro", "Astro-Blase", "Bolha Astro" } },
            { "outfit.golden", new[] { "Golden Pip", "Pip Dorado", "Pip Doré", "Goldener Pip", "Pip Dourado" } },

            // ---- stage names / descriptions
            { "stage.meadow", new[] { "Clover Meadow", "Pradera Trébol", "Prairie du Trèfle", "Kleewiese", "Campo de Trevos" } },
            { "stage.desert", new[] { "Amber Dunes", "Dunas de Ámbar", "Dunes d'Ambre", "Bernsteindünen", "Dunas de Âmbar" } },
            { "stage.snowpeak", new[] { "Frostcap Peak", "Pico Escarcha", "Pic Givré", "Frostgipfel", "Pico Gelado" } },
            { "stage.canyon", new[] { "Redrock Canyon", "Cañón Rojo", "Canyon Rouge", "Rotfels-Schlucht", "Cânion Vermelho" } },
            { "stage.moonbase", new[] { "Moon Base Selene", "Base Lunar Selene", "Base Lunaire Séléné", "Mondbasis Selene", "Base Lunar Selene" } },
            { "stage.meadow.desc", new[] { "Gentle green hills. Perfect for learning the pedals.", "Colinas suaves. Ideal para aprender.", "Douces collines vertes. Idéal pour débuter.", "Sanfte grüne Hügel. Perfekt zum Üben.", "Colinas suaves. Perfeito para aprender." } },
            { "stage.desert.desc", new[] { "Long rolling dunes and loose sand. Mind your grip.", "Dunas largas y arena suelta. Cuida el agarre.", "Longues dunes et sable meuble. Attention à l'adhérence.", "Lange Dünen, lockerer Sand. Achte auf Grip.", "Dunas longas e areia solta. Cuidado com a aderência." } },
            { "stage.snowpeak.desc", new[] { "An icy climb toward the summit. Feather the gas.", "Subida helada a la cumbre. Acelera con suavidad.", "Montée glacée vers le sommet. Dose l'accélérateur.", "Eisiger Aufstieg zum Gipfel. Gefühlvoll Gas geben.", "Subida gelada ao cume. Acelere com calma." } },
            { "stage.canyon.desc", new[] { "Mesas that end in sudden drops. Land it or lose it.", "Mesetas con caídas repentinas. Aterriza bien.", "Plateaux et chutes soudaines. Réussis l'atterrissage.", "Tafelberge mit jähen Abgründen. Sauber landen!", "Platôs com quedas súbitas. Aterrisse bem." } },
            { "stage.moonbase.desc", new[] { "Low gravity, big craters, bigger jumps.", "Gravedad baja, cráteres grandes, saltos enormes.", "Faible gravité, grands cratères, sauts géants.", "Wenig Schwerkraft, große Krater, riesige Sprünge.", "Pouca gravidade, crateras grandes, saltos enormes." } },

            // ---- vehicle descriptions
            { "veh.jeep.desc", new[] { "Dependable, balanced and forgiving. A great first ride.", "Fiable, equilibrado y tolerante.", "Fiable, équilibré et indulgent.", "Zuverlässig, ausgewogen, gutmütig.", "Confiável, equilibrado e tolerante." } },
            { "veh.dirtbike.desc", new[] { "Light and twitchy. Flips easily, lands tricks even more easily.", "Ligera y nerviosa. Ideal para piruetas.", "Légère et vive. Parfaite pour les figures.", "Leicht und nervös. Ideal für Tricks.", "Leve e nervosa. Ótima para manobras." } },
            { "veh.tractor.desc", new[] { "Slow but unstoppable. Huge torque, sips fuel, laughs at hills.", "Lento pero imparable. Mucho par, poco consumo.", "Lent mais inarrêtable. Énorme couple, sobre.", "Langsam, aber unaufhaltsam. Viel Drehmoment, sparsam.", "Lento mas imparável. Muito torque, econômico." } },
            { "veh.racekart.desc", new[] { "Low, stiff and very fast. Thirsty, and hates big bumps.", "Bajo, rígido y muy rápido. Gasta mucho.", "Bas, rigide et très rapide. Gourmand.", "Flach, hart und sehr schnell. Durstig.", "Baixo, rígido e muito rápido. Beberrão." } },
            { "veh.monster.desc", new[] { "Giant bouncy wheels roll over anything. Heavy on fuel.", "Ruedas gigantes que lo pasan todo. Gasta mucho.", "Roues géantes qui passent partout. Gourmand.", "Riesenräder rollen über alles. Durstig.", "Rodas gigantes passam por tudo. Gasta muito." } },
            { "veh.rover.desc", new[] { "Six-wheel drive, cloud-soft suspension and a tiny fuel appetite.", "Tracción a seis ruedas, suspensión suave y consumo mínimo.", "Six roues motrices, suspension douce, très sobre.", "Sechsradantrieb, weiche Federung, sehr sparsam.", "Tração nas seis rodas, suspensão macia, econômico." } },
        };
    }
}
