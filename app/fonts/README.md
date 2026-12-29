# Bundled fonts

The app uses the normal, variable Latin subset of Inter Tight (weights 100–900) through `next/font/local`. The file `inter-tight-latin-variable.woff2` comes from Fontsource (`inter-tight:vf`, latin `wght` normal). Bundling it makes builds independent of any font CDN.

Inter Tight uses the SIL Open Font License. Its license file is included here:

- Inter Tight: `INTER-TIGHT-OFL.txt`, sourced from https://github.com/google/fonts/blob/main/ofl/intertight/OFL.txt

The included file covers Latin text. Add the appropriate licensed subsets if the interface needs other scripts, or separate font files if it needs italic faces.
