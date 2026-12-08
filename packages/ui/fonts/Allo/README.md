# Allo

Allo 1.2.4 by Josh Puckett, the one face for Dibby. Licensed under the SIL Open Font License 1.1 (`OFL.txt`).

- `AlloVariable-latin.woff2`: the web. The variable font (weight 100–900, optical size 9–32, roundness ROND 0–100) subset to Latin, Latin-1, punctuation, currency and arrows with every OpenType feature kept. Loaded by `src/fonts.css`.
- `Allo-Regular.otf` … `Allo-ExtraBold.otf`: the native app's text and numbers (the release's static fonts: text optical size, ROND 50).
- `AlloTitle-Bold.ttf`, `AlloTitle-ExtraBold.ttf`: the native app's titles and the link-preview images. React Native can't set variable axes, so these are static instances at display optical size and the title roundness (`font-round-title`, 80), family "Allo Title":

```
python3 -c "from fontTools.ttLib import TTFont; from fontTools.varLib import instancer; instancer.instantiateVariableFont(TTFont('AlloVariable.ttf'), {'opsz': 32, 'wght': 800, 'ROND': 80}).save('AlloTitle-ExtraBold.ttf')"
```

Then set the name table to family "Allo Title" (and wght 700 for the Bold). If `font-round-title` changes, cut them again.

The web subset:

```
pyftsubset AlloVariable.ttf --unicodes="U+0000-00FF,U+0131,U+0152-0153,U+02BB-02BC,U+02C6,U+02DA,U+02DC,U+0304,U+0308,U+0329,U+2000-206F,U+2070-209F,U+20A0-20CF,U+2150-218F,U+2190-21FF,U+2212,U+2215,U+FEFF,U+FFFD" --layout-features='*' --flavor=woff2 --output-file=AlloVariable-latin.woff2
```
