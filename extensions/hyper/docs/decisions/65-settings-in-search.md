# 65. Hyper's settings are Search commands

**Decision.** Search offers Hyper's own settings as commands on every surface.
`hyperSettings.ts` names each setting once, and both the Settings page and Search read it, so they say the same thing.
A switch's command turns it the other way in place, through `setPreference`, and its label says which way: "Turn on Autofolders" or "Turn off Autofolders".
Message timing, a slider, has one command that opens the sidebar on Settings at its row, through a new `showSettings` intent that the background answers by sending the window's sidebar `hyper:show-settings`, as the toolbar button sends `hyper:show-tabs`.
An id names the setting, such as `setting:autofolders`, not the way it turns.
The background contributes the commands to page Search, which may send `setPreference` only for those switches and `showSettings`.
What the commands say and do is in [build-spec §21](../build-spec/21-search-new-tab-and-page-overlay.md).

**Why.** A setting is a choice a user remembers by name, and Search is where Hyper finds things by name; going through the Settings page to flip one switch is three steps where one will do.
Flipping a switch in place is what a user who typed its name means, and the label naming the result makes the pick safe to make without looking at Settings.
A value on a scale has no single other way to turn, so Search takes the user to the control rather than guessing a value.
One id per setting lets Search learn a pick whichever way the switch is now, as music commands do ([decision 38](38-music-commands-follow-now-playing.md)).
Page Search runs in a web page's frame, so it is trusted only with the switches a user can see in Settings, not with values another surface owns, such as the in-page sidebar's width.

**Cost.** Page Search closes when a switch flips there, so it shows no confirming notice; the change shows where the setting has effect.
Message timing needs the browser's sidebar, so a surface that cannot open it does not offer it.
A new setting appears in Search only once it is added to the catalogue.
