# Agnese Morelli · fornaia, personal chef

Sito statico, senza build. Italiano alla radice, inglese sotto `en/`.

## Vederlo

```sh
python3 -m http.server 4321
```

Poi apri `http://localhost:4321/`. Serve un server: la scena è un modulo JavaScript e non parte da `file://`.

## Che cosa c'è

| Percorso | Contenuto |
| --- | --- |
| `index.html`, `en/index.html` | Landing: la pizza dalla farina al forno, con il racconto tra una fase e l'altra. |
| `contatti.html`, `en/contact.html` | Contatti e modulo. Il modulo prepara un'email nell'app di posta del visitatore: non c'è backend. |
| `assets/js/scene.js` | La scena 3D. `createBench(canvas)` restituisce `draw(T, …)`; `T` va da 0 a 8 ed è il tempo della ricetta. |
| `assets/js/main.js` | Lega lo scroll a `T`: ogni blocco `data-t="a,b"` possiede un tratto della ricetta. |
| `assets/vendor/` | three.js 0.187, un solo file. Nessun CDN. |
| `assets/fonts/` | Mazius Display e Apfel Grotezk (Collletttivo, licenza OFL). |

## Senza scena

Senza WebGL o senza JavaScript la pagina si legge di seguito, con lo stesso testo. Con «riduci movimento»
la scena mostra fermi immagine e i cicli (fuoco, vapore, polvere) si fermano.
