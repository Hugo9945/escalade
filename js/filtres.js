// Filtres partagés par la carte (js/carte.js) et la liste (js/liste.js) : le bloc de filtres, son état, et le tri des voies.
// Pour ajouter un filtre, tout se passe ici : il apparaît alors sur les deux pages.

const SANS_PROJET = "__aucun__";
let voiesFiltrees = []; // toutes les voies, données par construireFiltres()

document.getElementById("filtres").innerHTML = `
  <summary>Filtres <span class="resume-filtres" id="resume-filtres"></span></summary>
  <div class="filtres-contenu">
  <label class="projet recherche">🔍
    <input type="search" id="filtre-recherche" placeholder="Chercher une voie, un secteur…" autocomplete="off">
  </label>
  <span class="nb-visibles" id="nb-visibles"></span>
  <button type="button" class="effacer-filtres" id="effacer-filtres" hidden>✕ Effacer les filtres</button>
  <fieldset id="filtre-statuts"><legend>Statut</legend></fieldset>
  <details class="plus-filtres" id="plus-filtres">
    <summary>Plus de filtres <span id="nb-filtres-actifs"></span></summary>
    <div class="plus-filtres-contenu">
  <label class="projet">Type
    <select id="filtre-type">
      <option value="">Tout</option>
      <option value="gv">Grandes voies</option>
      <option value="couenne">Sites de couenne</option>
    </select>
  </label>
  <label class="projet">Équipement
    <select id="filtre-equipement">
      <option value="">Tous</option>
      <option value="equipee">● Équipée</option>
      <option value="semi">◆ Semi-équipée</option>
      <option value="trad">▲ Trad</option>
    </select>
  </label>
  <label class="projet">Envie
    <select id="filtre-envie">
      <option value="0">Toutes</option>
      <option value="1">★ et plus</option>
      <option value="2">★★ et plus</option>
      <option value="3">★★★</option>
    </select>
  </label>
  <label class="projet">Projet
    <select id="filtre-projet"><option value="">Tous</option></select>
  </label>
  <label class="projet">Zone
    <select id="filtre-zone"><option value="">Toutes</option></select>
  </label>
  <label class="projet">Cotation
    <select id="filtre-cotation">
      <option value="">Toutes</option>
      <option value="4a">jusqu'à 4a</option>
      <option value="4b">jusqu'à 4b</option>
      <option value="4c">jusqu'à 4c</option>
      <option value="5a">jusqu'à 5a</option>
      <option value="5b">jusqu'à 5b</option>
      <option value="5c">jusqu'à 5c</option>
      <option value="6a">jusqu'à 6a</option>
    </select>
  </label>
  <label class="projet">Orientation
    <select id="filtre-orientation">
      <option value="">Toutes</option>
      <option value="N">Nord</option>
      <option value="E">Est</option>
      <option value="S">Sud</option>
      <option value="O">Ouest</option>
    </select>
  </label>
  <label class="projet">Durée
    <select id="filtre-duree">
      <option value="">Toutes</option>
      <option value="demi">½ journée</option>
      <option value="jour">1 jour</option>
      <option value="plusieurs">Plusieurs jours</option>
    </select>
  </label>
  <div class="filtre-meteo">
    <label class="projet">Météo
      <select id="filtre-meteo-jour"><option value="">Sans filtre</option></select>
    </label>
    <select id="filtre-meteo-condition" aria-label="Condition météo" disabled>
      <option value="beau">☀️ Beau</option>
      <option value="sec">🌤 Sec</option>
      <option value="toutes">🌧 Toutes</option>
    </select>
    <label class="projet sec-veille"><input type="checkbox" id="filtre-meteo-veille" disabled> Sec depuis 24 h</label>
    <span class="meteo-etat" id="meteo-etat"></span>
  </div>
    </div>
  </details>
  </div>`;

// Sur téléphone, les filtres sont repliés au départ pour laisser la place à la carte ou à la liste.
if (window.matchMedia("(max-width: 700px)").matches) document.getElementById("filtres").open = false;

const statutsCoches = new Set(Object.keys(STATUTS));
let projetChoisi = "";
let envieMin = 0;
let equipementChoisi = "";
let recherche = "";
let zoneChoisie = "";
let cotationMax = null;
let orientationChoisie = "";
let dureeChoisie = "";
let typeChoisi = ""; // "" / "gv" / "couenne"

