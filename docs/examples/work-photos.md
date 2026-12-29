# Worked examples: Work photos

Part of the [worked examples](../ACCOUNTING-EXAMPLES.md): how they work, and
which file has which area.

## Photos and videos from BooBooHome's Work folder (WPH1-WPH6; built by Claude 29 Dec 2026: showing the Work folder in Tohyee, and never family photos, is the owner's; the details follow common practice, not yet reviewed)

Nothing here posts to the ledger.

- **WPH1 Linking.** An admin pastes BooBooHome's key and address. Tohyee tries
  them first; a wrong key saves nothing. `http://localhost:8099` (the same
  computer) needs a server admin too. Any other address must be https and on
  the internet, checked at every connection.
- **WPH2 Who sees them.** Viewers and up see what's in Work, newest first, a
  page at a time. Farm staff and report viewers don't. Another organisation
  on the server sees nothing. The key and address are never in an answer.
- **WPH3 Pictures** come through Tohyee and aren't kept. Only ordinary picture
  and video types show; anything else can only be downloaded.
- **WPH4 Videos** play a part at a time: asking for bytes 100-199 gives those
  100 bytes, so moving along a long video doesn't fetch all of it.
- **WPH5 Not in Work any more.** "ring.jpg" is moved to Personal in BooBooHome.
  Tohyee's next request for it is refused as not there.
- **WPH6 Unlinking** forgets the key. BooBooHome isn't changed. When BooBooHome
  stops the key first, Tohyee says to make a new one.
