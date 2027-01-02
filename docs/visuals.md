# Visual notes

## Idea

One board made of ceramic tiles, standing on a shop counter. Ivory tiles make the QR, dark tiles mean off and blue tiles mean covered. The same tiles appear in the page wipe, the studio preview, the payer page and the footer.

Cobalt blue (`#2b55f5`), like glazed pottery, marks the cover, live passes and main actions. The typeface is Anek by Ek Type, which covers Latin and Devanagari.

## Shots

| Stop | Board | Wall behind |
| --- | --- | --- |
| Hero | Tiles scatter and return once, then lift near the pointer | Dark |
| Problem | The masked code bursts and lands as a direct code. A fictional ID shows | Dark |
| Cover | Tiles turn row by row and blue covers the ID | Turns blue from the board outwards |
| Limit | Uses count from 0 to 5 | Dark |
| Off | The main light stutters and dies, and tiles fall into a pile under one lamp | Dark |
| Yours | The pile swirls up into a working QR that opens the studio | Turns blue |

Each stop holds its text while the camera drifts, then hands over. Headlines enter and leave line by line. Each stop has its own lens and light direction. On larger screens the counter reflects the board, and slow devices drop the reflection first. Below the film, blue covers slide over what each person cannot see, and the footer wordmark assembles from loose tiles.

## Working pages

`src/app/motion.css` holds the small movements of the studio, payer and room pages. Each one reports a change and lasts under 0.7 seconds, except while waiting.

| Moment | Movement |
| --- | --- |
| A code is being made | Blank tiles ripple |
| The code is ready | Tiles turn over in a diagonal and uncover it. The code itself never moves, so it is never distorted |
| A link is copied | The copy icon becomes a tick |
| A use is counted | The new number comes up from below |
| Someone says they paid | Their tile turns ivory. On their phone the row dims slowly until the receiver answers |
| The receiver confirms | The tile turns blue |
| A choice between two or three options | The ivory half slides across |

No glow, no bounce and no fading in on scroll. Every element rests in its final state, so turning motion off loses nothing. The studio has the same switch as the landing page. The payer and room pages follow that switch and also the device's reduced motion setting, because payers never see the switch.

## Studio layout

The form shows only what most QRs need: type, old QR, ID, name and amount. Expiry, use limit, code and note are folded under More options, and its second line says what is set, so a folded choice is never a hidden one. Templates, profiles and erasing sit in the Saved menu. Below 860 px the empty preview is left out, and creating a code scrolls to it, or to the reason when it fails.

## Wrong address and crashes

The 404 page shows 404 on the board with the middle covered in blue. Crash pages have no picture, because the one thing to read is whether to pay again. They warn in English and Hindi and never show the error itself.

## Stills

`public/board-wide.webp`, `public/board-tall.webp` and `public/maskpay.jpg` are captures of the live scene. Regenerate them after changing the first shot. The two board stills sit under the canvas while it loads and stay when WebGL is missing.

Motion is on by default. On the landing page and in the studio this includes devices that ask for reduced motion. The header button turns it off on any screen size and is remembered.
