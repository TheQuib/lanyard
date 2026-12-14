# Lanyard mockups

Visual reference for ../SPEC.md. Match the layout, colors, wording and behavior shown here. Build with the stack in SPEC.md, not from these files directly.

## Files

- `screens/`: screenshots of each screen.
- `source/`: mockup markup. It uses a design-tool runtime (`<x-dc>`, `{{holes}}`, `<sc-for>`, `<sc-if>`), so read it for structure, sizes and copy only.

| Screen | File | Route |
|---|---|---|
| People (roster + badge preview) | `Main.dc.html` | `/people` |
| Badge (shared renderer) | `Badge.dc.html` | `src/lib/badge/` |
| Photo capture (iPad) | `Capture.dc.html` | `/photos/capture` |
| Template designer | `Designer.dc.html` | `/templates/[id]` |
| Print queue | `Print.dc.html` | `/print` |

## Design tokens

| Token | Value | Use |
|---|---|---|
| accent | `#d38229` | Primary buttons, badge header band, active chips. Fill only, with ink text on top. |
| accent-ink | `#8f4d0e` | Orange text on light backgrounds |
| accent-soft | `#fbeedf` | Selected rows, "Needed" chips |
| ink | `#1b1b1d` | Body text |
| muted | `#5d5e60` | Secondary text |
| ground | `#f5f4f1` | App background |
| sidebar | `#fbfaf8` | Sidebar background |
| border | `#e3e1dc` / `#d6d3cc` | Card edges / input borders |
| gray | `#a4a5a5` | Dashed "no photo" outlines only, never text |
| font | Inter 400–800 | Everything |
| radius | 8px controls, 12px cards, 10px badge | |

## Behavior shown

- People: clicking a row updates the preview panel. Front/back toggle flips the badge.
- Photo capture: one person at a time, for retakes from their page (photo day itself comes from the photographer via Import). Shutter → crop → Save.
- Designer: element sizes and positions are in inches. "Preview with" switches the sample person.
- Print: batches as chips; each run is logged quietly (the mockup's reason picker was dropped).

## Badge layout (portrait CR80, 2.125 × 3.375 in)

- Header band: 44px at 96 dpi, accent fill, "JS" mark, district name, school year.
- Photo: 104 × 130px, centered, 14px below the band. Dashed box with "Photo needed" when missing.
- First name 12px semibold, last name 17px extra bold, role line 9.5px muted.
- Barcode 160 × 24px, 9px from the bottom edge, ID printed below.
- Back: return-to address, QR code, building, valid school year, thin accent band at the bottom.
