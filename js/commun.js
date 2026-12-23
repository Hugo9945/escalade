// Code partagé par toutes les pages : statuts, chargement des voies, petits outils d'affichage.

const STATUTS = {
  faisable: { libelle: "Faisable maintenant", couleur: "#2e7d32" },
  engagee: { libelle: "Faisable mais engagée (PG13)", couleur: "#7b1fa2" },
  bientot: { libelle: "Bientôt (niveau presque là)", couleur: "#ef8f00" },
  materiel: { libelle: "Matériel manquant", couleur: "#c62828" },
  fait: { libelle: "Fait", couleur: "#1e5fa8" },
  a_etudier: { libelle: "À étudier", couleur: "#8a8a8a" },
};

// Suggestion de statut faite par Claude pour une voie « À étudier » (à valider par le propriétaire).
function blocSuggestion(voie) {
  if (voie.statut !== "a_etudier" || !STATUTS[voie.statut_suggere]) return "";
  return `<p class="suggestion">💡 Suggestion de Claude : ${badgeStatut(voie.statut_suggere)}${
    voie.raison_suggestion ? ` <span class="raison">${echapper(voie.raison_suggestion)}</span>` : ""
  }</p>`;
}

async function chargerVoies() {
  const reponse = await fetch("data/voies.json", { cache: "no-cache" });
  if (!reponse.ok) throw new Error("Impossible de lire data/voies.json");
  return reponse.json();
}

// Protège le texte avant de l'insérer dans la page.
function echapper(texte) {
  return String(texte ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);
}

function vide(valeur) {
  return valeur == null || valeur === "" || (Array.isArray(valeur) && valeur.length === 0);
}

// Une liste devient une liste à puces, un texte devient des paragraphes.
function blocTexte(valeur) {
  if (vide(valeur)) return "";
  if (Array.isArray(valeur)) return "<ul>" + valeur.map((v) => `<li>${echapper(v)}</li>`).join("") + "</ul>";
  return String(valeur).split(/\n+/).map((p) => `<p>${echapper(p)}</p>`).join("");
}

function badgeStatut(cle) {
  const s = STATUTS[cle];
  if (!s) return "";
  return `<span class="badge" style="--c:${s.couleur}"><span class="pastille"></span>${echapper(s.libelle)}</span>`;
}

// Type d'équipement (tiré de la cote d'équipement Camptocamp) : forme du point sur la carte.
// P1/P1+ = équipée, P2/P2+ = semi-équipée, P3 à P4+ = trad.
const EQUIPEMENTS = {
  equipee: { libelle: "Équipée", detail: "P1, P1+", forme: "rond" },
  semi: { libelle: "Semi-équipée", detail: "P2, P2+", forme: "losange" },
  trad: { libelle: "Trad", detail: "P3 à P4", forme: "triangle" },
};

// Sites de couenne (une longueur) : champ type = "couenne", sans statut ni envie, carré brun sur la carte.
const COULEUR_COUENNE = "#7a5a3a";
function estCouenne(voie) {
  return voie.type === "couenne";
}
function badgeCouenne() {
  return `<span class="badge" style="--c:${COULEUR_COUENNE}"><span class="pastille" style="border-radius:2px"></span>Site de couenne</span>`;
}

// Petit dessin SVG (rond, losange, triangle, ou carré pour la couenne) rempli de la couleur du statut.
function formeSVG(cleEquipement, couleur, taille = 22) {
  const forme = cleEquipement === "couenne" ? "carre" : EQUIPEMENTS[cleEquipement]?.forme || "rond";
  const contour = `fill="${couleur}" stroke="#fff" stroke-width="2" stroke-linejoin="round"`;
  const dessin = {
    rond: `<circle cx="11" cy="11" r="8.5" ${contour}/>`,
    losange: `<polygon points="11,1.5 20.5,11 11,20.5 1.5,11" ${contour}/>`,
    triangle: `<polygon points="11,1.5 21,19.5 1,19.5" ${contour}/>`,
    carre: `<rect x="3" y="3" width="16" height="16" rx="2" ${contour}/>`,
  }[forme];
  return `<svg width="${taille}" height="${taille}" viewBox="0 0 22 22" aria-hidden="true">${dessin}</svg>`;
}

function texteEquipement(voie) {
  const e = EQUIPEMENTS[voie.equipement];
  if (!e) return "non renseigné";
  return voie.cote_equipement ? `${e.libelle} (${voie.cote_equipement})` : e.libelle;
}

// Envie de faire la voie : 1 à 3 étoiles (champ « envie »), rien si non noté.
const ENVIES = { 1: "Pourquoi pas", 2: "Envie", 3: "Très envie" };
function etoiles(n) {
  if (!ENVIES[n]) return "";
  return `<span class="etoiles" title="${ENVIES[n]}" aria-label="Envie : ${n} sur 3">${"★".repeat(n)}<span class="vides">${"★".repeat(3 - n)}</span></span>`;
}

