<div align="center">
<img src="src/static/icons/128.png" width="88" alt="">

# MeanIt

**Understand the hard words in your subtitles without pausing.**

A free Chrome extension for people who learn English from series, films and anime.<br>
It learns your level, then explains only the words that are hard for you.<br>
Works on YouTube, Netflix, Crunchyroll, Hotstar, etc.

**[See it in action](https://orewa-pranesh.github.io/MeanIt/)**

</div>

![A small card at the top right of a video explains the word "treacherous" from the subtitle](docs/card.png)

- **Only the words you need.** A one-minute check finds your level, and it adjusts as you go.
- **Out of the way.** A small see-through card in the corner. Drag it anywhere, resize it, or make it clearer or darker.
- **Your own vocabulary.** Save a word and it keeps the line and the show it came from.
- **Private and offline.** The dictionary is inside the extension. No account, no AI, no tracking. See [Privacy](PRIVACY.md).

## Install

1. [Download MeanIt](https://github.com/OREWA-PRANESH/MeanIt/archive/refs/heads/main.zip) and unzip it.
2. Open `chrome://extensions` in Chrome and turn on **Developer mode** (top right).
3. Click **Load unpacked** and choose the `dist` folder.
4. A welcome page opens. Take the one-minute level check, then try the card's buttons in the short guide.
5. Play something with **English subtitles on**.

Keep the folder where it is, because Chrome loads the extension from there. To update, replace it with a new download and press the reload arrow in `chrome://extensions`.

## Where it works

| Site | Status |
|---|---|
| YouTube, Netflix | Supported |
| Crunchyroll | Supported, with English subtitles or English [CC]. Reload an episode that was open before you added MeanIt |
| Hotstar | Supported |
| Prime Video | Set up, but not yet tried on the real site |
| Other sites with subtitles | Turn on **Work on all video sites** from the toolbar icon. Works with most web players |

## Use

| | |
|---|---|
| **B** or the bookmark | Saves the word in your vocabulary, with its meaning and the line it came from |
| **V** or the tick | You know it. Stops explaining that word |
| **Z** or the arrow | Undo. Takes back your last save or tick |
| **X** | Not sure, or not now. Closes the card and saves nothing. The word can come back later. Doing nothing works too |
| The small flag | The meaning is wrong for this line. MeanIt keeps the report until you send it from the toolbar icon, which opens it on GitHub for you to check and post. Click the flag again to take it back |
| Drag the card | Moves it anywhere over the video |
| Pause, or point at the card | The card stays until you are done reading |
| Point at a button | Shows its name |
| Two cards at once | The letter is shown on the card it acts on |
| Settings | How long a card stays, from 1 to 60 seconds, its size, background and place, and how many at once |
| Toolbar icon | On/off, fewer or more words, look up any word, open your vocabulary, settings and the guide |

![The guide: what each symbol does, with a card to practise on](docs/guide.png)

![The vocabulary page, with a card for each saved word](docs/vocabulary.png)

<details>
<summary>More pictures</summary>

![The welcome page](docs/welcome.png)
![The settings page, with a live preview of the card](docs/settings.png)

</details>

## What it can't do

- Always pick the right meaning. It looks at the words around it, but a word with several meanings can show the wrong one. The flag on the card reports it.
- Explain idioms and phrases. It works one word at a time.
- Read subtitles that are part of the picture. Crunchyroll is the exception: MeanIt reads the matching subtitle file instead.

## Change the code

You need [Node.js](https://nodejs.org) 24 or newer.

```
npm install
npm run build         # rebuild dist/, then press the reload arrow in chrome://extensions
npm run typecheck
npm test              # word engine, level check, reports and subtitle files
npm run test:browser  # the extension in a real browser (first: npx playwright install chromium)
npm run data          # rebuild the dictionary, after changing data-src/ or scripts/build-data.mjs
npm run site          # open the landing page at http://127.0.0.1:4173
npm run screenshots   # remake the pictures in docs/
```

The browser tests run on Windows. On other systems, set `CHROMIUM` and `FFMPEG` to those programs.

- `src/engine`: finds hard words, picks meanings, estimates your level
- `src/content`: reads subtitles (`subtitles.ts` lists the supported players) and draws the card
- `src/page/crunchyroll.ts`: runs inside Crunchyroll's page to learn which subtitle file the episode uses
- `src/background`: holds the dictionary and your words
- `src/pages`: level check, popup, vocabulary and settings
- `site`: the landing page. The build puts it in `docs/`. It is a flight through a city drawn with WebGL; `site/classic` is the earlier version
- `motion`: the 22-second ad, drawn frame by frame from code. `finish.sh` says how to make it. It is left out of the download above
- `data-src/meanings.txt`: the meanings written for MeanIt (about 3,560 words), shown before the dictionary's own

**The easiest way to help is a better meaning.** Flag a wrong one on the card and send it. Or add or change a line in `data-src/meanings.txt`, run `npm run data` and `npm run build`, and open a pull request. Include the rebuilt `dist` and `docs` folders.

## Licence and credits

MeanIt's own code is under the [MIT licence](LICENSE). It also includes:

- Meanings from [WordNet 3.1](https://wordnet.princeton.edu), © Princeton University ([licence](src/static/data/WORDNET-LICENSE.txt))
- Word frequency from [SUBTLEX-US](https://www.ugent.be/pp/experimentele-psychologie/en/research/documents/subtlexus) (Brysbaert & New, 2009), through [subtlex-word-frequencies](https://github.com/words/subtlex-word-frequencies) (ISC)
- Irregular word forms from [wink-lexicon](https://github.com/winkjs/wink-lexicon) (MIT)
- The fonts [Bricolage Grotesque](https://github.com/ateliertriay/bricolage) and [Hanken Grotesk](https://github.com/marcologous/hanken-grotesk) (SIL Open Font License, copies in `dist/fonts`)
- On the landing page only: [GSAP](https://github.com/greensock/GSAP) for the animations ([GSAP standard licence](https://gsap.com/standard-license), free but not MIT) and [Lenis](https://github.com/darkroomengineering/lenis) for smooth scrolling (MIT)
- In the ad only (`motion/meanit-ad.mp4`): shortened and cropped clips, with their sound, from [Tears of Steel](https://mango.blender.org), (CC) Blender Foundation, and [Sintel](https://durian.blender.org), © Blender Foundation. Both are [CC BY 3.0](https://creativecommons.org/licenses/by/3.0/), not MIT

MeanIt is an independent project. It is not connected to or endorsed by YouTube, Netflix, Crunchyroll, JioHotstar or Prime Video.
