# Huiz

A small quiz for practising Hungarian words with their Serbian meanings: the vocabulary of the MagyarOK A1+ book, chapter by chapter, plus the words from my own lessons. It runs in the browser, can be installed on a phone from Chrome ("Install app" / "Add to Home screen") and works offline after the first visit.

## Two ways to practise

- **Recall** – the word alone, with a timer (1 minute by default). Show the meaning, then say whether you knew it.
- **Four options** – the word alone first; tap to see four meanings and pick one.

Practise the last lesson, a chapter of the book, a topic, the words you missed, or everything – the whole book or only the words that came up in class. After the answer the card shows the endings and, where the book has one, an example sentence.

Both work Hungarian → Serbian or Serbian → Hungarian. A missed word comes back once at the end of the round and stays in "Words I missed" until it has been right twice in a row.

Progress is kept in the browser on the device (localStorage). Nothing is sent anywhere.

## Files

| File | What it is |
|---|---|
| `index.html`, `app.js` | the app |
| `words.json` | the word list (generated – do not edit by hand) |
| `manifest.webmanifest`, `icons/` | what makes it installable |
| `sw.js` | service worker: offline use, and fresh files whenever the phone is online |
| `fonts/` | Bitter (SIL Open Font License 1.1, The Bitter Project Authors) |

## Updating the words

`words.json` merges two lists: my class glossary and the publisher's glossary of the book (MagyarOK 1, Szita Szilvia – Pelcz Katalin, Serbian translation Sandra Buljanović, free supplementary material from mnyi.eu), with a number of translations corrected. It is exported in the `hu-lessons` repo:

```
cd hu-lessons/shared
python tools/export_quiz.py magyarok_a1_szojegyzek.xlsx ../../huiz/words.json
```

Commit and push; the installed app picks up the new list the next time it is opened online.

## Running it locally

The app loads `words.json` with `fetch`, so open it through a local server, not as a file:

```
python -m http.server 8000
```

then open http://localhost:8000/.

## Hosting

GitHub Pages, from the `main` branch, root folder (Settings → Pages). The empty `.nojekyll` file tells Pages to serve the files as they are.