/* ---------- Filtre météo (prévisions Open-Meteo pour toutes les voies d'un coup) ---------- */
let meteoJour = ""; // date "AAAA-MM-JJ" choisie, ou "" (pas de filtre)
let meteoCondition = "beau"; // beau / sec / toutes
let meteoVeille = false; // exiger aussi une veille sans pluie
let meteoDonnees = null; // { "lat,lon": { time:[], code:[], pluie:[], tmax:[], tmin:[] } }
let meteoChargement = null;

const cleCoord = (c) => `${c.lat},${c.lon}`;

async function chargerMeteoToutes() {
  if (meteoDonnees) return meteoDonnees;
  if (meteoChargement) return meteoChargement;
  const coords = [...new Map(voiesFiltrees.filter((v) => v.coordonnees?.lat != null).map((v) => [cleCoord(v.coordonnees), v.coordonnees])).values()];
  const url =
    "https://api.open-meteo.com/v1/forecast?" +
    new URLSearchParams({
      latitude: coords.map((c) => c.lat).join(","),
      longitude: coords.map((c) => c.lon).join(","),
      daily: "weather_code,precipitation_sum,temperature_2m_max,temperature_2m_min",
      timezone: "auto",
      forecast_days: 14,
      past_days: 1,
    });
  meteoChargement = fetch(url)
    .then((r) => {
      if (!r.ok) throw new Error();
      return r.json();
    })
    .then((rep) => {
      const liste = Array.isArray(rep) ? rep : [rep];
      meteoDonnees = {};
      coords.forEach((c, i) => {
        const d = liste[i]?.daily;
        if (d) meteoDonnees[cleCoord(c)] = { time: d.time, code: d.weather_code, pluie: d.precipitation_sum, tmax: d.temperature_2m_max, tmin: d.temperature_2m_min };
      });
      return meteoDonnees;
    })
    .finally(() => (meteoChargement = null));
  return meteoChargement;
}

// Météo d'une voie pour le jour choisi : { code, pluie, pluieVeille, tmax, tmin } ou null.
function meteoDe(voie) {
  if (!meteoJour || !meteoDonnees) return null;
  const d = voie.coordonnees && meteoDonnees[cleCoord(voie.coordonnees)];
  if (!d) return null;
  const i = d.time.indexOf(meteoJour);
  if (i < 0) return null;
  return { code: d.code[i], pluie: d.pluie[i] ?? 0, pluieVeille: i > 0 ? d.pluie[i - 1] ?? 0 : null, tmax: d.tmax[i], tmin: d.tmin[i] };
}

// Beau : soleil ou peu nuageux, sans pluie. Sec : pas de pluie ni neige (nuages et brouillard acceptés).
function meteoConvient(m) {
  if (!m) return false;
  if (meteoVeille && m.pluieVeille !== null && m.pluieVeille >= 1) return false;
  if (meteoCondition === "beau") return m.code <= 2 && m.pluie < 0.5;
  if (meteoCondition === "sec") return m.code < 51 && m.pluie < 1;
  return true;
}

function pictoMeteo(code) {
  if (code === 0) return "☀️";
  if (code <= 2) return "🌤";
  if (code === 3) return "☁️";
  if (code <= 48) return "🌫";
  if (code <= 67 || (code >= 80 && code <= 82)) return "🌧";
  if (code <= 77 || code === 85 || code === 86) return "🌨";
  return "⛈";
}

