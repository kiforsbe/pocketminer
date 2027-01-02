# Lazy loading

Date: 2027-01-02. Status: approved.

## Why

Every picture, sound effect and language loaded when the page opened. Only music did not.

## What loads when

| What | Loads | Fetched ahead |
|---|---|---|
| Languages | English, and the one in use before the first picture | The others once Options is open |
| Pictures | When first drawn | Once the title picture is there: all plain ones and the player's region. All regions at the estate agent |
| Sound effects | When first played | Once the pictures are here, one after another, menu sounds first |
| Music | One tune at a time, as before | The tune likely to come next |

Code is all loaded up front: splitting it gains little and complicates the load order.

## Rules it keeps

Plain scripts, no build step, `fetch` only for music, and the game still starts when opened as
a file. A language is a `<script>` added to the page, which works from a file too. Drawings
already ask `ready` first, so a late picture shows the stand-in for a moment.

## Approaches

1. **A small loader in each engine part, with ordinary browser requests (chosen).**
2. **A service worker** that stores the whole game: playing without a connection, but it does not
   work from a file and needs care with new versions. A separate feature.
3. **Only languages and region pictures lazy:** less to change, but leaves most of it up front.
