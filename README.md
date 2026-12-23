# Verso — Traduci e sostituisci

> Dagli un altro verso.

**Translate selected text with your own LLM and replace it in place.** Chromium MV3 extension for Brave and Chrome.

Verso è l'estensione che selezioni un testo, tocchi «Traduci» e lo ritrovi tradotto nella lingua che vuoi — al posto giusto, senza copiare e incollare. Nasce per scrivere post in inglese partendo dall'italiano, ma funziona su qualsiasi testo selezionato.

- **Anteprima (logo, popup, demo):** apri [`preview.html`](preview.html) nel browser (file unico, nessuna rete).
- **Estensione da caricare:** cartella `extension/`.
- **Documentazione:** [`PRODUCT.md`](PRODUCT.md) per prodotto e principi, [`docs/README.md`](docs/README.md) per i fatti tecnici, [`specs/README.md`](specs/README.md) per lo stato degli incrementi.

## Installazione in Brave

1. Apri `brave://extensions`, attiva **Modalità sviluppatore**, clicca **Carica estensione non pacchettizzata** e scegli la cartella `extension/`.
2. Clicca l'icona di **Verso** e incolla la chiave di OpenCode Go. Dal Terminale: `jq -r '."opencode-go".key' ~/.local/share/opencode/auth.json | pbcopy`.
3. La chiave resta solo in `chrome.storage.local` del browser.

## Uso in breve

- **Pillola**: seleziona un testo, accanto compare **Traduci → EN**, clic.
- **Scorciatoia**: `⌥⇧T` (modificabile da `brave://extensions/shortcuts`).
- **Menu contestuale**: tasto destro sulla selezione → *Traduci con Verso*.
- **Card**: la traduzione arriva in streaming; **Sostituisci** riscrive il testo dov'è, **Annulla** ripristina l'originale, **Copia** lo mette negli appunti. Il chip lingua cambia lingua al volo; Esc o un clic fuori chiudono.

Trigger, stati e regole di sostituzione: [`docs/01-usage.md`](docs/01-usage.md). Impostazioni (lingua, pillola, modelli, impegno, chiave, scorciatoia): [`docs/03-ui.md`](docs/03-ui.md) e [`docs/02-model.md`](docs/02-model.md). API e prompt: [`docs/04-api.md`](docs/04-api.md). Build, verifiche e distribuzione: [`docs/05-build.md`](docs/05-build.md).

## Stato e prossimi passi

v0.1.0 è verificata (spec 0001). In programma, come righe `pending` in [`specs/README.md`](specs/README.md): compatibilità con **OpenAI** (0002) e **Claude** (0003), pubblicazione sullo **Chrome Web Store** (0004, in attesa dell'account sviluppatore).

## Licenza

MIT — Copyright (c) 2026 Federica Mariani. Vedi [`LICENSE`](LICENSE).