function correspondAuxFiltres(voie) {
  const couenne = estCouenne(voie);
  if (typeChoisi === "gv" && couenne) return false;
  if (typeChoisi === "couenne" && !couenne) return false;
  if (!couenne && !statutsCoches.has(voie.statut)) return false;
  if (meteoJour && meteoDonnees && !meteoConvient(meteoDe(voie))) return false;
  if (envieMin && !((voie.envie || 0) >= envieMin)) return false;
  if (equipementChoisi && voie.equipement !== equipementChoisi) return false;
  if (projetChoisi === SANS_PROJET && voie.projet) return false;
  if (projetChoisi && projetChoisi !== SANS_PROJET && voie.projet !== projetChoisi) return false;
  if (zoneChoisie && zoneDe(voie) !== zoneChoisie) return false;
  if (cotationMax !== null) {
    const v = couenne ? cotationLaPlusFacile(voie.cotations) : valeurCotation(voie.cotation_libre_max); // couenne : la plus facile du site
    if (v === null || v > cotationMax) return false;
  }
  if (orientationChoisie && !orientationsDe(voie).has(orientationChoisie)) return false;
  if (dureeChoisie && dureeDe(voie) !== dureeChoisie) return false;
  if (recherche) {
    const texte = simplifier([voie.nom, voie.secteur, voie.massif, voie.sous_titre].join(" "));
    if (!recherche.split(/\s+/).every((mot) => texte.includes(mot))) return false;
  }
  return true;
}

// Texte du compteur (« 12 voies affichées », « 5 voies au beau samedi 22 »).
function texteCompteur(nb) {
  if (meteoJour && meteoDonnees && meteoCondition !== "toutes") {
    return `${nb} voie${nb > 1 ? "s" : ""} ${meteoCondition === "beau" ? "au beau" : "au sec"} ${nomJour(meteoJour)}`;
  }
  return `${nb} voie${nb > 1 ? "s" : ""} affichée${nb > 1 ? "s" : ""}`;
}

// Compteur de voies, et nombre de menus réglés dans « Plus de filtres » (pour ne pas oublier un filtre actif quand c'est replié).
function majCompteurs(nb) {
  document.getElementById("nb-visibles").textContent = texteCompteur(nb);
  const actifs = [typeChoisi, equipementChoisi, envieMin, projetChoisi, zoneChoisie, cotationMax !== null, orientationChoisie, dureeChoisie, meteoJour].filter(Boolean).length;
  document.getElementById("nb-filtres-actifs").textContent = actifs ? String(actifs) : "";
  // Un filtre est réglé : bouton pour tout effacer, et rappel du nombre de voies quand le bandeau est replié (téléphone).
  const filtre = actifs > 0 || recherche !== "" || statutsCoches.size < Object.keys(STATUTS).length;
  document.getElementById("effacer-filtres").hidden = !filtre;
  document.getElementById("resume-filtres").textContent = filtre ? texteCompteur(nb) : "";
}

// « samedi 22 » ; « aujourd'hui » / « demain » pour les deux premiers jours.
function nomJour(date) {
  const auj = new Date();
  const d = new Date(date + "T12:00");
  const ecart = Math.round((d - new Date(auj.getFullYear(), auj.getMonth(), auj.getDate(), 12)) / 86400000);
  if (ecart === 0) return "aujourd'hui";
  if (ecart === 1) return "demain";
  return d.toLocaleDateString("fr-FR", { weekday: "long", day: "numeric" });
}

// Remet tous les réglages à leur valeur de départ.
function effacerFiltres() {
  for (const r of document.querySelectorAll("#filtres input, #filtres select")) {
    if (r.id === "filtre-meteo-condition") continue; // sans effet tant qu'aucun jour n'est choisi
    if (r.type === "checkbox") {
      const depart = r.id !== "filtre-meteo-veille"; // statuts tous cochés, « sec depuis 24 h » décoché
      if (r.checked === depart) continue;
      r.checked = depart;
    } else if (r.tagName === "SELECT") {
      if (r.selectedIndex === 0) continue;
      r.selectedIndex = 0;
    } else {
      if (!r.value) continue;
      r.value = "";
    }
    r.dispatchEvent(new Event(r.type === "search" ? "input" : "change"));
  }
}