function lienVoie(voie) {
  return `voie.html?id=${encodeURIComponent(voie.id)}`;
}

function afficherErreur(conteneur, message) {
  conteneur.innerHTML = `<p class="erreur">${echapper(message)}</p>`;
}

/* ---------- Lecture des champs texte (filtres et tris) ---------- */

// Texte sans accents ni majuscules, pour la recherche.
function simplifier(texte) {
  return String(texte || "").normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase();
}

// Zone = massif sans la précision entre parenthèses, tirets harmonisés (« Écrins (Hautes-Alpes) » → « Écrins »).
function zoneDe(voie) {
  return String(voie.massif || "").replace(/\s*\(.*?\)\s*/g, " ").replace(/\s+[–-]\s+/g, " – ").trim();
}

// Cotation française → nombre comparable (2 = -3, 3a = 0, 4a = 3, 4b = 4, 5a = 6…). « 5 » seul compte comme 5a.
function valeurCotation(texte) {
  const m = String(texte || "").match(/\b([2-9])([abc])?(\+)?/);
  if (!m) return null;
  return (Number(m[1]) - 3) * 3 + (m[2] ? "abc".indexOf(m[2]) : 0) + (m[3] ? 0.5 : 0);
}

// Plus petite cotation citée dans un texte (« 3c à 8a », « du 4 au 6b »…), pour les sites de couenne.
function cotationLaPlusFacile(texte) {
  const valeurs = [...String(texte || "").matchAll(/\b([3-9])([abc])?(\+)?/g)].map((m) => valeurCotation(m[0]));
  return valeurs.length ? Math.min(...valeurs) : null;
}

// Orientations de la voie, ramenées à N / E / S / O (une voie NE compte pour le Nord et pour l'Est).
function orientationsDe(voie) {
  const texte = String(voie.orientation || "").replace(/Ouest/gi, "W").replace(/\bEst\b/gi, "E").replace(/Nord/gi, "N").replace(/\bSud\b/gi, "S");
  const lettres = new Set();
  for (const mot of texte.match(/\b[NSEWO]{1,3}\b/g) || []) for (const l of mot) lettres.add(l === "W" ? "O" : l);
  return lettres;
}

// Durée : « demi » (½ journée), « jour » (1 jour), « plusieurs » (2 jours et plus), ou "" si inconnue.
function dureeDe(voie) {
  const d = String(voie.duree || "").toLowerCase();
  if (/^1\/2|^demi/.test(d)) return "demi";
  if (/\b[23] jours|à [23] jours/.test(d)) return "plusieurs";
  if (/jour/.test(d)) return "jour";
  return "";
}

// Hauteur en mètres : { valeur, texte } d'après le début du champ (« 100-170 m » → 170), ou null.
// Une altitude de sommet (« sommet à 4346 m ») n'est pas une hauteur : elle est ignorée.
function hauteurDe(voie) {
  const m = String(voie.hauteur || "").match(/^(?:env\. |environ |de |jusqu'à )?(\d+)(?: m)?(?:(?: à |-)(\d+))? m\b/);
  if (!m) return null;
  return { valeur: Number(m[2] || m[1]), texte: m[2] ? `${m[1]}-${m[2]} m` : `${m[1]} m` };
}

// Nombre de longueurs : { valeur, texte } (« 6 à 8 » → 8), ou null si la fiche ne le donne pas.
function longueursDe(voie) {
  const t = String(voie.nb_longueurs || "").replace(/^\d+ tours, /, "");
  const m = t.match(/^(?:env\. |environ )?(\d+)(?: à (\d+))?/i);
  if (!m) return null;
  return { valeur: Number(m[2] || m[1]), texte: m[2] ? `${m[1]}-${m[2]}` : m[1] };
}

// Cotation courte pour les listes : { valeur, texte }, ou null. Site de couenne : la fourchette, triée par la plus facile.
function cotationDe(voie) {
  if (estCouenne(voie)) {
    const valeur = cotationLaPlusFacile(voie.cotations);
    if (valeur === null) return null;
    const m = String(voie.cotations).match(/\b([2-9][abc]?\+?) (?:à|au) ([2-9][abc]?\+?)/);
    return { valeur, texte: m ? `${m[1]} à ${m[2]}` : voie.cotations };
  }
  const valeur = valeurCotation(voie.cotation_libre_max);
  if (valeur === null) return null;
  return { valeur, texte: voie.cotation_libre_max.match(/\b[2-9][abc]?\+?/)[0] };
}

// Distance à vol d'oiseau entre deux points {lat, lon}, en km.
function distanceKm(a, b) {
  const rad = Math.PI / 180;
  const h = Math.sin(((b.lat - a.lat) * rad) / 2) ** 2 + Math.cos(a.lat * rad) * Math.cos(b.lat * rad) * Math.sin(((b.lon - a.lon) * rad) / 2) ** 2;
  return 12742 * Math.asin(Math.sqrt(h));
}
