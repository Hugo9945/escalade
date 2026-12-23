// Onglet « Liste » : toutes les voies en tableau triable, avec les mêmes filtres que la carte (js/filtres.js).

const MEMOIRE = "liste-voies"; // tri et filtres gardés le temps de la visite (retour depuis une fiche)
const ORDRE_STATUTS = Object.keys(STATUTS);

// Colonnes : valeur(voie) sert au tri (null = inconnu, toujours en fin de liste) ; sens = premier tri proposé (1 croissant, -1 décroissant).
const COLONNES = {
  nom: { titre: "Voie", sens: 1, valeur: (v) => v.nom },
  lieu: { titre: "Lieu", sens: 1, valeur: (v) => [zoneDe(v), v.secteur].filter(Boolean).join(" ") || null },
  cotation: { titre: "Cotation", sens: 1, valeur: (v) => cotationDe(v)?.valeur ?? null },
  hauteur: { titre: "Hauteur", sens: -1, valeur: (v) => hauteurDe(v)?.valeur ?? null },
  longueurs: { titre: "Longueurs", sens: -1, valeur: (v) => longueursDe(v)?.valeur ?? null },
  statut: { titre: "Statut", sens: 1, valeur: (v) => (STATUTS[v.statut] ? ORDRE_STATUTS.indexOf(v.statut) : null) },
  envie: { titre: "Envie", sens: -1, valeur: (v) => v.envie || null },
};

let toutes = [];
let tri = { colonne: "envie", sens: -1 };

function comparer(a, b) {
  const { valeur } = COLONNES[tri.colonne];
  const x = valeur(a);
  const y = valeur(b);
  if (x === null || y === null) {
    if (x !== y) return x === null ? 1 : -1;
  } else {
    const ecart = typeof x === "string" ? x.localeCompare(y, "fr") : x - y;
    if (ecart) return ecart * tri.sens;
  }
  return a.nom.localeCompare(b.nom, "fr"); // à égalité : ordre alphabétique
}

function celluleStatut(voie) {
  if (estCouenne(voie)) return `<span class="mini-statut"><span class="pastille" style="background:${COULEUR_COUENNE};border-radius:2px"></span>Site de couenne</span>`;
  const s = STATUTS[voie.statut];
  if (!s) return "";
  return `<span class="mini-statut"><span class="pastille" style="background:${s.couleur}"></span>${echapper(s.libelle.replace(/ \(.*/, ""))}</span>`;
}

function ligne(voie) {
  const longueurs = longueursDe(voie);
  const tiret = `<span class="inconnu">–</span>`;
  return `<tr>
    <td class="col-nom"><a href="${lienVoie(voie)}">${echapper(voie.nom)}</a></td>
    <td class="col-lieu">${echapper(voie.massif)}${voie.secteur ? `<span class="secteur">${echapper(voie.secteur)}</span>` : ""}</td>
    <td class="col-cotation">${echapper(cotationDe(voie)?.texte || "") || tiret}</td>
    <td class="col-hauteur">${hauteurDe(voie)?.texte || tiret}</td>
    <td class="col-longueurs">${longueurs ? `${longueurs.texte}<span class="unite"> longueur${longueurs.valeur > 1 ? "s" : ""}</span>` : tiret}</td>
    <td class="col-statut">${celluleStatut(voie)}</td>
    <td class="col-envie">${etoiles(voie.envie)}</td>
  </tr>`;
}

function afficher() {
  const visibles = toutes.filter(correspondAuxFiltres).sort(comparer);
  majCompteurs(visibles.length);
  document.getElementById("corps-liste").innerHTML = visibles.length
    ? visibles.map(ligne).join("")
    : `<tr><td class="aucune" colspan="7">Aucune voie ne correspond à ces filtres.</td></tr>`;
  for (const th of document.querySelectorAll("#entetes th")) {
    const actif = th.dataset.colonne === tri.colonne;
    th.setAttribute("aria-sort", actif ? (tri.sens === 1 ? "ascending" : "descending") : "none");
    th.querySelector(".fleche").textContent = actif ? (tri.sens === 1 ? "▲" : "▼") : "";
  }
  document.getElementById("tri-colonne").value = tri.colonne;
  document.getElementById("tri-sens").textContent = tri.sens === 1 ? "▲ Croissant" : "▼ Décroissant";
  memoriser();
}

// Même colonne : on inverse le sens ; autre colonne : on prend son sens habituel.
function trierPar(colonne) {
  tri = { colonne, sens: tri.colonne === colonne ? -tri.sens : COLONNES[colonne].sens };
  afficher();
}

/* ---------- Mémoire du tri et des filtres pendant la visite ---------- */
const reglages = () => [...document.querySelectorAll("#filtres input, #filtres select")];

function memoriser() {
  const valeurs = reglages().map((r) => (r.type === "checkbox" ? r.checked : r.value));
  try {
    sessionStorage.setItem(MEMOIRE, JSON.stringify({ tri, valeurs }));
  } catch (e) {}
}

function restaurer() {
  let memoire = null;
  try {
    memoire = JSON.parse(sessionStorage.getItem(MEMOIRE));
  } catch (e) {}
  if (!memoire || !COLONNES[memoire.tri?.colonne]) return;
  tri = memoire.tri;
  reglages().forEach((r, i) => {
    const valeur = memoire.valeurs?.[i];
    if (r.type === "checkbox") {
      if (typeof valeur !== "boolean" || r.checked === valeur) return;
      r.checked = valeur;
    } else {
      if (valeur == null || r.value === valeur) return;
      r.value = valeur;
      if (r.tagName === "SELECT" && r.selectedIndex < 0) return void (r.selectedIndex = 0); // choix disparu (ex. jour météo passé)
    }
    r.dispatchEvent(new Event(r.type === "search" ? "input" : "change"));
  });
}

/* ---------- Mise en place ---------- */
document.getElementById("entetes").innerHTML = Object.entries(COLONNES)
  .map(([cle, c]) => `<th data-colonne="${cle}" class="col-${cle}"><button type="button">${c.titre} <span class="fleche"></span></button></th>`)
  .join("");
document.getElementById("entetes").addEventListener("click", (e) => {
  const th = e.target.closest("th");
  if (th) trierPar(th.dataset.colonne);
});

const choixTri = document.getElementById("tri-colonne");
for (const [cle, c] of Object.entries(COLONNES)) choixTri.add(new Option(c.titre, cle));
choixTri.addEventListener("change", () => trierPar(choixTri.value));
document.getElementById("tri-sens").addEventListener("click", () => trierPar(tri.colonne));

chargerVoies()
  .then((voies) => {
    let pret = false; // pas d'affichage intermédiaire pendant qu'on remet les filtres
    construireFiltres(voies, { changement: () => pret && afficher() });
    toutes = voies;
    restaurer();
    pret = true;
    afficher();
  })
  .catch((e) => afficherErreur(document.getElementById("liste"), e.message));