// Met en place tous les filtres. La page fournit :
// - changement() : un filtre a changé ;
// - cadrer(origine) : un projet, une zone ou une recherche (Entrée) vient d'être choisi (la carte se cadre dessus) ;
// - meteo() : la météo affichée a changé.
function construireFiltres(voies, { changement, cadrer = () => {}, meteo = () => {} }) {
  voiesFiltrees = voies;
  document.getElementById("effacer-filtres").addEventListener("click", effacerFiltres);
  const zone = document.getElementById("filtre-statuts");
  for (const [cle, s] of Object.entries(STATUTS)) {
    const nb = voies.filter((v) => v.statut === cle).length;
    const label = document.createElement("label");
    label.className = "filtre-statut";
    label.style.setProperty("--c", s.couleur);
    label.innerHTML = `<input type="checkbox" checked><span class="pastille"></span>${echapper(s.libelle)} <span class="nb">(${nb})</span>`;
    label.querySelector("input").addEventListener("change", (e) => {
      if (e.target.checked) statutsCoches.add(cle);
      else statutsCoches.delete(cle);
      changement();
    });
    zone.appendChild(label);
  }

  document.getElementById("filtre-equipement").addEventListener("change", (e) => {
    equipementChoisi = e.target.value;
    changement();
  });

  document.getElementById("filtre-envie").addEventListener("change", (e) => {
    envieMin = Number(e.target.value);
    changement();
  });

  const select = document.getElementById("filtre-projet");
  const projets = [...new Set(voies.map((v) => v.projet).filter(Boolean))].sort((a, b) => a.localeCompare(b, "fr"));
  for (const p of projets) select.add(new Option(p, p));
  select.add(new Option("Sans projet", SANS_PROJET));
  select.addEventListener("change", () => {
    projetChoisi = select.value;
    changement();
    cadrer("projet");
  });

  // Zone : construite à partir des massifs des voies.
  const choixZone = document.getElementById("filtre-zone");
  const zones = [...new Set(voies.map(zoneDe).filter(Boolean))].sort((a, b) => a.localeCompare(b, "fr"));
  for (const z of zones) choixZone.add(new Option(`${z} (${voies.filter((v) => zoneDe(v) === z).length})`, z));
  choixZone.addEventListener("change", () => {
    zoneChoisie = choixZone.value;
    changement();
    if (zoneChoisie) cadrer("zone");
  });

  document.getElementById("filtre-type").addEventListener("change", (e) => {
    typeChoisi = e.target.value;
    changement();
  });
  document.getElementById("filtre-cotation").addEventListener("change", (e) => {
    cotationMax = e.target.value ? valeurCotation(e.target.value) : null;
    changement();
  });
  document.getElementById("filtre-orientation").addEventListener("change", (e) => {
    orientationChoisie = e.target.value;
    changement();
  });
  document.getElementById("filtre-duree").addEventListener("change", (e) => {
    dureeChoisie = e.target.value;
    changement();
  });

  // Météo : choix du jour (aujourd'hui + 13 jours), de la condition, et « sec depuis 24 h ».
  const choixJour = document.getElementById("filtre-meteo-jour");
  const choixCondition = document.getElementById("filtre-meteo-condition");
  const caseVeille = document.getElementById("filtre-meteo-veille");
  const etat = document.getElementById("meteo-etat");
  const auj = new Date();
  for (let i = 0; i < 14; i++) {
    const d = new Date(auj.getFullYear(), auj.getMonth(), auj.getDate() + i, 12);
    const iso = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
    const libelle = i === 0 ? "Aujourd'hui" : i === 1 ? "Demain" : d.toLocaleDateString("fr-FR", { weekday: "short", day: "numeric", month: "short" });
    choixJour.add(new Option(i >= 7 ? `${libelle} (indicatif)` : libelle, iso));
  }
  async function majMeteo() {
    meteoJour = choixJour.value;
    meteoCondition = choixCondition.value;
    meteoVeille = caseVeille.checked;
    choixCondition.disabled = caseVeille.disabled = !meteoJour;
    if (meteoJour && !meteoDonnees) {
      etat.textContent = "Chargement de la météo…";
      try {
        await chargerMeteoToutes();
        etat.textContent = "";
      } catch (e) {
        etat.textContent = "Météo indisponible (pas de connexion ?)";
      }
    }
    meteo();
    changement();
  }
  choixJour.addEventListener("change", majMeteo);
  choixCondition.addEventListener("change", majMeteo);
  caseVeille.addEventListener("change", majMeteo);

  // Recherche : filtre en direct ; Entrée cadre la carte sur les résultats.
  const champ = document.getElementById("filtre-recherche");
  champ.addEventListener("input", () => {
    recherche = simplifier(champ.value).trim();
    changement();
  });
  champ.addEventListener("keydown", (e) => {
    if (e.key === "Enter") {
      e.preventDefault();
      cadrer("recherche");
      champ.blur();
    }
  });
}
