# lib-fints im Browser

`../lib-fints.js` ist **lib-fints 1.7.0** (LGPL-2.1-or-later, https://github.com/robocode13/lib-fints) mit
**fast-xml-parser 5.12.1** (MIT), unverändert gebündelt. Lizenztexte: `../LIB-FINTS-LICENSE.txt`, `../FAST-XML-PARSER-LICENSE.txt`.

Zwei Ergänzungen stehen getrennt in `shim.js` (nicht in der Bibliothek):
- ein kleiner `Buffer`-Ersatz (latin1/base64/utf8), weil der Browser kein Node-`Buffer` hat,
- `fetch` der Bibliothek geht an die eigene Brücke (`globalThis.LibFintsBruecke`), die Bank-URL steht im Parameter `ziel`.

Neu bauen (ersetzt die Datei vollständig, z. B. mit einer neueren lib-fints-Version):

```
npm i lib-fints@1.7.0
npx esbuild@0.24.0 eintrag.js --bundle --format=iife --global-name=LibFints --inject:shim.js --define:fetch=fintsFetch --target=es2020 --legal-comments=inline --outfile=../lib-fints.js
```
