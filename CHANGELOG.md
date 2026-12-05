# Changelog

All notable changes to Pandora Desktop. Each release's notes on GitHub repeat its entry here, with SHA-256 checksums for the installers.

## 1.0.13 - 2026-12-05

Features brought over from Pandora Paper, the Android version:

- **Tired of this song** on the player bar, the Now Playing page and the tray menu: Pandora stops playing that song on any station for about a month, and it's skipped straight away.
- **Likes and dislikes now show correctly everywhere.** A rating belongs to the song, not to one play of it, so a song you liked on any station (or on the web or phone) shows as liked in Now Playing, Up next and History. Songs are matched ignoring bracketed notes like "(Remastered 2011)" or "(Live)" and "feat." tails, which Pandora words differently in a playlist and in your rated list.
- Your likes and dislikes are saved on this computer, so they show straight away after a restart. They're synced from every station when you sign in. A station that fails to load is tried once more, and when every station loads, ratings removed elsewhere disappear here too.
- New **Likes** page: every song you've thumbed up or down, with the station it was rated on. Remove a rating there to undo it, or press Sync to fetch the lists again.
- Removing a rating now works on songs that arrived already rated. Before, it said to use Tune station instead.
- **Share** copies the song's title, artist, album, station and Pandora link (when Pandora gives one), ready to paste anywhere.
- **Sleep timer**: pause after 15, 30, 45, 60 or 90 minutes, or at the end of the current song. The button shows the minutes left.
- **Pause at low battery** (Settings → Playback, off by default): on a laptop running on battery, pauses once at 20% or 10%. It won't pause again until the laptop has been plugged in.
- **Missing covers are filled in.** Every song's art is now checked to actually load. If Pandora's links are dead or missing, the cover is looked up with Apple's iTunes Search (only the artist and title are sent), and the station's art is used if that finds nothing. You can turn the lookup off in Settings → Appearance.
- The Replay button now goes back to the previous song if the current one has played for less than 3 seconds. Otherwise it restarts the current song. Press Skip to return. The ← key and the media keys' Previous do the same.
- If your connection drops, playback waits and picks up where it stopped when the connection comes back, instead of skipping through songs that can't load.
- When two songs in a row fail to play, the app fetches fresh song links instead of trying the rest of the old queue.
- The app now logs in again by itself when Pandora's partner session expires, not only when your user session does.
- Electron updated to 45.6.1.

## 1.0.12 - 2026-11-26

- The window now reopens at the size and position you left it, including maximised.
- Fixed songs failing to start (or "Pandora has nothing more to play") when you switched stations or skipped several times quickly.
- Songs queued for a long time (for example after your laptop slept) are refetched instead of failing on an expired link.
- Pressing Space no longer sometimes toggles playback twice, and holding an arrow key no longer skips through a whole queue.
- Creating a station for an artist you already have now plays that station instead of guessing by name.
- If a saved login can't be used (offline, changed password), the login screen now says why. Network problems and timeouts show a plain message instead of hanging.
- Security hardening: only web links open in your browser, the app can't navigate away from its own page, unused browser permissions are refused, and settings coming from the page are validated.
- On Linux, your login is only remembered when a system keyring is available. Without one the saved copy would have been protected by a built-in key, so it is no longer written; you will sign in each launch.
- Added screen-reader names for icon buttons and switches, previous-track and seek support for media keys, and the correct app identity for Windows notifications.
- Electron updated to 45.5.0. Added automated tests for the Pandora client and a CI check on every push.

## 1.0.11 - 2026-11-02

- Spell check now works: right-click a misspelled (red-underlined) word in the search boxes or the station name to pick a correction or add it to your dictionary. Right-click also gives Cut, Copy, Paste and Select all in text fields.

## 1.0.10 - 2026-11-02

- You can now delete a station from the sidebar (hover it and click the bin) or from the bottom of its Tune station page. Deleting asks first, unless you turned that off in Settings.
- The main search bar is hidden on the Tune station page. Picking a result from it starts a *new* station, which is easy to mistake for adding to the current one; use "Add variety" there instead. Main search results now say "Start new station" and explain the difference.
- Fixed an added artist, song or genre sometimes staying stuck on "Adding..." when Pandora listed it under a slightly different name.

## 1.0.9 - 2026-11-02

- Tune station now lists Artists, Songs and Genres in separate sections, each with a count. The Genres section only appears once the station has one.
- Changes show up straight away: an added artist, song or genre appears immediately as "Adding...", then settles into place with a brief highlight. Removing a seed or a thumbs rating also takes effect on screen at once, and comes back with an error message if Pandora refuses.
- The page no longer reloads the whole list after each change, and reopening a station shows its last-known list instantly while it quietly refreshes.
- Search results in the Add variety box are grouped under Artists, Songs and Genres.

## 1.0.8 - 2026-11-01

- Fixed the interface looking far too big on a full screen: Auto scale no longer enlarges anything. It only shrinks the interface for windows smaller than the default size. (The 115% and 130% options in Settings are still there if you want it bigger.)
- Settings now sits in a centred column instead of hugging the left edge.

## 1.0.7 - 2026-11-01

- The whole interface now scales to the window. Auto mode shrinks it in a small window and enlarges it on a full screen, and Settings → Appearance → Interface scale lets you pick a fixed size instead.
- In a small corner window the sidebar becomes a slim icon strip and the player bar tightens up. Windows that are short get tighter spacing and a smaller song artwork.
- The window can now be made much smaller (down to 380 × 300).

## 1.0.6 - 2026-10-31

- Up next and History are stacked in one column instead of side by side.
- Up next shows 5 songs; History shows the 5 most recent, with older ones behind "Show more".

## 1.0.5 - 2026-10-31

- Added a play-again button on History rows (double-click works too). If Pandora's stream link for an old song has expired, the app says so and carries on with the station.

## 1.0.4 - 2026-10-31

- The station page reflows to fit the width of the window, including when you resize the sidebar.
- Smaller minimum window size, and the player bar tightens on narrow windows.

## 1.0.3 - 2026-10-31

- Upcoming songs start downloading as soon as they're queued, so skipping doesn't wait on the network.
- The sidebar can be dragged wider or narrower; double-click the handle to reset it.

## 1.0.2 - 2026-10-31

- Thumbs up and down on upcoming and previously played songs, not only the current one. Rating again removes the rating; a song thumbed down before it plays is dropped from the queue.

## 1.0.1 - 2026-10-31

- Fixed the Linux menu category so the app appears under Sound & Video.
- New app icon.

## 1.0.0 - 2026-10-31

- First release: station list with pinning, search, station tuning, thumbs, background playback with a tray icon, settings, and automatic updates from GitHub.
